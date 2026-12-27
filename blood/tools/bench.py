#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Reproducible CLI benchmark for protocol 1 slicenv-engine binaries.

Usage:
    python3 blood/tools/bench.py BASELINE CANDIDATE [custom.stl ...] [--runs 9] [--json]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import shutil
import statistics
import struct
import subprocess
import sys
import tempfile
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

PROTOCOL_RE = re.compile(r"^slicenv-engine \S+ protocol 1$")
JSON_KEYS = ("layers", "loops", "open_chains", "open_layers", "triangles")
BOX_FACES = (
    (0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7),
    (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5),
    (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7),
)


@dataclass
class RunStats:
    layers: int
    walls: int
    open_chains: int
    open_layers: int
    triangles: int
    g1: int
    out_bytes: int
    gcode_sha256: str


@dataclass
class EngineResult:
    samples_ms: list[float]
    median_ms: float
    min_ms: float
    max_ms: float
    iqr_ms: float
    stdev_ms: float
    stats: RunStats


def pack_stl(tris: list[tuple[tuple[float, float, float], ...]]) -> bytes:
    buf = bytearray(84 + 50 * len(tris))
    struct.pack_into("<I", buf, 80, len(tris))
    offset = 84
    pack_into = struct.pack_into
    for a, b, c in tris:
        pack_into(
            "<12fH", buf, offset,
            0.0, 0.0, 0.0,
            a[0], a[1], a[2],
            b[0], b[1], b[2],
            c[0], c[1], c[2],
            0,
        )
        offset += 50
    return bytes(buf)


def box_tris(
    x0: float, y0: float, z0: float,
    x1: float, y1: float, z1: float,
    hole: bool = False,
) -> list[tuple[tuple[float, float, float], ...]]:
    v = (
        (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
        (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1),
    )
    if hole:
        return [(v[c], v[b], v[a]) for a, b, c in BOX_FACES]
    return [(v[a], v[b], v[c]) for a, b, c in BOX_FACES]


def gen_many_bodies() -> bytes:
    """10x10 grid of disconnected hollow pillars (200 contours/layer, stepped heights)."""
    tris: list[tuple[tuple[float, float, float], ...]] = []
    pitch = 10.0
    outer = 8.0
    wall = 1.6
    for ix in range(10):
        for iy in range(10):
            x0 = ix * pitch
            y0 = iy * pitch
            h = 16.0 + ((ix * 3 + iy * 5) % 5) * 4.0
            tris.extend(box_tris(x0, y0, 0.0, x0 + outer, y0 + outer, h))
            tris.extend(
                box_tris(
                    x0 + wall, y0 + wall, 0.0,
                    x0 + outer - wall, y0 + outer - wall, h,
                    hole=True,
                )
            )
    return pack_stl(tris)


def gen_smooth_poly() -> bytes:
    """Subdivided icosphere (20,480 tris, 60 mm diameter, smooth curved contours)."""
    phi = (1.0 + math.sqrt(5.0)) / 2.0
    raw_verts = [
        (-1, phi, 0), (1, phi, 0), (-1, -phi, 0), (1, -phi, 0),
        (0, -1, phi), (0, 1, phi), (0, -1, -phi), (0, 1, -phi),
        (phi, 0, -1), (phi, 0, 1), (-phi, 0, -1), (-phi, 0, 1),
    ]

    def norm(p: tuple[float, float, float]) -> tuple[float, float, float]:
        l = math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2])
        return (p[0] / l, p[1] / l, p[2] / l)

    verts = [norm(v) for v in raw_verts]
    faces = [
        (0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11),
        (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
        (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9),
        (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1),
    ]
    # Ensure outward CCW winding before subdividing.
    oriented = []
    for a, b, c in faces:
        va, vb, vc = verts[a], verts[b], verts[c]
        ux, uy, uz = vb[0] - va[0], vb[1] - va[1], vb[2] - va[2]
        vx, vy, vz = vc[0] - va[0], vc[1] - va[1], vc[2] - va[2]
        cx = uy * vz - uz * vy
        cy = uz * vx - ux * vz
        cz = ux * vy - uy * vx
        if cx * va[0] + cy * va[1] + cz * va[2] < 0.0:
            b, c = c, b
        oriented.append((a, b, c))
    faces = oriented

    for _ in range(5):
        mid_cache: dict[tuple[int, int], int] = {}

        def midpoint(i: int, j: int) -> int:
            key = (i, j) if i < j else (j, i)
            idx = mid_cache.get(key)
            if idx is None:
                a, b = verts[i], verts[j]
                verts.append(norm((a[0] + b[0], a[1] + b[1], a[2] + b[2])))
                idx = len(verts) - 1
                mid_cache[key] = idx
            return idx

        next_faces = []
        for a, b, c in faces:
            ab = midpoint(a, b)
            bc = midpoint(b, c)
            ca = midpoint(c, a)
            next_faces.append((a, ab, ca))
            next_faces.append((b, bc, ab))
            next_faces.append((c, ca, bc))
            next_faces.append((ab, bc, ca))
        faces = next_faces

    r = 30.0
    scaled = [(x * r + r, y * r + r, z * r + r) for x, y, z in verts]
    tris = [(scaled[a], scaled[b], scaled[c]) for a, b, c in faces]
    return pack_stl(tris)


def gen_dense_flat() -> bytes:
    """Corrugated slab: ~82k triangles across a short 2.6 mm Z range (13 layers)."""
    nx, ny = 200, 200
    step = 0.7
    cols = nx + 1
    top: list[tuple[float, float, float]] = []
    for iy in range(ny + 1):
        y = iy * step
        cy = math.cos(iy * 0.14)
        for ix in range(nx + 1):
            x = ix * step
            z = 1.6 + 0.85 * math.sin(ix * 0.14) * cy + 0.15 * math.sin((ix + iy) * 0.09)
            top.append((x, y, z))

    tris: list[tuple[tuple[float, float, float], ...]] = []
    for iy in range(ny):
        row0 = iy * cols
        row1 = (iy + 1) * cols
        for ix in range(nx):
            p00 = top[row0 + ix]
            p10 = top[row0 + ix + 1]
            p01 = top[row1 + ix]
            p11 = top[row1 + ix + 1]
            tris.append((p00, p10, p11))
            tris.append((p00, p11, p01))

    # CCW boundary ring of (ix, iy) indices for watertight side walls + bottom fan.
    perim: list[tuple[int, int]] = []
    for ix in range(nx):
        perim.append((ix, 0))
    for iy in range(ny):
        perim.append((nx, iy))
    for ix in range(nx, 0, -1):
        perim.append((ix, ny))
    for iy in range(ny, 0, -1):
        perim.append((0, iy))

    center = (nx * step * 0.5, ny * step * 0.5, 0.0)
    m = len(perim)
    for k in range(m):
        ix0, iy0 = perim[k]
        ix1, iy1 = perim[(k + 1) % m]
        t0 = top[iy0 * cols + ix0]
        t1 = top[iy1 * cols + ix1]
        b0 = (t0[0], t0[1], 0.0)
        b1 = (t1[0], t1[1], 0.0)
        tris.append((t1, t0, b0))
        tris.append((t1, b0, b1))
        tris.append((center, b1, b0))
    return pack_stl(tris)


SYNTHETIC_CASES = (
    ("many_bodies", gen_many_bodies),
    ("smooth_poly", gen_smooth_poly),
    ("dense_flat", gen_dense_flat),
)


def inspect_stl(path: Path) -> tuple[int, int]:
    size = path.stat().st_size
    if size < 84:
        raise ValueError(f"{path}: too short for a binary STL ({size} bytes)")
    with path.open("rb") as f:
        header = f.read(84)
    tris = struct.unpack_from("<I", header, 80)[0]
    if tris == 0:
        raise ValueError(f"{path}: STL has 0 triangles")
    if size < 84 + 50 * tris:
        raise ValueError(f"{path}: truncated binary STL ({tris} tris announced, {size} bytes)")
    return tris, size


def resolve_engine(raw: Path) -> tuple[str, Path]:
    if raw.exists():
        return str(raw), Path(os.path.abspath(raw))
    found = shutil.which(str(raw))
    if found:
        return str(raw), Path(found)
    raise FileNotFoundError(f"engine not found: {raw}")


def check_version(engine: Path) -> str:
    r = subprocess.run([str(engine), "--version"], capture_output=True, text=True, timeout=30)
    if r.returncode != 0:
        raise RuntimeError(f"{engine} --version failed (exit {r.returncode}): {r.stderr.strip()}")
    ver = r.stdout.strip()
    if not PROTOCOL_RE.fullmatch(ver):
        raise RuntimeError(f"{engine}: unexpected version / protocol: {ver!r}")
    return ver


def parse_report(stdout: str, label: str) -> dict[str, int]:
    text = stdout.strip()
    if not text:
        raise RuntimeError(f"{label}: empty stdout (missing JSON report)")
    lines = text.splitlines()
    if len(lines) != 1:
        raise RuntimeError(f"{label}: expected 1-line JSON on stdout, got {len(lines)} lines")
    try:
        data = json.loads(lines[0])
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"{label}: invalid JSON on stdout: {exc}") from exc
    if not isinstance(data, dict):
        raise RuntimeError(f"{label}: JSON report is not an object")
    parsed: dict[str, int] = {}
    for k in JSON_KEYS:
        v = data.get(k)
        if not isinstance(v, int) or isinstance(v, bool) or v < 0:
            raise RuntimeError(f"{label}: invalid or missing JSON field {k!r}: {v!r}")
        parsed[k] = v
    return parsed


def validate_gcode(raw: bytes, report: dict[str, int], expected_tris: int, label: str) -> RunStats:
    if not raw:
        raise RuntimeError(f"{label}: output G-code file is empty")
    if report["triangles"] != expected_tris:
        raise RuntimeError(
            f"{label}: JSON triangles={report['triangles']} != STL triangles={expected_tris}"
        )
    if report["open_layers"] > report["layers"]:
        raise RuntimeError(
            f"{label}: open_layers={report['open_layers']} > layers={report['layers']}"
        )
    if (report["open_chains"] == 0) != (report["open_layers"] == 0):
        raise RuntimeError(
            f"{label}: inconsistent open_chains={report['open_chains']} vs open_layers={report['open_layers']}"
        )

    text = raw.decode("utf-8")
    header_layers: int | None = None
    change_layers = 0
    z_heights = 0
    layer_heights = 0
    g92_count = 0
    wall_starts = 0
    g1_count = 0

    in_wall = False
    wall_start_xy = (0.0, 0.0)
    wall_last_xy = (0.0, 0.0)
    wall_g1 = 0
    wall_last_e = 0.0

    def finish_wall() -> None:
        nonlocal in_wall
        if not in_wall:
            return
        if wall_g1 < 3:
            raise RuntimeError(f"{label}: wall has only {wall_g1} G1 moves")
        if (
            abs(wall_last_xy[0] - wall_start_xy[0]) > 1e-5
            or abs(wall_last_xy[1] - wall_start_xy[1]) > 1e-5
        ):
            raise RuntimeError(
                f"{label}: unclosed wall (start={wall_start_xy}, end={wall_last_xy})"
            )
        in_wall = False

    for line in text.splitlines():
        if not line:
            continue
        c0 = line[0]
        if c0 == ";":
            s = line.strip()
            if s == "; CHANGE_LAYER":
                finish_wall()
                change_layers += 1
            elif s.startswith("; Z_HEIGHT:"):
                z_heights += 1
            elif s.startswith("; LAYER_HEIGHT:"):
                layer_heights += 1
            elif s.startswith("; total layer number:"):
                try:
                    header_layers = int(s.split(":", 1)[1].strip())
                except ValueError as exc:
                    raise RuntimeError(f"{label}: bad total layer header: {line!r}") from exc
        elif c0 == "G":
            if line.strip() == "G92 E0":
                finish_wall()
                g92_count += 1
            elif line.startswith("G0 X"):
                finish_wall()
                x = y = None
                for tok in line.split()[1:]:
                    if tok[0] == "X":
                        x = float(tok[1:])
                    elif tok[0] == "Y":
                        y = float(tok[1:])
                if x is None or y is None:
                    raise RuntimeError(f"{label}: malformed wall start: {line!r}")
                wall_starts += 1
                in_wall = True
                wall_start_xy = (x, y)
                wall_last_xy = (x, y)
                wall_g1 = 0
                wall_last_e = 0.0
            elif line.startswith("G1 "):
                if not in_wall:
                    raise RuntimeError(f"{label}: G1 outside a wall: {line!r}")
                x = y = e = None
                for tok in line.split()[1:]:
                    if tok[0] == "X":
                        x = float(tok[1:])
                    elif tok[0] == "Y":
                        y = float(tok[1:])
                    elif tok[0] == "E":
                        e = float(tok[1:])
                if x is None or y is None or e is None:
                    raise RuntimeError(f"{label}: malformed G1 move: {line!r}")
                if e + 1e-9 < wall_last_e:
                    raise RuntimeError(f"{label}: non-monotonic E ({e} < {wall_last_e})")
                wall_last_xy = (x, y)
                wall_last_e = e
                wall_g1 += 1
                g1_count += 1
    finish_wall()

    if header_layers is not None and header_layers != report["layers"]:
        raise RuntimeError(
            f"{label}: header total layers={header_layers} != JSON layers={report['layers']}"
        )
    if change_layers != report["layers"] or z_heights != report["layers"] or layer_heights != report["layers"]:
        raise RuntimeError(
            f"{label}: layer count mismatch (JSON={report['layers']}, "
            f"CHANGE_LAYER={change_layers}, Z_HEIGHT={z_heights}, LAYER_HEIGHT={layer_heights})"
        )
    if g92_count != report["loops"] or wall_starts != report["loops"]:
        raise RuntimeError(
            f"{label}: wall count mismatch (JSON loops={report['loops']}, "
            f"G92={g92_count}, G0_X={wall_starts})"
        )
    if report["layers"] == 0 or report["loops"] == 0 or g1_count == 0:
        raise RuntimeError(
            f"{label}: empty/missing slice result (layers={report['layers']}, "
            f"walls={report['loops']}, G1={g1_count})"
        )

    return RunStats(
        layers=report["layers"],
        walls=report["loops"],
        open_chains=report["open_chains"],
        open_layers=report["open_layers"],
        triangles=report["triangles"],
        g1=g1_count,
        out_bytes=len(raw),
        gcode_sha256=hashlib.sha256(raw).hexdigest(),
    )


def run_once(
    engine: Path,
    model_path: Path,
    out_path: Path,
    extra_opts: list[str],
    label: str,
) -> tuple[float, dict[str, int], bytes]:
    if out_path.exists():
        out_path.unlink()
    cmd = [str(engine), "preview", str(model_path), str(out_path), *extra_opts]
    t0 = time.perf_counter()
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    if proc.returncode != 0:
        raise RuntimeError(
            f"{label}: exit {proc.returncode}: {proc.stderr.strip() or proc.stdout.strip()}"
        )
    if not out_path.exists():
        raise RuntimeError(f"{label}: output file was not created: {out_path}")
    raw = out_path.read_bytes()
    report = parse_report(proc.stdout, label)
    return elapsed_ms, report, raw


def summarize_samples(samples_ms: list[float], stats: RunStats) -> EngineResult:
    med = statistics.median(samples_ms)
    iqr = 0.0
    stdev = 0.0
    if len(samples_ms) >= 2:
        q = statistics.quantiles(samples_ms, n=4)
        iqr = q[2] - q[0]
        stdev = statistics.stdev(samples_ms)
    return EngineResult(
        samples_ms=[round(x, 4) for x in samples_ms],
        median_ms=med,
        min_ms=min(samples_ms),
        max_ms=max(samples_ms),
        iqr_ms=iqr,
        stdev_ms=stdev,
        stats=stats,
    )


def benchmark_case(
    name: str,
    model_path: Path,
    expected_tris: int,
    baseline: Path,
    candidate: Path,
    extra_opts: list[str],
    runs: int,
    warmup: int,
    work_dir: Path,
) -> tuple[EngineResult, EngineResult]:
    out_paths = {
        "baseline": work_dir / "out_baseline.gcode",
        "candidate": work_dir / "out_candidate.gcode",
    }
    engines = {"baseline": baseline, "candidate": candidate}

    # Untimed warmup to warm OS page cache for both binaries and the STL.
    for w in range(warmup):
        order = ("baseline", "candidate") if w % 2 == 0 else ("candidate", "baseline")
        for role in order:
            label = f"{name}/{role}[warmup {w + 1}]"
            _, report, raw = run_once(engines[role], model_path, out_paths[role], extra_opts, label)
            if not raw or report["layers"] == 0:
                raise RuntimeError(f"{label}: empty output during warmup")

    samples: dict[str, list[float]] = {"baseline": [], "candidate": []}
    ref_stats: dict[str, RunStats | None] = {"baseline": None, "candidate": None}
    ref_report: dict[str, dict[str, int] | None] = {"baseline": None, "candidate": None}

    for r in range(runs):
        order = ("baseline", "candidate") if r % 2 == 0 else ("candidate", "baseline")
        for role in order:
            label = f"{name}/{role}[run {r + 1}/{runs}]"
            elapsed_ms, report, raw = run_once(
                engines[role], model_path, out_paths[role], extra_opts, label
            )
            samples[role].append(elapsed_ms)

            # Validation runs strictly outside the timed section.
            if ref_stats[role] is None:
                ref_stats[role] = validate_gcode(raw, report, expected_tris, label)
                ref_report[role] = report
            else:
                prev = ref_stats[role]
                assert prev is not None
                if report != ref_report[role]:
                    raise RuntimeError(
                        f"{label}: unstable JSON across runs ({report} != {ref_report[role]})"
                    )
                digest = hashlib.sha256(raw).hexdigest()
                if len(raw) != prev.out_bytes or digest != prev.gcode_sha256:
                    cur = validate_gcode(raw, report, expected_tris, label)
                    raise RuntimeError(
                        f"{label}: non-deterministic output across runs "
                        f"(bytes {cur.out_bytes} vs {prev.out_bytes}, "
                        f"G1 {cur.g1} vs {prev.g1}, sha256 mismatch)"
                    )

    b_stats = ref_stats["baseline"]
    c_stats = ref_stats["candidate"]
    assert b_stats is not None and c_stats is not None
    return (
        summarize_samples(samples["baseline"], b_stats),
        summarize_samples(samples["candidate"], c_stats),
    )


def compute_diffs(b: RunStats, c: RunStats) -> dict[str, Any]:
    diffs: dict[str, Any] = {}
    for field in ("layers", "walls", "open_chains", "open_layers", "g1", "out_bytes"):
        bv = getattr(b, field)
        cv = getattr(c, field)
        if bv != cv:
            pct = ((cv - bv) / bv * 100.0) if bv else None
            diffs[field] = {"baseline": bv, "candidate": cv, "delta": cv - bv, "pct": pct}
    if b.gcode_sha256 != c.gcode_sha256:
        diffs["gcode_sha256"] = {
            "baseline": b.gcode_sha256[:12],
            "candidate": c.gcode_sha256[:12],
        }
    return diffs


def fmt_bytes(n: int) -> str:
    if n >= 1024 * 1024:
        return f"{n / (1024 * 1024):.2f} MiB"
    if n >= 1024:
        return f"{n / 1024:.1f} KiB"
    return f"{n} B"


def fmt_diffs(diffs: dict[str, Any]) -> str:
    if not diffs:
        return "none (byte-identical G-code)"
    parts: list[str] = []
    for field in ("layers", "walls", "open_chains", "open_layers", "g1", "out_bytes"):
        if field not in diffs:
            continue
        d = diffs[field]
        if field in ("layers", "walls", "open_chains", "open_layers"):
            parts.append(f"{field} {d['baseline']}->{d['candidate']} ({d['delta']:+d})")
        elif field == "g1":
            pct = f" ({d['pct']:+.1f}%)" if d["pct"] is not None else ""
            parts.append(f"G1 {d['delta']:+d}{pct}")
        elif field == "out_bytes":
            sign = "+" if d["delta"] >= 0 else "-"
            pct = f" ({d['pct']:+.1f}%)" if d["pct"] is not None else ""
            parts.append(f"out_size {sign}{fmt_bytes(abs(d['delta']))}{pct}")
    if "gcode_sha256" in diffs:
        if parts:
            parts.append("gcode_sha256 differs")
        else:
            parts.append("gcode_sha256 differs (all counts & size match)")
    return ", ".join(parts)


def print_report(report: dict[str, Any]) -> None:
    meta = report["meta"]
    opts = " ".join(meta["options"]) if meta["options"] else "(defaults)"
    print("slicenv-engine benchmark (protocol 1)")
    print(f"  baseline : {meta['baseline']} ({meta['baseline_version']})")
    print(f"  candidate: {meta['candidate']} ({meta['candidate_version']})")
    print(f"  config   : runs={meta['runs']} warmup={meta['warmup']} options={opts}")
    print()

    for case in report["cases"]:
        b = case["baseline"]
        c = case["candidate"]
        bs = b["stats"]
        cs = c["stats"]
        print(f"[{case['name']}] {case['triangles']:,} tris ({fmt_bytes(case['stl_bytes'])})")
        print(
            f"  {'engine':<10} {'median ms':>10}  {'spread (min..max, IQR)':<28}"
            f" {'out size':>10} {'layers':>7} {'walls':>8} {'open':>6} {'G1':>10}"
        )
        for role, res, st in (("baseline", b, bs), ("candidate", c, cs)):
            spread = f"{res['min_ms']:.2f}..{res['max_ms']:.2f} (IQR {res['iqr_ms']:.2f})"
            print(
                f"  {role:<10} {res['median_ms']:>10.2f}  {spread:<28}"
                f" {fmt_bytes(st['out_bytes']):>10} {st['layers']:>7} {st['walls']:>8}"
                f" {st['open_chains']:>6} {st['g1']:>10}"
            )
        sp = case["speedup"]
        if sp >= 1.0:
            rel = f"candidate faster by {(1.0 - 1.0 / sp) * 100.0:.1f}%"
        else:
            rel = f"candidate slower by {(1.0 / sp - 1.0) * 100.0:.1f}%"
        print(f"  speedup  : {sp:.2f}x ({rel})")
        print(f"  diffs    : {fmt_diffs(case['differences'])}")
        print()

    s = report["summary"]
    print("Summary")
    print(f"  cases    : {s['cases']}")
    print(f"  geomean  : {s['geomean_speedup']:.2f}x speedup")
    print(
        f"  total    : baseline {s['total_baseline_median_ms']:.2f} ms"
        f" -> candidate {s['total_candidate_median_ms']:.2f} ms ({s['total_speedup']:.2f}x)"
    )
    if s["cases_with_engine_diffs"]:
        print(
            f"  notes    : engine output differences observed on "
            f"{s['cases_with_engine_diffs']}/{s['cases']} case(s) (see diffs above)"
        )
    print("  checks   : all passed (non-empty, JSON/G-code consistent, stable across runs)")


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Fair, reproducible protocol 1 CLI benchmark for slicenv-engine binaries."
    )
    p.add_argument("baseline", type=Path, help="Baseline engine executable")
    p.add_argument("candidate", type=Path, help="Candidate engine executable")
    p.add_argument(
        "models", nargs="*", type=Path,
        help="Optional custom binary STL files (generates deterministic synthetic STLs if omitted)",
    )
    p.add_argument("--runs", type=int, default=9, help="Timed runs per engine per model (default: 9)")
    p.add_argument("--warmup", type=int, default=1, help="Untimed warmup runs per engine (default: 1)")
    p.add_argument("--first-layer", type=int, help="Optional --first-layer UM forwarded to both engines")
    p.add_argument("--layer", type=int, help="Optional --layer UM forwarded to both engines")
    p.add_argument("--width", type=int, help="Optional --width UM forwarded to both engines")
    p.add_argument("--json", action="store_true", help="Emit JSON report to stdout")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.runs < 1:
        print("error: --runs must be >= 1", file=sys.stderr)
        return 2
    if args.warmup < 0:
        print("error: --warmup must be >= 0", file=sys.stderr)
        return 2

    extra_opts: list[str] = []
    for flag, val in (
        ("--first-layer", args.first_layer),
        ("--layer", args.layer),
        ("--width", args.width),
    ):
        if val is not None:
            extra_opts.extend([flag, str(val)])

    try:
        b_label, baseline = resolve_engine(args.baseline)
        c_label, candidate = resolve_engine(args.candidate)
        b_ver = check_version(baseline)
        c_ver = check_version(candidate)

        with tempfile.TemporaryDirectory(prefix="slicenv-bench-") as tmp:
            work_dir = Path(tmp)
            cases_input: list[tuple[str, Path, int, int]] = []
            if args.models:
                for m in args.models:
                    p = Path(os.path.abspath(m))
                    tris, stl_bytes = inspect_stl(p)
                    cases_input.append((m.name, p, tris, stl_bytes))
            else:
                for name, gen in SYNTHETIC_CASES:
                    p = work_dir / f"{name}.stl"
                    data = gen()
                    p.write_bytes(data)
                    tris, stl_bytes = inspect_stl(p)
                    cases_input.append((name, p, tris, stl_bytes))

            case_reports: list[dict[str, Any]] = []
            speedups: list[float] = []
            total_b = 0.0
            total_c = 0.0
            diff_cases = 0

            for name, path, tris, stl_bytes in cases_input:
                b_res, c_res = benchmark_case(
                    name, path, tris, baseline, candidate, extra_opts,
                    args.runs, args.warmup, work_dir,
                )
                speedup = b_res.median_ms / c_res.median_ms if c_res.median_ms > 0 else float("inf")
                diffs = compute_diffs(b_res.stats, c_res.stats)
                if diffs:
                    diff_cases += 1
                speedups.append(speedup)
                total_b += b_res.median_ms
                total_c += c_res.median_ms
                case_reports.append({
                    "name": name,
                    "triangles": tris,
                    "stl_bytes": stl_bytes,
                    "baseline": asdict(b_res),
                    "candidate": asdict(c_res),
                    "speedup": speedup,
                    "differences": diffs,
                })

        geomean = math.exp(sum(math.log(s) for s in speedups) / len(speedups))
        report = {
            "meta": {
                "baseline": b_label,
                "baseline_version": b_ver,
                "candidate": c_label,
                "candidate_version": c_ver,
                "runs": args.runs,
                "warmup": args.warmup,
                "options": extra_opts,
                "synthetic": not bool(args.models),
            },
            "cases": case_reports,
            "summary": {
                "cases": len(case_reports),
                "geomean_speedup": geomean,
                "total_baseline_median_ms": total_b,
                "total_candidate_median_ms": total_c,
                "total_speedup": total_b / total_c if total_c > 0 else float("inf"),
                "cases_with_engine_diffs": diff_cases,
            },
        }
        if args.json:
            print(json.dumps(report, indent=2))
        else:
            print_report(report)
        return 0
    except Exception as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
