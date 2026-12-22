#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Runs the built engine on small models and reads its G-code back: `tools/test.py [ENGINE]`."""
import json, math, re, struct, subprocess, sys, tempfile
from pathlib import Path

ENGINE = sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).parent.parent / "bazel-bin/slicenv_engine")
FACES = [(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4),
         (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)]


def box(x0, y0, z0, x1, y1, z1, hole=False):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
         (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    return [tuple(v[i] for i in (f[::-1] if hole else f)) for f in FACES]


def stl(tris):
    out = bytes(80) + struct.pack("<I", len(tris))
    for t in tris:
        out += struct.pack("<12fH", 0, 0, 0, *(c for p in t for c in p), 0)
    return out


def run(data, *options):
    with tempfile.TemporaryDirectory() as d:
        model, out = Path(d, "m.stl"), Path(d, "o.gcode")
        model.write_bytes(data)
        r = subprocess.run([ENGINE, "preview", str(model), str(out), *options], capture_output=True, text=True, timeout=60)
        return r, layers(out.read_text()) if out.exists() else None


def layers(text):
    """[(z, height, [closed polygons])]; also checks each E against the path."""
    out, at, e = [], None, 0.0
    width = 0.42
    for line in text.splitlines():
        if line.startswith("; Z_HEIGHT:"):
            out.append([float(line.split(":")[1]), None, []])
        elif line.startswith("; LAYER_HEIGHT:"):
            out[-1][1] = float(line.split(":")[1])
        elif line.startswith("; LINE_WIDTH:"):
            width = float(line.split(":")[1])
        elif line == "G92 E0":
            e = 0.0
        elif line.startswith(("G0 X", "G1 X")):
            w = {k: float(v) for k, v in re.findall(r"([XYE])(-?[0-9.]+)", line)}
            p = (w["X"], w["Y"])
            if line.startswith("G0"):
                out[-1][2].append([p])
            else:
                step = (w["E"] - e) * math.pi * 0.875 ** 2 / (width * out[-1][1])
                assert abs(step - math.dist(at, p)) < 0.002, line
                e = w["E"]
                out[-1][2][-1].append(p)
            at = p
    for layer in out:
        assert all(p[0] == p[-1] for p in layer[2]), "a wall is not closed"
    return out


def area(p):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:])) / 2


def test_version():
    r = subprocess.run([ENGINE, "--version"], capture_output=True, text=True)
    assert re.fullmatch(r"slicenv-engine \d+\.\d+\.\d+ protocol 1\n", r.stdout) and r.returncode == 0


def test_cube_keeps_its_place():
    r, got = run(stl(box(-5, 100, 0, 15, 120, 20)))
    assert r.returncode == 0 and len(got) == 100
    for k, (z, h, walls) in enumerate(got):
        assert abs(z - 0.2 * (k + 1)) < 1e-9 and h == 0.2 and len(walls) == 1
        assert abs(area(walls[0]) - 19.58 ** 2) < 0.01
        assert {min(p[0] for p in walls[0]), max(p[0] for p in walls[0])} == {-4.79, 14.79}


def test_first_layer_and_heights():
    _, got = run(stl(box(0, 0, 0, 10, 10, 1)), "--first-layer", "300", "--layer", "100")
    assert [round(g[0], 3) for g in got] == [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
    # A layer exists only if its middle is inside the model.
    assert len(run(stl(box(0, 0, 0, 10, 10, 0.29)))[1]) == 1
    assert len(run(stl(box(0, 0, 0, 10, 10, 0.31)))[1]) == 2
    assert len(run(stl(box(0, 0, 0, 10, 10, 0.05)))[1]) == 0


def test_hole_grows():
    _, got = run(stl(box(0, 0, 0, 20, 20, 2) + box(5, 5, -0.0, 15, 15, 2, hole=True)))
    for _, _, walls in got:
        a = sorted(area(p) for p in walls)
        assert len(a) == 2 and abs(a[0] + 10.42 ** 2) < 0.01 and abs(a[1] - 19.58 ** 2) < 0.01


def test_thin_detail_is_still_drawn():
    _, got = run(stl(box(0, 0, 0, 10, 0.3, 1)))
    assert all(len(w) == 1 and abs(area(w[0]) - 3.0) < 0.01 for _, _, w in got)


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
    for options in (["--layer", "0"], ["--layer"], ["--width", "x"], ["--what", "5"]):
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
