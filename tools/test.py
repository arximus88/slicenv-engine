#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Runs the built engine on small models and reads its G-code back: `tools/test.py [ENGINE]`."""
import json, math, re, struct, subprocess, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gcode import area, layers, stl

ENGINE = sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).parent.parent / "bazel-bin/slicenv_engine")
FACES = [(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4),
         (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)]


def box(x0, y0, z0, x1, y1, z1, hole=False):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
         (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    return [tuple(v[i] for i in (f[::-1] if hole else f)) for f in FACES]


def run(data, *options):
    with tempfile.TemporaryDirectory() as d:
        model, out = Path(d, "m.stl"), Path(d, "o.gcode")
        model.write_bytes(data)
        r = subprocess.run([ENGINE, "preview", str(model), str(out), *options], capture_output=True, text=True, timeout=60)
        return r, layers(out.read_text()) if out.exists() else None


def prism(points, z1=1.0):
    """The sides are enough: a layer never meets a flat top."""
    out = []
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        out += [((ax, ay, 0), (bx, by, 0), (bx, by, z1)), ((ax, ay, 0), (bx, by, z1), (ax, ay, z1))]
    return out


def areas(layer, feature="Outer wall"):
    return sorted(round(area(p), 2) for p in layer.walls.get(feature, []))


def test_version():
    r = subprocess.run([ENGINE, "--version"], capture_output=True, text=True)
    assert re.fullmatch(r"slicenv-engine \d+\.\d+\.\d+ protocol 1\n", r.stdout) and r.returncode == 0


def test_cube_keeps_its_place():
    r, got = run(stl(box(-5, 100, 0, 15, 120, 20)))
    assert r.returncode == 0 and len(got) == 100
    for k, layer in enumerate(got):
        walls = layer.walls["Outer wall"]
        assert abs(layer.z - 0.2 * (k + 1)) < 1e-9 and layer.height == 0.2 and len(walls) == 1
        assert abs(area(walls[0]) - 19.58 ** 2) < 0.01
        assert {min(p[0] for p in walls[0]), max(p[0] for p in walls[0])} == {-4.79, 14.79}


def test_first_layer_and_heights():
    _, got = run(stl(box(0, 0, 0, 10, 10, 1)), "--first-layer", "300", "--layer", "100")
    assert [round(g.z, 3) for g in got] == [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
    # A layer exists only if its middle is inside the model.
    assert len(run(stl(box(0, 0, 0, 10, 10, 0.29)))[1]) == 1
    assert len(run(stl(box(0, 0, 0, 10, 10, 0.31)))[1]) == 2
    assert len(run(stl(box(0, 0, 0, 10, 10, 0.05)))[1]) == 0


def test_hole_grows():
    _, got = run(stl(box(0, 0, 0, 20, 20, 2) + box(5, 5, -0.0, 15, 15, 2, hole=True)))
    for layer in got:
        walls = layer.walls["Outer wall"]
        a = sorted(area(p) for p in walls)
        assert len(a) == 2 and abs(a[0] + 10.42 ** 2) < 0.01 and abs(a[1] - 19.58 ** 2) < 0.01


def test_thin_detail_is_still_drawn():
    _, got = run(stl(box(0, 0, 0, 10, 0.3, 1)))
    assert all(areas(g) == [3.0] for g in got)


def test_overlapping_and_touching_parts_join():
    # A cross of two bars, 20 x 4 each: its wall has 12 corners.
    _, got = run(stl(box(0, 8, 0, 20, 12, 1) + box(8, 0, 0, 12, 20, 1)))
    assert all(len(g.walls["Outer wall"]) == 1 and len(g.walls["Outer wall"][0]) == 13 for g in got)
    # Two halves of a 20 x 10 plate, with nothing, a micrometre or 0.09 mm between them, are one.
    for gap in (0, 0.001, 0.09):
        _, got = run(stl(box(0, 0, 0, 10, 10, 1) + box(10 + gap, 0, 0, 20, 10, 1)))
        assert all(areas(g) == [round(19.58 * 9.58, 2)] for g in got), gap
    _, got = run(stl(box(0, 0, 0, 10, 10, 1) + box(10.12, 0, 0, 20.12, 10, 1)))
    assert all(len(areas(g)) == 2 for g in got)
    # The same part twice is one part. A part inside another does not show.
    _, got = run(stl(box(0, 0, 0, 10, 10, 1) * 2 + box(3, 3, 0, 6, 6, 1)))
    assert all(areas(g) == [round(9.58 ** 2, 2)] for g in got)


def test_part_in_a_hole():
    ring = box(0, 0, 0, 20, 20, 1) + box(5, 5, 0, 15, 15, 1, hole=True)
    _, got = run(stl(ring + box(8, 8, 0, 12, 12, 1)))
    assert all(areas(g) == [round(-(10.42 ** 2), 2), round(3.58 ** 2, 2), round(19.58 ** 2, 2)] for g in got)
    # A part that fills the hole leaves none.
    _, got = run(stl(ring + box(4, 4, 0, 16, 16, 1)))
    assert all(areas(g) == [round(19.58 ** 2, 2)] for g in got)


def test_neck_between_two_plates():
    def plates(neck):
        a, b = 5 - neck / 2, 5 + neck / 2
        return stl(prism([(0, 0), (10, 0), (10, a), (20, a), (20, 0), (30, 0), (30, 10), (20, 10), (20, b), (10, b), (10, 10), (0, 10)]))
    # Wide enough for a wall on each side: one loop.
    _, got = run(plates(1.0))
    assert all(len(areas(g)) == 1 for g in got)
    # Thinner than a line: the neck is drawn round its own contour, and does not leave the model.
    _, got = run(plates(0.3))
    assert all(areas(g) == [3.0, round(9.58 ** 2, 2), round(9.58 ** 2, 2)] for g in got)


def test_inner_walls():
    _, got = run(stl(box(0, 0, 0, 10, 10, 1)), "--walls", "3")
    # The second wall is a whole line from the outer one, the next ones overlap a little.
    for g in got:
        assert areas(g) == [round(9.58 ** 2, 2)]
        want = [(9.58 - 2 * d) ** 2 for d in (0.42 + 0.42 - 0.2 * (1 - math.pi / 4), 0.42)]
        assert all(abs(a - b) < 0.02 for a, b in zip(areas(g, "Inner wall"), want, strict=True))
    _, got = run(stl(box(0, 0, 0, 10, 10, 1)), "--walls", "2", "--inner-width", "450")
    assert all(abs(areas(g, "Inner wall")[0] - (9.58 - 0.87) ** 2) < 0.02 for g in got)
    # Only as many as fit.
    _, got = run(stl(box(0, 0, 0, 10, 2, 1)), "--walls", "50")
    assert all(len(areas(g, "Inner wall")) == 1 for g in got)
    # One wall by default.
    assert all("Inner wall" not in g.walls for g in run(stl(box(0, 0, 0, 10, 10, 1)))[1])


def test_edges_that_are_almost_parallel():
    # They cross many times within a few micrometres of height, over 100 mm.
    tops = [(466, 4, 99599, 9), (186, 5, 99522, 10), (407, 10, 99709, 6), (456, 7, 99747, 9),
            (950, 7, 99093, 9), (510, 8, 99351, 9), (831, 3, 99071, 9)]
    r, got = run(stl([t for a, b, c, d in tops for t in prism([(50, -5), (c / 1000, d / 1000), (a / 1000, b / 1000)])]))
    assert r.returncode == 0 and all(len(areas(g)) == 3 for g in got), r.stderr


def test_wall_stays_inside_at_a_blunt_tip():
    tip = [(4.986, 0), (5.014, 0), (5.734, 2), (5.734, 3), (5.007, 3), (5.007, 3.2), (4.993, 3.2), (4.993, 3), (4.266, 3), (4.266, 2)]
    r, got = run(stl(prism(tip) + box(0, -2, 0, 1, -1, 1)), "--width", "60")
    assert r.returncode == 0 and all(min(y for w in g.walls["Outer wall"] for x, y in w if x > 2) >= 0 for g in got), r.stderr


def features(layer):
    return sorted(layer.lines)


def length(layer, feature):
    return sum(math.dist(a, b) for p in layer.lines.get(feature, []) for a, b in zip(p, p[1:]))


def test_solid_cube_weighs_what_it_should():
    r, got = run(stl(box(0, 0, 0, 20, 20, 4)), "--walls", "2", "--inner-width", "450", "--infill", "100")
    assert r.returncode == 0, r.stderr
    for g in got:
        assert abs(g.plastic / (20 * 20 * 0.2) - 1) < 0.02, g.plastic


def test_solid_bottom_and_top():
    _, got = run(stl(box(0, 0, 0, 20, 20, 4)), "--walls", "2", "--infill", "15", "--top", "4", "--bottom", "3")
    solid, sparse = ["Internal solid infill"], ["Sparse infill"]
    assert [features(g) for g in got] == [["Bottom surface"]] + [solid] * 2 + [sparse] * 13 + [solid] * 3 + [["Top surface"]]
    # Three layers of 20 need as much plastic as the density says.
    inside = 20 - 2 * (0.42 + 0.42 + 0.0)
    want = 0.15 * inside ** 2 / (0.42 - 0.2 * (1 - math.pi / 4))
    assert all(abs(length(g, "Sparse infill") / want - 1) < 0.05 for g in got[3:16])
    # Nothing without --infill, and only the skin with --infill 0.
    assert not any(g.lines for g in run(stl(box(0, 0, 0, 20, 20, 4)))[1])
    _, got = run(stl(box(0, 0, 0, 20, 20, 4)), "--infill", "0")
    assert features(got[0]) == ["Bottom surface"] and features(got[10]) == []


def test_solid_only_where_nothing_covers():
    # A tower 10 wide on a plate 30 wide: the plate is solid round the tower, sparse under it.
    _, got = run(stl(box(0, 0, 0, 30, 30, 4) + box(10, 10, 3.9, 20, 20, 8)), "--walls", "2", "--infill", "15")
    last = got[19]
    assert "Top surface" in features(last) and "Sparse infill" in features(last)
    assert all(9 < x < 21 and 9 < y < 21 for p in last.lines["Sparse infill"] for x, y in p)
    assert not any(10.5 < x < 19.5 and 10.5 < y < 19.5 for p in last.lines["Top surface"] for x, y in p)
    # A roof wider than its stem: a bridge round the stem.
    _, got = run(stl(box(10, 10, 0, 20, 20, 4) + box(0, 0, 4, 30, 30, 8)), "--walls", "2", "--infill", "15")
    assert "Bridge" in features(got[20]) and "Bridge" not in features(got[21])


def test_fine_circle_stays_round():
    # However many sides it has, no point of the wall is over 0.01 mm off, corners and middles alike.
    for sides in (200, 1000, 5000):
        ring = [(19 * math.cos(2 * math.pi * i / sides), 19 * math.sin(2 * math.pi * i / sides)) for i in range(sides)]
        _, got = run(stl(prism(ring)))
        for g in got:
            (wall,) = g.walls["Outer wall"]
            points = wall + [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(wall, wall[1:])]
            assert max(abs(math.hypot(*p) - 18.79) for p in points) < 0.01, sides


def at(tris, z):
    return [tuple((x, y, h + z) for x, y, h in t) for t in tris]


def test_shapes_that_share_their_corners_are_not_alike():
    # Every corner of the second one is next to an edge of the square, but half of the square is missing.
    square, half = [(0, 0), (20, 0), (20, 20), (0, 20)], [(0, 0), (20, 0), (20, 20), (19, 20), (0.01, 0.5), (0, 20)]
    for low, high in ((square, half), (half, square)):
        r, got = run(stl(prism(low, 2.0) + at(prism(high, 2.0), 2)), "--walls", "2", "--infill", "15")
        assert r.returncode == 0, r.stderr
        assert ("Bridge" in features(got[10])) == (high is square)


def test_hollow_when_asked():
    for size in (4, 20):
        _, got = run(stl(box(0, 0, 0, size, size, 2)), "--walls", "2", "--infill", "0", "--top", "0", "--bottom", "0")
        assert not any(g.lines for g in got)
    # One wall much thinner than the infill: the infill stays inside.
    r, got = run(stl(box(0, 0, 0, 20, 20, 1)), "--width", "100", "--inner-width", "800", "--infill", "15")
    assert r.returncode == 0 and all(0.1 < c < 19.9 for g in got for ps in g.lines.values() for p in ps for q in p for c in q), r.stderr


def test_corner_next_to_the_first_point():
    # The contour ends 0.02 mm from where it began.
    _, got = run(stl(prism([(0, 0), (10, 0), (10, 10), (0.019, 10), (0.019, 0.05), (0.019, 0.001)])), "--width", "200")
    # The wall is 0.1 mm inside the side that is at 0.019.
    assert all(abs(min(x for x, y in g.walls["Outer wall"][0] if y > 5) - 0.119) < 0.007 for g in got)


def test_open_mesh_is_counted():
    r, _ = run(stl(box(0, 0, 0, 10, 10, 2)[:-1]))
    report = json.loads(r.stdout)
    assert r.returncode == 0 and report["open_chains"] > 0 and report["open_layers"] > 0
    r, _ = run(stl(box(0, 0, 0, 10, 10, 2)))
    assert json.loads(r.stdout)["open_chains"] == 0


def test_paths_with_spaces_and_unicode():
    with tempfile.TemporaryDirectory() as d:
        folder = Path(d, "Борис Ї й")
        folder.mkdir()
        (folder / "модель 1.stl").write_bytes(stl(box(0, 0, 0, 10, 10, 2)))
        r = subprocess.run([ENGINE, "preview", str(folder / "модель 1.stl"), str(folder / "шари.gcode")], capture_output=True, timeout=60)
        assert r.returncode == 0 and len(layers((folder / "шари.gcode").read_text())) == 10


def test_bad_input_is_an_error():
    good = stl(box(0, 0, 0, 10, 10, 2))
    nan = bytearray(good)
    nan[96:100] = struct.pack("<f", math.nan)
    for data in (b"", b"solid x\n", good[:-1], bytes(84), bytes(80) + b"\xff" * 4, bytes(nan)):
        r, got = run(data)
        assert r.returncode == 1 and r.stderr and got is None, data[:20]
    for options in (["--layer", "0"], ["--layer"], ["--width", "x"], ["--what", "5"], ["--infill", "101"], ["--infill", "-1"]):
        assert run(good, *options)[0].returncode == 2


failed = 0
for name, test in [(n, t) for n, t in globals().items() if n.startswith("test_")]:
    try:
        test()
        print("ok    ", name)
    except Exception as e:
        failed += 1
        print("FAILED", name, type(e).__name__, e)
sys.exit(failed > 0)
