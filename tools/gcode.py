# SPDX-License-Identifier: AGPL-3.0-or-later
"""Writes the STL and reads the G-code of a preview, for tools/fuzz.py. The tests have tools/gcode.ts."""
import math, re, struct


class Layer:
    def __init__(self, z):
        self.z, self.height, self.walls, self.lines, self.plastic = z, None, {}, {}, 0.0


def stl(tris, labels=None):
    """A binary STL, with the number of the object of each triangle in the two bytes that are left."""
    out = [bytes(80), struct.pack("<I", len(tris))]
    for i, t in enumerate(tris):
        out.append(struct.pack("<12fH", 0, 0, 0, *(c for p in t for c in p), labels[i] if labels else 0))
    return b"".join(out)


def layers(text):
    """The layers with their closed walls and their lines by feature, and the volume of plastic; also checks each E against the path."""
    out, at, e = [], None, 0.0
    width = 0.42
    for line in text.splitlines():
        if line.startswith("; Z_HEIGHT:"):
            out.append(Layer(float(line.split(":")[1])))
        elif line.startswith("; LAYER_HEIGHT:"):
            out[-1].height = float(line.split(":")[1])
        elif line.startswith("; FEATURE:"):
            name = line.split(": ")[1]
            walls = (out[-1].walls if name.endswith("wall") else out[-1].lines).setdefault(name, [])
        elif line.startswith("; LINE_WIDTH:"):
            width = float(line.split(":")[1])
        elif line == "G92 E0":
            e = 0.0
        elif line.startswith(("G0 X", "G1 X")):
            w = {k: float(v) for k, v in re.findall(r"([XYE])(-?[0-9.]+)", line)}
            p = (w["X"], w["Y"])
            if line.startswith("G0"):
                walls.append([p])
            else:
                height = out[-1].height
                per_e = math.pi * 0.875 ** 2 / (max(width - height * (1 - math.pi / 4), width / 2) * height)
                # E has five decimals, which is more of the path for a narrow line.
                assert abs((w["E"] - e) * per_e - math.dist(at, p)) < 0.0017 + 1e-5 * per_e + 1e-4 * math.dist(at, p), line
                out[-1].plastic += (w["E"] - e) * math.pi * 0.875 ** 2
                e = w["E"]
                walls[-1].append(p)
            at = p
    for layer in out:
        assert all(p[0] == p[-1] for ws in layer.walls.values() for p in ws), "a wall is not closed"
    return out
