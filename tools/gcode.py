# SPDX-License-Identifier: Apache-2.0
"""Writes the STL and reads the G-code of the tests."""
import base64, math, re, struct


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


def without(text, label):
    """What a printer does that skips one of the objects."""
    names = re.search(r"; model label id: (.*)", text)[1].split(",")
    out, skip = [], False
    for line in text.splitlines():
        if line.startswith("M624 "):
            bits = int.from_bytes(base64.b64decode(line.split()[1]), "little")
            assert bits and bits < 1 << len(names), line
            skip = bits == 1 << names.index(str(label))
        if not skip:
            out.append(line)
        if line == "M625":
            skip = False
    return "\n".join(out) + "\n"


def area(p):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:])) / 2


HIDDEN = "Sparse infill", "Internal solid infill", "Internal Bridge", "Gap infill", "Support", "Support interface"


def crosses(a, b, c, d):
    """Whether two lines go through each other, and do not only touch."""
    # A way that ends on a round wall may go along it, and an arc is only this near to the points that it was made from.
    if min(abs((d[0] - c[0]) * (p[1] - c[1]) - (d[1] - c[1]) * (p[0] - c[0])) for p in (a, b)) < 0.02 * math.dist(c, d):
        return False
    side = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return side(a, b, c) * side(a, b, d) < -1e-9 and side(c, d, a) * side(c, d, b) < -1e-9


class Print:
    """What a printer would do with a file. Fails on a command that could harm it or the part."""

    def __init__(self, text, plate=(0, 0, 256, 256), hop=0.4, least=1.0, lazy=False, skip=False):
        """With `skip` the printer leaves out what is between M622 and M623."""
        self.arcs = 0
        self.lines, self.fans, self.times, self.heat, self.steps = [], [], [], {}, []
        x = y = None
        z, e, back, speed, layer, feature, push, fan = 0.0, 0.0, 0.0, 0.0, -1, None, None, 0
        relative = printing = False
        # Ways without pulling back: none may be seen.
        self.low, last = [], None
        depth = 0
        for line in text.splitlines():
            if line == "; CHANGE_LAYER":
                layer += 1
                self.times.append(0.0)
            elif line.startswith("; FEATURE:"):
                feature = line.split(": ")[1]
            elif line.startswith("; Z_HEIGHT:"):
                top = float(line.split(":")[1])
            code = line.split(";")[0].split()
            if code and code[0] in ("M622", "M623"):
                depth += 1 if code[0] == "M622" else -1
            if skip and depth:
                continue
            if not code:
                continue
            word = {c[0]: float(c[1:]) for c in code[1:] if re.fullmatch(r"[A-Z]-?[0-9.]+", c)}
            if code[0] in ("M104", "M109", "M140", "M190"):
                self.heat[code[0]] = word["S"]
                self.steps.append((layer, line))
            elif code[0] == "M83":
                # The start G-code of the printer may move in its own way before this.
                relative = relative or layer >= 0 or "use relative" in line
            elif code[0] == "M82":
                relative = False
            elif code[0] == "M106":
                fan = word["S"]
                self.fans.append((layer, fan))
            elif code[0] == "M204" and "S" in word:
                push = word["S"]
            elif code[0] in ("G0", "G1", "G2", "G3") and relative:
                assert all(c[0] in ("XYZEF" if code[0] in ("G0", "G1") else "XYZIJEFP") for c in code[1:]), line
                speed = word.get("F", speed)
                assert speed > 0, line
                to = (word.get("X", x), word.get("Y", y), word.get("Z", z))
                far = 0.0 if x is None or to[0] is None else math.dist((x, y), to[:2])
                feed = word.get("E", 0.0)
                way = [(x, y), to[:2]]
                if code[0] in ("G2", "G3") and layer >= 0 and "X" not in word:
                    # A circle on the way up, all of it over the plate.
                    r = math.hypot(word["I"], word["J"])
                    assert back > 0 and not feed and to[2] > z and word["P"] == 1, line
                    assert plate[0] <= x + word["I"] - r and x + word["I"] + r <= plate[2] and plate[1] <= y + word["J"] - r and y + word["J"] + r <= plate[3], line
                    far = math.tau * r
                elif code[0] in ("G2", "G3") and layer >= 0:
                    # The arc as short lines, with both ends as far from the centre.
                    c = (x + word["I"], y + word["J"])
                    r = math.dist(c, way[0])
                    assert feed > 0 and abs(math.dist(c, way[1]) - r) < 0.003, line
                    a, b = (math.atan2(q[1] - c[1], q[0] - c[0]) for q in way)
                    turn = (b - a) % (2 * math.pi) if code[0] == "G3" else -((a - b) % (2 * math.pi))
                    n = max(2, math.ceil(abs(turn) * 30))
                    way = [way[0]] + [(c[0] + r * math.cos(a + turn * i / n), c[1] + r * math.sin(a + turn * i / n)) for i in range(1, n)] + [way[1]]
                    far = abs(turn) * r
                    self.arcs += 1
                if layer >= 0:
                    self.times[layer] += 60 * max(far, abs(to[2] - z), abs(feed) if not far else 0) / speed
                if "X" in word:
                    assert plate[0] <= to[0] <= plate[2] and plate[1] <= to[1] <= plate[3], line
                if feed > 0 and "X" in word:
                    assert self.heat.get("M109", 0) >= 150, "cold extrusion"
                    assert back == 0 and abs(z - top) < 1e-9, line
                    last = feature
                    for p, q in zip(way, way[1:]):
                        self.lines.append((layer, feature, p, q, feed / (len(way) - 1), speed / 60, push, fan))
                elif feed > 0:
                    back = round(back - feed, 5)
                    assert back <= 0, line
                    back = 0.0
                elif feed < 0:
                    back = round(back - feed, 5)
                elif "X" in word and x is not None and far >= least and back == 0 and z == to[2] and (feature == "Outer wall" and last == "Inner wall" and far < 3 or lazy and (feature in HIDDEN or feature == "Inner wall")):
                    self.low.append((layer, (x, y), to[:2], line, len(self.lines)))
                elif "X" in word and x is not None and far >= least:
                    # A long way over the part is made high and with the filament pulled back.
                    high = back > 0 and (z >= min(top + hop, top + 100) - 1e-9 or to[2] > z >= top - 0.6)
                    assert high, line
                x, y, z = to
        seen = {}
        for i, l in enumerate(self.lines if self.low else ()):
            if l[1] not in HIDDEN and l[1] != "Inner wall":
                # A visible wall is the edge of the part, other lines only matter once they are there.
                seen.setdefault(l[0], []).append((l[2], l[3], -1 if l[1] == "Outer wall" else i))
        for k, a, b, line, when in self.low:
            low, high = [min(p) for p in zip(a, b)], [max(p) for p in zip(a, b)]
            for c, d, i in seen.get(k, ()):
                if i < when and min(c[0], d[0]) < high[0] and max(c[0], d[0]) > low[0] and min(c[1], d[1]) < high[1] and max(c[1], d[1]) > low[1]:
                    assert not crosses(a, b, c, d), (k, line, "crosses what is seen", c, d)
        assert back > 0, "the filament is left in the nozzle"
        assert self.heat["M104"] == 0 and self.heat["M140"] == 0, "the heaters stay on"
