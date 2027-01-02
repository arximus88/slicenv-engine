#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Compares G-code files of any slicer: tools/compare.py OURS.gcode ORCA.gcode ...

For each file it says how many layers there are, how far the nozzle goes without printing, how many of these ways are
longer than 5 mm, how often the filament is pulled back, and how much of it is used. Only ways over 1 mm count."""
import math
import sys


def look(text):
    x = y = end = None
    layers = pulls = long = 0
    travel = filament = 0.0
    back = 0.0
    for line in text.splitlines():
        if line.startswith(("; CHANGE_LAYER", ";LAYER_CHANGE")):
            layers += 1
        if not layers or line[:3] not in ("G0 ", "G1 ", "G2 ", "G3 "):
            continue
        word = {w[0]: float(w[1:] or 0) for w in line.split(";")[0].split()[1:]}
        e = word.get("E", 0.0)
        if "X" in word or "Y" in word:
            to = word.get("X", x), word.get("Y", y)
            if e > 0:
                if end and None not in (x, y) and (d := math.dist(end, (x, y))) > 1:
                    travel += d
                    long += d > 5
                end = to
            x, y = to
        if e < 0:
            pulls += back == 0
        # What only comes back is not used.
        back -= e
        if back < 0:
            filament -= back
            back = 0.0
    return layers, travel / 1000, long, pulls, filament / 1000


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    print(f"{'':32}{'layers':>8}{'travel m':>10}{'long':>8}{'pulls':>8}{'filament m':>12}")
    for name in sys.argv[1:]:
        with open(name, encoding="utf-8", errors="replace") as f:
            a, b, c, d, e = look(f.read())
        print(f"{name[-31:]:32}{a:>8}{b:>10.2f}{c:>8}{d:>8}{e:>12.3f}")
