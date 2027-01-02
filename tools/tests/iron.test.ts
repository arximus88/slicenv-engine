// SPDX-License-Identifier: AGPL-3.0-or-later
// Ironing: the nozzle goes over what is seen from above once more, with hardly any plastic.
import { Print, check, max, min, same, stl, sum } from "../gcode";
import { box, gcode, report, sliced, test, type Settings } from "./scene";

const IRON: Settings = { ironing_type: "top", ironing_flow: "10%", ironing_spacing: "0.15", ironing_inset: "0.21", ironing_speed: "30", slow_down_for_layer_cooling: "0" };
// A step: 20 x 20 mm up to 2 mm, and 8 of them up to 3 mm.
const step = stl([...box(100, 100, 0, 120, 120, 2), ...box(100, 100, 2, 108, 120, 3)]);
const irons = (c: Settings = {}) => new Print(gcode(step, { ...IRON, ...c })).lines.filter(l => l.feature === "Ironing");
const layers = (c: Settings = {}) => [...new Set(irons(c).map(l => l.layer))];

test("slice irons what is seen from above", () => {
  check(same(layers(), [9, 14]) && same(layers({ ironing_type: "topmost" }), [14]) && same(layers({ ironing_type: "no ironing" }), []));
  const mine = irons().filter(l => l.layer === 9);
  const x = mine.flatMap(l => [l.a[0]!, l.b[0]!]);
  check(Math.abs(min(x) - 108) < 0.1 && Math.abs(max(x) - 119.79) < 0.1, min(x), max(x));
  const want = (11.79 * 19.58 * 0.02 * 0.98) / (Math.PI * 0.875 ** 2);
  check(Math.abs(sum(mine.map(l => l.feed)) / want - 1) < 0.08 && mine.every(l => Math.abs(l.speed - 30) < 0.01), sum(mine.map(l => l.feed)) / want);
  check(irons({ filament_ironing_speed: "55", filament_ironing_flow: "nil" }).every(l => Math.abs(l.speed - 55) < 0.01));
  check(sum(irons({ filament_ironing_flow: "20%" }).map(l => l.feed)) > 1.9 * sum(irons().map(l => l.feed)));
});

test("slice irons at its own speed, and only what is closed", () => {
  // Its own speed on the first layer and where the layer has to cool, and nothing over an open top.
  const sheet = new Print(gcode(stl(box(100, 100, 0, 104, 104, 0.2)), { ...IRON, slow_down_for_layer_cooling: "1", slow_down_layer_time: "30", elefant_foot_compensation: "0.5" })).lines.filter(l => l.feature === "Ironing");
  check(sheet.length > 0 && sheet.every(l => Math.abs(l.speed - 30) < 0.01) && min(sheet.map(l => l.a[0]!)) > 100.6, sheet[0]);
  check(irons({ top_shell_layers: "0", top_shell_thickness: "0" }).length === 0);
});

test("slice says what it does not know of ironing", () => {
  check(same(report(step, IRON).ignored, []));
  check(same(report(step, { ...IRON, ironing_pattern: "concentric", ironing_fan_speed: "50" }).ignored.toSorted(), ["ironing_fan_speed", "ironing_pattern"]));
  check(same(report(step, { ...IRON, ironing_type: "solid" }).ignored, ["ironing_type"]));
  check(sliced(step, { ...IRON, ironing_spacing: "0" })[0].code === 1);
});
