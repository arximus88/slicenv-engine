#!/usr/bin/env -S uv run --script
# SPDX-License-Identifier: AGPL-3.0-or-later
# /// script
# dependencies = ["shapely>=2.1", "numpy"]
# ///
"""Compares the walls with Shapely on random scenes: `tools/fuzz.py [--engine PATH] [--seed N] [--scenes N]`.

Each layer of one tall model is a scene of its own: polygons that overlap, touch, have holes, thin
places and sharp corners. A failure prints the seed and the layer, and leaves a drawing of it.
"""
import argparse, math, random, subprocess, sys, tempfile
from pathlib import Path

import shapely
from shapely import Polygon
from shapely.affinity import rotate, translate

sys.path.insert(0, str(Path(__file__).parent))
import gcode

WIDTH = 0.42
SPACING = WIDTH - 0.2 * (1 - math.pi / 4)
# How deep the middles of the second and the third wall are, and what is inside them.
DEPTHS = (1.5 * WIDTH, 1.5 * WIDTH + SPACING)
INSIDE = DEPTHS[1] + SPACING / 2


def star(r, n, spike):
    points = []
    for i in range(n):
        q = r * (1 - spike * random.random())
        points.append((q * math.cos(2 * math.pi * i / n), q * math.sin(2 * math.pi * i / n)))
    return Polygon(points)


def shape():
    kind = random.randrange(6)
    if kind == 0:
        p = shapely.box(0, 0, random.uniform(1, 15), random.uniform(1, 15))
    elif kind == 1:  # a fin around the width of a line
        p = shapely.box(0, 0, random.uniform(3, 15), random.uniform(0.1, 1.3))
    elif kind == 2:
        p = star(random.uniform(1, 8), random.randrange(3, 40), random.random() * 0.9)
    elif kind == 3:
        r = random.uniform(1, 8)
        p = star(r, random.randrange(12, 90), 0).difference(star(r * random.uniform(0.3, 0.95), random.randrange(3, 60), 0.1))
    elif kind == 4:  # two plates and a neck
        w = random.uniform(0.15, 1)
        p = shapely.union_all([shapely.box(0, 0, 4, 4), shapely.box(3, 2 - w / 2, 9, 2 + w / 2), shapely.box(8, 0, 12, 4)])
    else:
        p = Polygon([(0, 0), (random.uniform(2, 12), random.uniform(0, 1)), (random.uniform(2, 12), random.uniform(1, 4))])
    if random.random() < 0.6:
        p = rotate(p, random.uniform(0, 360), origin=(0, 0))
    grid = random.choice([0.001, 0.5])  # on a coarse grid many edges and corners coincide
    p = shapely.set_precision(translate(p, random.uniform(0, 20), random.uniform(0, 20)), grid)
    return shapely.from_wkb(shapely.to_wkb(p))  # or the union would keep to the grid too


def pieces(g):
    return [p for p in getattr(g, "geoms", [g]) if isinstance(p, Polygon) and p.area > 1e-6]


def sides(p, z0, z1):
    for ring, ccw in [(p.exterior, True)] + [(r, False) for r in p.interiors]:
        c = list(ring.coords)
        if ring.is_ccw != ccw:
            c.reverse()
        for a, b in zip(c, c[1:]):
            yield (*a, z0), (*b, z0), (*b, z1)
            yield (*a, z0), (*b, z1), (*a, z1)


def region(walls):
    """What the loops go round. They never cross, so a place is inside if an odd number go round it."""
    out = Polygon()
    for w in walls:
        out = out.symmetric_difference(shapely.make_valid(Polygon(w)), grid_size=1e-6)
    return out


def crossing(walls):
    # A touch is fine, and so is an edge that two loops share.
    segs = [shapely.LineString(s) for w in walls for s in zip(w, w[1:]) if s[0] != s[1]]
    tree = shapely.STRtree(segs)
    a, b = tree.query(segs, predicate="crosses")
    return len(a)


def less(a, b):
    a, b = (shapely.union_all(pieces(shapely.make_valid(g))) if g.area else g for g in (a, b))
    return shapely.difference(a, b, grid_size=1e-6)


def plain(scene):
    """No edge is so short that Shapely skips it when it moves the outline, or that the engine drops it."""
    return all(math.dist(a, b) > 0.12 for p in pieces(scene) for r in (p.exterior, *p.interiors) for a, b in zip(r.coords, r.coords[1:]))


def bounds(g, filled, d, strict):
    """The least and the most that is left of `g` after a line `d` wide along its edges. A corner goes up
    to three times as far as an edge."""
    most = filled.buffer(-d, quad_segs=32)
    return (g.buffer(-d, join_style="mitre", mitre_limit=100) if strict else g.buffer(-3.1 * d)), most


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--engine", default=str(Path(__file__).parent.parent / "bazel-bin/slicenv_engine"))
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--scenes", type=int, default=500)
    o = ap.parse_args()
    random.seed(o.seed)
    scenes, tris = [], []
    for k in range(o.scenes):
        parts = [q for _ in range(random.randrange(1, 9)) for q in pieces(shape()) if q.area > 0.01]
        if random.random() < 0.15:  # almost the same part several times, a few micrometres off
            for p in [p for p in parts[:2] for _ in range(4)]:
                moved = Polygon([(x + random.randrange(-9, 10) / 1000, y + random.randrange(-9, 10) / 1000) for x, y in p.exterior.coords[:-1]])
                parts += pieces(shapely.set_precision(shapely.make_valid(moved), 0.001))
        # The corners of the plate, so that every scene is placed the same.
        parts.append(shapely.box(-20, -20, -18, -18))
        scene = shapely.union_all(parts)
        # The engine closes slits under 0.1 mm. How deep it fills a sharp notch depends on how it does that,
        # so there is a least and a most here too.
        scenes.append((scene.buffer(0.045, join_style="mitre", mitre_limit=100).buffer(-0.045, join_style="mitre", mitre_limit=100),
                       scene.buffer(0.055).buffer(-0.055)))
        for p in parts:
            tris += sides(p, 0.2 * k, 0.2 * (k + 1))
    with tempfile.TemporaryDirectory() as d:
        Path(d, "m.stl").write_bytes(gcode.stl(tris))
        r = subprocess.run([o.engine, "preview", f"{d}/m.stl", f"{d}/o.gcode", "--walls", "3", "--infill", "20"], capture_output=True, text=True)
        if r.returncode:
            sys.exit(f"seed {o.seed}: {r.stderr}")
        got = gcode.layers(Path(d, "o.gcode").read_text())
    assert len(got) == o.scenes, len(got)
    failed = exact = 0
    for k, ((scene, filled), layer) in enumerate(zip(scenes, got)):
        bad = []
        outer, inner = layer.walls["Outer wall"], layer.walls.get("Inner wall", [])
        if crossing(outer) or crossing(inner):
            bad.append("walls cross")
            segs = [shapely.LineString(s) for g in (outer, inner) for w in g for s in zip(w, w[1:]) if s[0] != s[1]]
            bad += [f"{segs[i]} {segs[j]}" for i, j in zip(*shapely.STRtree(segs).query(segs, predicate="crosses")) if i < j]
        # A corner may be round, cut off or sharp, so the wall is between the two extremes.
        half = WIDTH / 2
        strict = plain(scene)
        exact += strict
        least, most = bounds(scene, filled, half, strict)
        have = region(outer)
        # Thin places are drawn round their contour, but only where the line does not reach.
        extra = less(have, most.buffer(0.02))
        drawn = have.buffer(half + 0.02, join_style="mitre", mitre_limit=3)
        for wrong, by, what in ((less(least, have), 0.015, "the outer wall misses a place"),
                                (extra.intersection(least.buffer(-0.02).buffer(half - 0.01)), 0.015, "the outer wall is too far out"),
                                (less(have, filled), 0.008, "a wall leaves the model"),
                                (less(scene, drawn), 0.055, "a thin place is not drawn")):
            wrong = wrong.buffer(-by, join_style="mitre")
            if wrong.area > (1e-4 if by < 0.01 else 1e-3):
                at = max(getattr(wrong, "geoms", [wrong]), key=lambda p: p.area).representative_point()
                bad.append(f"{what} at {at.x:.2f} {at.y:.2f}, {wrong.area:.4f} mm2")
        rings = [bounds(scene, filled, d, strict) for d in DEPTHS]
        # Dropping points closer than 0.02 mm can move a sharp corner by twice that, and what is thinner
        # may be there or not.
        lines = shapely.MultiLineString([w for w in inner if not shapely.make_valid(Polygon(w)).buffer(-0.02).is_empty])
        near = shapely.union_all([shapely.LineString(w).buffer(0.045) for w in inner])
        band = shapely.union_all([less(m.buffer(0.002), l.buffer(-0.005)) for l, m in rings])
        wrong = less(lines, band.buffer(0.045))
        if wrong.length > 0.02:
            bad.append(f"an inner wall is out of place at {wrong.centroid.x:.2f} {wrong.centroid.y:.2f}, {wrong.length:.3f} mm")
        wrong = less(shapely.union_all([l.buffer(-0.02).buffer(0.03).intersection(l.boundary).intersection(m.boundary.buffer(0.001)) for l, m in rings]), near)
        if wrong.length > 0.05:
            bad.append(f"an inner wall is missing at {wrong.centroid.x:.2f} {wrong.centroid.y:.2f}, {wrong.length:.3f} mm")
        # Nothing covers these places, so they are solid: the lines leave no gap wider than a line, and stay
        # off the walls. Small gaps in sharp corners do not count: there is no gap fill yet.
        lines = [shapely.LineString(p) for name, ps in layer.lines.items() if name != "Sparse infill" for p in ps]
        sparse = [shapely.LineString(p) for p in layer.lines.get("Sparse infill", [])]
        filled_in = shapely.union_all([p.buffer(half + 0.03) for p in lines] + [p.buffer(5 * WIDTH) for p in sparse])
        room = bounds(scene, filled, INSIDE, strict)[0]
        for wrong, by, what in ((less(room.buffer(-half).buffer(half), filled_in), 0.1, "the infill misses a place"),
                                (less(shapely.union_all([p.buffer(0.01) for p in lines + sparse]), filled.buffer(0.03 - INSIDE)), 0.003, "the infill is on a wall")):
            wrong = wrong.buffer(-by, join_style="mitre")
            worst = max(getattr(wrong, "geoms", [wrong]), key=lambda p: p.area, default=wrong)
            if worst.area > (0.1 if by > 0.05 else 1e-4):
                at = worst.representative_point()
                bad.append(f"{what} at {at.x:.2f} {at.y:.2f}, {wrong.area:.4f} mm2")
        if bad:
            failed += 1
            if failed <= 5:
                name = Path(tempfile.gettempdir(), f"fuzz-{o.seed}-{k}.svg")
                x0, y0, x1, y1 = scene.bounds
                def path(ws):
                    return " ".join("M" + "L".join(f"{x:.3f},{-y:.3f}" for x, y in w) for w in ws)
                limits = [list(r.coords) for l, m in rings for g in (l, m) for p in pieces(g) for r in [p.exterior, *p.interiors]]
                rs = [list(r.coords) for p in pieces(scene) for r in [p.exterior, *p.interiors]]
                name.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 {-y1-1} {x1+2} {y1+2}" width="1400"><rect x="-99" y="-99" width="300" height="300" fill="#fff"/>'
                                f'<path d="{path(rs)}" fill="#cde" fill-rule="evenodd"/><path d="{path(inner)}" fill="none" stroke="#2a2" stroke-width=".04"/>'
                                f'<path d="{path(limits)}" fill="none" stroke="#22c" stroke-width=".01"/>'
                                f'<path d="{path([p for ps in layer.lines.values() for p in ps])}" fill="none" stroke="#a3c" stroke-width=".04"/>'
                                f'<path d="{path(outer)}" fill="none" stroke="#c22" stroke-width=".04"/></svg>')
                print(f"seed {o.seed} layer {k}: {', '.join(bad)}; {name}")
    print(f"seed {o.seed}: {o.scenes - failed} of {o.scenes} scenes agree, {exact} within strict bounds")
    sys.exit(failed > 0)


main()
