// SPDX-License-Identifier: AGPL-3.0-or-later
// Vase mode: a bottom, and then one wall that goes up all the time.
import { Print, check, dist, max, min, pairs, range, same, stl, sum, type Corner, type Triangle } from "../gcode";
import { box, gcode, report, sliced, test, type Settings } from "./scene";

const VASE: Settings = { spiral_mode: "1", bottom_shell_layers: "3", bottom_shell_thickness: "0", slow_down_for_layer_cooling: "0", layer_change_gcode: "", time_lapse_gcode: "" };
const cube = stl(box(100, 100, 0, 120, 120, 4));

/** A solid with 24 sides, as wide as \`r\` at the height z. */
function turned(r: (z: number) => number, high: number): Uint8Array {
  const n = 24, steps = range(0, high + 1);
  const at = (i: number, z: number): Corner => [110 + r(z) * Math.cos((2 * Math.PI * i) / n), 110 + r(z) * Math.sin((2 * Math.PI * i) / n), z];
  const out: Triangle[] = [];
  for (const i of range(0, n)) {
    out.push([[110, 110, 0], at(i + 1, 0), at(i, 0)], [[110, 110, high], at(i, high), at(i + 1, high)]);
    for (const [a, b] of pairs(steps)) out.push([at(i, a), at(i + 1, a), at(i + 1, b)], [at(i, a), at(i + 1, b), at(i, b)]);
  }
  return stl(out);
}

const spiral = (model: Uint8Array, c: Settings = {}) => new Print(gcode(model, { ...VASE, ...c }), { rising: 3 });

test("slice prints a vase in one go", () => {
  const text = gcode(cube, VASE);
  const print = new Print(text, { rising: 3 });
  const wall = print.lines.filter(l => l.layer >= 3);
  check(wall.every(l => l.feature === "Outer wall") && print.lines.some(l => l.layer === 2 && l.feature !== "Outer wall"));
  // Each line starts where the last one ends, and none goes down.
  for (const [a, b] of pairs(wall)) check(dist(a.b, b.a) < 1e-9 && b.z >= a.z, a, b);
  check(max(wall.map(l => l.z)) === 4 && min(wall.map(l => l.z)) < 0.7);
  // After the bottom the filament is never pulled back, and nothing moves without plastic.
  const up = text.split("; CHANGE_LAYER");
  check(up.slice(5, -1).every(l => !/^G1 (?!.*E\d)/m.test(l) && !/E-/.test(l)), up[6]);
  // Once round for each layer, and once more at the end. The first round and the last one have half the plastic.
  const layers = range(3, 20).map(k => sum(wall.filter(l => l.layer === k).map(l => l.feed)));
  const usual = layers[5]!;
  check(Math.abs(layers[0]! / usual - 0.5) < 0.02 && Math.abs(layers[16]! / usual - 1.5) < 0.02, layers);
  check(layers.slice(1, -1).every(v => Math.abs(v / usual - 1) < 0.01), layers);
  const more = spiral(cube, { spiral_starting_flow_ratio: "0.5", spiral_finishing_flow_ratio: "0.5" }).lines;
  check(Math.abs(sum(more.filter(l => l.layer === 3).map(l => l.feed)) / usual - 0.75) < 0.02);
  check(Math.abs(sum(more.filter(l => l.layer === 19).map(l => l.feed)) / usual - 1.75) < 0.02);
});

test("slice does not stop a vase when the layer changes", () => {
  const still = gcode(cube, { ...VASE, layer_change_gcode: "G92 E0\\nSET_PRINT_STATS_INFO CURRENT_LAYER=[layer_num]\\nM117 [layer_num]" });
  check(still.includes("CURRENT_LAYER=7"));
  const usual = spiral(cube).lines.filter(l => l.layer > 3), same_ = new Print(still, { rising: 3 }).lines.filter(l => l.layer > 3);
  check(same(same_.map(l => [l.a, l.b, l.z, l.feed]), usual.map(l => [l.a, l.b, l.z, l.feed])));
  check(still.split("; CHANGE_LAYER").slice(5, -1).every(l => !/E-/.test(l)));
  // After a real move the nozzle comes back to where it was, with the filament back in place.
  const away = spiral(cube, { layer_change_gcode: "G1 Z50 F9000\\nG1 X10 Y10" }).lines.filter(l => l.layer > 3);
  for (const k of range(5, 20)) {
    const end = away.findLast(l => l.layer === k - 1)!.b, start = away.find(l => l.layer === k)!.a;
    check(dist(end, start) < 0.01, k, end, start);
  }
  // Without a closed bottom there is one wall from the plate on, and a skirt only if there should be one.
  const open = new Print(gcode(cube, { ...VASE, bottom_shell_layers: "0", skirt_loops: "1", skirt_height: "0" }), { rising: 1 }).lines;
  check(open.every(l => l.feature === "Outer wall"));
});

test("slice makes a smooth vase without a step to the side", () => {
  const cone = turned(z => 8 + z / 2, 8);
  // How often the nozzle goes straight outwards, and not along the wall.
  const step = (c: Settings) => {
    const r = spiral(cone, c).lines.filter(l => l.layer > 4 && l.layer < 39);
    const from = (p: number[]) => Math.hypot(p[0]! - 110, p[1]! - 110);
    check(from(r.at(-1)!.b) > from(r[0]!.a) + 2);
    return r.filter(l => from(l.b) - from(l.a) > 0.7 * dist(l.a, l.b) && dist(l.a, l.b) > 0.03).length;
  };
  check(step({}) > 20 && step({ spiral_mode_smooth: "1", spiral_mode_max_xy_smoothing: "200%" }) < 3, step({}), step({ spiral_mode_smooth: "1" }));
});

test("slice fills what is inside a vase only at the bottom", () => {
  // A cup: its inner side is left out.
  const cup = stl([...box(100, 100, 0, 120, 120, 1), ...box(100, 100, 1, 120, 102, 4), ...box(100, 118, 1, 120, 120, 4), ...box(100, 102, 1, 102, 118, 4), ...box(118, 102, 1, 120, 118, 4)]);
  const wall = spiral(cup).lines.filter(l => l.layer > 5);
  check(wall.every(l => max([0, 1].map(i => Math.abs(l.a[i]! - 110))) > 9.7));
});

test("slice refuses what is no vase", () => {
  // A tip that is too small for a wall is only left out.
  const tip = spiral(turned(z => 8 - z, 8)).lines;
  check(max(tip.map(l => l.z)) > 7 && max(tip.map(l => l.z)) < 7.9, max(tip.map(l => l.z)));
  const no = (model: Uint8Array, c: Settings = {}) => sliced(model, { ...VASE, ...c })[0];
  check(no(stl([...box(100, 100, 0, 120, 120, 2), ...box(100, 100, 2, 105, 120, 4), ...box(115, 100, 2, 120, 120, 4)])).err.includes("several parts"));
  check(no(stl(box(100, 100, 0, 120, 120, 0.4))).code === 1);
  check(same(report(cube, { ...VASE, wall_loops: "3", enable_support: "1", seam_slope_type: "all", ironing_type: "top" }).ignored, []));
});
