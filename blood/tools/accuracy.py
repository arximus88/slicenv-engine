#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Measures an engine's G-code against exact walls: `accuracy.py ENGINE [--baseline ENGINE]`.

Each model is made of closed shells whose corners run straight from a bottom ring to a top ring, so
the exact section at any height is known without slicing, from the very f32 numbers in the STL. The
exact wall is that section at the true middle of the layer, h/2 even where h is odd, moved half a line
into the material with full mitres (no corner is sharper than 60 degrees, where protocol 1 caps them).
Two kinds of shell state their wall outright: one thinner than a line is drawn along its own contour,
as in protocol 1, and a chamfer too short to survive the move leaves the corner of the plain box.

Only the printed text is measured. Where a contour starts, the order of contours and extra points on
a straight edge don't matter. The exit code is 0 if ENGINE passes, 1 if it fails and 2 if a program
does not start. The baseline is only reported.
"""
import argparse, json, math, re, struct, subprocess, sys, tempfile
from bisect import bisect_right
from collections import namedtuple
from pathlib import Path

FILAMENT = math.pi * 0.875 ** 2  # mm2

# Five decimals put a vertex up to 7e-6 mm away, and f32 near 100 mm bends a flat wall by about as
# much again; a mitre makes both a little larger. The rest is left for the engine's own arithmetic.
XY_LIMIT = 5e-5  # mm
# E has seven decimals, rounded either way. An engine may take lengths before or after it rounds XY:
# each vertex then changes the path by about 4e-6 mm at random, so n of them by 4e-6 * sqrt(n). The
# limit is six times that. An error that every move repeats grows with n and soon passes it.
E_STEP = 1e-7  # mm of filament
WALK = 2.5e-5  # mm of path
# A printed vertex this close along the wall counts as the corner; the smallest edge here is 0.012 mm.
NEAR = 0.005

METRICS = {"XY": "wall to exact wall, mm", "E path": "E along the printed path, mm", "E wall": "E of a whole exact wall, mm"}

Shell = namedtuple("Shell", "bottom top wall")
Case = namedtuple("Case", "name height shells first layer width")
Layer = namedtuple("Layer", "z values walls")


# Models. A ring is a list of corners: anticlockwise round material, clockwise round a hole.

def f32(v):
    return struct.unpack("<f", struct.pack("<f", v))[0]


def shell(bottom, top=None, wall=None):
    return Shell(*([(f32(x), f32(y)) for x, y in r] if r else None for r in (bottom, top or bottom, wall)))


def ring(n, r, cx, cy, wave=0.0):
    """A regular polygon; `wave` pushes every other corner out."""
    turns = [math.tau * (i + 0.3) / n for i in range(n)]
    return [(cx + (r + wave * (i % 2)) * math.cos(a), cy + (r + wave * (i % 2)) * math.sin(a)) for i, a in enumerate(turns)]


def rect(x, y, w, h):
    return [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]


def inset(r, d):
    """Where the lines of neighbouring edges meet after each moves `d` to its left."""
    normals = []
    for (ax, ay), (bx, by) in zip(r, r[1:] + r[:1]):
        n = math.dist((ax, ay), (bx, by))
        normals.append(((ay - by) / n, (bx - ax) / n))
    out = []
    for (x, y), (ux, uy), (vx, vy) in zip(r, normals[-1:] + normals[:-1], normals):
        k = d / (1 + ux * vx + uy * vy)
        out.append((x + (ux + vx) * k, y + (uy + vy) * k))
    return out


# One side leans in by about 4.5 mm per mm of height, the opposite one hangs out.
LEANING = [shell(ring(5, 15, 104.3, 97.1), ring(5, 9, 111.7, 98.2))]
# Leaning faces are flat only up to f32, and the diagonals of their triangles cross the low and high
# layers nearer to a corner than the wall's own corner moves. Moving such a point turns the wall back.
BOSS = [shell(ring(4, 2, 171.3, 163.7), ring(4, 1.5, 171.4, 163.6))]
STEP = [(-5, -4), (5, -4), (5, 4), (0.3, 4), (0.3, 4.012), (-0.3, 4.012), (-0.3, 4), (-5, 4)]
CHAMFER = [(-5, -4), (4.9, -4), (5, -3.9), (5, 4), (-5, 4)]
PIN, FIN = rect(100.1, 50.2, 0.3, 0.3), rect(101, 50.2, 10, 0.3)
CASES = [
    Case("leaning walls", 3.0, LEANING, 200, 200, 420),
    Case("odd heights", 3.0, LEANING, 251, 151, 451),
    Case("small leaning boss", 2.0, BOSS, 200, 200, 420),
    Case("720 diagonals", 0.6, [shell(ring(720, 40, 120.3, 118.7, wave=0.1))], 200, 200, 420),
    Case("facets and hole", 0.8, [shell(ring(256, 12, 0.0123, -0.0377), ring(256, 11, 0.0123, -0.0377)),
                                  shell(ring(256, 5, 0.0123, -0.0377)[::-1])], 200, 200, 420),
    Case("12 um step", 0.6, [shell(STEP)], 200, 200, 420),
    Case("0.1 mm chamfer", 0.6, [shell(CHAMFER, wall=inset(rect(-5, -4, 10, 8), 0.21))], 200, 200, 420),
    Case("thin details", 0.6, [shell(PIN, wall=PIN), shell(FIN, wall=FIN), shell(rect(101, 52, 1, 1))], 200, 200, 420),
]


def stl(case):
    tris = []
    for s in case.shells:
        n = len(s.bottom)
        low, high = ([(x, y, z) for x, y in r] for r, z in ((s.bottom, 0.0), (s.top, case.height)))
        under, over = (tuple(math.fsum(p[k] for p in r) / n for k in range(3)) for r in (low, high))
        for i in range(n):
            a, b, c, d = low[i], low[(i + 1) % n], high[(i + 1) % n], high[i]
            tris += [(a, b, c), (a, c, d), (under, b, a), (over, d, c)]
    return bytes(80) + struct.pack("<I", len(tris)) + b"".join(
        struct.pack("<12fH", 0, 0, 0, *(v for p in t for v in p), 0) for t in tris)


# The exact answer.

def plan(case):
    """(top, height) of each layer whose middle is inside the model."""
    out, top, h = [], case.first, case.first
    while (top - h / 2) / 1000 < f32(case.height):
        out.append((top / 1000, h / 1000))
        top, h = top + case.layer, case.layer
    return out


def exact_walls(case, z):
    t = z / f32(case.height)
    return [s.wall or inset([(bx + (tx - bx) * t, by + (ty - by) * t) for (bx, by), (tx, ty) in zip(s.bottom, s.top)],
                            case.width / 2000) for s in case.shells]


# The printed answer.

def decimal(text):
    if not re.fullmatch(r"-?\d+(\.\d+)?", text):
        raise ValueError(f"not a G-code number: {text!r}")
    return float(text)


def read(text):
    """Layers with their walls; a wall is a list of (x, y, E, exact E, moves since E was reset)."""
    layers, x, y, e, fed, moves = [], None, None, 0.0, 0.0, 0
    for line in text.splitlines():
        if line.startswith(";"):
            key, _, value = line[1:].strip().partition(":")
            if key == "Z_HEIGHT":
                layers.append(Layer(decimal(value.strip()), {}, []))
            elif key in ("LAYER_HEIGHT", "LINE_WIDTH"):
                layers[-1].values[key] = decimal(value.strip())
            continue
        code, *words = line.partition(";")[0].split() or [""]
        if code in ("G91", "M83"):
            raise ValueError(f"{code}: protocol 1 is absolute")
        if code not in ("G0", "G1", "G92"):
            continue
        w = {t[0]: decimal(t[1:]) for t in words}
        if code == "G92":
            e, fed, moves = w.get("E", e), w.get("E", fed), 0
            continue
        if "Z" in w:
            layers[-1].values["nozzle"] = w["Z"]
        if "X" not in w and "Y" not in w:
            continue
        nx, ny = w.get("X", x), w.get("Y", y)
        layer = layers[-1]
        if code == "G0":
            layer.walls.append([])
        else:
            fed += feed(math.dist((x, y), (nx, ny)), layer.values["LAYER_HEIGHT"], layer.values["LINE_WIDTH"])
            e = w.get("E", e)
            moves += 1
        layer.walls[-1].append((nx, ny, e, fed, moves))
        x, y = nx, ny
    return [layer._replace(walls=[w for w in layer.walls if len(w) > 1]) for layer in layers]


# Measuring.

def feed(length, h, w):
    return length * h * w / FILAMENT


def e_limit(moves, h, w):
    return E_STEP + feed(WALK * math.sqrt(moves), h, w)


def area(r):
    return math.fsum(ax * by - bx * ay for (ax, ay), (bx, by) in zip(r, r[1:] + r[:1])) / 2


def box(r):
    xs, ys = zip(*r)
    return min(xs), min(ys), max(xs), max(ys)


def off(px, py, ax, ay, bx, by):
    """How far P is from the segment AB, and the part of AB before the nearest point."""
    dx, dy = bx - ax, by - ay
    n = dx * dx + dy * dy
    t = ((px - ax) * dx + (py - ay) * dy) / n if n else 0.0
    t = 0.0 if t < 0 else 1.0 if t > 1 else t
    return math.hypot(px - ax - t * dx, py - ay - t * dy), t


def follow(path, exact):
    """Walks the printed ring round the exact one: (largest distance, corners cut off, laps).

    Each printed move is held against just the stretch of the exact wall it stands for, so a face that
    is missing, doubled or out of order shows even if every printed point lies on the wall. A move
    back along the wall counts as half its length: no steady walk along both rings stays closer.
    """
    n = len(exact)
    edges = [(*a, *b) for a, b in zip(exact, exact[1:] + exact[:1])]
    starts = [0.0]
    for ax, ay, bx, by in edges:
        starts.append(starts[-1] + math.dist((ax, ay), (bx, by)))
    total = starts.pop()
    far, at = 0.0, []
    for p in path:
        (d, t), i = min((off(*p, *edge), i) for i, edge in enumerate(edges))
        far = max(far, d)
        at.append((starts[i] + t * math.dist(edges[i][:2], edges[i][2:])) % total)
    cut, walked = 0, 0.0
    for k, s in enumerate(at):
        a, b, end = path[k], path[(k + 1) % len(path)], at[(k + 1) % len(at)]
        ahead, back = (end - s) % total, (s - end) % total
        if abs(back - math.dist(a, b)) < abs(ahead - math.dist(a, b)):
            far, walked, s, length = max(far, back / 2), walked - back, end, back
        else:
            walked, length = walked + ahead, ahead
        i = bisect_right(starts, s)
        while (into := starts[i % n] + total * (i // n) - s) < length:
            far = max(far, off(*exact[i % n], *a, *b)[0])
            cut += NEAR < into < length - NEAR
            i += 1
    return far, cut, round(walked / total)


def judge(case, text):
    """What is wrong with the structure, and for each metric its worst (error / limit, error, limit, where)."""
    problems, worst = [], {}

    def note(metric, error, limit, where):
        worst[metric] = max(worst.get(metric, (-1.0,)), (error / limit, error, limit, where))

    layers, wanted = read(text), plan(case)
    if len(layers) != len(wanted):
        problems.append(f"{len(layers)} layers, not {len(wanted)}")
    width = case.width / 1000
    for layer, (top, h) in zip(layers, wanted):
        where = f"Z {top:g}"
        said = (layer.z, layer.values.get("nozzle"), layer.values.get("LAYER_HEIGHT"), layer.values.get("LINE_WIDTH"))
        if any(a is None or abs(a - b) > 1e-9 for a, b in zip(said, (top, top, h, width))):
            problems.append(f"{where}: Z, nozzle, height, width are {said}, not {(top, top, h, width)}")
        exact, walls = exact_walls(case, top - h / 2), list(layer.walls)
        if len(walls) != len(exact):
            problems.append(f"{where}: {len(walls)} contours, not {len(exact)}")
        for number, ideal in enumerate(exact):
            if not walls:
                break
            name = f"{where} contour {number}"
            wall = walls.pop(min(range(len(walls)), key=lambda i: math.dist(box([p[:2] for p in walls[i]]), box(ideal))))
            path = [p[:2] for p in wall]
            if path[0] == path[-1]:
                path.pop()
            else:
                problems.append(f"{name}: not closed")
            far, cut, laps = follow(path, ideal)
            if area(path) * area(ideal) <= 0:
                problems.append(f"{name}: runs the wrong way")
            elif laps != 1:
                problems.append(f"{name}: goes round {laps} times")
            if cut:
                problems.append(f"{name}: cuts off {cut} of {len(ideal)} corners")
            if any(b[2] < a[2] for a, b in zip(wall, wall[1:])):
                problems.append(f"{name}: E goes back")
            note("XY", far, XY_LIMIT, name)
            for k, (_, _, e, fed, moves) in enumerate(wall[1:], 1):
                note("E path", abs(e - fed), e_limit(moves, h, width), f"{name} move {k}")
            around = math.fsum(math.dist(a, b) for a, b in zip(ideal, ideal[1:] + ideal[:1]))
            note("E wall", abs(wall[-1][2] - wall[0][2] - feed(around, h, width)), e_limit(len(wall) - 1, h, width), name)
    return problems, worst


def call(engine, *args):
    return subprocess.run([str(Path(engine).resolve()), *map(str, args)], capture_output=True, encoding="utf-8", timeout=60)


def measure(engine, case):
    try:
        with tempfile.TemporaryDirectory() as d:
            model, out = Path(d, "m.stl"), Path(d, "o.gcode")
            model.write_bytes(stl(case))
            r = call(engine, "preview", model, out, "--first-layer", case.first, "--layer", case.layer,
                     "--width", case.width)
            if r.returncode:
                return [f"exit code {r.returncode}: {r.stderr.strip()}"], {}
            problems, worst = judge(case, out.read_text(encoding="utf-8"))
            if json.loads(r.stdout)["open_chains"] != 0:
                problems.append("open_chains is not 0 for a closed mesh")
            return problems, worst
    except Exception as e:  # whatever the engine wrote, the other cases still run
        return [f"{type(e).__name__}: {e}"], {}


def main():
    parser = argparse.ArgumentParser(description="Measures an engine's G-code against exact walls.")
    parser.add_argument("engine")
    parser.add_argument("--baseline", metavar="ENGINE", help="another engine to compare with; its errors never fail the run")
    args = parser.parse_args()
    engines = {"engine": args.engine, **({"baseline": args.baseline} if args.baseline else {})}
    for role, path in engines.items():
        try:
            print(f"{role:9}{call(path, '--version').stdout.strip()}  {path}")
        except (OSError, subprocess.TimeoutExpired) as e:
            print(f"{role} does not start: {e}", file=sys.stderr)
            return 2
    failed = 0
    for case in CASES:
        results = {role: measure(path, case) for role, path in engines.items()}
        problems, worst = results["engine"]
        good = not problems and len(worst) == len(METRICS) and all(w[0] <= 1 for w in worst.values())
        failed += not good
        print(f"\n{'ok' if good else 'FAILED':8}{case.name}: {len(plan(case))} layers of {case.layer} um, "
              f"{sum(len(s.bottom) for s in case.shells)} corners, contours: {len(case.shells)}")
        for metric, title in METRICS.items():
            if metric in worst:
                ratio, error, limit, where = worst[metric]
                line = f"  {title:30}{error:9.1e}  limit {limit:.1e}  {'    ' if ratio <= 1 else 'OVER'}"
                if metric in results.get("baseline", ([], {}))[1]:
                    old = results["baseline"][1][metric][1]
                    times = old / max(error, 1e-12)
                    line += f"  baseline {old:.1e}, {times:{',.0f' if times >= 10 else '.1g'}} times this"
                print(line + ("" if ratio <= 1 else f"  at {where}"))
        for role, (found, _) in results.items():
            for p in found[:3] + ([f"and {len(found) - 3} more"] if len(found) > 3 else []):
                print(f"  {role}: {p}")
    print(f"\n{len(CASES) - failed} of {len(CASES)} passed")
    return int(failed > 0)


if __name__ == "__main__":
    sys.exit(main())
