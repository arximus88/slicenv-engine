#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Runs the engine's own tests of `slice` on the program in Blood: `blood/tools/slice.py PROGRAM`. Those of what it
cannot do yet are left out by name, so that a new test counts from the start."""
import math
import os
import re
import sys
from pathlib import Path

PROGRAM = str(Path(sys.argv[1]).resolve())
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
import test as engine
from gcode import Print, stl

engine.ENGINE = PROGRAM
NOT_YET = {
    "test_slice_branches_meet_round_a_wall",
    "test_slice_leaves_tiny_overhangs_alone",
    "test_slice_support_has_a_floor_on_the_part",
    "test_slice_moves_by_the_offset_of_the_nozzle",
    "test_slice_does_not_pull_back_inside_a_support",
    "test_slice_any_object_can_be_left_out",
    "test_slice_keeps_details_inside",
    "test_slice_fills_narrow_places",
    "test_slice_is_solid_behind_slopes",
    "test_slice_says_more",
    "test_slice_draws_one_line_in_thin_places",
    # It reads the preview, where lines of Blood have more plastic.
    "test_slice_draws_what_the_preview_draws",
    # Settings that it does not follow yet.
    "test_slice_jerk",
    "test_slice_goes_up_on_the_way",
    "test_slice_hops_only_between_two_heights",
    "test_slice_keeps_the_filament_between_layers",
    "test_slice_small_loops_go_slower",
    "test_slice_flow_of_each_feature",
    "test_slice_walls_go_the_other_way",
    "test_slice_fans_start_slowly_and_turn",
    "test_slice_small_infill_and_short_gaps",
    "test_slice_is_silent_about_nothing",
    # It still goes from part to part more than once on a layer.
    "test_slice_finishes_one_part_after_the_other",
    "test_slice_goes_from_the_inner_wall_to_the_seam_beside_it",
}


def cone(n, r, h, at=(120, 120)):
    ring = [(at[0] + r * math.cos(math.tau * i / n), at[1] + r * math.sin(math.tau * i / n), 0) for i in range(n)]
    return [t for a, b in zip(ring, ring[1:] + ring[:1]) for t in (((*at, 0), b, a), (a, b, (*at, h)))]


def test_layers_in_blocks_cool_down():
    p = Print(engine.sliced(stl(engine.box(100, 100, 0, 112, 112, 4)))[1])
    assert all(t > 5.9 for t in p.times[1:-1]) and p.fans[-2][1] == 204 and all(f == 0 for k, f in p.fans if k == 0)


def test_does_not_depend_on_threads():
    # The second case is a slab high on a post.
    cones, slab = stl(cone(90, 20, 25) + cone(5, 8, 12, (170, 120))), stl(engine.box(120, 120, 0, 126, 126, 16) + engine.box(105, 105, 16, 140, 140, 18))
    for data, c in ((cones, dict(seam_position="aligned")), (cones, dict(seam_position="random")),
                    (slab, engine.SUPPORT), (slab, {**engine.SUPPORT, "support_type": "tree(auto)"})):
        texts = []
        for n in ("1", "8"):
            os.environ["BLOOD_THREADS"] = n
            r, text = engine.sliced(data, **c)
            assert r.returncode == 0, r.stderr
            texts.append(text)
        del os.environ["BLOOD_THREADS"]
        assert texts[0] == texts[1], c


def crossings(lines):
    """Pairs of lines of one layer that cross, not counting ends that touch."""
    out = 0
    side = lambda a, b, p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    boxes = sorted((min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1]), a, b) for a, b in lines if a != b)
    for i, (x0, x1, y0, y1, a, b) in enumerate(boxes):
        for u0, _, v0, v1, c, d in boxes[i + 1:]:
            if u0 > x1:
                break
            if v0 > y1 or v1 < y0:
                continue
            m, n = math.dist(a, b), math.dist(c, d)
            p, q, r, s = side(a, b, c) / m, side(a, b, d) / m, side(c, d, a) / n, side(c, d, b) / n
            out += p * q < 0 and r * s < 0 and min(map(abs, (p, q, r, s))) > 0.0011
    return out


def test_no_lines_cross():
    star = lambda n, r, s: [(120 + (r if i % 2 else s) * math.cos(math.pi * i / n), 120 + (r if i % 2 else s) * math.sin(math.pi * i / n)) for i in range(2 * n)]
    for data in (stl(cone(60, 15, 20)), engine.table(), stl(engine.prism(star(7, 15, 6), 3.0)), stl(engine.prism(star(9, 12, 10), 3.0)),
                 stl(engine.box(100, 100, 0, 130, 130, 3) + engine.box(108, 108, 0, 122, 122, 3, hole=True))):
        r, text = engine.sliced(data)
        assert r.returncode == 0, r.stderr
        layers = {}
        for l in Print(text).lines:
            layers.setdefault(l[0], []).append(l[2:4])
        assert not {k: n for k, n in ((k, crossings(ls)) for k, ls in layers.items()) if n}


def test_filled_places_are_full():
    """Solid layers have the plastic that their area needs, away from the walls' own rounding."""
    p = Print(engine.sliced(stl(engine.box(100, 100, 0, 140, 140, 3)), sparse_infill_density="100%", slow_down_for_layer_cooling="0")[1])
    for k in range(2, 14):
        volume = sum(l[4] for l in p.lines if l[0] == k) * math.pi * 0.875 ** 2 / 0.98
        assert abs(volume / (40 * 40 * 0.2) - 1) < 0.015, (k, volume)


def test_supports_do_not_cross_anything():
    slab = stl(engine.box(120, 120, 0, 126, 126, 16) + engine.box(105, 105, 16, 140, 140, 18))
    for kind in ("normal(auto)", "tree(auto)"):
        layers = {}
        for l in Print(engine.sliced(slab, **{**engine.SUPPORT, "support_type": kind, "brim_type": "auto_brim", "skirt_loops": "1", "skirt_distance": "2"})[1]).lines:
            layers.setdefault(l[0], []).append(l[2:4])
        assert not {k: n for k, n in ((k, crossings(ls)) for k, ls in layers.items()) if n}, kind


def test_closes_a_cavity():
    """What is missing in the middle of the layers below and above is found, not only at their edges."""
    hollow = engine.box(100, 100, 0, 130, 130, 5) + engine.box(107, 107, 2, 123, 123, 3, hole=True)
    long = lambda k, *names: sum(math.dist(l[2], l[3]) for l in lines if l[0] == k and l[1] in names)
    for pattern in ("grid", "line", "gyroid"):
        lines = Print(engine.sliced(stl(hollow), sparse_infill_pattern=pattern)[1], lazy=True).lines
        assert long(15, "Bridge") > 16 * 16 / 0.5 and long(9, "Top surface") > 16 * 16 / 0.5, pattern
        assert not any(long(k, "Bridge", "Top surface") for k in (5, 8, 12, 17))
        assert long(16, "Internal solid infill") > 16 * 16 / 0.5 and long(8, "Internal solid infill") > 16 * 16 / 0.5


failed = 0
own = [(n, t) for n, t in list(globals().items()) if n.startswith("test_")]
missing = NOT_YET - set(vars(engine))
assert not missing, missing
for name, test in own + [(n, t) for n, t in vars(engine).items() if n.startswith("test_slice_") and n not in NOT_YET]:
    try:
        test()
        print("ok    ", name, flush=True)
    except Exception as e:
        failed += 1
        print("FAILED", name, type(e).__name__, e)
sys.exit(failed > 0)
