#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Runs the built engine on small models and reads its G-code back: `tools/test.py [ENGINE [PART/PARTS]]`,
for example `1/4` for the first of four parts to run at the same time."""
import json
import os, math, re, struct, subprocess, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gcode import Print, area, layers, stl, without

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


PRINTER = {
    "gcode_flavor": "marlin", "nozzle_diameter": "0.4", "printable_area": "0x0,256x0,256x256,0x256", "printable_height": "256",
    "layer_height": "0.2", "initial_layer_print_height": "0.2", "wall_loops": "2", "sparse_infill_density": "15%",
    "top_shell_layers": "4", "bottom_shell_layers": "3", "line_width": "0.42", "outer_wall_line_width": "0.42",
    "inner_wall_line_width": "0.45", "sparse_infill_line_width": "0.45", "internal_solid_infill_line_width": "0.42",
    "top_surface_line_width": "0", "initial_layer_line_width": "125%", "elefant_foot_compensation": "0.1",
    "default_acceleration": "6000", "outer_wall_acceleration": "5000", "inner_wall_acceleration": "0", "bridge_acceleration": "50%",
    "initial_layer_acceleration": "500", "travel_acceleration": "10000", "travel_speed": "500", "outer_wall_speed": "200",
    "inner_wall_speed": "300", "sparse_infill_speed": "270", "internal_solid_infill_speed": "250", "top_surface_speed": "180",
    "bridge_speed": "50", "initial_layer_speed": "50", "initial_layer_infill_speed": "105", "filament_diameter": "1.75",
    "filament_flow_ratio": "0.98", "filament_density": "1.24", "filament_max_volumetric_speed": "12", "retraction_length": "0.8",
    "retraction_speed": "30", "retraction_minimum_travel": "1", "z_hop": "0.4", "wipe": "1", "wipe_distance": "2",
    "fan_min_speed": "60", "fan_max_speed": "80", "overhang_fan_speed": "100", "enable_overhang_bridge_fan": "1",
    "close_fan_the_first_x_layers": "1", "reduce_fan_stop_start_freq": "1", "slow_down_layer_time": "6",
    "fan_cooling_layer_time": "80", "slow_down_for_layer_cooling": "1", "slow_down_min_speed": "20",
    "nozzle_temperature_initial_layer": "225", "nozzle_temperature": "215", "curr_bed_type": "Textured PEI Plate",
    "textured_plate_temp_initial_layer": "65", "textured_plate_temp": "60", "seam_gap": "10%", "wall_sequence": "inner wall/outer wall",
    "machine_start_gcode": "G28 ; home\\nG1 Z5 F600", "machine_end_gcode": "G1 Z{max_layer_z} F600\\nM84",
    "layer_change_gcode": "M73 L{layer_num+1}",
}


def sliced(data, **changes):
    """Runs `slice` with some settings changed, or left out if they are None."""
    with tempfile.TemporaryDirectory() as d:
        model, out, conf = Path(d, "m.stl"), Path(d, "o.gcode"), Path(d, "s.txt")
        model.write_bytes(data)
        conf.write_text("".join(f"; {k} = {v}\n" for k, v in {**PRINTER, **changes}.items() if v is not None), encoding="utf-8")
        r = subprocess.run([ENGINE, "slice", str(model), str(out), "--settings", str(conf)], capture_output=True, text=True, encoding="utf-8", timeout=60)
        return r, out.read_text() if out.exists() else None


def table(at=100):
    """A plate on two legs, so that there is a bridge."""
    a = at
    return stl(box(a, a, 0, a + 8, a + 20, 4) + box(a + 16, a, 0, a + 24, a + 20, 4) + box(a, a, 4, a + 24, a + 20, 8))


def test_slice_is_safe_to_follow():
    for data in (table(), stl(box(100, 100, 0, 120, 120, 6)), stl(prism([(128 + 9 * math.cos(i / 32 * math.pi), 128 + 9 * math.sin(i / 32 * math.pi)) for i in range(64)], 5.0))):
        for flavor in ("marlin", "klipper"):
            r, text = sliced(data, gcode_flavor=flavor)
            assert r.returncode == 0, r.stderr
            Print(text)
            assert json.loads(r.stdout)["ignored"] == []


def test_slice_top_has_one_wall_and_single_lines():
    seen = {"top_surface_pattern": "monotonicline", "only_one_wall_top": "1"}
    def layer(tris, k, **c):
        r, text = sliced(stl(tris), **{**seen, **c})
        assert r.returncode == 0, r
        out = {}
        for l in Print(text).lines:
            if l[0] == k:
                out.setdefault(l[1], []).append(l[2:4])
        return out
    cube = box(100, 100, 0, 120, 120, 6)
    top, under, old = layer(cube, 29), layer(cube, 28), layer(cube, 29, top_surface_pattern="monotonic", only_one_wall_top="0")
    assert "Inner wall" not in top and "Inner wall" in under and "Inner wall" in old
    # Nothing goes along the wall, and the lines come one after another, also round a hole.
    along = lambda ls: [l for l in ls if abs(abs(l[0][0] - l[1][0]) - abs(l[0][1] - l[1][1])) > 0.01]
    assert along(old["Top surface"]) and not along(top["Top surface"])
    for tris in (cube, cube + box(106, 106, 0, 112, 112, 6, hole=True)):
        lines = layer(tris, 29)["Top surface"]
        side = 1 if (lines[9][1][0] - lines[9][0][0]) * (lines[9][1][1] - lines[9][0][1]) < 0 else -1
        place = lambda l: (l[0][0] + side * l[0][1], sorted(p[0] for p in l))
        way = [place(l) for l in lines]
        for i, (u, (a, b)) in enumerate(way):
            for v, (c, d) in way[:i]:
                assert not 0.1 < v - u < 0.8 or min(b, d) - max(a, c) < 0.5, (u, v)
    # What has something on it keeps its walls, and next to it there may be a part that has not.
    step = layer(cube + box(105, 105, 6, 115, 115, 8) + box(130, 100, 0, 140, 120, 6), 29)
    assert {p[0] < 125 for l in step["Inner wall"] for p in l} == {True} and step["Top surface"]


def test_slice_odd_corners():
    # A sharp one at the very edge of the model, where rounding goes a micrometre too far.
    for points in ([(119.5, 100), (123.5, 101), (123, 100)], [(96, 102), (107, 106), (105, 102)]):
        r, _ = sliced(stl(prism(points[::-1], 0.6)))
        assert r.returncode == 0, r.stderr
    # Parts that are not quite the same for the walls and for what is inside them.
    seen = dict(top_surface_pattern="monotonicline", only_one_wall_top="1", sparse_infill_density="100", elefant_foot_compensation="0")
    for two in ([[(108.42, 111.57), (118.27, 104.7), (106.14, 108.29)], [(111.5, 109.5), (111.5, 110.5), (111, 111), (115, 110.5), (115.5, 109.5)]],
                [[(110.64, 117.14), (111, 117.5), (111, 117.08), (111.5, 117), (113, 112), (110, 115.67)], [(111, 117.5), (113, 118), (113, 117.5)]]):
        r, _ = sliced(stl([q for points in two for q in prism(points[::-1], 0.6)]), **seen)
        assert r.returncode == 0, r.stderr


def test_capabilities():
    ask = lambda *a: subprocess.run([ENGINE, *a], capture_output=True, text=True, timeout=60)
    r = ask("capabilities")
    assert r.returncode == 0 and r.stdout.count("\n") == 1 and json.loads(r.stdout) == {"preview": 1, "slice": 1, "progress": 1, "labels": 1}, r
    # Slicenv 0.2.0 looks for this end of the line.
    assert ask("--version").stdout.strip().endswith("protocol 1") and ask("capabilities", "more").returncode == 2


def test_slice_draws_what_the_preview_draws():
    data = stl(box(100, 100, 0, 120, 120, 6))
    _, text = sliced(data)
    _, seen = run(data, "--walls", "2", "--inner-width", "450", "--infill", "15")
    p = Print(text)
    length = lambda k, f: sum(math.dist(l[2], l[3]) for l in p.lines if l[0] == k and l[1] == f)
    for k in (5, 29):
        for f, walls in seen[k].walls.items():
            # Each wall stops 0.04 mm before its start.
            want = sum(math.dist(a, b) for w in walls for a, b in zip(w, w[1:])) - 0.04 * len(walls)
            assert abs(length(k, f) - want) < 0.005 * len(walls), (k, f)
    # The first layer has lines of 0.5 mm and is pulled in by 0.1.
    xs = [l[2][0] for l in p.lines if l[0] == 0 and l[1] == "Outer wall"]
    assert (min(xs), max(xs)) == (100.35, 119.65)
    used = sum(l[4] for l in p.lines)
    assert abs(used - json.loads(sliced(data)[0].stdout)["filament_mm"]) < 0.02


def test_slice_plastic_and_speed():
    _, text = sliced(stl(box(60, 60, 0, 160, 160, 2)))
    p = Print(text)
    for layer, feature, a, b, feed, speed, push, fan in p.lines:
        d = math.dist(a, b)
        if d < 5 or feature == "Internal Bridge":
            continue
        width = 0.5 if layer == 0 else {"Outer wall": 0.42, "Inner wall": 0.45, "Sparse infill": 0.45}.get(feature, 0.42)
        area = (width - 0.2 * (1 - math.pi / 4)) * 0.2 * 0.98
        assert abs(feed * math.pi * 0.875 ** 2 - d * area) < 0.002 * d * area
        want = (50 if feature.endswith("wall") else 105) if layer == 0 else {"Outer wall": 200, "Inner wall": 300, "Sparse infill": 270, "Top surface": 180}.get(feature, 250)
        assert abs(speed - min(want, 12 / area)) < 0.02, (layer, feature, speed)
        assert push == (500 if layer == 0 else {"Outer wall": 5000}.get(feature, 6000)), (layer, feature, push)


def test_slice_cools_small_layers():
    small = stl(box(100, 100, 0, 112, 112, 4))
    p = Print(sliced(small)[1])
    assert all(t > 5.9 for t in p.times[1:-1]), p.times
    assert p.fans[-2][1] == 204 and all(f == 0 for k, f in p.fans if k == 0), p.fans
    # A tiny layer stops at the slowest speed.
    assert abs(min(l[5] for l in Print(sliced(stl(box(100, 100, 0, 104, 104, 4)))[1]).lines) - 20) < 0.02
    fast = Print(sliced(small, slow_down_for_layer_cooling="0")[1])
    assert fast.times[5] < 5
    # Only the bridge and the walls over nothing get the full fan.
    full = [l for l in Print(sliced(table())[1]).lines if l[7] == 255 and l[1] != "Internal Bridge"]
    assert {l[1] for l in full} == {"Bridge", "Outer wall", "Inner wall"} and {l[0] for l in full} == {20}


def test_slice_temperatures():
    data = stl(box(100, 100, 0, 120, 120, 2))
    steps = Print(sliced(data)[1]).steps
    assert steps == [(-1, "M140 S65"), (-1, "M190 S65"), (-1, "M104 S225"), (-1, "M109 S225"), (1, "M104 S215"), (1, "M140 S60"), (9, "M104 S0"), (9, "M140 S0")], steps
    # A start G-code that heats does it alone.
    steps = Print(sliced(data, machine_start_gcode="M190 S65\\nM109 S225")[1]).steps
    assert steps[:3] == [(-1, "M190 S65"), (-1, "M109 S225"), (1, "M104 S215")], steps


def test_slice_start_gcode():
    data = stl(box(100, 100, 0, 120, 120, 2))
    # What the start G-code does not heat is heated before it.
    for start, want in [("M190 S65", ["M104 S225", "M109 S225", "M190 S65"]), ("M109 S225", ["M140 S65", "M190 S65", "M109 S225"]),
                        ("M190 S65\\nM104 S150", ["M190 S65", "M104 S150", "M109 S225"])]:
        steps = [c for k, c in Print(sliced(data, machine_start_gcode=start)[1]).steps if k < 0]
        assert steps == want, steps
    # The nozzle comes down only over the part.
    text = sliced(data, z_hop="0")[1]
    moves = [l for l in text[text.index("use relative"):].splitlines() if l.startswith(("G1 X", "G1 Z"))]
    assert moves[0].startswith("G1 X") and moves[1].startswith("G1 Z0.200"), moves[:2]


def test_slice_filament_goes_first():
    data = stl(box(100, 100, 0, 120, 120, 2))
    plain = sliced(data)[1]
    for empty in ('""', '"nil"', "nil", ""):
        assert sliced(data, filament_retraction_length=empty, filament_z_hop=empty, filament_wipe=empty)[1] == plain, empty
    assert "E-1.20000" in sliced(data, filament_retraction_length="1.2", wipe="0")[1]


def test_slice_fan():
    small = stl(box(100, 100, 0, 112, 112, 2))
    p = Print(sliced(small, slow_down_layer_time="10", fan_cooling_layer_time="10", reduce_fan_stop_start_freq="0")[1])
    assert {l[7] for l in p.lines if l[0] > 0 and l[1] != "Internal Bridge"} == {204}
    # The fan comes back after a layer change that turns it off.
    p = Print(sliced(small, layer_change_gcode="M106 S0")[1])
    assert {l[7] for l in p.lines if l[0] > 0 and l[1] != "Internal Bridge"} <= {203, 204}


def test_slice_pulls_back_over_what_is_seen():
    # Two towers on a plate, with a top surface between them.
    data = stl(box(100, 100, 0, 150, 120, 4) + box(102, 102, 3.9, 114, 118, 8) + box(136, 102, 3.9, 148, 118, 8))
    Print(sliced(data)[1])
    lazy = sliced(data, reduce_infill_retraction="1")[1]
    Print(lazy, lazy=True)
    # Under the top surface the way between the towers is free, across it is not.
    def bare(text, z):
        """The ways with the filament not pulled back that are longer than a tower is wide."""
        out, at, back = [], None, True
        for line in text[text.index(f"; Z_HEIGHT: {z}"):].split("; CHANGE_LAYER")[0].splitlines():
            m = re.match(r"G1 X([0-9.]+) Y([0-9.]+)( E)?", line)
            to = (float(m[1]), float(m[2])) if m else at
            if m and not m[3] and not back and at and math.dist(at, to) > 20:
                out.append(line)
            at, back = to, True if " E-" in line else False if re.match("G1 E", line) else back
        return out
    assert bare(lazy, "3.400") and not bare(lazy, "4.000")


def expanded(template, **changes):
    """What the start G-code makes of a template, or None if it is refused."""
    r, text = sliced(stl(box(100, 100, 0, 120, 120, 1)), machine_start_gcode="M109 S225\\n@" + template.replace("\\", "\\\\").replace("\n", "\\n") + "@", skirt_distance="2", **changes)
    assert r.returncode in (0, 1) and (r.returncode == 0) == (text is not None) and "panic" not in r.stderr, (template, r)
    return text and text.split("@")[1]


def test_slice_expands_placeholders():
    for template, want in [
        ("[layer_num]/[total_layer_count] {layer_num+1}", "0/5 1"), ("{max_layer_z + 0.4}", "1.4"), ("{-0.02}", "-0.02"),
        ("{nozzle_temperature_initial_layer[initial_extruder]-50}", "175"), ("[nozzle_diameter]", "0.4"),
        ("{12.0/2.4053*60}", "299.339"), ("{100.0/3}", "33.3333"), ("{7/2} {7/2.0} {7%4}", "3 3.5 3"), ("{100000*60}", "6000000"), ("{1.0/3000}", "0.000333333"),
        ("{outer_wall_volumetric_speed/2.4*60}", "300"), ("{(1+2)*3-4/2}", "7"), ("{max(3, 5.5)}", "5.5"), ("{min(3, 5.5)}", "3"),
        ('{if curr_bed_type=="Textured PEI Plate"}A{else}B{endif}', "A"), ('{if curr_bed_type!="Textured PEI Plate"}A{else}B{endif}', "B"),
        ("{if layer_num > 3}A{elsif layer_num == 0}B{elsif 1}C{else}D{endif}", "B"),
        ("{if 0}{if 1}A{else}B{endif}{else}{if 0}C{else}D{endif}{endif}", "D"),
        ("{if 0}{no_such_thing}[nor_this]{endif}E", "E"), ("{if 1 || no_such_thing}A{endif}", "A"), ("{1 == 2 ? no_such_thing : 5}", "5"),
        ("{if !(1 > 2) && 2 <= 2}A{endif}", "A"), ("X{first_layer_print_min[0]} I{first_layer_print_size[1]}", "X98 I24"),
        ("{nozzle_temperature[5]}", "215"), ("{nozzle_temperature[wall_loops]}", "215"), ('{"a\\\\"}', "a\\"),
        ('{if filament_ids[0] == "123"}A{endif}', "A"), ('{filament_type[0]}{"}"}', "PLA}"),
    ]:
        got = expanded(template, filament_type="PLA", filament_ids='"123"')
        assert got == want, (template, got, want)
    for bad in ("{", "}", "[", "[layer_num", "{layer_num", "{}", "{1+}", "{(1}", "{1/0}", "{1.0/0}", "{1 2}", "{no_such_thing}", "[no_such_thing]", "{if 1}", "{endif}", "{else}",
                "{if 1}A{else}B{else}C{endif}", "{if}A{endif}", "{if 0}A{else if 0}B{endif}", "{if 1}A{endif 1}", '{"a}', '{"a" * 2}', "{nozzle_temperature[-1]}", "{sqrt(2)}", "{" + "(" * 5000 + "1" + ")" * 5000 + "}", "{" + "-" * 5000 + "1}",
                "{9223372036854775807 + 1}", "{99999999999999999999999999999999999}"):
        assert expanded(bad) is None, bad


def test_slice_other_fans():
    cube = stl(box(100, 100, 0, 120, 120, 2))
    fans = lambda **c: [l for l in sliced(cube, **c)[1].splitlines() if re.match("M106 P", l)]
    assert fans() == []
    assert fans(auxiliary_fan="1", additional_cooling_fan_speed="70", close_additional_fan_first_x_layers="1") == ["M106 P2 S0", "M106 P2 S178", "M106 P2 S0"]
    assert fans(support_air_filtration="1", activate_air_filtration="1", during_print_exhaust_fan_speed="70", complete_print_exhaust_fan_speed="80") == ["M106 P3 S178", "M106 P3 S204"]


def first_layer(p, feature):
    return [l for l in p.lines if l[0] == 0 and l[1] == feature]


def test_slice_skirt():
    cube = stl(box(100, 100, 0, 120, 120, 2))
    line = 0.5 - 0.2 * (1 - math.pi / 4)
    p = Print(sliced(cube, skirt_loops="2", skirt_distance="3", skirt_height="2", skirt_speed="70")[1])
    skirt = first_layer(p, "Skirt")
    assert abs(min(l[2][0] for l in skirt) - (97 - 1.5 * line)) < 0.003 and p.lines[0][1] == "Skirt"
    assert {l[0] for l in p.lines if l[1] == "Skirt"} == {0, 1} and {round(l[5]) for l in p.lines if l[1] == "Skirt" and l[0]} == {70}
    # Corners are round: nothing is further away than the lines are.
    away = lambda q: math.hypot(max(100 - q[0], q[0] - 120, 0), max(100 - q[1], q[1] - 120, 0))
    assert all(3 + line / 2 - 0.05 < away(l[2]) < 3 + 1.5 * line + 0.003 for l in skirt)
    # As many loops as the filament needs.
    long = first_layer(Print(sliced(cube, skirt_loops="1", skirt_distance="3", min_skirt_length="20")[1]), "Skirt")
    assert 20 < sum(l[4] for l in long) < 25
    assert sliced(stl(box(1, 100, 0, 20, 120, 2)), skirt_loops="1", skirt_distance="3")[1] is None
    assert sliced(stl(box(1, 100, 0, 20, 120, 2)))[1]


def test_slice_skirt_keeps_away():
    # A block that is wider from the third layer on: a high skirt goes round all of it.
    step = stl(box(100, 100, 0, 110, 110, 0.4) + box(90, 90, 0.4, 120, 120, 2))
    p = Print(sliced(step, skirt_loops="2", skirt_distance="2", skirt_height="5")[1])
    assert all(not (89 < x < 121 and 89 < y < 121) for l in p.lines if l[1] == "Skirt" for x, y in l[2:4])
    # The place that is left out is between two corners of the skirt or the brim.
    long = stl(box(10, 30, 0, 110, 50, 2))
    out = "40x20,60x20,60x29,40x29"
    for extra in (dict(skirt_loops="1", skirt_distance="5"), dict(brim_type="outer_only", brim_width="5"), dict(skirt_loops="1", skirt_distance="3", brim_type="outer_only", brim_width="5")):
        assert sliced(long, bed_exclude_area=out, **extra)[1] is None and sliced(long, **extra)[1], extra
    assert sliced(long, bed_exclude_area=out)[1]
    # What the printer measures stays on the plate.
    text = sliced(stl(box(0, 0, 0, 20, 20, 1)), skirt_distance="2", machine_start_gcode="M109 S225\\nG29 X{first_layer_print_min[0]} I{first_layer_print_size[0]}")[1]
    assert "G29 X0 I22\n" in text


def test_slice_brim():
    # A frame with a hole.
    frame = stl(box(100, 100, 0, 130, 130, 2) + box(108, 108, 0, 122, 122, 2, hole=True))
    line = 0.5 - 0.2 * (1 - math.pi / 4)
    for kind, outer, inner in (("outer_only", 1, 0), ("inner_only", 0, 1), ("outer_and_inner", 1, 1), ("no_brim", 0, 0)):
        p = Print(sliced(frame, brim_type=kind, brim_width="3", brim_object_gap="0.1")[1])
        xs = [l[2][0] for l in first_layer(p, "Brim")]
        assert any(x < 100 for x in xs) == bool(outer) and any(108 < x < 122 for x in xs) == bool(inner), kind
        if outer:
            assert abs(max(x for x in xs if x < 100) - (99.9 - line / 2)) < 0.003 and abs(min(xs) - (99.9 - 5.5 * line)) < 0.003
        assert not any(l[1] == "Brim" for l in p.lines if l[0])
    # The skirt goes round the brim.
    p = Print(sliced(frame, brim_type="outer_only", brim_width="3", skirt_loops="1", skirt_distance="2")[1])
    assert abs(min(l[2][0] for l in first_layer(p, "Skirt")) - (100 - 6 * line - 2 - line / 2)) < 0.003


def test_slice_brim_only_where_it_is_needed():
    def edge(tris):
        r, text = sliced(stl(tris), brim_type="auto_brim")
        assert r.returncode == 0, r.stderr
        return [l[2] for l in first_layer(Print(text), "Brim")], json.loads(r.stdout)["ignored"]
    at = lambda x, y, a, b, h: box(x, y, 0, x + a, y + b, h)
    for size in ((20, 20, 20), (10, 10, 50), (150, 150, 3), (3, 3, 1)):
        assert edge(at(50, 50, *size)) == ([], []), size
    for size, want in (((3, 3, 10), 3), ((5, 5, 20), 4), ((10, 10, 120), 7), ((2, 40, 80), 7)):
        got, ignored = edge(at(100, 100, *size))
        # An even number of lines, so up to two more.
        assert want - 0.6 < 100 - min(x for x, y in got) < want + 0.9 and not ignored, (size, min(got))
    # Only the thin one of two, but a neighbour in the way gets it too.
    assert max(x for x, y in edge(at(100, 100, 5, 5, 20) + at(150, 100, 20, 20, 20))[0]) < 111
    assert max(x for x, y in edge(at(100, 100, 5, 5, 20) + at(110, 100, 20, 20, 20))[0]) > 133
    # Four thin legs under one table stand well.
    legs = [t for x in (100, 140) for y in (100, 140) for t in at(x, y, 4, 4, 30)]
    assert edge(legs + box(100, 100, 30, 144, 144, 33))[0] == []
    # With a wide gap as well, and something thin in the corner of an L is not a part of it.
    text = sliced(stl(at(100, 100, 3, 3, 10) + at(112, 95, 20, 20, 20)), brim_type="auto_brim", brim_object_gap="7")[1]
    assert not any(112 < x < 132 and 95 < y < 115 for l in first_layer(Print(text), "Brim") for x, y in l[2:4])
    assert edge(at(100, 100, 50, 10, 10) + at(100, 100, 10, 50, 10) + at(130, 130, 4, 4, 60))[0]
    # A skirt round it may not fit either.
    for x, c in ((4.5, {}), (6, dict(skirt_loops="2", skirt_distance="3"))):
        r, text = sliced(stl(at(x, 100, 5, 5, 20)), brim_type="auto_brim", **c)
        assert r.returncode == 0 and json.loads(r.stdout)["ignored"] == ["brim_type"] and not first_layer(Print(text), "Brim"), r
    # At the side of the plate there is no room for it, and the report says so.
    assert edge(at(0, 100, 5, 5, 20)) == ([], ["brim_type"])


HANG = dict(enable_overhang_speed="1", overhang_1_4_speed="0", overhang_2_4_speed="50", overhang_3_4_speed="30", overhang_4_4_speed="10",
            overhang_fan_threshold="50%", slow_down_for_layer_cooling="0", filament_max_volumetric_speed="30")


def test_slice_slows_down_on_overhangs():
    # One side of a block leans out, the others are straight.
    def lean(shift):
        a, b = [(100, 100), (120, 100), (120, 120), (100, 120)], [(100, 100), (120 + shift * 20, 100), (120 + shift * 20, 120), (100, 120)]
        v = [(*p, 0) for p in a] + [(*p, 4) for p in b]
        return stl([tuple(v[i] for i in f) for f in FACES])
    for shift, want, fan in ((0.05, 200, 0), (0.14, 150, 0), (0.238, 45, 1), (0.376, 18, 1), (0.5, 50, 1)):
        p = Print(sliced(lean(shift), **HANG)[1])
        for layer in (5, 12):
            right = 120 + shift * (layer + 0.5) - 0.21
            for l in p.lines:
                if l[0] == layer and l[1] == "Outer wall" and math.dist(l[2], l[3]) > 1:
                    if min(l[2][0], l[3][0]) > right - 0.01:
                        assert abs(l[5] - want) < 1 and (l[7] == 255) == bool(fan), (shift, l)
                    elif max(l[2][0], l[3][0]) < 110:
                        assert l[5] == 200 and l[7] < 255, (shift, l)


def test_slice_hanging_wall_only_where_it_hangs():
    # The front of the upper block reaches over the lower one.
    data = stl(box(100, 100, 0, 130, 120, 2) + box(100, 98, 2, 110, 120, 4))
    p = Print(sliced(data, **HANG)[1])
    slow = [l for l in p.lines if l[0] == 10 and l[1].endswith("wall") and l[5] < 100]
    assert slow and all(max(l[2][1], l[3][1]) < 100.2 and l[5] < 51 and l[7] == 255 for l in slow) and sum(math.dist(l[2], l[3]) for l in slow if round(l[5]) == 50) > 20
    assert not [l for l in p.lines if l[0] == 12 and l[1].endswith("wall") and l[5] < 100]
    # A thin wall is drawn on its outline, but it does not hang. On the plate it is too thin for a line, so it has a foot.
    thin = stl(box(100, 99, 0, 120, 102, 0.4) + box(100, 100, 0.4, 120, 100.3, 2) + box(110, 90, 1, 118, 95, 2))
    p = Print(sliced(thin, **HANG)[1])
    assert all(l[5] == 200 for l in p.lines if l[0] == 5 and l[1] == "Outer wall" and l[2][1] > 99)


def turned(tris, angle):
    s, c = math.sin(math.radians(angle)), math.cos(math.radians(angle))
    return [tuple((128 + x * c - y * s, 128 + x * s + y * c, z) for x, y, z in t) for t in tris]


def test_bridge_takes_the_short_way():
    # Two walls 6 mm apart and 40 long, with a roof: the lines go from one to the other and lie on both.
    room = box(-20, -5, 0, 20, -3, 4) + box(-20, 3, 0, 20, 5, 4) + box(-20, -5, 4, 20, 5, 6)
    for angle in (0, 20, 45, 63, 117):
        for option, want in ((None, angle + 90), ("30", 30)):
            p = Print(sliced(stl(turned(room, angle)), bridge_angle=option)[1])
            lines = [l for l in p.lines if l[1] == "Bridge"]
            assert {l[0] for l in lines} == {20}
            long = [l for l in lines if math.dist(l[2], l[3]) > 6]
            off = [abs((math.degrees(math.atan2(l[3][1] - l[2][1], l[3][0] - l[2][0])) - want + 90) % 180 - 90) for l in long]
            assert len(long) > (0 if option else 40) and max(off) < 0.1, (angle, option, max(off))
    # A bridge does not go on behind a narrow top surface.
    parts = box(100, 100, 0, 120, 120, 4) + box(130, 100, 0, 140, 120, 4) + box(100, 100, 4, 140, 120, 4.2)
    p = Print(sliced(stl(parts + box(100, 100, 4.2, 119.2, 120, 6.2) + box(120, 100, 4.2, 140, 120, 6.2)))[1])
    assert min(x for l in p.lines if l[1] == "Bridge" for x, y in l[2:4]) > 119
    plastic = lambda **c: sum(l[4] for l in Print(sliced(stl(turned(room, 0)), **c)[1]).lines if l[1] == "Bridge")
    assert abs(plastic(bridge_flow="0.8") / plastic() - 0.8) < 0.001


def test_slice_tells_the_time():
    data = stl(box(100, 100, 0, 140, 140, 6))
    r, text = sliced(data)
    told = [tuple(map(int, m)) for m in re.findall(r"^M73 P(\d+) R(\d+)$", text, re.M)]
    assert told[0][0] == 0 and told[-1] == (100, 0) and told == sorted(told, key=lambda t: (t[0], -t[1])) and len(told) > 90
    seconds = json.loads(r.stdout)["seconds"]
    assert abs(told[0][1] * 60 - seconds) <= 31
    h, m, s = re.search(r"total estimated time: (?:(\d+)h )?(?:(\d+)m )?(\d+)s$", text, re.M).groups()
    assert int(h or 0) * 3600 + int(m or 0) * 60 + int(s) == seconds
    # Speeding up takes time, so it is more than the length over the speed.
    plain = sum(Print(text).times)
    assert plain < seconds < 2 * plain, (plain, seconds)
    assert "M73 P" not in sliced(data, disable_m73="1")[1]
    # A move of 100 mm at 100 mm/s with 1000 mm/s² takes 1.1 s from stop to stop, and waiting takes as long as it says.
    limits = {f"machine_max_jerk_{a}": "0" for a in "xyze"}
    more = "\\nM204 S1000\\nG90\\nG1 X0 Y0 F6000" + "\\nG1 X100\\nG1 X0" * 50 + "\\nG4 S7\\nM400 P3000\\nG3 X0 Y0 I50 J0 F600"
    base, longer = (json.loads(sliced(data, machine_start_gcode="G28" + m, **limits)[0].stdout)["seconds"] for m in ("", more))
    assert abs(longer - base - (110 + 10 + 0.1 * math.pi * 100)) < 2, longer - base
    # A slow Y does not matter to a move along X.
    for axis, want in (("Y", 0), ("X", 90)):
        start = "G28\\nG90\\nG1 X0 Y0 F6000" + f"\\nG1 {'X' if axis == 'Y' else 'Y'}100\\nG1 X0 Y0" * 5
        times = [json.loads(sliced(data, machine_start_gcode=start, machine_max_speed_y=v, **limits)[0].stdout)["seconds"] for v in ("500", "10")]
        plain = [json.loads(sliced(data, machine_start_gcode="G28", machine_max_speed_y=v, **limits)[0].stdout)["seconds"] for v in ("500", "10")]
        assert abs(times[1] - plain[1] - (times[0] - plain[0]) - want) < 3, (axis, times, plain)
    # Nothing is told where the printer may not read it.
    start = "M622 J1\\nG4 S200\\nG4 S200\\nM623\\nM620 S0A\\nG4 S200\\nG4 S200\\nM621 S0A"
    text = sliced(table(), machine_start_gcode=start, wipe_distance="5")[1]
    for a, b in (("M622 J1", "M623"), ("M620 S0A", "M621 S0A"), ("; WIPE_START", "; WIPE_END")):
        assert text.count(a) and not any("M73 P" in piece.split(b + "\n")[0] for piece in text.split(a + "\n")[1:]), a
    assert text.count("M73 P100") == 1


SUPPORT = dict(enable_support="1", support_type="normal(auto)", support_line_width="0.42", support_speed="150", support_interface_speed="80",
               slow_down_for_layer_cooling="0", filament_max_volumetric_speed="30")


def test_slice_support():
    def held(tris, **c):
        r, text = sliced(stl(tris), **{**SUPPORT, **c})
        assert r.returncode == 0, r.stderr
        p = Print(text)
        layers = {}
        for l in p.lines:
            if l[1].startswith("Support"):
                layers.setdefault(l[0], []).append(l)
        return layers, json.loads(r.stdout)["ignored"]
    tee = box(120, 120, 0, 130, 140, 6) + box(105, 120, 6, 145, 140, 8)
    layers, ignored = held(tee)
    # One layer of air under what is held, and before that two with lines close together.
    assert sorted(layers) == list(range(29)) and ignored == []
    assert [{l[1] for l in layers[k]} for k in (26, 27, 28)] == [{"Support"}, {"Support interface"}, {"Support interface"}]
    assert {round(l[5]) for l in layers[10]} == {150} and {round(l[5]) for l in layers[28]} == {80}
    # Beside the part there are 0.35 mm, and half a line.
    assert all(min(abs(l[2][0] - 120), abs(l[2][0] - 130)) > 0.53 and not 120 < l[2][0] < 130 for ls in layers.values() for l in ls if 120.5 < l[2][1] < 139.5)
    assert min(l[2][0] for l in layers[0]) < 103.5 and 104 < min(l[2][0] for l in layers[1]) < 105.5
    assert sorted(held(tee, support_top_z_distance="0.4")[0]) == list(range(28))
    # On the part there is a gap as well, and nothing at all if it may only stand on the plate.
    cee = box(120, 120, 0, 140, 140, 2) + box(120, 120, 2, 125, 140, 6) + box(120, 120, 6, 140, 140, 8)
    assert sorted(held(cee)[0]) == list(range(11, 29))
    assert held(cee, support_on_build_plate_only="1")[0] == {}
    assert sorted(held(tee, support_on_build_plate_only="1")[0]) == list(range(29))
    # Things that hold themselves, and types that are not done like that.
    assert held(box(120, 120, 0, 130, 140, 6))[0] == {} and held(tee, support_type="normal(manual)") == ({}, ["support_type"])
    # A side that leans out by 50 degrees stands, and one by 65 does not.
    def lean(angle):
        a, b, d = [(120, 120), (130, 120), (130, 130), (120, 130)], [], 6 * math.tan(math.radians(angle))
        v = [(x, y, 0) for x, y in a] + [(120, 120, 6), (130 + d, 120, 6), (130 + d, 130, 6), (120, 130, 6)]
        return [tuple(v[i] for i in f) for f in FACES]
    assert held(lean(50))[0] == {} and len(held(lean(65))[0]) > 25
    # On the plate it keeps a layer of air as well, where the part is wider just above.
    flare = box(120, 120, 0, 130, 130, 0.2) + box(116, 116, 0.2, 134, 134, 0.4) + box(100, 100, 0.4, 150, 150, 2)
    assert not any(116 < x < 134 and 116 < y < 134 for l in held(flare)[0].get(0, []) for x, y in l[2:4])
    # Where walls leave no room for it further down, it stands on them, a layer above.
    for gap in (0.025, 0.05):
        tight = box(120, 120, 0, 130, 121, 8) + box(130, 120, 6, 132, 121, 8) + box(120, 118, 0, 134, 120 - gap, 3) + box(120, 121 + gap, 0, 134, 123, 3)
        got = held(tight, line_width="0.42", initial_layer_line_width="0.5")[0]
        assert not got or min(got) in (0, 16), (gap, sorted(got))
    # A brim outside leaves alone what stands in a hole.
    ring = box(100, 100, 0, 140, 140, 8) + box(110, 110, 0, 130, 130, 6, hole=True)
    ring = [q for q in ring] + box(110, 110, 6, 130, 130, 8)
    assert 0 in held(ring, brim_type="outer_only", brim_width="10")[0]
    # The brim and the skirt go round it.
    for c in (dict(brim_type="outer_only", brim_width="3"), dict(skirt_loops="2", skirt_distance="2")):
        layers, _ = held(tee, **c)
        assert len(layers) == 29


def test_slice_tree_support():
    def held(tris, **c):
        r, text = sliced(stl(tris), **{**SUPPORT, "support_type": "tree(auto)", **c})
        assert r.returncode == 0 and json.loads(r.stdout)["ignored"] == [], r
        layers = {}
        for l in Print(text).lines:
            if l[1].startswith("Support"):
                layers.setdefault(l[0], []).append(l)
        return layers
    spots = lambda ls: {(round(p[0]), round(p[1])) for l in ls for p in l[2:4]}
    tee = box(120, 120, 0, 130, 140, 16) + box(105, 120, 16, 145, 140, 18)
    layers = held(tee)
    assert sorted(layers) == list(range(79))
    # The same roof with the same gap as over upright ones, on thin branches that become a few thick ones.
    roof = held(tee, support_type="normal(auto)")
    assert {l[1] for k in (77, 78) for l in layers[k]} == {"Support interface"} and len(layers[78]) == len(roof[78])
    assert len(spots(layers[1])) < len(spots(layers[70])) and sum(l[4] for k in range(1, 77) for l in layers[k]) < 0.85 * sum(l[4] for k in range(1, 77) for l in roof[k])
    assert all(not (119.5 < x < 130.5 and 119.5 < y < 140.5) for ls in layers.values() for l in ls for x, y in l[2:4])
    # Over a wide foot the branches lean out to the plate, if they are high enough, and a low one stands on it.
    foot = lambda z: box(120, 120, 0, 140, 140, 2) + box(120, 120, 2, 125, 140, z) + box(120, 120, z, 140, 140, z + 2)
    over = lambda ls: any(126 < x < 138 and 122 < y < 138 for x, y in spots(ls))
    high, low = held(foot(20)), held(foot(5))
    assert not over(high[11]) and 0 in high and over(low[11]) and not over(low.get(10, []))
    # On the plate only, what no branch can hold stays bare.
    closed = box(100, 100, 0, 140, 140, 2) + box(118, 118, 2, 122, 122, 5) + box(110, 110, 5, 130, 130, 7)
    assert held(closed, support_on_build_plate_only="1") == {} and min(held(closed)) == 11
    # A branch that does get to the plate is not cut where it passes over the part's foot, and no roof goes further than the branches.
    post = box(120, 120, 0, 140, 140, 1) + box(120, 120, 1, 124, 140, 16) + box(120, 120, 16, 140, 140, 18)
    assert len(held(post, support_on_build_plate_only="1")[78]) == len(held(post)[78])
    # One that cannot go on in a narrow hole does not take what it holds with it.
    ring = lambda a, b, *hole: box(100, 100, a, 112, 112, b) + box(*hole[:2], a, *hole[2:], b, hole=True)
    wide = (102, 102, 110, 110)
    for m in (0, 0.2):
        pit = box(100, 100, 0, 112, 112, 1) + ring(1, 6, 103.8 - m, 104.1 - m, 108.6 + m, 109.4 + m) + ring(6, 12, *wide) + box(100, 100, 12, 112, 112, 13.2)
        layers = held(pit)
        assert len(layers.get(58, [])) > 5 and 31 in layers, sorted(layers)
    # At the edge of the plate there is room for branches as well.
    beam = box(0.6, 20, 0, 3.6, 23, 12) + box(0.6, 50, 0, 3.6, 53, 12) + box(0.6, 20, 12, 3.6, 53, 13.6)
    layers = held(beam)
    assert {round(y / 5) for l in layers[56] for _, y in l[2:4]} >= set(range(5, 10)) and 0 in layers
    # The roof ends where the part does. Under a thin fin it may be wider.
    for kind in ("tree(auto)", "normal(auto)"):
        ends = [p for l in held(tee, support_type=kind)[78] for p in l[2:4]]
        assert abs(min(x for x, _ in ends) - 105.21) < 0.03 and abs(max(y for _, y in ends) - 139.79) < 0.03, kind
        fin = held(box(120, 120, 0, 130, 140, 16) + box(105, 120, 16, 120, 120.5, 18) + box(120, 120, 16, 130, 140, 18), support_type=kind)
        assert min(p[0] for l in fin[78] for p in l[2:4]) < 106, kind
    # Lower than a branch is, or narrower.
    assert held(box(120, 120, 0, 130, 130, 0.6) + box(110, 120, 0.6, 130, 130, 2)) != {}


def test_slice_roof_comes_off_with_the_tree():
    tee = box(120, 120, 0, 130, 140, 16) + box(105, 120, 16, 145, 140, 18)
    def layers(**c):
        r, text = sliced(stl(tee), **{**SUPPORT, "support_type": "tree(auto)", **c})
        assert r.returncode == 0 and json.loads(r.stdout)["ignored"] == [], r
        out = {}
        for l in Print(text).lines:
            if l[1].startswith("Support"):
                out.setdefault(l[0], []).append(l)
        return out
    long = lambda ls: sum(math.dist(l[2], l[3]) for l in ls)
    # The branches get wider under the roof.
    assert long(layers()[76]) > 1.8 * long(layers(tree_support_top_rate="1")[76])
    # The two layers of the roof cross, if nobody asked for lines in one direction.
    def way(ls):
        up = sum(math.dist(l[2], l[3]) for l in ls if (l[3][0] - l[2][0]) * (l[3][1] - l[2][1]) > 1)
        return up > 0.5 * long(ls)
    crossed, plain = layers(), layers(support_interface_pattern="rectilinear")
    assert way(crossed[77]) != way(crossed[78]) and way(plain[77]) == way(plain[78]) == way(crossed[78])
    # Lower down no branch goes along the side of the post.
    beside = [max(120 - x, x - 130) for k in range(10, 60) for l in crossed[k] for x, y in l[2:4] if 119 < y < 141]
    assert min(beside) > 1.3, min(beside)


def test_slice_inner_wall_starts_away_from_the_seam():
    # The nozzle comes from another tower, and the corner with the seam is the nearest one for one of them.
    for at in ((130, 100), (70, 100), (100, 130), (100, 70), (130, 130), (70, 70)):
        r, text = sliced(stl(box(100, 100, 0, 110, 110, 3) + box(*at, 0, at[0] + 10, at[1] + 10, 3)), seam_position="aligned")
        assert r.returncode == 0, r
        first = {}
        last = None
        for l in Print(text).lines:
            if l[1] in ("Inner wall", "Outer wall") and (last is None or math.dist(last[3], l[2]) > 0.1 or last[1] != l[1]):
                # From close by it comes without a drop.
                if l[1] == "Outer wall" or last is None or math.dist(last[3], l[2]) > 1.1:
                    first.setdefault((l[0], l[1]), []).append(l[2])
            last = l
        for k in range(2, 15):
            assert first[k, "Inner wall"] and all(math.dist(a, b) > 1.9 for a in first[k, "Inner wall"] for b in first[k - 1, "Outer wall"]), (at, k)


def test_slice_pulls_back_before_it_wipes():
    cube = stl(box(100, 100, 0, 120, 120, 2))
    both = lambda **c: re.findall(r"(?:G1 E-([\d.]+)(?: F\d+)?\n(?:M73.*\n)?)?; WIPE_START\n((?:G1 X.*\n)+); WIPE_END", sliced(cube, **{"outer_wall_speed": "200", "inner_wall_speed": "200", "wipe_speed": "80%", **c})[1])
    for before, way in both():
        # What is left goes with the wipe, and no faster than the motor may pull.
        e = [float(v) for v in re.findall(r"E-([\d.]+)", way)]
        assert abs(float(before or 0) + sum(e) - 0.8) < 1e-4, (before, way)
    assert any(float(b or 0) > 0.3 for b, _ in both())
    assert all(float(b) > 0.79 for b, _ in both(retract_before_wipe="100%"))


def test_slice_branch_is_one_path():
    # A slab high on a post: what is inside a branch and the line round it are drawn without a break.
    r, text = sliced(stl(box(120, 120, 0, 126, 126, 24) + box(110, 110, 24, 136, 136, 26)), **{**SUPPORT, "support_type": "tree(auto)"})
    assert r.returncode == 0, r
    paths = {}
    for l in Print(text).lines:
        if l[1] == "Support" and l[0] > 0:
            here = paths.setdefault(l[0], [])
            if here and here[-1][-1] == l[2]:
                here[-1].append(l[3])
            else:
                here.append([l[2], l[3]])
    # Paths that lie on each other belong to the same branch.
    beside = lambda p, q: min(math.dist(a, b) for a in p for b in q) < 0.8
    breaks = sum(any(beside(p, q) for q in here[:i]) for here in paths.values() for i, p in enumerate(here))
    assert sum(map(len, paths.values())) > 200 and breaks < 0.3 * sum(map(len, paths.values())), (breaks, sum(map(len, paths.values())))


def test_slice_refuses_what_it_cannot_do():
    cube = stl(box(100, 100, 0, 120, 120, 2))
    for name, value in [("spiral_mode", "1"), ("raft_layers", "2"), ("z_offset", "0.1"), ("gcode_flavor", "reprapfirmware"),
                        ("nozzle_diameter", "0.4,0.4"), ("nozzle_temperature", "20"), ("nozzle_temperature", None), ("nozzle_temperature", "nan"),
                        ("outer_wall_speed", "0"), ("layer_height", "0.5"), ("printable_area", None), ("printable_height", "1"),
                        ("curr_bed_type", "Glass"), ("bed_exclude_area", "0x0,110x0,110x110,0x110"), ("textured_plate_temp", "500"),
                        ("machine_start_gcode", "M104 S{no_such_setting}"), ("layer_change_gcode", "{if layer_num > 3}M1"),
                        ("machine_end_gcode", "G1 X[first_layer_center]")]:
        r, text = sliced(cube, **{name: value})
        assert r.returncode == 1 and r.stderr.strip() and text is None, (name, value, r)
    for data in (stl(box(-5, 0, 0, 15, 20, 2)), stl(box(250, 0, 0, 260, 20, 2)), stl(box(100, 100, 0, 120, 120, 2)[:-1]), stl(box(100, 100, 0, 120, 120, 0.05))):
        r, text = sliced(data)
        assert r.returncode == 1 and r.stderr.strip() and text is None, r
    r, _ = sliced(cube, fuzzy_skin="all", brim_type="brim_ears")
    assert json.loads(r.stdout)["ignored"] == ["fuzzy_skin", "brim_type"]


def test_slice_names_what_it_leaves_out():
    cube = stl(box(100, 100, 0, 120, 120, 2))
    def left(**c):
        r, _ = sliced(cube, **c)
        assert r.returncode == 0, r
        return json.loads(r.stdout)["ignored"]
    # These ask for what the engine does anyway, also if written in another way.
    assert left(sparse_infill_pattern="grid", infill_direction="45.0", infill_wall_overlap="15%", print_sequence="by layer", bridge_density="100%", post_process="") == []
    for name, value in [("sparse_infill_pattern", "honeycomb"), ("infill_direction", "30"), ("infill_wall_overlap", "15"), ("top_surface_pattern", "concentric"),
                        ("print_sequence", "by object"), ("reduce_crossing_wall", "1"),  ("filament_shrink", "99%"), ("post_process", "x.py")]:
        assert left(**{name: value}) == [name], name
    # Supports only matter if there are any.
    assert left(support_base_pattern="honeycomb") == []


def test_slice_is_silent_about_nothing():
    """A setting that is changed and does nothing is named, but not with the values of the usual profiles."""
    cube = stl(box(100, 100, 0, 120, 120, 2))
    def left(**c):
        return json.loads(sliced(cube, **c)[0].stdout)["ignored"]
    usual = dict(infill_anchor="400%", infill_anchor_max="20", top_bottom_infill_wall_overlap="25%", precise_outer_wall="1", resolution="0.012", machine_min_travel_rate="0,0",
                 slice_closing_radius="0.049", gap_fill_target="nowhere", ensure_vertical_shell_thickness="ensure_all", skirt_start_angle="-135", bridge_line_width="100%")
    assert left(**usual) == []
    for name, value in [("wipe_inward", "1"), ("infill_anchor", "2"), ("precise_outer_wall", "0"), ("gap_fill_target", "everywhere"), ("slicing_mode", "even_odd"), ("extra_brim_width", "2")]:
        assert left(**{name: value}) == [name], name
    assert left(set_other_flow_ratios="1", overhang_flow_ratio="0.9") == ["overhang_flow_ratio"] and left(overhang_flow_ratio="0.9") == []
    assert left(support_ironing="1") == [] and left(**SUPPORT, support_ironing="1") == ["support_ironing"]


def test_slice_jerk():
    cube = stl(box(100, 100, 0, 120, 120, 2))
    limits = {f"machine_max_jerk_{a}": "20" for a in "xy"}
    own = dict(outer_wall_jerk="7", inner_wall_jerk="0", infill_jerk="12", top_surface_jerk="6", initial_layer_jerk="5", travel_jerk="30", initial_layer_travel_jerk="50%")
    assert "M205" not in sliced(cube, **own)[1]
    r, text = sliced(cube, default_jerk="9", **own, **limits)
    Print(text)
    seen, now, feature, layer = {}, None, None, -1
    for line in text.splitlines():
        layer += line == "; CHANGE_LAYER"
        if line.startswith("; FEATURE:"):
            feature = line[11:]
        if m := re.fullmatch(r"M205 X(\S+) Y(\S+)", line):
            assert m[1] == m[2]
            now = float(m[1])
        elif re.match(r"G1 X\S+ Y\S+ E[\d.]", line):
            seen.setdefault((layer > 0, feature), set()).add(now)
    # 30 is more than the printer allows, and nothing for inner walls means the usual one.
    want = {"Outer wall": {7}, "Inner wall": {9}, "Top surface": {6}}
    assert all(v == want.get(n, {12}) for (later, n), v in seen.items() if later), seen
    assert {tuple(v) for (later, _), v in seen.items() if not later} == {(5,)} and "M205 X20 Y20" in text and "M205 X15 Y15" in text, seen
    # A higher jerk makes the print shorter.
    slow, fast = (json.loads(sliced(cube, default_jerk=j, **limits)[0].stdout)["seconds"] for j in ("2", "20"))
    assert slow > fast, (slow, fast)
    text = sliced(cube, default_jerk="9", gcode_flavor="klipper", accel_to_decel_enable="1", accel_to_decel_factor="25%", **limits)[1]
    assert "SET_VELOCITY_LIMIT SQUARE_CORNER_VELOCITY=9" in text and "M204 S6000\nSET_VELOCITY_LIMIT ACCEL_TO_DECEL=1500 MINIMUM_CRUISE_RATIO=0.75\n" in text


def test_slice_goes_up_on_the_way():
    data = stl(box(60, 60, 0, 80, 80, 3) + box(140, 60, 0, 160, 80, 3))
    ways = lambda text: re.findall(r"G1 X\S+ Y\S+ Z\S+", text)
    turns = lambda text: re.findall(r"G17\nG2 Z(\S+) I(\S+) J(\S+) P1", text)
    plain = sliced(data)[1]
    assert not ways(plain) and not turns(plain)
    slope = sliced(data, z_hop_types="Slope Lift", travel_slope="3")
    p = Print(slope[1])
    assert ways(slope[1]) and not turns(slope[1])
    # It is no faster: where the slope ends the Z axis stops, which its small jerk makes nearly a stop for all of them.
    usual, sloped = (json.loads(r.stdout)["seconds"] for r in (sliced(data)[0], slope[0]))
    assert abs(sloped / usual - 1) < 0.02, (sloped, usual)
    # 0.4 mm up at 3 degrees are 7.6 mm along the way.
    at, long = None, []
    for line in slope[1].splitlines():
        w = {k: float(v) for k, v in re.findall(r"([XYZ])(-?[\d.]+)", line.split(";")[0])} if line.startswith("G1 ") else {}
        if len(w) == 3:
            long.append(math.dist(at, (w["X"], w["Y"])))
        if "X" in w:
            at = w["X"], w["Y"]
    assert max(long) < 11.6 and any(abs(d - 7.63) < 0.02 for d in long), sorted(set(long))[-5:]
    assert len(p.lines) == len(Print(plain).lines)
    spiral = sliced(data, z_hop_types="Spiral Lift")[1]
    Print(spiral)
    assert turns(spiral) and not ways(spiral)
    # By itself it takes a circle only where a wall hangs over.
    assert not turns(sliced(data, z_hop_types="Auto Lift")[1])
    over = stl(box(60, 60, 0, 80, 80, 2) + box(59.7, 59.7, 2, 80.3, 80.3, 4) + box(140, 60, 0, 160, 80, 4))
    both = sliced(over, z_hop_types="Auto Lift")[1]
    Print(both)
    assert turns(both) and ways(both)
    # At the edge of the plate there is no room for a circle.
    Print(sliced(stl(box(1, 1, 0, 21, 21, 2) + box(234, 1, 0, 255, 21, 2)), z_hop_types="Spiral Lift")[1])


def test_slice_hops_only_between_two_heights():
    data = stl(box(60, 60, 0, 80, 80, 4) + box(140, 60, 0, 160, 80, 4))
    text = sliced(data, retract_lift_above="1", retract_lift_below="3")[1]
    top, high = 0, {}
    for line in text.split("; CHANGE_LAYER")[1:]:
        top = float(re.search(r"Z_HEIGHT: (\S+)", line)[1])
        high[top] = max(float(z) for z in re.findall(r"G1 Z([\d.]+)", line.split("; FEATURE: Custom")[0]))
    assert all(abs(z - t - (0.4 if 0.99 < t < 3.21 else 0)) < 1e-6 for t, z in high.items() if t > 0.3), high


def test_slice_keeps_the_filament_between_layers():
    # A tall post: every layer starts where the last one ended.
    post = stl(box(100, 100, 0, 104, 104, 6))
    count = lambda **c: sliced(post, sparse_infill_density="0", top_shell_layers="0", bottom_shell_layers="0", retraction_minimum_travel="8", layer_change_gcode="", **c)[1].count("WIPE_START")
    assert count(retract_when_changing_layer="0") < 3 < 25 < count(retract_when_changing_layer="1") == count()
    text = sliced(post, retract_after_wipe="25%", retract_before_wipe="50%")[1]
    ends = re.findall(r"G1 E-([\d.]+)(?: F\d+)?\n(?:M73.*\n)?; WIPE_START\n(?:G1 X.*\n)+; WIPE_END\n(?:M73.*\n)?G1 E-([\d.]+)", text)
    assert ends and all(float(a) >= 0.4 and abs(float(b) - (0.8 - float(a)) / 4) < 1e-4 for a, b in ends), ends[:3]
    Print(text)


def test_slice_small_loops_go_slower():
    hole = prism([(110 + 2 * math.cos(math.tau * i / 40), 110 - 2 * math.sin(math.tau * i / 40)) for i in range(40)], 3)
    data = stl(box(100, 100, 0, 120, 120, 3) + hole)
    def speeds(**c):
        p = Print(sliced(data, slow_down_for_layer_cooling="0", enable_arc_fitting="0", **c)[1])
        near = lambda l: math.dist(l[2], (110, 110)) < 4
        walls = [l for l in p.lines if l[0] == 5 and l[1].endswith("wall")]
        return {round(l[5]) for l in walls if near(l)}, {round(l[5]) for l in walls if not near(l)}
    plain = speeds()
    assert speeds(small_perimeter_threshold="0", small_perimeter_speed="10") == plain
    small, large = speeds(small_perimeter_threshold="3", small_perimeter_speed="30%")
    assert small == {60} and large == plain[1], (small, large)
    assert speeds(small_perimeter_threshold="3", small_perimeter_speed="0")[0] == {100}


def test_slice_flow_of_each_feature():
    data = stl(box(100, 100, 0, 120, 120, 3))
    def feeds(**c):
        out = {}
        for k, feature, a, b, e, *_ in Print(sliced(data, skirt_loops="1", skirt_distance="3", brim_type="outer_only", brim_width="2", **c)[1]).lines:
            x = out.setdefault((k > 0, feature), [0, 0])
            x[0] += e
            x[1] += math.dist(a, b)
        return {n: e / d for n, (e, d) in out.items()}
    plain = feeds()
    names = {"Outer wall": "outer_wall", "Inner wall": "inner_wall", "Sparse infill": "sparse_infill", "Internal solid infill": "internal_solid_infill"}
    own = {f"{n}_flow_ratio": f"0.{90 - 5 * i}" for i, n in enumerate(names.values())}
    # Nothing without the setting that turns them on.
    assert feeds(**own) == plain
    some = feeds(set_other_flow_ratios="1", first_layer_flow_ratio="1.1", brim_flow_ratio="0.8", **own)
    for (later, feature), e in some.items():
        want = float(own.get(f"{names.get(feature)}_flow_ratio", 1)) * (1 if later or feature in ("Skirt", "Brim") else 1.1) * (0.8 if feature == "Brim" else 1)
        assert abs(e / plain[later, feature] - want) < 0.003, (later, feature, e / plain[later, feature], want)


def test_slice_walls_go_the_other_way():
    data = stl(box(100, 100, 0, 120, 120, 1) + box(105, 105, 0, 115, 115, 1, hole=True))
    def turns(**c):
        out = {}
        for k, feature, a, b, *_ in Print(sliced(data, **c)[1]).lines:
            if feature == "Outer wall" and k == 2:
                hole = 104 < a[0] < 116 and 104 < a[1] < 116
                out[hole] = out.get(hole, 0) + (a[0] - 110) * (b[1] - 110) - (b[0] - 110) * (a[1] - 110)
        return out
    usual, other = turns(), turns(wall_direction="cw")
    assert usual[False] > 0 > usual[True] and other[True] > 0 > other[False]


def test_slice_fans_start_slowly_and_turn():
    cube = stl(box(100, 100, 0, 120, 120, 3))
    side = dict(auxiliary_fan="1", additional_cooling_fan_speed="70", close_additional_fan_first_x_layers="1")
    fan = lambda **c: [int(v) for v in re.findall(r"M106 P2 S(\d+)", sliced(cube, **side, **c)[1])]
    assert fan() == fan(additional_fan_full_speed_layer="2") == [0, 178, 0] and fan(additional_fan_full_speed_layer="5") == [0, 44, 89, 133, 178, 0]
    speeds = lambda **c: {int(v) for v in re.findall(r"M106 S(\d+)", sliced(cube, fan_min_speed="10", fan_max_speed="10", **c)[1])}
    assert speeds() == {0, 26, 255} and speeds(part_cooling_fan_min_pwm="30") == {0, 77, 255}


def test_slice_small_infill_and_short_gaps():
    data = stl(box(100, 100, 0, 106, 106, 4))
    sparse = lambda **c: any(l[1] == "Sparse infill" for l in Print(sliced(data, **c)[1]).lines)
    assert sparse() and not sparse(minimum_sparse_infill_area="40")
    thin = stl(box(100, 100, 0, 120, 101.5, 2))
    gaps = lambda **c: sum(l[1] == "Gap infill" for l in Print(sliced(thin, **c)[1]).lines)
    assert gaps(filter_out_gap_fill="1") == gaps() > 0 == gaps(filter_out_gap_fill="99999")


def test_slice_finishes_one_part_after_the_other():
    """The nozzle comes to each part once on a layer, and to each hole with all its walls."""
    data = stl([t for x in (60, 100, 140) for y in (60, 100) for t in box(x, y, 0, x + 20, y + 20, 2)])
    p = Print(sliced(data, reduce_infill_retraction="1")[1], lazy=True)
    for k in range(10):
        parts = [(l[2][0] // 40, l[2][1] // 40) for l in p.lines if l[0] == k]
        assert len(set(parts)) == 6 and sum(a != b for a, b in zip(parts, parts[1:])) == 5, k
    holes = [t for x in range(4) for y in range(3) for t in prism([(105 + 10 * x + 2 * math.cos(math.tau * i / 24), 105 + 10 * y - 2 * math.sin(math.tau * i / 24)) for i in range(24)], 2)]
    text = sliced(stl(box(100, 100, 0, 140, 130, 2) + holes), reduce_infill_retraction="1")[1]
    p = Print(text, lazy=True)
    for k in range(1, 9):
        walls = [l for l in p.lines if l[0] == k and l[1].endswith("wall")]
        for x in range(4):
            for y in range(3):
                at = [i for i, l in enumerate(walls) if math.dist(l[2], (105 + 10 * x, 105 + 10 * y)) < 3.5]
                assert at[-1] - at[0] == len(at) - 1 and [walls[i][1] for i in at] == sorted(walls[i][1] for i in at), (k, x, y)
    # Once for each of the 13 rings of walls, and a few times for what is between them.
    assert text.count("WIPE_START") < 10 * 24, text.count("WIPE_START")


def test_slice_goes_from_the_inner_wall_to_the_seam_beside_it():
    for data in (stl(box(100, 100, 0, 140, 130, 3)), stl(prism([(120 + 20 * math.cos(math.tau * i / 90), 120 + 20 * math.sin(math.tau * i / 90)) for i in range(90)], 3))):
        p = Print(sliced(data)[1])
        for a, b in zip(p.lines, p.lines[1:]):
            if a[0] == b[0] > 0 and (a[1], b[1]) == ("Inner wall", "Outer wall"):
                assert math.dist(a[3], b[2]) < 3, (a, b)


def test_table_of_settings():
    """After a change of what the engine reads, tools/settings.py writes docs/SETTINGS.md again."""
    tool = Path(__file__).with_name("settings.py")
    assert subprocess.run([sys.executable, "-I", str(tool), "--check"]).returncode == 0, "run tools/settings.py"


def test_slice_grid():
    ell = box(100, 100, 0, 130, 115, 4) + box(100, 100, 0, 115, 130, 4)
    disc = prism([(128 + 12 * math.cos(i / 32 * math.pi), 128 + 12 * math.sin(i / 32 * math.pi)) for i in range(64)], 4.0)
    for tris, area in ((ell, 28.4 * 13.4 + 13.4 * 15), (disc, math.pi * 11.2 ** 2)):
        for density in (15, 40):
            r, text = sliced(stl(tris), sparse_infill_pattern="grid", sparse_infill_density=f"{density}%")
            assert r.returncode == 0, r
            lines = [l[2:4] for l in Print(text, lazy=True).lines if l[0] == 10 and l[1] == "Sparse infill"]
            up = sum(math.dist(a, b) for a, b in lines if abs((b[0] - a[0]) - (b[1] - a[1])) < 0.01)
            down = sum(math.dist(a, b) for a, b in lines if abs((b[0] - a[0]) + (b[1] - a[1])) < 0.01)
            # As much each way, together as dense as it should be, and little more to join them.
            total, want = sum(math.dist(a, b) for a, b in lines), area * density / 100 / 0.407
            assert 0.8 < up / down < 1.25 and 0.85 < (up + down) / want < 1.15 and total < 1.4 * want, (density, up, down, total, want)
            # Nothing is drawn twice.
            along = [sorted(l) for l in lines if not any(abs(abs(b[0] - a[0]) - abs(b[1] - a[1])) < 0.01 for a, b in [l])]
            for i, (a, b) in enumerate(along):
                for c, d in along[:i]:
                    for k in (0, 1):
                        if max(abs(p[k] - a[k]) for p in (b, c, d)) < 0.01:
                            assert min(b[1 - k], d[1 - k]) - max(a[1 - k], c[1 - k]) < 0.01


def test_slice_gyroid():
    ell = box(100, 100, 0, 130, 115, 8) + box(100, 100, 0, 115, 130, 8)
    for density in (10, 40):
        r, text = sliced(stl(ell), sparse_infill_pattern="gyroid", sparse_infill_density=f"{density}%", enable_arc_fitting="0")
        assert r.returncode == 0 and json.loads(r.stdout)["ignored"] == [], r
        z, feature, at, on, lines, starts = 0, "", (0, 0), False, {}, 0
        for line in text.splitlines():
            if line.startswith("; Z_HEIGHT: "):
                z = float(line[12:])
            elif line.startswith("; FEATURE: "):
                feature, on = line[11:], False
            elif m := re.match(r"G1 X(\S+) Y(\S+)( E(\S+))?", line):
                to, draws = (float(m[1]), float(m[2])), m[3] is not None and float(m[4]) > 0
                if draws and feature == "Sparse infill":
                    lines.setdefault(z, []).append((at, to))
                    starts += not on
                at, on = to, draws
        # On the surface, but for what goes along the walls and where two curves would touch.
        turn = math.tau / (2.4584 * 0.407 * 100 / density)
        total = far = 0
        for z, group in lines.items():
            for a, b in group:
                x, y, w = ((a[0] + b[0]) / 2 - 100) * turn, ((a[1] + b[1]) / 2 - 100) * turn, z * turn
                f = math.sin(x) * math.cos(y) + math.sin(y) * math.cos(w) + math.sin(w) * math.cos(x)
                slope = math.hypot(math.cos(x) * math.cos(y) - math.sin(w) * math.sin(x), math.cos(y) * math.cos(w) - math.sin(x) * math.sin(y))
                total += math.dist(a, b)
                far += math.dist(a, b) if abs(f) > 0.05 * max(slope, 0.5) else 0
        want = (28.4 * 13.4 + 13.4 * 15) * density / 100 / 0.407 * len(lines)
        assert 0.9 < total / want < 1.35 and far < 0.3 * total, (density, total / want, far / total)
        # Most of a layer is one path.
        assert starts < 4 * len(lines), (starts, len(lines))


def test_slice_inner_bridge():
    data, step = stl(box(100, 100, 0, 130, 130, 4)), 0.42 - 0.2 * (1 - math.pi / 4)
    for pattern in ("line", "gyroid", "grid"):
        for thick, flow, cross, apart in (("1", "1", math.pi * 0.2 ** 2, 0.45), ("0", "1.2", step * 0.2 * 1.2, step)):
            r, text = sliced(data, sparse_infill_pattern=pattern, thick_internal_bridges=thick, internal_bridge_flow=flow, internal_bridge_speed="150%")
            assert r.returncode == 0, r
            p = Print(text)
            lines = [l for l in p.lines if l[1] == "Internal Bridge"]
            # Only the first solid layer above the sparse ones, with the fan and the speed of its own.
            assert {l[0] for l in lines} == {16} and {l[7] for l in lines} == {255}
            long = [l for l in lines if math.dist(l[2], l[3]) > 3]
            assert {round(l[5], 1) for l in long} == {75.0}, {l[5] for l in long}
            assert all(abs(l[4] * math.pi * 0.875 ** 2 / math.dist(l[2], l[3]) / (cross * 0.98) - 1) < 0.01 for l in long)
            # As many as fill the place, all in one direction.
            total = sum(math.dist(l[2], l[3]) for l in lines)
            assert 0.93 < total * apart / 28.4 ** 2 < 1.07, (pattern, thick, total * apart / 28.4 ** 2)
            turns = {round(math.degrees(math.atan2(l[3][1] - l[2][1], l[3][0] - l[2][0]))) % 180 for l in long}
            assert len(turns) == 1, turns
    # Nothing is sparse here, or nothing solid above it.
    assert "Internal Bridge" not in sliced(data, sparse_infill_density="100%")[1] and "Internal Bridge" not in sliced(data, top_shell_layers="0")[1]


def test_slice_seams():
    def seams(tris, where):
        r, text = sliced(stl(tris), seam_position=where, skirt_loops="0")
        assert r.returncode == 0, r
        out, k, feature, on, at = [], -1, "", False, (0, 0)
        for line in text.splitlines():
            if line.startswith("; CHANGE_LAYER"):
                k += 1
            elif line.startswith("; FEATURE: "):
                feature, on = line[11:], False
            elif m := re.match(r"G1 X(\S+) Y(\S+)( E(\S+))?", line):
                draws = m[3] is not None and float(m[4]) > 0
                if draws and not on and feature == "Outer wall" and k > 0:
                    out.append(at)
                on, at = draws, (float(m[1]), float(m[2]))
        return out
    ell = box(100, 100, 0, 130, 115, 4) + box(100, 100, 0, 115, 130, 4)
    near = lambda ps, q: ps and all(math.dist(p, q) < 0.6 for p in ps)
    # In the inner corner, or at the back.
    assert near(seams(ell, "aligned"), (115, 115)) and near(seams(ell, "back"), (115, 130))
    assert len({(round(x), round(y)) for x, y in seams(ell, "random")}) > 10
    # A leaning part: the seam goes with it, and does not jump.
    disc = lambda dx: [(128 + dx + 10 * math.cos(i / 32 * math.pi), 128 + 10 * math.sin(i / 32 * math.pi)) for i in range(64)]
    lean = [t for low, high in [(disc(0), disc(4))] for i in range(64) for j in [(i + 1) % 64]
            for t in (((*low[i], 0), (*low[j], 0), (*high[j], 10)), ((*low[i], 0), (*high[j], 10), (*high[i], 10)))]
    line = seams(lean, "aligned")
    assert len(line) > 45 and all(math.dist(a, b) < 1.1 for a, b in zip(line, line[1:]))


def test_slice_flow_of_top_and_bottom():
    def plastic(**c):
        r, text = sliced(stl(box(100, 100, 0, 120, 120, 2)), **c)
        assert r.returncode == 0, r
        out = {}
        for l in Print(text, lazy=True).lines:
            out[l[1]] = out.get(l[1], 0) + l[4]
        return out
    usual, less = plastic(), plastic(top_solid_infill_flow_ratio="0.9", bottom_solid_infill_flow_ratio="1.1")
    assert abs(less["Top surface"] / usual["Top surface"] - 0.9) < 0.01 and abs(less["Bottom surface"] / usual["Bottom surface"] - 1.1) < 0.01
    assert abs(less["Outer wall"] - usual["Outer wall"]) < 0.01


def test_corner_at_the_very_edge():
    # Rounding puts a line a micrometre outside of the model.
    for points in ([(1.09, 2.38), (0.31, 2.3), (0.44, 1.87)], [(2.45, 0.54), (1.65, 0.31), (2.11, 1.28)], [(2.59, 0.67), (1.31, 1.18), (1.26, 1.55)],
                   [(0.86, 1.06), (1.58, 1.33), (1.81, 2.97)], [(1.83, 0.97), (2.91, 1.4), (1.77, 0.66)]):
        r, got = run(stl(prism(points, 0.6)), "--infill", "100")
        assert r.returncode == 0 and got, (points, r.stderr)
        xs = [p[0] for l in got for ps in l.walls.values() for q in ps for p in q]
        assert min(p[0] for p in points) - 0.01 < min(xs) and max(xs) < max(p[0] for p in points) + 0.01


def test_threads_do_not_change_anything():
    if not hasattr(os, "sched_setaffinity"):
        return
    # Over two batches of layers, with a different shape on each.
    ring = lambda r: [(128 + r * math.cos(i / 20 * math.pi), 128 + r * math.sin(i / 20 * math.pi)) for i in range(40)]
    cone = [t for low, high in [(ring(6), ring(24))] for i in range(40) for j in [(i + 1) % 40]
            for t in (((*low[i], 0), (*low[j], 0), (*high[j], 60)), ((*low[i], 0), (*high[j], 60), (*high[i], 60)))]
    cores = os.sched_getaffinity(0)
    got = []
    for some in (cores, {min(cores)}):
        os.sched_setaffinity(0, some)
        try:
            r, text = sliced(stl(cone), **SUPPORT)
            shown, layers = run(stl(cone), "--walls", "2", "--infill", "20")
        finally:
            os.sched_setaffinity(0, cores)
        assert r.returncode == 0 and shown.returncode == 0, r
        got.append((text, r.stdout, shown.stdout, [l.walls for l in layers]))
    assert got[0] == got[1]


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


def test_thin_details_that_touch():
    # Each is rounded on its own, and the corner of one ended up a micrometre inside the other.
    for shapes in ([[(0, 1.5), (0.5, 1), (0.5, 1.86)], [(1, 1.23), (1, 1.5), (0, 0.5)]], [[(0, 2), (1, 1), (0.5, 2.1)], [(0.5, 1.5), (0, 1.5), (0, 1)]]):
        r, now = run(stl([t for p in shapes for t in prism(p)]))
        assert r.returncode == 0 and areas(now[0]), r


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


def test_no_step_at_a_dent():
    # Two plates that meet at 23 degrees, with a dent of 0.07 mm: the second wall has no step there.
    _, got = run(stl(prism([(0, 0), (12, 0), (12, 10), (-11, 10), (-11, -4.75), (-0.03, -0.065)])), "--walls", "3")
    for wall in got[0].walls["Inner wall"]:
        for a, b, c in zip(wall, wall[1:], wall[2:]):
            turn = math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))
            assert turn > math.radians(-50), (a, b, c)


def test_arm_as_wide_as_three_lines():
    # The second wall would go into the arm and back on the same line.
    for turn, wide in [(t, w) for t in (0, 12, 40, 77) for w in (1.26, 1.262, 1.265, 1.268)]:
        s, c = math.sin(math.radians(turn)), math.cos(math.radians(turn))
        shape = [(0, 0), (10, 0), (10, 10 - wide), (20, 10 - wide), (20, 10), (0, 10)]
        _, got = run(stl(prism([(x * c - y * s, x * s + y * c) for x, y in shape])), "--walls", "2")
        assert max(x * c + y * s for w in got[0].walls["Inner wall"] for x, y in w) < 10.5, (turn, wide)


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
    # The way along the wall from one line to the next comes on top of that.
    across = lambda g: sum(math.dist(a, b) for p in g.lines["Sparse infill"] for a, b in zip(p, p[1:]) if min(abs(a[0] - b[0]), abs(a[1] - b[1])) > 0.01)
    assert all(abs(across(g) / want - 1) < 0.05 for g in got[3:16])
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


def test_gaps_are_filled():
    # Between the two sides of a wall 1.1 mm thick there are 0.3 mm.
    def fill(data, *options):
        r, got = run(data, "--walls", "2", "--infill", "15", *options)
        assert r.returncode == 0, r.stderr
        return got
    for thick in (1.0, 1.1, 1.2):
        for g in fill(stl(box(0, 0, 0, 30, thick, 1))):
            lines = g.lines["Gap infill"]
            assert all(abs(y - thick / 2) < 0.002 for p in lines for x, y in p[1:-1]) and length(g, "Gap infill") > 28.5
            assert abs(g.plastic / (30 * thick * 0.2) - 1) < 0.05, (thick, g.plastic)
    # Round a tube it is one line, as long as the middle of its side.
    ring = lambda r, way: [(20 + r * math.cos(way * i * math.pi / 90), 20 + r * math.sin(way * i * math.pi / 90)) for i in range(180)]
    got = fill(stl(prism(ring(10, 1)) + prism(ring(8.9, -1))))
    assert all(p[0] == p[-1] for g in got for p in g.lines["Gap infill"][-1:] if len(g.lines["Gap infill"]) == 1)
    assert all(abs(length(g, "Gap infill") - 2 * math.pi * 9.45) < 0.6 for g in got)
    # It gets narrower with the wall, and ends where it is too narrow.
    r, got = run(stl(prism([(0, 0), (30, 0), (30, 0.8), (0, 1.3)])), "--walls", "2", "--infill", "15")
    assert max(x for p in got[1].lines["Gap infill"] for x, y in p) < 27.5
    # No gaps, no lines. Nor without infill, where only walls were asked for.
    assert not any("Gap infill" in g.lines for g in fill(stl(box(0, 0, 0, 20, 20, 1))) + run(stl(box(0, 0, 0, 30, 1.1, 1)), "--walls", "2")[1])


def test_slice_fills_gaps():
    p = Print(sliced(stl(box(100, 100, 0, 130, 101.1, 2)), gap_infill_speed="77", slow_down_for_layer_cooling="0")[1])
    gap = [l for l in p.lines if l[1] == "Gap infill" and l[0]]
    assert gap and {round(l[5]) for l in gap} == {77}
    assert sliced(stl(box(100, 100, 0, 130, 101.1, 2)), gap_infill_speed="0.0")[1]
    # A bar at 45 degrees where the infill only just fits, and does not on some layers: each has one or the other.
    s = math.sqrt(0.5)
    for thick in (1.9, 1.94, 1.96, 1.98, 2.0, 2.04):
        bar = [(100 + (x - y) * s, 100 + (x + y) * s) for x, y in ((0, 0), (60, 0), (60, thick), (0, thick))]
        p = Print(sliced(stl(prism(bar, 1.4)), bottom_shell_layers="7", elefant_foot_compensation="0", initial_layer_line_width="0.42")[1])
        for k in range(1, 7):
            used = sum(l[4] for l in p.lines if l[0] == k) * math.pi * 0.875 ** 2 / 0.98
            assert 0.93 < used / (60 * thick * 0.2) < 1.04, (thick, k, used / (60 * thick * 0.2))
    # 0.3 mm of plastic between the walls.
    assert all(abs(l[4] * math.pi * 0.875 ** 2 / math.dist(l[2], l[3]) - (1.1 - 0.84 + 0.2 * (1 - math.pi / 4)) * 0.2 * 0.98) < 0.002 for l in gap if math.dist(l[2], l[3]) > 5)


def test_slice_draws_one_line_in_thin_places():
    # A wall that gets from 0 to 4 mm thick: everywhere as much plastic as there is room, except where a line is too narrow.
    data = stl(prism([(100, 100), (176, 98), (176, 102)], 1.4))
    plain = {"elefant_foot_compensation": "0", "sparse_infill_density": "100%", "wall_loops": "3", "bottom_shell_layers": "7"}
    for walls, least, near in (({"wall_generator": "arachne"}, 0.35, 0.11), ({"detect_thin_wall": "1"}, 0.35, 0.13), ({}, 0.9, 0.12)):
        r, text = sliced(data, **plain, **walls)
        assert json.loads(r.stdout)["ignored"] == [], r.stdout
        used = {}
        for k, feature, a, b, e, *_ in Print(text).lines:
            if k == 3:
                n = max(1, math.ceil(math.dist(a, b) / 0.05))
                for i in range(n):
                    at = int((a[0] + (b[0] - a[0]) * (i + 0.5) / n - 100) // 4)
                    used[at] = used.get(at, 0) + e / n * math.pi * 0.875 ** 2 / 0.98 / 0.2
        for at, plastic in used.items():
            thick = (at * 4 + 2) * 4 / 76
            assert thick < least or abs(plastic / (thick * 4) - 1) < near, (walls, thick, plastic / (thick * 4))
    # The cross in a keycap: one line round it that is as wide as the wall, and starts in one place on all layers.
    cross = lambda a, b: [(120 + x, 120 + y) for x, y in ((-a, -b), (-b, -b), (-b, -a), (b, -a), (b, -b), (a, -b), (a, b), (b, b), (b, a), (-b, a), (-b, b), (-a, b))]
    hollow = stl(prism(cross(2.7, 1.3), 2) + prism(cross(2.1, 0.7)[::-1], 2))
    p = Print(sliced(hollow, wall_generator="arachne", **plain)[1])
    for k in range(1, 10):
        lines = [l for l in p.lines if l[0] == k]
        assert {l[1] for l in lines} == {"Outer wall"} and all(a[3] == b[2] for a, b in zip(lines, lines[1:])), k
        assert 17 < sum(math.dist(l[2], l[3]) for l in lines) < 20 and math.dist(lines[0][2], lines[-1][3]) < 0.2
        # The sides of the line are round, and it cuts the corners a little.
        assert 0.84 < sum(l[4] for l in lines) * math.pi * 0.875 ** 2 / 0.98 / 0.2 / 11.52 < 1.01
    # What is thinner than the least detail stays empty, and what has no effect is told.
    sheet = stl(box(100, 100, 0, 130, 100.25, 2) + box(100, 110, 0, 130, 113, 2))
    lines = lambda **c: sum(l[1] == "Outer wall" and l[2][1] < 105 and l[0] == 3 for l in Print(sliced(sheet, wall_generator="arachne", **c)[1]).lines)
    assert lines() > 0 == lines(min_feature_size="75%") == 0
    assert json.loads(sliced(sheet, wall_generator="arachne", wall_distribution_count="2")[0].stdout)["ignored"] == ["wall_distribution_count"]


def test_slice_goes_up_where_the_last_layer_ended():
    # A line there and one back over it: no way between them, but the nozzle has to go up. `Print` finds it if not.
    for walls in (1, 2):
        steps = [t for i in range(walls) for k in range(6) for t in box(100 + i, 100 + 2 * i, k * 0.2, 112 + i + k // 2 % 2 * 0.3, 100.4 + 2 * i, (k + 1) * 0.2)]
        text = sliced(stl(steps), retract_when_changing_layer="0", retraction_minimum_travel="3")[1]
        assert {l[0] for l in Print(text, lazy=True, least=3).lines} == set(range(6)), walls


def test_slice_keeps_details_inside():
    # Ribs between engraved lines, thinner than a line: one line in each, no wider than it has to be, and none outside.
    ribs = [t for i in range(5) for t in box(105 + 2 * i, 108, 1, 105.3 + 2 * i, 112, 2)]
    p = Print(sliced(stl(box(100, 100, 0, 120, 120, 1) + ribs))[1])
    lines = [l for l in p.lines if l[0] == 7]
    assert len(lines) >= 5 and all(l[1] == "Outer wall" and abs((l[2][0] - 105.15 + 1) % 2 - 1) < 0.01 and 107.99 < l[2][1] < 112.01 for l in lines), lines
    # A tip at a wall does not get a line round it.
    spike = [(100, 100), (120, 100), (120, 110), (110.15, 110), (110.15, 110.3), (109.85, 110.3), (109.85, 110), (100, 110)]
    assert max(max(l[2][1], l[3][1]) for l in Print(sliced(stl(prism(spike, 2)))[1]).lines if l[0] > 1) < 110.05


def test_slice_fills_narrow_places():
    # A frame with room for one line and a half between its walls: one line all along, and no crumbs of infill.
    ring = lambda a, way: [(120 + x, 120 + y) for x, y in ((-a, -a), (a, -a), (a, a), (-a, a))][::way]
    thick = 0.84 + 0.81 + 0.6
    p = Print(sliced(stl(prism(ring(12, 1), 4) + prism(ring(12 - thick, -1), 4)), elefant_foot_compensation="0")[1])
    for k in range(6, 14):
        lines = [l for l in p.lines if l[0] == k]
        assert {l[1] for l in lines} == {"Outer wall", "Inner wall", "Gap infill"}, k
        used = sum(l[4] for l in lines) * math.pi * 0.875 ** 2 / 0.98 / 0.2
        assert 0.93 < used / (24 ** 2 - (24 - 2 * thick) ** 2) < 1.03, (k, used)


def test_slice_is_solid_behind_slopes():
    # A pyramid without its top: behind its walls it is solid where the wall of a layer nearby is.
    low, high = [[(120 + x * a, 120 + y * a, z) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for a, z in ((15, 0), (9, 6))]
    v = low + high
    shape = stl([tuple(v[i] for i in f) for f in FACES])
    solid = lambda **c: sum(l[4] for l in Print(sliced(shape, **c)[1]).lines if l[0] == 12 and l[1] in ("Gap infill", "Internal solid infill"))
    assert solid() > 3 and solid(ensure_vertical_shell_thickness="none") < solid() / 2, (solid(), solid(ensure_vertical_shell_thickness="none"))


def test_slice_leaves_out_crumbs_behind_slopes():
    # A star whose tips move in: what is behind their walls is too small to be solid. Under its flat top it is.
    n = 24
    ring = lambda tip, z: [(120 + r * math.cos(2 * math.pi * i / n), 120 + r * math.sin(2 * math.pi * i / n), z) for i in range(n) for r in [tip if i % 2 else 17]]
    low, high = ring(20, 0), ring(15, 6)
    shape = []
    for i in range(n):
        j = (i + 1) % n
        shape += [(low[i], low[j], high[j]), (low[i], high[j], high[i]), (low[j], low[i], (120, 120, 0)), (high[i], high[j], (120, 120, 6))]
    lines = Print(sliced(stl(shape))[1]).lines
    solid = lambda k: sum(l[4] for l in lines if l[0] == k and l[1] in ("Gap infill", "Internal solid infill", "Top surface"))
    assert solid(15) == 0 and solid(29) > 40, (solid(15), solid(29))


def test_slice_top_goes_on_under_letters():
    # Nine small posts on a plate: the top under them is in one piece. Under a long wall there are lines along it.
    def under(*posts, wide=30):
        shape = box(100, 100, 0, 100 + wide, 130, 2) + [t for p in posts for t in box(p[0], p[1], 2, p[2], p[3], 4)]
        return {l[1]: l[4] for l in reversed(Print(sliced(stl(shape))[1]).lines) if l[0] == 9 and "wall" not in l[1]}
    small = under(*[(105 + 8 * i, 105 + 8 * j, 107 + 8 * i, 107 + 8 * j) for i in range(3) for j in range(3)])
    assert set(small) == {"Top surface"}, small
    long = under((101, 110, 229, 112.4), wide=130)
    assert len(long) == 2, long


def test_slice_goes_through_the_inside_once():
    # Wide places with sparse infill and narrow ones with one line, by turns: all that is inside is printed on one way along them.
    upper = [(x, y) for i in range(5) for x, y in ((60 + 24 * i, 128), (72 + 24 * i, 128), (72 + 24 * i, 121.1), (84 + 24 * i, 121.1))]
    bar = [(60, 119), (upper[-1][0], 119)] + upper[::-1]
    lines = [l for l in Print(sliced(stl(prism(bar, 6)))[1]).lines if l[0] == 15 and "wall" not in l[1]]
    kinds = [a[1] for a, b in zip(lines, lines[1:] + [None]) if b is None or a[1] != b[1]]
    assert set(kinds) == {"Sparse infill", "Gap infill"} and len(kinds) >= 8, kinds


def test_slice_takes_a_short_way_between_supports():
    # Going to the nearest one each time leaves some for the end, and the way back to them makes 760 mm.
    places = [(64, 175), (46, 95), (60, 156), (145, 150), (196, 127), (83, 54), (154, 37)]
    places += [(185, 30), (208, 144), (98, 214), (88, 181), (37, 35), (36, 196), (127, 205)]
    tris = [t for x, y in places for t in box(x, y, 4, x + 8, y + 8, 5)] + box(5, 5, 0, 10, 10, 5)
    lines = [l for l in Print(sliced(stl(tris), **SUPPORT)[1], lazy=True).lines if l[:2] == (10, "Support")]
    way = sum(math.dist(a[3], b[2]) for a, b in zip(lines, lines[1:]))
    assert way < 600, way


def test_slice_branches_in_a_row_meet():
    # Under a ledge the branches stand in a row along the wall, all as far from the next. If each one went to the nearest,
    # all would go the same way and none would meet another for long.
    tris = box(60, 120, 0, 180, 123, 14) + box(60, 117.5, 10, 180, 120, 14)
    lines = [l for l in Print(sliced(stl(tris), **{**SUPPORT, "support_type": "tree(auto)"})[1], lazy=True).lines if l[1] == "Support"]
    def count(k):
        many, end = 0, -1.0
        for a, b in sorted((min(l[2][0], l[3][0]), max(l[2][0], l[3][0])) for l in lines if l[0] == k):
            many, end = many + (a > end + 0.5), max(end, b)
        return many
    assert count(45) > 40 and 0 < count(35) < 0.6 * count(45), [count(k) for k in range(0, 50, 5)]


def test_slice_goes_round_inside_the_part():
    # A comb: from one tooth to the next the straight way is through the air, but there is one inside the back.
    teeth = [(x, y) for i in range(12) for x, y in ((60 + 5 * i, 126), (60 + 5 * i, 120), (61.1 + 5 * i, 120), (61.1 + 5 * i, 126))]
    comb = prism(teeth + [(teeth[-1][0], 129), (60, 129)], 4)
    pulls = {}
    for lazy in "01":
        text = sliced(stl(comb), reduce_infill_retraction=lazy)[1]
        # No way without pulling back crosses a visible wall: Print looks at each.
        ways = Print(text, lazy=True).low
        pulls[lazy] = text.count("; WIPE_START")
        bent = sum(a[2] == b[1] for a, b in zip(ways, ways[1:]))
    assert pulls["1"] < 0.5 * pulls["0"] and bent > 50, (pulls, bent)


def test_slice_warns_about_what_hangs_in_the_air():
    leg, part = box(100, 100, 0, 110, 110, 10), box(120, 100, 4, 126, 105, 10)
    report = lambda tris, **c: json.loads(sliced(stl(tris), **c)[0].stdout)
    r = report(leg + part)
    at = r["floating_at"][0]
    assert r["floating"] == len(r["floating_at"]) == 1 and abs(at["z"] - 4) < 0.21 and abs(at["mm2"] - 30) < 0.5, r
    assert 119.9 < at["x"] < 126.1 and 99.9 < at["y"] < 105.1, r
    # A support holds it, and so does a bridge or a wall that leans out.
    for kind in ("normal(auto)", "tree(auto)"):
        assert "floating" not in report(leg + part, **{**SUPPORT, "support_type": kind}), kind
    assert "floating" not in json.loads(sliced(table())[0].stdout)
    # A point that stands on the plate gives no line there, and all the rest would be in the air.
    tip = [(120, 120, 0), (110, 110, 10), (130, 110, 10), (130, 130, 10), (110, 130, 10)]
    cone = [(tip[0], tip[b], tip[a]) for a, b in ((1, 2), (2, 3), (3, 4), (4, 1))] + [(tip[1], tip[2], tip[3]), (tip[1], tip[3], tip[4])]
    for skirt in "02":
        r, text = sliced(stl(cone), skirt_loops=skirt)
        assert r.returncode == 1 and "first layer is empty" in r.stderr and text is None, (skirt, r)


def test_slice_says_more():
    with tempfile.TemporaryDirectory() as d:
        model, out, conf = Path(d, "m.stl"), Path(d, "o.gcode"), Path(d, "s.txt")
        model.write_bytes(stl(box(100, 100, -1.5, 120, 120, 10)))
        code = {"machine_start_gcode": "G28\\n; bed {print_bed_max[0]} {print_bed_max[1]} {max_print_height} {first_layer_height}"}
        conf.write_text("".join(f"; {k} = {v}\n" for k, v in {**PRINTER, **code}.items() if v is not None), encoding="utf-8")
        r = subprocess.run([ENGINE, "slice", str(model), str(out), "--settings", str(conf), "--progress"], capture_output=True, text=True, timeout=60)
        steps = [int(l.split()[1]) for l in r.stderr.splitlines()]
        assert r.returncode == 0 and steps == sorted(steps) and steps[-1] == 100 and len(steps) > 3, r
        assert json.loads(r.stdout)["moved_z_mm"] == 1.5 and "moved_z_mm" not in sliced(stl(box(100, 100, 0, 120, 120, 2)))[0].stdout
        assert "; bed 256 256 " in out.read_text(), re.findall("; bed.*", out.read_text())
    # The printer looks for spaghetti only while it prints.
    text = sliced(stl(box(100, 100, 0, 120, 120, 2)), printer_model="Bambu Lab A1")[1]
    assert text.count("M981") == 2 and text.index("M981 S1") < text.index("CHANGE_LAYER") < text.rindex("; FEATURE: Internal") < text.index("M981 S0")
    assert "M981" not in sliced(stl(box(100, 100, 0, 120, 120, 2)), printer_model="Generic")[1]


def test_slice_leaves_tiny_overhangs_alone():
    def held(tris, **c):
        r, text = sliced(stl(tris), **{**SUPPORT, **c})
        assert r.returncode == 0 and json.loads(r.stdout)["ignored"] == [], r
        return any(l[1].startswith("Support") for l in Print(text, lazy=True).lines)
    post = box(100, 100, 0, 110, 110, 12)
    knob = lambda x, y: post + box(109, 104, 8, 110 + x, 104 + y, 9)
    for kind in ("normal(auto)", "tree(auto)"):
        # A narrow ledge holds itself however long it is, a wide one does not.
        assert not held(knob(0.7, 1.4), support_type=kind) and not held(knob(0.9, 6), support_type=kind) and held(knob(2.4, 4), support_type=kind), kind
        # Neither does a slope, though what each layer adds to it is as narrow.
        slope = [t for i in range(4) for t in box(109, 102, 8 + 0.2 * i, 110.8 + 0.8 * i, 108, 8.2 + 0.2 * i)]
        assert held(post + slope, support_type=kind), kind
        # A tip that starts in the air has nothing else to stand on.
        assert held(post + box(112, 104, 8, 113.4, 105.4, 12) + box(109, 104, 10, 113.4, 105.4, 12), support_type=kind), kind
    assert held(knob(0.7, 1.4), support_remove_small_overhang="0") and held(knob(0.9, 6), support_remove_small_overhang="0")


def test_slice_branches_meet_round_a_wall():
    # A round post with two tongues near its top, one on each side of its right side. The post bulges between
    # the two branches, so they have to go along it to become one.
    n = 48
    round_ = [(110 + 8 * math.cos(2 * math.pi * i / n), 110 + 8 * math.sin(2 * math.pi * i / n)) for i in range(n)]
    post = [tuple((x, y, z * 30) for x, y, z in t) for t in prism(round_)]
    r, text = sliced(stl(post + box(112, 114, 28, 121, 118, 30) + box(112, 102, 28, 121, 106, 30)), **{**SUPPORT, "support_type": "tree(auto)"})
    assert r.returncode == 0, r
    islands = {}
    for l in Print(text, lazy=True).lines:
        if l[1].startswith("Support"):
            (x0, y0), (x1, y1) = l[2][:2], l[3][:2]
            here = [min(x0, x1) - 0.5, min(y0, y1) - 0.5, max(x0, x1) + 0.5, max(y0, y1) + 0.5]
            rest = []
            for o in islands.get(l[0], []):
                if o[0] < here[2] and o[2] > here[0] and o[1] < here[3] and o[3] > here[1]:
                    here = [min(o[0], here[0]), min(o[1], here[1]), max(o[2], here[2]), max(o[3], here[3])]
                else:
                    rest.append(o)
            islands[l[0]] = rest + [here]
    count = [len(islands[k]) for k in sorted(islands)]
    assert count[10] == 1 and max(count) >= 2, count


def test_slice_fills_narrow_solid_places_along():
    # A bar that is solid inside, 2.7 mm wide between its walls: long lines, not hundreds of short ones across it.
    def inside(y, **c):
        r, text = sliced(stl(box(100, 100, 0, 140, 100 + y, 2)), sparse_infill_density="100%", wall_loops="2", **c)
        assert r.returncode == 0 and json.loads(r.stdout)["ignored"] == [], r
        lines = [l for l in Print(text, lazy=True).lines if l[0] == 5 and l[1] in ("Internal solid infill", "Gap infill")]
        return lines, json.loads(r.stdout)
    along, a = inside(4.5)
    across, b = inside(4.5, detect_narrow_internal_solid_infill="0")
    assert len(along) < 20 and len(across) > 100, (len(along), len(across))
    assert all(abs(l[2][1] - l[3][1]) < 0.01 or abs(l[2][0] - l[3][0]) < 3.3 for l in along)
    assert abs(a["filament_mm"] / b["filament_mm"] - 1) < 0.02 and a["seconds"] < b["seconds"], (a, b)
    # A wide place has the same lines as before.
    assert inside(12) == inside(12, detect_narrow_internal_solid_infill="0")


def test_slice_support_has_a_floor_on_the_part():
    # A roof over a wide foot: the support stands on the foot, and on the plate beside it.
    shape = stl(box(100, 100, 0, 130, 130, 2) + box(100, 100, 2, 104, 130, 10) + box(100, 100, 10, 145, 130, 12))
    def close(kind, **c):
        r, text = sliced(shape, **{**SUPPORT, "support_type": kind, "support_interface_top_layers": "2", **c})
        assert r.returncode == 0 and json.loads(r.stdout)["ignored"] == [], r
        found = {}
        for l in Print(text).lines:
            if l[1] == "Support interface" and l[0] < 40:
                found.setdefault(l[0], []).append(l)
        return found
    for kind in ("normal(auto)", "tree(auto)"):
        assert close(kind) == close(kind, support_interface_bottom_layers="0") == {}
        # The foot has 10 layers, and there is one of air over it.
        three = close(kind, support_interface_bottom_layers="3")
        assert sorted(three) == [11, 12, 13] and sorted(close(kind, support_interface_bottom_layers="-1")) == [11, 12], (kind, sorted(three))
        assert all(l[2][0] < 131.5 for ls in three.values() for l in ls), kind
        assert close(kind, support_interface_bottom_layers="3", support_on_build_plate_only="1") == {}
    long = lambda **c: sum(math.dist(l[2], l[3]) for l in close("normal(auto)", support_interface_bottom_layers="1", **c)[11])
    assert long(support_bottom_interface_spacing="0") > 1.8 * long()


def test_slice_moves_by_the_offset_of_the_nozzle():
    # All of the model goes where the printer has to go for it, and nothing else changes.
    shape = stl(box(100, 100, 0, 120, 120, 3))
    move = lambda text, x, y: re.sub(r"(?m)^(G[123] )X(\S+) Y(\S+)", lambda m: f"{m[1]}X{float(m[2]) - x:.3f} Y{float(m[3]) - y:.3f}", text)
    # The time left is worked out from rounded numbers, and its mark may be a line away.
    model = lambda text: re.sub(r"(?m)^M73 P.*\n", "", text[text.index("CHANGE_LAYER"):]).split("; CONFIG_BLOCK_START")[0]
    code = {"machine_start_gcode": "G28\\nG1 X5 Y5 F3000 ; at {first_layer_print_min[0]} {first_layer_print_min[1]}"}
    plain = sliced(shape, **code)[1]
    for value, x, y in (("0x2", 0, 2), ("-2.5x-3.5,7x7", -2.5, -3.5), ("0X0", 0, 0), ("-20", -20, 0)):
        text = sliced(shape, extruder_offset=value, **code)[1]
        assert move(model(text), 0, 0) == move(model(plain), x, y), value
        assert re.findall("G1 X5 Y5.*", text) == re.findall("G1 X5 Y5.*", plain) != []
    # The plate is about the plastic, not about the numbers in the G-code.
    assert sliced(stl(box(100, 0.5, 0, 120, 20, 2)), extruder_offset="0x2", skirt_loops="0", brim_type="no_brim")[0].returncode == 0
    assert sliced(stl(box(100, -1.5, 0, 120, 20, 2)), extruder_offset="0x-2")[0].returncode == 1


def test_slice_does_not_pull_back_inside_a_support():
    # A wide roof on trees: a way across a branch stays in it, and no branch is wider than 7 mm.
    roof = box(100, 100, 0, 104, 130, 14) + box(136, 100, 0, 140, 130, 14) + box(100, 100, 14, 140, 130, 15)
    ways = {}
    for lazy in "01":
        p = Print(sliced(stl(roof), **{**SUPPORT, "support_type": "tree(auto)"}, reduce_infill_retraction=lazy)[1], lazy=True)
        ways[lazy] = [math.dist(w[1], w[2]) for w in p.low if all(104.5 < q[0] < 135.5 for q in w[1:3]) and 5 < w[0] < 60]
    assert not ways["0"] and len(ways["1"]) > 10 and max(ways["1"]) < 7.5, (len(ways["0"]), len(ways["1"]), max(ways["1"], default=0))


def test_slice_any_object_can_be_left_out():
    legs = lambda x: box(x, 100, 0, x + 6, 120, 4) + box(x + 14, 100, 0, x + 20, 120, 4) + box(x, 100, 4, x + 20, 120, 6)
    objects = {40: legs(100), 1: legs(143), 8: box(100, 160, 0, 112, 172, 6) + box(116, 160, 0, 128, 172, 3), 300: box(170, 100, 0, 180, 110, 9)}
    tris = [(t, l) for l, ts in objects.items() for t in ts]
    data = lambda used: stl([t for t, l in tris if l in used], [l for t, l in tris if l in used])
    lapse = "M622 J1\\nG1 X-48 F18000\\nM623"
    for more in ({**SUPPORT, "support_type": "tree(auto)"}, {**SUPPORT, "z_hop_types": "Spiral Lift"}, {"brim_type": "outer_only", "brim_width": "3", "z_hop": "0"}):
        conf = {"printer_model": "Bambu Lab A1", "time_lapse_gcode": lapse, "printable_area": "-60x-10,256x-10,256x256,-60x256", **more}
        text = sliced(data(objects), **conf)[1]
        head = text[:text.index("; HEADER_BLOCK_END")]
        assert "; model label id: 1,8,40,300\n" in head
        assert {m for m in re.findall("(; start printing object, unique label id: \\d+\\nM624 .*)", text)} == {
            f"; start printing object, unique label id: {l}\nM624 {m}AAAAAAAAA=" for l, m in ((1, "AQ"), (8, "Ag"), (40, "BA"), (300, "CA"))}
        hop = float(more.get("z_hop", 0.4))
        place = lambda l: (l[2][0] > 140) + 2 * (l[2][1] > 140) + 4 * (l[2][0] > 165)
        spot = {40: 0, 1: 1, 8: 2, 300: 5}
        full = Print(text, plate=(-60, -10, 256, 256), hop=hop)
        shape = lambda p, keep: sorted((l[0], l[1], l[2], l[3], round(l[4], 5), l[6], l[7]) for l in p.lines if keep(l))
        for label in objects:
            # Whatever is left out, the printer does the same with the rest: from the right height, with its fan and acceleration.
            rest = Print(without(text, label), plate=(-60, -10, 256, 256), hop=hop)
            own = [l for l in rest.lines if place(l) == spot[label]]
            assert {l[1] for l in own} <= {"Brim"}, (label, {l[1] for l in own})
            assert shape(rest, lambda l: True) == shape(full, lambda l: place(l) != spot[label] or l[1] == "Brim"), label
        nothing = text
        for label in objects:
            nothing = without(nothing, label)
        assert "G1 X-48 F18000" in nothing and "CHANGE_LAYER" in nothing
    # One object, too many, or another printer: no labels.
    for text in (sliced(data([1]), printer_model="Bambu Lab A1")[1], sliced(data(objects), printer_model="Generic")[1],
                 sliced(stl(boxes := [t for i in range(65) for t in box(20 + 3 * i, 100, 0, 22 + 3 * i, 102, 1)], [i // 12 + 1 for i in range(len(boxes))]), printer_model="Bambu Lab A1")[1]):
        assert "M624" not in text and "label id" not in text


def test_slice_draws_arcs():
    ring = lambda r, way, n: [(120 + r * math.cos(way * i * 2 * math.pi / n), 120 + r * math.sin(way * i * 2 * math.pi / n)) for i in range(n)]
    tube = stl(prism(ring(12, 1, 200), 2) + prism(ring(9, -1, 200), 2))
    (plain, a), (short, b) = (sliced(tube, enable_arc_fitting=v) for v in ("0", "enabled"))
    assert "\nG3 " in b and "\nG2 " in b and "\nG3 " not in a and "\nG2 " not in a
    p, q = Print(a), Print(b)
    assert abs(sum(l[4] for l in p.lines) - sum(l[4] for l in q.lines)) < 1e-3 * sum(l[4] for l in p.lines)
    assert abs(json.loads(plain.stdout)["seconds"] - json.loads(short.stdout)["seconds"]) <= 5
    # The walls are round, and there are far fewer commands.
    for l in q.lines:
        if l[1] == "Outer wall" and l[0]:
            assert min(abs(math.dist(l[2], (120, 120)) - r) for r in (11.79, 9.21)) < 0.013, l
    walls = lambda text: len(re.findall(r"^G[123] X.* E", text.split("; CHANGE_LAYER")[5].split("FEATURE: Outer wall")[1].split("; FEATURE")[0], re.M))
    assert walls(b) < walls(a) / 5, (walls(a), walls(b))
    # The time of the walls is about the same, whatever limits the acceleration. On an arc there are no corners to slow down at.
    for c in ({k: "0" for k in PRINTER if k.endswith("_acceleration")}, {"machine_max_acceleration_x": "200", "machine_max_acceleration_y": "200", "machine_max_jerk_x": "1", "machine_max_jerk_y": "1"}):
        x, y = (json.loads(sliced(tube, enable_arc_fitting=v, slow_down_for_layer_cooling="0", detect_narrow_internal_solid_infill="0", **c)[0].stdout)["seconds"] for v in ("0", "1"))
        assert abs(x - y) < 0.2 * x, (x, y)
    # What has corners keeps them.
    for shape in (ring(12, 1, 12), ring(3, 1, 16), [(100, 100), (120, 100), (120, 120), (100, 120)]):
        assert not Print(sliced(stl(prism(shape, 2)), enable_arc_fitting="1")[1]).arcs


def test_slice_timelapse():
    cube = stl(box(100, 100, 0, 120, 120, 2))
    away = "M622 J1\\nG92 E0\\nG1 Z{max_layer_z + 0.4}\\nG1 X0 F18000\\nM400 P300\\nM971 S11 ; {layer_num} {if in_head_wrap_detect_zone}in{else}out{endif}\\nG1 X30\\nM623"
    r, text = sliced(cube, time_lapse_gcode=away)
    assert json.loads(r.stdout)["ignored"] == []
    # After the walls, before the infill, with the height of this layer. It has to work with and without pictures.
    for k, layer in enumerate(text.split("; CHANGE_LAYER")[1:]):
        before, after = layer.split("M622 J1\n")
        assert "FEATURE: Outer wall" in before and "surface" not in before and "infill" not in before and "wall" not in after
        assert f"G1 Z{round(0.2 * (k + 1) + 0.4, 6):g}\n" in after and f"M971 S11 ; {k} out\n" in after, after[:200]
    a, b = Print(text), Print(text, skip=True)
    assert a.lines == b.lines and len(a.lines) == len(Print(sliced(cube)[1]).lines)
    assert "0 in\n" in sliced(cube, time_lapse_gcode=away, head_wrap_detect_zone="110x110,130x110,130x130,110x130")[1]
    # Without moves the nozzle goes straight on.
    still = Print(sliced(cube, time_lapse_gcode="M971 S11 C10 O0")[1])
    assert still.lines == Print(sliced(cube)[1]).lines
    r, text = sliced(cube, time_lapse_gcode=away, timelapse_type="1")
    assert json.loads(r.stdout)["ignored"] == ["timelapse_type"] and "M971" not in text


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


if __name__ == "__main__":
    failed = 0
    part, parts = map(int, sys.argv[2].split("/")) if len(sys.argv) > 2 else (1, 1)
    for name, test in [(n, t) for n, t in globals().items() if n.startswith("test_")][part - 1::parts]:
        try:
            test()
            print("ok    ", name, flush=True)
        except Exception as e:
            failed += 1
            print("FAILED", name, type(e).__name__, e)
    sys.exit(failed > 0)
