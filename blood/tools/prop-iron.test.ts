// SPDX-License-Identifier: AGPL-3.0-or-later
// Ironing of supports: `ENGINE=build/slicenv-engine-blood bun test ./blood/tools/prop-iron.test.ts`.
import { expect, test } from "bun:test";
import { Print, max, min, stl, sum, type Line, type Triangle } from "../../tools/gcode";
import { box, gcode, report, SUPPORT, type Settings } from "../../tools/tests/scene";

const PLAIN: Settings = { ...SUPPORT, support_interface_top_layers: "2", support_top_z_distance: "0.2", support_object_xy_distance: "0.35" };
const IRON: Settings = { ...PLAIN, support_ironing: "1", support_ironing_flow: "10%", support_ironing_spacing: "0.15", ironing_speed: "30" };
// A leg with two shelves beside each other: one from 4 mm on, and one from 6 mm on.
const SHELVES: Triangle[] = [...box(100, 100, 0, 110, 120, 8), ...box(110, 100, 4, 125, 120, 8), ...box(85, 100, 6, 100, 120, 8)];
const KINDS = ["normal(auto)", "tree(auto)"];

const all = (text: string) => new Print(text).lines;
const irons = (lines: Line[]) => lines.filter(l => l.feature === "Ironing");
const layersOf = (lines: Line[]) => [...new Set(lines.map(l => l.layer))].sort((a, b) => a - b);

test("only the highest layer of a support is ironed", () => {
  for (const support_type of KINDS) {
    const lines = irons(all(gcode(stl(SHELVES), { ...IRON, support_type })));
    // One layer stays free under each shelf.
    expect(layersOf(lines)).toEqual([18, 28]);
    for (const [layer, from, to] of [[18, 110, 126], [28, 84, 100]] as const) {
      const x = lines.filter(l => l.layer === layer).flatMap(l => [l.a[0], l.b[0]]);
      expect(min(x)).toBeGreaterThan(from);
      expect(max(x)).toBeLessThan(to);
      expect(max(x) - min(x)).toBeGreaterThan(8);
    }
    expect(lines.every(l => Math.abs(l.speed - 30) < 0.01)).toBe(true);
  }
});

test("it goes across the lines of the support and has a tenth of their plastic", () => {
  const lines = all(gcode(stl(SHELVES), IRON)).filter(l => l.layer === 18);
  const long = (l: Line) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
  const way = (l: Line) => Math.sign((l.b[0] - l.a[0]) * (l.b[1] - l.a[1]));
  const skin = lines.filter(l => l.feature === "Support interface" && long(l) > 2);
  const iron = irons(lines).filter(l => long(l) > 2);
  expect(new Set(skin.map(way)).size).toBe(1);
  expect(new Set(iron.map(way))).toEqual(new Set([-way(skin[0]!)]));
  const feed = sum(iron.map(l => l.feed)) / sum(iron.map(long));
  expect(feed / ((0.15 * 0.2 * 0.1 * 0.98) / (Math.PI * 0.875 ** 2))).toBeCloseTo(1, 1);
});

test("nothing else changes", () => {
  for (const support_type of KINDS) {
    const plain = gcode(stl(SHELVES), { ...PLAIN, support_type });
    expect(gcode(stl(SHELVES), { ...IRON, support_type, support_ironing: "0" }) === plain).toBe(true);
    const rest = (text: string) => all(text).filter(l => l.feature !== "Ironing").map(l => `${l.layer} ${l.feature} ${[l.a, l.b].map(String).sort()}`).sort().join("\n");
    expect(rest(gcode(stl(SHELVES), { ...IRON, support_type })) === rest(plain)).toBe(true);
  }
  // Without a skin there is nothing to iron, and without a support neither.
  for (const none of [{ support_interface_top_layers: "0" }, { enable_support: "0" }] as Settings[])
    expect(irons(all(gcode(stl(SHELVES), { ...IRON, ...none })))).toEqual([]);
});

test("the top of the part and the support are ironed each in its own way", () => {
  const lines = irons(all(gcode(stl(SHELVES), { ...IRON, ironing_type: "top", ironing_flow: "20%", ironing_spacing: "0.3", ironing_inset: "0.21" })));
  expect(layersOf(lines)).toEqual([18, 28, 39]);
  const feed = (layer: number) => {
    const mine = lines.filter(l => l.layer === layer && Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) > 2);
    return sum(mine.map(l => l.feed)) / sum(mine.map(l => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1])));
  };
  expect(feed(39) / feed(18)).toBeCloseTo(4, 1);
});

test("each object irons its own support", () => {
  const two = [...SHELVES, ...SHELVES.map(t => t.map(([x, y, z]) => [x + 60, y, z]) as Triangle)];
  const text = gcode(stl(two, two.map((_, i) => (i < SHELVES.length ? 1 : 2))), { ...IRON, printer_model: "Bambu Lab A1" });
  const blocks = text.split("; CHANGE_LAYER")[19]!.split("; start printing object").slice(1);
  expect(blocks.length).toBe(2);
  for (const b of blocks) expect(b.split("; stop printing object")[0]!.includes("; FEATURE: Ironing")).toBe(true);
});

test("another pattern is said to be ignored", () => {
  const ignored = (more: Settings) => report(stl(SHELVES), { ...IRON, ...more }).ignored;
  expect(ignored({})).toEqual([]);
  expect(ignored({ support_ironing_pattern: "concentric" })).toEqual(["support_ironing_pattern"]);
  expect(ignored({ support_ironing_pattern: "concentric", support_ironing: "0" })).toEqual([]);
});
