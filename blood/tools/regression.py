#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Regression tests for protocol 1 engines: `blood/tools/regression.py ENGINE`."""
import json, math, os, struct, subprocess, sys, tempfile
from pathlib import Path

from accuracy import Case, f32, read, rect, shell, stl

if len(sys.argv) != 2:
    sys.exit("usage: blood/tools/regression.py ENGINE")
ENGINE = str(Path(sys.argv[1]).resolve())


def box_stl(height, z0=0.0, z1=None):
    data = bytearray(stl(Case("", height, [shell(rect(0, 0, 10, 10))], 200, 200, 420)))
    if z0 != 0.0 or z1 is not None:
        top = z0 + height if z1 is None else z1
        for off in (104 + 50 * i + 12 * j for i in range(struct.unpack_from("<I", data, 80)[0]) for j in range(3)):
            struct.pack_into("<f", data, off, z0 if struct.unpack_from("<f", data, off)[0] == 0.0 else top)
    return bytes(data)


def call(*args, env=None):
    return subprocess.run([ENGINE, *map(str, args)], capture_output=True, encoding="utf-8",
                          env={**os.environ, **env} if env else None, timeout=60)


def run(data, *opts, env=None, pre_out=None):
    with tempfile.TemporaryDirectory() as d:
        model, out = Path(d, "m.stl"), Path(d, "o.gcode")
        model.write_bytes(data)
        if pre_out is not None:
            out.write_bytes(pre_out)
        r = call("preview", model, out, *opts, env=env)
        return r, (out.read_bytes() if out.exists() else None), sorted(p.name for p in Path(d).iterdir())


def check(r, raw, *, layers, loops, triangles, first=200, layer=200, width=420):
    assert r.returncode == 0 and not r.stderr, f"rc={r.returncode} err={r.stderr!r}"
    assert r.stdout.endswith("\n") and len(r.stdout.splitlines()) == 1, r.stdout
    want = {"layers": layers, "loops": loops, "open_chains": 0, "open_layers": 0, "triangles": triangles}
    assert json.loads(r.stdout) == want, f"got {r.stdout.strip()}, want {want}"
    text = raw.decode("utf-8")
    assert text.splitlines()[:6] == ["; HEADER_BLOCK_START", "; Slicenv fast preview, not for printing",
                                     f"; total layer number: {layers}", "; HEADER_BLOCK_END", "G90", "M82"]
    parsed = read(text)
    assert len(parsed) == layers and sum(len(l.walls) for l in parsed) == loops
    for k, lay in enumerate(parsed):
        top, h = (first + k * layer) / 1000, (first if k == 0 else layer) / 1000
        got = (lay.z, lay.values.get("nozzle"), lay.values.get("LAYER_HEIGHT"), lay.values.get("LINE_WIDTH"))
        assert all(a is not None and abs(a - b) < 1e-9 for a, b in zip(got, (top, top, h, width / 1000))), got
        for wall in lay.walls:
            assert wall[0][:2] == wall[-1][:2], "wall not closed"
            for a, b in zip(wall, wall[1:]):
                dx, dy = f32(b[0]) - f32(a[0]), f32(b[1]) - f32(a[1])
                assert f32(f32(dx * dx) + f32(dy * dy)) > f32(1e-8), f"Slicenv-invisible move {a[:2]} -> {b[:2]}"
                assert b[2] > a[2] and abs(b[2] - b[3]) < 1e-6, f"bad E {a[2]} -> {b[2]} (exact {b[3]})"
    return parsed


def test_f32_noise_and_z_shift():
    assert abs(check(*run(box_stl(100.3))[:2], layers=501, loops=501, triangles=16)[-1].z - 100.2) < 1e-9
    check(*run(box_stl(100.30001))[:2], layers=502, loops=502, triangles=16)
    for z0, z1 in ((100.0, 100.3), (100.1, 100.4), (-128.4005, -128.1005)):
        parsed = check(*run(box_stl(0.3, z0=z0, z1=z1))[:2], layers=1, loops=1, triangles=16)
        assert abs(parsed[0].z - 0.2) < 1e-9 and {round(p[0], 3) for p in parsed[0].walls[0]} == {0.21, 9.79}


def test_off_grid_and_odd_heights():
    odd = ("--first-layer", 201, "--layer", 113, "--width", 451)
    for h, want in ((0.1004, 0), (0.1005, 0), (0.1006, 1), (0.2575, 1), (0.2576, 2)):
        check(*run(box_stl(h), *odd)[:2], layers=want, loops=want, triangles=16, first=201, layer=113, width=451)
    for h, want in ((0.09988, 0), (0.10012, 1)):
        check(*run(box_stl(h))[:2], layers=want, loops=want, triangles=16)


def test_micro_moves_and_unit_extrusion():
    unit = ("--first-layer", 1, "--layer", 1, "--width", 1)
    check(*run(stl(Case("", 0.002, [shell(rect(0, 0, 0.0005, 0.00008))], 1, 1, 1)), *unit)[:2],
          layers=2, loops=0, triangles=16, first=1, layer=1, width=1)
    for ox, s in ((0.0, 0.00006), (100.0, 0.00008)):
        p = [(ox, 0), (ox + 0.0003, 0), (ox + 0.0003, s), (ox + 0.0003 + s, s), (ox + 0.0003 + s, 0.0003), (ox, 0.0003)]
        check(*run(stl(Case("", 0.002, [shell(p)], 1, 1, 1)), *unit)[:2],
              layers=2, loops=2, triangles=24, first=1, layer=1, width=1)
    tiny = stl(Case("", 0.006, [shell(rect(0, 0, 0.000101, 0.000101))], 1, 1, 1))
    for fl, lh, w, n in ((1, 1, 1, 6), (1, 2, 1, 3), (1, 3, 1, 3)):
        check(*run(tiny, "--first-layer", fl, "--layer", lh, "--width", w)[:2],
              layers=n, loops=n, triangles=16, first=fl, layer=lh, width=w)


def test_existing_output_preserved_on_error():
    sentinel, good = b"keep existing gcode\n", box_stl(1.0)
    patch = lambda v: good[:96] + struct.pack("<f", v) + good[100:]
    for data, opts, code in ((b"", (), 1), (good[:-5], (), 1), (patch(math.inf), (), 1), (patch(400000.0), (), 1),
                             (box_stl(100.002), ("--first-layer", 1, "--layer", 1), 1), (good, ("--layer", 10001), 2)):
        r, raw, files = run(data, *opts, pre_out=sentinel)
        assert r.returncode == code and r.stderr and not r.stdout and raw == sentinel and files == ["m.stl", "o.gcode"]
    with tempfile.TemporaryDirectory() as d:
        out = Path(d, "o.gcode")
        out.write_bytes(sentinel)
        r = call("preview", Path(d, "missing.stl"), out)
        assert r.returncode == 1 and r.stderr and not r.stdout and out.read_bytes() == sentinel


def test_output_same_as_input():
    good = box_stl(1.0)
    with tempfile.TemporaryDirectory() as d:
        model, sub = Path(d, "m.stl"), Path(d, "sub")
        model.write_bytes(good)
        sub.mkdir()
        for target in (model, sub / ".." / "m.stl", sub):
            r = call("preview", model, target)
            assert r.returncode == 1 and r.stderr and not r.stdout and model.read_bytes() == good
            assert sorted(p.name for p in Path(d).iterdir()) == ["m.stl", "sub"]


def test_invalid_options():
    with tempfile.TemporaryDirectory() as d:
        m, o = Path(d, "m.stl"), Path(d, "o.gcode")
        m.write_bytes(box_stl(10.0))
        bad = ([], ["--version", "extra"], ["slice", m, o], ["preview", m], ["preview", m, o, "--layer", 200, "extra"],
               *(["preview", m, o, f, v] for f, v in (("--first-layer", 0), ("--first-layer", 10001), ("--layer", 10001),
                 ("--width", 0), ("--width", 10001), ("--layer", -5), ("--layer", "200.5"), ("--layer", 2**64))))
        for args in bad:
            r = call(*args)
            assert r.returncode == 2 and r.stderr and not r.stdout and not o.exists(), (args, r.returncode)
    check(*run(box_stl(10.0), "--first-layer", 10000, "--layer", 10000, "--width", 10000)[:2],
          layers=1, loops=1, triangles=16, first=10000, layer=10000, width=10000)


def test_multithread_determinism():
    ring = lambda n, r, cx, cy: [(cx + r * math.cos(math.tau * i / n), cy + r * math.sin(math.tau * i / n)) for i in range(n)]
    data = stl(Case("", 60.0, [shell(ring(48, 20, 10.3, 12.7), ring(48, 15, 14.1, 11.2)),
                               shell(ring(24, 6, 10.3, 12.7)[::-1], ring(24, 5, 14.1, 11.2)[::-1])], 200, 200, 420))
    r1, b1, _ = run(data, env={"BLOOD_THREADS": "1"})
    check(r1, b1, layers=300, loops=600, triangles=288)
    for _ in range(2):
        r4, b4, _ = run(data, env={"BLOOD_THREADS": "4"})
        assert r4.returncode == 0 and r4.stdout == r1.stdout and b4 == b1, "output differs across thread counts"


failed = 0
for name, test in [(n, t) for n, t in list(globals().items()) if n.startswith("test_")]:
    try:
        test()
        print("ok    ", name)
    except Exception as e:
        failed += 1
        print("FAILED", name, type(e).__name__, e)
sys.exit(int(failed > 0))
