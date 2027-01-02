// SPDX-License-Identifier: AGPL-3.0-or-later
// Capabilities and the basic slicing behaviour: walls, speeds, cooling, G-code, skirts, brims, overhangs, bridges, and time.
import { Print, check, dist, max, min, mod, pairs, range, round, same, stl, sum, type Corner, type Point, type Triangle } from "../gcode";
import { HANG, IN_BLOOD, ask, block, box, firstLayer, gcode, prism, report, run, sliced, table, test, turned, type Settings } from "./scene";

test("slice is safe to follow", () => {
  const round = range(64).map((i): Point => [128 + 9 * Math.cos((i / 32) * Math.PI), 128 + 9 * Math.sin((i / 32) * Math.PI)]);
  for (const data of [table(), stl(box(100, 100, 0, 120, 120, 6)), stl(prism(round, 5))])
    for (const gcode_flavor of ["marlin", "klipper"]) {
      const [r, text] = sliced(data, { gcode_flavor });
      check(r.code === 0 && text, r.err);
      new Print(text);
      check(same(JSON.parse(r.out).ignored, []), r);
    }
});

test("slice top has one wall and single lines", () => {
  const seen: Settings = { top_surface_pattern: "monotonicline", only_one_wall_top: "1" };
  function layer(tris: readonly Triangle[], k: number, c: Settings = {}) {
    const [r, text] = sliced(stl(tris), { ...seen, ...c });
    check(r.code === 0 && text !== undefined, r);
    const out: Record<string, [Point, Point][]> = {};
    for (const l of new Print(text).lines) if (l.layer === k) (out[l.feature] ??= []).push([l.a, l.b]);
    return out;
  }
  const cube = box(100, 100, 0, 120, 120, 6);
  const [top, under, old] = [layer(cube, 29), layer(cube, 28), layer(cube, 29, { top_surface_pattern: "monotonic", only_one_wall_top: "0" })];
  check(!("Inner wall" in top) && "Inner wall" in under && "Inner wall" in old);
  // Nothing goes along the wall, and the lines come one after another, also round a hole.
  const along = (ls: [Point, Point][]) => ls.filter(([a, b]) => Math.abs(Math.abs(a[0] - b[0]) - Math.abs(a[1] - b[1])) > 0.01);
  check(along(old["Top surface"]!).length > 0 && along(top["Top surface"]!).length === 0);
  for (const tris of [cube, [...cube, ...box(106, 106, 0, 112, 112, 6, true)]]) {
    const lines = layer(tris, 29)["Top surface"]!;
    const side = (lines[9]![1][0] - lines[9]![0][0]) * (lines[9]![1][1] - lines[9]![0][1]) < 0 ? 1 : -1;
    const place = ([a, b]: [Point, Point]): [number, [number, number]] => [a[0] + side * a[1], a[0] <= b[0] ? [a[0], b[0]] : [b[0], a[0]]];
    const way = lines.map(place);
    for (const [i, [u, [a, b]]] of way.entries())
      for (const [v, [c, d]] of way.slice(0, i))
        check(!(0.1 < v - u && v - u < 0.8) || Math.min(b, d) - Math.max(a, c) < 0.5, [u, v]);
  }
  // What has something on it keeps its walls, and next to it there may be a part that has not.
  const step = layer([...cube, ...box(105, 105, 6, 115, 115, 8), ...box(130, 100, 0, 140, 120, 6)], 29);
  check(same(new Set(step["Inner wall"]!.flat().map(p => p[0] < 125)), new Set([true])) && step["Top surface"]!.length > 0);
});

test("slice odd corners", () => {
  // A sharp one at the very edge of the model, where rounding goes a micrometre too far.
  for (const points of [
    [[119.5, 100], [123.5, 101], [123, 100]],
    [[96, 102], [107, 106], [105, 102]],
  ] as Point[][]) {
    const [r] = sliced(stl(prism(points.toReversed(), 0.6)));
    check(r.code === 0, r.err);
  }
  // Parts that are not quite the same for the walls and for what is inside them.
  const seen: Settings = { top_surface_pattern: "monotonicline", only_one_wall_top: "1", sparse_infill_density: "100", elefant_foot_compensation: "0" };
  for (const two of [
    [[[108.42, 111.57], [118.27, 104.7], [106.14, 108.29]], [[111.5, 109.5], [111.5, 110.5], [111, 111], [115, 110.5], [115.5, 109.5]]],
    [[[110.64, 117.14], [111, 117.5], [111, 117.08], [111.5, 117], [113, 112], [110, 115.67]], [[111, 117.5], [113, 118], [113, 117.5]]],
  ] as Point[][][]) {
    const [r] = sliced(stl(two.flatMap(points => prism(points.toReversed(), 0.6))), seen);
    check(r.code === 0, r.err);
  }
});

test("slice capabilities", () => {
  const r = ask(["capabilities"]);
  check(r.code === 0 && r.out.split("\n").length - 1 === 1 && same(JSON.parse(r.out), { preview: 1, slice: 1, progress: 1, labels: 1, engine: IN_BLOOD ? "blood" : "rattle" }), r);
  // Slicenv 0.2.0 looks for this end of the line.
  check(ask(["--version"]).out.trim().endsWith("protocol 1") && ask(["capabilities", "more"]).code === 2);
});

test("slice draws what the preview draws", () => {
  const data = stl(box(100, 100, 0, 120, 120, 6));
  const text = gcode(data);
  const [, seen] = run(data, "--walls", "2", "--inner-width", "450", "--infill", "15");
  const p = new Print(text);
  const length = (k: number, f: string) => sum(p.lines.filter(l => l.layer === k && l.feature === f).map(l => dist(l.a, l.b)));
  for (const k of [5, 29])
    for (const [f, walls] of Object.entries(seen![k]!.walls)) {
      // Each wall stops 0.04 mm before its start.
      const want = sum(walls.flatMap(w => pairs(w).map(([a, b]) => dist(a, b)))) - 0.04 * walls.length;
      check(Math.abs(length(k, f) - want) < 0.005 * walls.length, [k, f]);
    }
  // The first layer has lines of 0.5 mm and is pulled in by 0.1.
  const xs = p.lines.filter(l => l.layer === 0 && l.feature === "Outer wall").map(l => l.a[0]);
  check(same([min(xs), max(xs)], [100.35, 119.65]));
  const used = sum(p.lines.map(l => l.feed));
  check(Math.abs(used - report(data).filament_mm) < 0.02);
});

test("slice plastic and speed", () => {
  const p = new Print(gcode(stl(box(60, 60, 0, 160, 160, 2))));
  const widths: Record<string, number> = { "Outer wall": 0.42, "Inner wall": 0.45, "Sparse infill": 0.45 };
  const speeds: Record<string, number> = { "Outer wall": 200, "Inner wall": 300, "Sparse infill": 270, "Top surface": 180 };
  const pushes: Record<string, number> = { "Outer wall": 5000 };
  for (const { layer, feature, a, b, feed, speed, push } of p.lines) {
    const d = dist(a, b);
    if (d < 5 || feature === "Internal Bridge") continue;
    const width = layer === 0 ? 0.5 : (widths[feature] ?? 0.42);
    const area = (width - 0.2 * (1 - Math.PI / 4)) * 0.2 * 0.98;
    check(Math.abs(feed * Math.PI * 0.875 ** 2 - d * area) < 0.002 * d * area);
    const want = layer === 0 ? (feature.endsWith("wall") ? 50 : 105) : (speeds[feature] ?? 250);
    check(Math.abs(speed - Math.min(want, 12 / area)) < 0.02, [layer, feature, speed]);
    check(push === (layer === 0 ? 500 : (pushes[feature] ?? 6000)), [layer, feature, push]);
  }
});

test("slice cools small layers", () => {
  const small = stl(box(100, 100, 0, 112, 112, 4));
  const p = new Print(gcode(small));
  check(p.times.slice(1, -1).every(t => t > 5.9), p.times);
  check(p.fans.at(-2)![1] === 204 && p.fans.filter(([k]) => k === 0).every(([, f]) => f === 0), p.fans);
  // A tiny layer stops at the slowest speed.
  check(Math.abs(min(new Print(gcode(stl(box(100, 100, 0, 104, 104, 4)))).lines.map(l => l.speed)) - 20) < 0.02);
  const fast = new Print(gcode(small, { slow_down_for_layer_cooling: "0" }));
  check(fast.times[5]! < 5);
  // Only the bridge and the walls over nothing get the full fan.
  const full = new Print(gcode(table())).lines.filter(l => l.fan === 255 && l.feature !== "Internal Bridge");
  check(same(new Set(full.map(l => l.feature)), new Set(["Bridge", "Outer wall", "Inner wall"])) && same(new Set(full.map(l => l.layer)), new Set([20])));
});

test("slice temperatures", () => {
  const data = stl(box(100, 100, 0, 120, 120, 2));
  let steps = new Print(gcode(data)).steps;
  check(
    same(steps, [
      [-1, "M140 S65"], [-1, "M190 S65"], [-1, "M104 S225"], [-1, "M109 S225"],
      [1, "M104 S215"], [1, "M140 S60"], [9, "M104 S0"], [9, "M140 S0"],
    ]),
    steps,
  );
  // A start G-code that heats does it alone.
  steps = new Print(gcode(data, { machine_start_gcode: "M190 S65\\nM109 S225" })).steps;
  check(same(steps.slice(0, 3), [[-1, "M190 S65"], [-1, "M109 S225"], [1, "M104 S215"]]), steps);
});

test("slice start gcode", () => {
  const data = stl(box(100, 100, 0, 120, 120, 2));
  // What the start G-code does not heat is heated before it.
  for (const [start, want] of [
    ["M190 S65", ["M104 S225", "M109 S225", "M190 S65"]],
    ["M109 S225", ["M140 S65", "M190 S65", "M109 S225"]],
    ["M190 S65\\nM104 S150", ["M190 S65", "M104 S150", "M109 S225"]],
  ] as [string, string[]][]) {
    const steps = new Print(gcode(data, { machine_start_gcode: start })).steps.filter(([k]) => k < 0).map(([, c]) => c);
    check(same(steps, want), steps);
  }
  // The nozzle comes down only over the part.
  const text = gcode(data, { z_hop: "0" });
  const at = text.indexOf("use relative");
  check(at >= 0);
  const moves = text.slice(at).split("\n").filter(l => l.startsWith("G1 X") || l.startsWith("G1 Z"));
  check(moves[0]!.startsWith("G1 X") && moves[1]!.startsWith("G1 Z0.200"), moves.slice(0, 2));
});

test("slice filament goes first", () => {
  const data = stl(box(100, 100, 0, 120, 120, 2));
  const plain = gcode(data);
  for (const empty of ['""', '"nil"', "nil", ""])
    check(gcode(data, { filament_retraction_length: empty, filament_z_hop: empty, filament_wipe: empty }) === plain, empty);
  check(gcode(data, { filament_retraction_length: "1.2", wipe: "0" }).includes("E-1.20000"));
});

test("slice fan", () => {
  const small = stl(box(100, 100, 0, 112, 112, 2));
  let p = new Print(gcode(small, { slow_down_layer_time: "10", fan_cooling_layer_time: "10", reduce_fan_stop_start_freq: "0" }));
  check(same(new Set(p.lines.filter(l => l.layer > 0 && l.feature !== "Internal Bridge").map(l => l.fan)), new Set([204])));
  // The fan comes back after a layer change that turns it off.
  p = new Print(gcode(small, { layer_change_gcode: "M106 S0" }));
  check(p.lines.filter(l => l.layer > 0 && l.feature !== "Internal Bridge").every(l => l.fan === 203 || l.fan === 204));
});

test("slice pulls back over what is seen", () => {
  // Two towers on a plate, with a top surface between them.
  const data = stl([...box(100, 100, 0, 150, 120, 4), ...box(102, 102, 3.9, 114, 118, 8), ...box(136, 102, 3.9, 148, 118, 8)]);
  new Print(gcode(data));
  const lazy = gcode(data, { reduce_infill_retraction: "1" });
  new Print(lazy, { lazy: true });
  // Under the top surface the way between the towers is free, across it is not.
  /// The ways with the filament not pulled back that are longer than a tower is wide.
  function bare(text: string, z: string): string[] {
    const start = text.indexOf(`; Z_HEIGHT: ${z}`);
    check(start >= 0);
    const out: string[] = [];
    let at: Point | undefined;
    let back = true;
    for (const line of text.slice(start).split("; CHANGE_LAYER")[0]!.split("\n")) {
      const m = line.match(/^G1 X([0-9.]+) Y([0-9.]+)( E)?/);
      const to: Point | undefined = m ? [Number(m[1]), Number(m[2])] : at;
      if (m && !m[3] && !back && at && to && dist(at, to) > 20) out.push(line);
      at = to;
      back = line.includes(" E-") ? true : line.startsWith("G1 E") ? false : back;
    }
    return out;
  }
  check(bare(lazy, "3.400").length > 0 && bare(lazy, "4.000").length === 0);
});

/// What the start G-code makes of a template, or undefined if it is refused.
function expanded(template: string, changes: Settings = {}): string | undefined {
  const [r, text] = sliced(stl(box(100, 100, 0, 120, 120, 1)), {
    machine_start_gcode: "M109 S225\\n@" + template.replaceAll("\\", "\\\\").replaceAll("\n", "\\n") + "@",
    skirt_distance: "2",
    ...changes,
  });
  check((r.code === 0 || r.code === 1) && (r.code === 0) === (text !== undefined) && !r.err.includes("panic"), [template, r]);
  return text === undefined ? undefined : text.split("@")[1];
}

test("slice expands placeholders", () => {
  for (const [template, want] of [
    ["[layer_num]/[total_layer_count] {layer_num+1}", "0/5 1"], ["{max_layer_z + 0.4}", "1.4"], ["{-0.02}", "-0.02"],
    ["{nozzle_temperature_initial_layer[initial_extruder]-50}", "175"], ["[nozzle_diameter]", "0.4"],
    ["{12.0/2.4053*60}", "299.339"], ["{100.0/3}", "33.3333"], ["{7/2} {7/2.0} {7%4}", "3 3.5 3"],
    ["{100000*60}", "6000000"], ["{1.0/3000}", "0.000333333"],
    ["{outer_wall_volumetric_speed/2.4*60}", "300"], ["{(1+2)*3-4/2}", "7"], ["{max(3, 5.5)}", "5.5"], ["{min(3, 5.5)}", "3"],
    ['{if curr_bed_type=="Textured PEI Plate"}A{else}B{endif}', "A"], ['{if curr_bed_type!="Textured PEI Plate"}A{else}B{endif}', "B"],
    ["{if layer_num > 3}A{elsif layer_num == 0}B{elsif 1}C{else}D{endif}", "B"],
    ["{if 0}{if 1}A{else}B{endif}{else}{if 0}C{else}D{endif}{endif}", "D"],
    ["{if 0}{no_such_thing}[nor_this]{endif}E", "E"], ["{if 1 || no_such_thing}A{endif}", "A"], ["{1 == 2 ? no_such_thing : 5}", "5"],
    ["{if !(1 > 2) && 2 <= 2}A{endif}", "A"], ["X{first_layer_print_min[0]} I{first_layer_print_size[1]}", "X98 I24"],
    ["{nozzle_temperature[5]}", "215"], ["{nozzle_temperature[wall_loops]}", "215"], ['{"a\\\\"}', "a\\"],
    ['{if filament_ids[0] == "123"}A{endif}', "A"], ['{filament_type[0]}{"}"}', "PLA}"],
  ] as [string, string][]) {
    const got = expanded(template, { filament_type: "PLA", filament_ids: '"123"' });
    check(got === want, [template, got, want]);
  }
  for (const bad of [
    "{", "}", "[", "[layer_num", "{layer_num", "{}", "{1+}", "{(1}", "{1/0}", "{1.0/0}", "{1 2}", "{no_such_thing}", "[no_such_thing]",
    "{if 1}", "{endif}", "{else}", "{if 1}A{else}B{else}C{endif}", "{if}A{endif}", "{if 0}A{else if 0}B{endif}", "{if 1}A{endif 1}",
    '{"a}', '{"a" * 2}', "{nozzle_temperature[-1]}", "{sqrt(2)}",
    "{" + "(".repeat(5000) + "1" + ")".repeat(5000) + "}", "{" + "-".repeat(5000) + "1}",
    "{9223372036854775807 + 1}", "{99999999999999999999999999999999999}",
  ])
    check(expanded(bad) === undefined, bad);
});

test("slice other fans", () => {
  const cube = stl(box(100, 100, 0, 120, 120, 2));
  const fans = (c: Settings = {}) => gcode(cube, c).split("\n").filter(l => l.startsWith("M106 P"));
  check(same(fans(), []));
  check(
    same(
      fans({ auxiliary_fan: "1", additional_cooling_fan_speed: "70", close_additional_fan_first_x_layers: "1" }),
      ["M106 P2 S0", "M106 P2 S178", "M106 P2 S0"],
    ),
  );
  check(
    same(
      fans({ support_air_filtration: "1", activate_air_filtration: "1", during_print_exhaust_fan_speed: "70", complete_print_exhaust_fan_speed: "80" }),
      ["M106 P3 S178", "M106 P3 S204"],
    ),
  );
});

test("slice makes parts and holes as big as asked", () => {
  // A plate with a hole, and a post in the hole.
  const model = stl([...box(100, 100, 0, 140, 140, 2), ...box(110, 110, 0, 130, 130, 2, true), ...box(117, 117, 0, 123, 123, 2)]);
  const sizes = (contour: number, hole: number) => {
    const [r, text] = sliced(model, { xy_contour_compensation: String(contour), xy_hole_compensation: String(hole) });
    check(r.code === 0 && text && same(JSON.parse(r.out).ignored, []), r);
    // Where the lines are, half a line inside the part.
    const wall = new Print(text).lines.filter(l => l.layer === 5 && l.feature === "Outer wall").map(l => l.a[0]);
    return [max(wall) + 0.21, min(wall.filter(x => x > 125)) - 0.21, max(wall.filter(x => x < 125 && x > 118)) + 0.21];
  };
  for (const [contour, hole] of [[0, 0], [0.1, 0], [0, 0.1], [-0.1, 0], [0, -0.1], [0.3, 0.2], [-0.15, -0.25], [2, -2], [-2, 2]] as Point[]) {
    const got = sizes(contour, hole);
    const want = [140 + contour, 130 + hole, 123 + contour];
    check(got.every((x, i) => Math.abs(x - want[i]!) < 0.003), contour, hole, got, want);
  }
  // A part that has become bigger than the plate is refused, and so is a value that nobody can mean.
  check(sliced(stl(box(0.5, 100, 0, 20, 120, 2)), { xy_contour_compensation: "0.6" })[0].code === 1);
  check(sliced(stl(box(0.5, 100, 0, 20, 120, 2)), { xy_contour_compensation: "0.4" })[0].code === 0);
  // A sharp corner goes further than the sides: this one almost three times as far.
  const tip = stl(prism([[1, 128], [40, 113], [40, 143]], 2));
  check(sliced(tip, { xy_contour_compensation: "0.3" })[0].code === 0);
  check(sliced(tip, { xy_contour_compensation: "0.5" })[0].code === 1);
  check(sliced(stl(prism([[10, 128], [40, 113], [40, 143]], 2)), { xy_contour_compensation: "2" })[0].code === 0);
  check(sliced(model, { xy_hole_compensation: "2.1" })[0].code === 1);
  // Two blocks that grow together are one, and a wall thinner than what is taken away is gone.
  const two = (gap: number, change: string) => {
    const text = gcode(stl([...box(100, 100, 0, 110, 110, 2), ...box(110 + gap, 100, 0, 120, 110, 2)]), { xy_contour_compensation: change });
    return new Print(text).lines.filter(l => l.layer === 5 && l.feature === "Outer wall" && l.a[0] > 109 && l.a[0] < 111 && l.a[1] > 104 && l.a[1] < 106).length;
  };
  check(two(0.3, "0.2") === 0);
});

test("slice skirt", () => {
  const cube = stl(box(100, 100, 0, 120, 120, 2));
  const line = 0.5 - 0.2 * (1 - Math.PI / 4);
  const p = new Print(gcode(cube, { skirt_loops: "2", skirt_distance: "3", skirt_height: "2", skirt_speed: "70" }));
  const skirt = firstLayer(p, "Skirt");
  check(Math.abs(min(skirt.map(l => l.a[0])) - (97 - 1.5 * line)) < 0.003 && p.lines[0]!.feature === "Skirt");
  check(
    same(new Set(p.lines.filter(l => l.feature === "Skirt").map(l => l.layer)), new Set([0, 1])) &&
      same(new Set(p.lines.filter(l => l.feature === "Skirt" && l.layer).map(l => round(l.speed))), new Set([70])),
  );
  // Corners are round: nothing is further away than the lines are.
  const away = (q: Point) => Math.hypot(Math.max(100 - q[0], q[0] - 120, 0), Math.max(100 - q[1], q[1] - 120, 0));
  check(skirt.every(l => {
    const d = away(l.a);
    return 3 + line / 2 - 0.05 < d && d < 3 + 1.5 * line + 0.003;
  }));
  // As many loops as the filament needs.
  const long = firstLayer(new Print(gcode(cube, { skirt_loops: "1", skirt_distance: "3", min_skirt_length: "20" })), "Skirt");
  const used = sum(long.map(l => l.feed));
  check(20 < used && used < 25);
  check(sliced(stl(box(1, 100, 0, 20, 120, 2)), { skirt_loops: "1", skirt_distance: "3" })[1] === undefined);
  check(sliced(stl(box(1, 100, 0, 20, 120, 2)))[1]);
});

test("slice skirt keeps away", () => {
  // A block that is wider from the third layer on: a high skirt goes round all of it.
  const step = stl([...box(100, 100, 0, 110, 110, 0.4), ...box(90, 90, 0.4, 120, 120, 2)]);
  const p = new Print(gcode(step, { skirt_loops: "2", skirt_distance: "2", skirt_height: "5" }));
  check(p.lines.filter(l => l.feature === "Skirt").flatMap(l => [l.a, l.b]).every(([x, y]) => !(89 < x && x < 121 && 89 < y && y < 121)));
  // The place that is left out is between two corners of the skirt or the brim.
  const long = stl(box(10, 30, 0, 110, 50, 2));
  const out = "40x20,60x20,60x29,40x29";
  for (const extra of [
    { skirt_loops: "1", skirt_distance: "5" },
    { brim_type: "outer_only", brim_width: "5" },
    { skirt_loops: "1", skirt_distance: "3", brim_type: "outer_only", brim_width: "5" },
  ] as Settings[])
    check(sliced(long, { bed_exclude_area: out, ...extra })[1] === undefined && sliced(long, extra)[1], extra);
  check(sliced(long, { bed_exclude_area: out })[1]);
  // What the printer measures stays on the plate.
  const text = gcode(stl(box(0, 0, 0, 20, 20, 1)), {
    skirt_distance: "2",
    machine_start_gcode: "M109 S225\\nG29 X{first_layer_print_min[0]} I{first_layer_print_size[0]}",
  });
  check(text.includes("G29 X0 I22\n"));
});

test("slice brim", () => {
  // A frame with a hole.
  const frame = stl([...box(100, 100, 0, 130, 130, 2), ...box(108, 108, 0, 122, 122, 2, true)]);
  const line = 0.5 - 0.2 * (1 - Math.PI / 4);
  for (const [kind, outer, inner] of [
    ["outer_only", true, false],
    ["inner_only", false, true],
    ["outer_and_inner", true, true],
    ["no_brim", false, false],
  ] as const) {
    const p = new Print(gcode(frame, { brim_type: kind, brim_width: "3", brim_object_gap: "0.1" }));
    const xs = firstLayer(p, "Brim").map(l => l.a[0]);
    check(xs.some(x => x < 100) === outer && xs.some(x => 108 < x && x < 122) === inner, kind);
    if (outer) check(Math.abs(max(xs.filter(x => x < 100)) - (99.9 - line / 2)) < 0.003 && Math.abs(min(xs) - (99.9 - 5.5 * line)) < 0.003);
    check(!p.lines.some(l => l.layer && l.feature === "Brim"));
  }
  // The skirt goes round the brim.
  const p = new Print(gcode(frame, { brim_type: "outer_only", brim_width: "3", skirt_loops: "1", skirt_distance: "2" }));
  check(Math.abs(min(firstLayer(p, "Skirt").map(l => l.a[0])) - (100 - 6 * line - 2 - line / 2)) < 0.003);
});

test("slice brim only at sharp corners", () => {
  const line = 0.5 - 0.2 * (1 - Math.PI / 4);
  const ears = (tris: readonly Triangle[], c: Settings = {}) => firstLayer(new Print(gcode(stl(tris), { brim_type: "brim_ears", brim_width: "5", brim_object_gap: "0.1", ...c })), "Brim").flatMap(l => [l.a, l.b]);
  const plate = box(100, 100, 0, 140, 140, 2);
  const corners = [100, 140].flatMap(x => [100, 140].map(y => [x, y] as Point));
  const all = ears(plate);
  // Each of them is round, and next to the part.
  for (const c of corners) {
    const near = all.filter(p => dist(p, c) < 6).map(p => dist(p, c));
    check(near.length > 50 && Math.abs(max(near) - (5 - line / 2)) < 0.02, c, max(near));
  }
  check(all.every(p => corners.some(c => dist(p, c) < 5)));
  const beside = all.map(([x, y]) => Math.max(100 - x, x - 140, 100 - y, y - 140));
  check(Math.abs(min(beside) - (0.1 + line / 2)) < 0.003, min(beside));
  // A corner with more than the angle has none, and neither has one in a hole.
  check(ears(plate, { brim_ears_max_angle: "80" }).length === 0);
  const frame = [...plate, ...box(108, 108, 0, 132, 132, 2, true)];
  check(ears(frame).every(([x, y]) => x < 108 || x > 132 || y < 108 || y > 132));
  // What stands in the hole has some of its own, if that is wanted.
  const two = [...frame, ...box(115, 115, 0, 125, 125, 2)];
  const middle = (p: Point[]) => p.filter(([x, y]) => 108 < x && x < 132 && 108 < y && y < 132).length;
  check(middle(ears(two)) > 0 && middle(ears(two, { brim_ears_outer_only: "1" })) === 0);
  // From the corners of a thin frame nothing gets into it then, and a thin bar has ears at its ends.
  const thin = [...plate, ...box(101, 101, 0, 139, 139, 2, true)];
  const within = (p: Point[]) => p.filter(([x, y]) => 101 < x && x < 139 && 101 < y && y < 139).length;
  check(within(ears(thin)) > 0 && within(ears(thin, { brim_ears_outer_only: "1" })) === 0);
  const bar = ears(box(100, 100, 0, 130, 100.8, 2));
  check(min(bar.map(p => p[0])) < 96 && max(bar.map(p => p[0])) > 134 && !bar.some(([x]) => 106 < x && x < 124));
  check(same(JSON.parse(sliced(stl(plate), { brim_type: "brim_ears", brim_width: "5", brim_ears_max_angle: "90.5", brim_ears_detection_length: "0" })[0].out).ignored, []));
});

test("slice brim only where it is needed", () => {
  function edge(tris: readonly Triangle[]): [Point[], string[]] {
    const [r, text] = sliced(stl(tris), { brim_type: "auto_brim" });
    check(r.code === 0 && text !== undefined, r.err);
    return [firstLayer(new Print(text), "Brim").map(l => l.a), JSON.parse(r.out).ignored];
  }
  const at = (x: number, y: number, a: number, b: number, h: number) => box(x, y, 0, x + a, y + b, h);
  for (const size of [[20, 20, 20], [10, 10, 50], [150, 150, 3], [3, 3, 1]] as [number, number, number][])
    check(same(edge(at(50, 50, ...size)), [[], []]), size);
  for (const [size, want] of [[[3, 3, 10], 3], [[5, 5, 20], 4], [[10, 10, 120], 7], [[2, 40, 80], 7]] as [[number, number, number], number][]) {
    const [got, ignored] = edge(at(100, 100, ...size));
    // An even number of lines, so up to two more.
    const width = 100 - min(got.map(([x]) => x));
    check(want - 0.6 < width && width < want + 0.9 && ignored.length === 0, [size, got]);
  }
  // Only the thin one of two, but a neighbour in the way gets it too.
  check(max(edge([...at(100, 100, 5, 5, 20), ...at(150, 100, 20, 20, 20)])[0].map(([x]) => x)) < 111);
  check(max(edge([...at(100, 100, 5, 5, 20), ...at(110, 100, 20, 20, 20)])[0].map(([x]) => x)) > 133);
  // Four thin legs under one table stand well.
  const legs = [100, 140].flatMap(x => [100, 140].flatMap(y => at(x, y, 4, 4, 30)));
  check(same(edge([...legs, ...box(100, 100, 30, 144, 144, 33)])[0], []));
  // With a wide gap as well, and something thin in the corner of an L is not a part of it.
  const text = gcode(stl([...at(100, 100, 3, 3, 10), ...at(112, 95, 20, 20, 20)]), { brim_type: "auto_brim", brim_object_gap: "7" });
  check(!firstLayer(new Print(text), "Brim").flatMap(l => [l.a, l.b]).some(([x, y]) => 112 < x && x < 132 && 95 < y && y < 115));
  check(edge([...at(100, 100, 50, 10, 10), ...at(100, 100, 10, 50, 10), ...at(130, 130, 4, 4, 60)])[0].length > 0);
  // A skirt round it may not fit either.
  for (const [x, c] of [[4.5, {}], [6, { skirt_loops: "2", skirt_distance: "3" }]] as [number, Settings][]) {
    const [r, out] = sliced(stl(at(x, 100, 5, 5, 20)), { brim_type: "auto_brim", ...c });
    check(r.code === 0 && out !== undefined && same(JSON.parse(r.out).ignored, ["brim_type"]) && firstLayer(new Print(out), "Brim").length === 0, r);
  }
  // At the side of the plate there is no room for it, and the report says so.
  check(same(edge(at(0, 100, 5, 5, 20)), [[], ["brim_type"]]));
});

test("slice slows down on overhangs", () => {
  // One side of a block leans out, the others are straight.
  function lean(shift: number) {
    const a: Point[] = [[100, 100], [120, 100], [120, 120], [100, 120]];
    const b: Point[] = [[100, 100], [120 + shift * 20, 100], [120 + shift * 20, 120], [100, 120]];
    return stl(block([...a.map(([x, y]): Corner => [x, y, 0]), ...b.map(([x, y]): Corner => [x, y, 4])]));
  }
  for (const [shift, want, fan] of [[0.05, 200, false], [0.14, 150, false], [0.238, 45, true], [0.376, 18, true], [0.5, 50, true]] as const) {
    const p = new Print(gcode(lean(shift), HANG));
    for (const layer of [5, 12]) {
      const right = 120 + shift * (layer + 0.5) - 0.21;
      for (const l of p.lines)
        if (l.layer === layer && l.feature === "Outer wall" && dist(l.a, l.b) > 1) {
          if (Math.min(l.a[0], l.b[0]) > right - 0.01) check(Math.abs(l.speed - want) < 1 && (l.fan === 255) === fan, [shift, l]);
          else if (Math.max(l.a[0], l.b[0]) < 110) check(l.speed === 200 && l.fan < 255, [shift, l]);
        }
    }
  }
});

test("slice hanging wall only where it hangs", () => {
  // The front of the upper block reaches over the lower one.
  const data = stl([...box(100, 100, 0, 130, 120, 2), ...box(100, 98, 2, 110, 120, 4)]);
  let p = new Print(gcode(data, HANG));
  const slow = p.lines.filter(l => l.layer === 10 && l.feature.endsWith("wall") && l.speed < 100);
  check(
    slow.length > 0 &&
      slow.every(l => Math.max(l.a[1], l.b[1]) < 100.2 && l.speed < 51 && l.fan === 255) &&
      sum(slow.filter(l => round(l.speed) === 50).map(l => dist(l.a, l.b))) > 20,
  );
  check(p.lines.filter(l => l.layer === 12 && l.feature.endsWith("wall") && l.speed < 100).length === 0);
  // A thin wall is drawn on its outline, but it does not hang. On the plate it is too thin for a line, so it has a foot.
  const thin = stl([...box(100, 99, 0, 120, 102, 0.4), ...box(100, 100, 0.4, 120, 100.3, 2), ...box(110, 90, 1, 118, 95, 2)]);
  p = new Print(gcode(thin, HANG));
  check(p.lines.filter(l => l.layer === 5 && l.feature === "Outer wall" && l.a[1] > 99).every(l => l.speed === 200));
});

test("bridge takes the short way", () => {
  // Two walls 6 mm apart and 40 long, with a roof: the lines go from one to the other and lie on both.
  const room = [...box(-20, -5, 0, 20, -3, 4), ...box(-20, 3, 0, 20, 5, 4), ...box(-20, -5, 4, 20, 5, 6)];
  for (const angle of [0, 20, 45, 63, 117])
    for (const [option, want] of [[undefined, angle + 90], ["30", 30]] as const) {
      const p = new Print(gcode(stl(turned(room, angle)), { bridge_angle: option }));
      const lines = p.lines.filter(l => l.feature === "Bridge");
      check(same(new Set(lines.map(l => l.layer)), new Set([20])));
      const long = lines.filter(l => dist(l.a, l.b) > 6);
      const off = long.map(l => Math.abs(mod((Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI - want + 90, 180) - 90));
      check(long.length > (option ? 0 : 40) && max(off) < 0.1, [angle, option, max(off)]);
    }
  // A bridge does not go on behind a narrow top surface.
  const parts = [...box(100, 100, 0, 120, 120, 4), ...box(130, 100, 0, 140, 120, 4), ...box(100, 100, 4, 140, 120, 4.2)];
  const p = new Print(gcode(stl([...parts, ...box(100, 100, 4.2, 119.2, 120, 6.2), ...box(120, 100, 4.2, 140, 120, 6.2)])));
  check(min(p.lines.filter(l => l.feature === "Bridge").flatMap(l => [l.a[0], l.b[0]])) > 119);
  const plastic = (c: Settings = {}) => sum(new Print(gcode(stl(turned(room, 0)), c)).lines.filter(l => l.feature === "Bridge").map(l => l.feed));
  check(Math.abs(plastic({ bridge_flow: "0.8" }) / plastic() - 0.8) < 0.001);
});

test("slice tells the time", () => {
  const data = stl(box(100, 100, 0, 140, 140, 6));
  const [r, text] = sliced(data);
  check(text !== undefined, r.err);
  const told = [...text.matchAll(/^M73 P(\d+) R(\d+)$/gm)].map((m): [number, number] => [Number(m[1]), Number(m[2])]);
  const sorted = told.toSorted((a, b) => a[0] - b[0] || b[1] - a[1]);
  check(told[0]![0] === 0 && same(told.at(-1), [100, 0]) && same(told, sorted) && told.length > 90);
  const seconds: number = JSON.parse(r.out).seconds;
  check(Math.abs(told[0]![1] * 60 - seconds) <= 31);
  const [, h, m, s] = text.match(/total estimated time: (?:(\d+)h )?(?:(\d+)m )?(\d+)s$/m)!;
  check(Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s) === seconds);
  // Speeding up takes time, so it is more than the length over the speed.
  const plain = sum(new Print(text).times);
  check(plain < seconds && seconds < 2 * plain, [plain, seconds]);
  check(!gcode(data, { disable_m73: "1" }).includes("M73 P"));
  // A move of 100 mm at 100 mm/s with 1000 mm/s² takes 1.1 s from stop to stop, and waiting takes as long as it says.
  const limits: Settings = { machine_max_jerk_x: "0", machine_max_jerk_y: "0", machine_max_jerk_z: "0", machine_max_jerk_e: "0" };
  const more = "\\nM204 S1000\\nG90\\nG1 X0 Y0 F6000" + "\\nG1 X100\\nG1 X0".repeat(50) + "\\nG4 S7\\nM400 P3000\\nG3 X0 Y0 I50 J0 F600";
  const [base, longer] = ["", more].map(m => report(data, { machine_start_gcode: "G28" + m, ...limits }).seconds as number) as [number, number];
  check(Math.abs(longer - base - (110 + 10 + 0.1 * Math.PI * 100)) < 2, longer - base);
  // A slow Y does not matter to a move along X.
  for (const [axis, want] of [["Y", 0], ["X", 90]] as const) {
    const start = "G28\\nG90\\nG1 X0 Y0 F6000" + `\\nG1 ${axis === "Y" ? "X" : "Y"}100\\nG1 X0 Y0`.repeat(5);
    const time = (machine_start_gcode: string, machine_max_speed_y: string) =>
      report(data, { machine_start_gcode, machine_max_speed_y, ...limits }).seconds as number;
    const times = ["500", "10"].map(v => time(start, v)) as [number, number];
    const baseTimes = ["500", "10"].map(v => time("G28", v)) as [number, number];
    check(Math.abs(times[1] - baseTimes[1] - (times[0] - baseTimes[0]) - want) < 3, [axis, times, baseTimes]);
  }
  // Nothing is told where the printer may not read it.
  const start = "M622 J1\\nG4 S200\\nG4 S200\\nM623\\nM620 S0A\\nG4 S200\\nG4 S200\\nM621 S0A";
  const out = gcode(table(), { machine_start_gcode: start, wipe_distance: "5" });
  for (const [a, b] of [["M622 J1", "M623"], ["M620 S0A", "M621 S0A"], ["; WIPE_START", "; WIPE_END"]] as const)
    check(out.split(a).length - 1 > 0 && !out.split(a + "\n").slice(1).some(piece => piece.split(b + "\n")[0]!.includes("M73 P")), a);
  check(out.split("M73 P100").length - 1 === 1);
});
