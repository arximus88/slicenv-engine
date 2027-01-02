// SPDX-License-Identifier: AGPL-3.0-or-later
// Ironing of the top: `ENGINE=build/slicenv-engine-blood bun test ./blood/tools/iron.test.ts`.
import { expect, test } from "bun:test";
import { Print, max, min, stl, sum, type Line } from "../../tools/gcode";
import { box, gcode, prism, sliced, type Settings } from "../../tools/tests/scene";

const IRON: Settings = { ironing_type: "top", ironing_flow: "10%", ironing_spacing: "0.15", ironing_inset: "0.21", ironing_speed: "30", slow_down_for_layer_cooling: "0" };
// A step: 20 x 20 mm up to 2 mm, and 8 of them up to 3 mm.
const STEP = stl([...box(100, 100, 0, 120, 120, 2), ...box(100, 100, 2, 108, 120, 3)]);

const irons = (text: string) => new Print(text).lines.filter(l => l.feature === "Ironing");
const layersOf = (lines: Line[]) => [...new Set(lines.map(l => l.layer))].sort((a, b) => a - b);

test("ironing goes over what is seen from above and not over its edge", () => {
  const lines = irons(gcode(STEP, IRON));
  expect(layersOf(lines)).toEqual([9, 14]);
  for (const [layer, from, to] of [[9, 108, 119.79], [14, 100.21, 107.79]] as const) {
    const mine = lines.filter(l => l.layer === layer);
    const [x, y] = [0, 1].map(i => mine.flatMap(l => [l.a[i]!, l.b[i]!]));
    expect(min(x!)).toBeGreaterThan(from - 0.01);
    expect(min(x!)).toBeLessThan(from + 0.1);
    expect(max(x!)).toBeLessThan(to + 0.01);
    expect(max(x!)).toBeGreaterThan(to - 0.1);
    expect(min(y!)).toBeGreaterThan(100.2);
    expect(max(y!)).toBeLessThan(119.8);
    expect(mine.every(l => Math.abs(l.speed - 30) < 0.01)).toBe(true);
    // A tenth of the plastic of a layer, and a little for the ways along the edge.
    const want = (to - from) * 19.58 * 0.2 * 0.1 * 0.98 / (Math.PI * 0.875 ** 2);
    const got = sum(mine.map(l => l.feed));
    expect(got / want).toBeGreaterThan(0.97);
    expect(got / want).toBeLessThan(1.08);
  }
});

test("ironing comes last and changes nothing else", () => {
  const [plain, text] = [gcode(STEP, { ...IRON, ironing_type: "no ironing" }), gcode(STEP, IRON)];
  expect(plain === gcode(STEP, { slow_down_for_layer_cooling: "0" })).toBe(true);
  const lines = (t: string) => new Print(t).lines.filter(l => l.feature !== "Ironing").map(l => `${l.layer} ${l.feature} ${[l.a, l.b].map(String).sort()}`).sort().join("\n");
  expect(lines(text) === lines(plain)).toBe(true);
  for (const layer of text.split("; CHANGE_LAYER").slice(1)) {
    const names = [...layer.matchAll(/^; FEATURE: (.*)$/gm)].map(m => m[1]).filter(n => n !== "Custom");
    if (names.includes("Ironing")) expect(names.indexOf("Ironing")).toBe(names.length - 1);
  }
});

test("only the last layer is ironed if asked", () => {
  expect(layersOf(irons(gcode(STEP, { ...IRON, ironing_type: "topmost" })))).toEqual([14]);
  // Of two objects each has its own last one.
  const tris = [...box(100, 100, 0, 110, 110, 2), ...box(130, 100, 0, 140, 110, 3), ...box(130, 100, 3, 134, 110, 4)];
  const two = stl(tris, tris.map((_, i) => (i < 12 ? 1 : 2)));
  const text = gcode(two, { ...IRON, ironing_type: "topmost", printer_model: "Bambu Lab A1" });
  const lines = irons(text);
  expect(text.includes("M624")).toBe(true);
  expect(layersOf(lines)).toEqual([9, 19]);
  expect(max(lines.filter(l => l.layer === 9).map(l => l.a[0]))).toBeLessThan(110);
  expect(layersOf(irons(gcode(two, { ...IRON, printer_model: "Bambu Lab A1" })))).toEqual([9, 14, 19]);
});

test("ironing follows its angle", () => {
  const way = (more: Settings) => {
    const all = irons(gcode(STEP, { ...IRON, ...more })).filter(l => l.layer === 14);
    const long = all.reduce((a, b) => (Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]) > Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) ? a : b));
    return Math.round((((Math.atan2(long.b[1] - long.a[1], long.b[0] - long.a[0]) * 180) / Math.PI + 360) % 180) / 5) * 5 % 180;
  };
  expect(way({})).toBe(45);
  expect(way({ ironing_angle: "90" })).toBe(135);
  expect(way({ ironing_angle: "90", ironing_angle_fixed: "1" })).toBe(90);
  expect(way({ ironing_angle: "0", ironing_angle_fixed: "1" })).toBe(0);
});

test("steps narrower than a line are not ironed", () => {
  const slope = stl([...prism([[100, 100], [120, 100], [120, 120], [100, 120]], 1), ...box(100.3, 100.3, 1, 119.7, 119.7, 2)]);
  expect(layersOf(irons(gcode(slope, IRON)))).toEqual([9]);
});

test("what ironing does not know is said", () => {
  const ignored = (more: Settings) => JSON.parse(sliced(STEP, { ...IRON, ...more })[0].out).ignored;
  expect(ignored({})).toEqual([]);
  expect(ignored({ ironing_pattern: "concentric", ironing_fan_speed: "50" }).sort()).toEqual(["ironing_fan_speed", "ironing_pattern"]);
  expect(ignored({ ironing_type: "solid" })).toEqual(["ironing_type"]);
  expect(ignored({ ironing_type: "no ironing", ironing_pattern: "concentric" })).toEqual([]);
  expect(sliced(STEP, { ...IRON, ironing_spacing: "0" })[0].code).toBe(1);
  // The filament has the last word.
  const own = irons(gcode(STEP, { ...IRON, filament_ironing_speed: "55", filament_ironing_flow: "nil" }));
  expect(own.every(l => Math.abs(l.speed - 55) < 0.01)).toBe(true);
});
