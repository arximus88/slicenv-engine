// SPDX-License-Identifier: AGPL-3.0-or-later
// Wider inner walls: `ENGINE=build/slicenv-engine-blood bun test ./blood/tools/spread.test.ts`.
import { expect, test } from "bun:test";
import { Print, pairs, stl, sum, type Line, type Point } from "../../tools/gcode";
import { gcode, prism, type Settings } from "../../tools/tests/scene";

const WIDE: Settings = { wall_generator: "arachne", elefant_foot_compensation: "0", wall_loops: "2", slow_down_for_layer_cooling: "0" };
// A frame whose walls get thicker from 1.7 to 2.3 mm, so that only a part of the gap goes to the inner walls.
const FRAME = stl([
  ...prism([[100, 100], [140, 100], [140, 140], [100, 140]], 2),
  ...prism([[101.7, 102], [102.3, 138], [138, 138], [138, 102]].map(([x, y]): Point => [x!, y!]), 2),
]);

/** The inner walls of a layer, each piece with the filament for a millimetre of it. */
const pieces = (text: string, layer: number) =>
  new Print(text).lines.filter(l => l.layer === layer && l.feature === "Inner wall").map(l => ({ l, feed: l.feed / Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) }));
const long = (l: Line) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
const used = (text: string, layer: number) => sum(new Print(text).lines.filter(l => l.layer === layer).map(l => l.feed));

test("the walls are wider only beside a narrow gap, whichever way they go", () => {
  const at = (text: string) => {
    // How much filament there is at each place beside the sloping side.
    const all = pieces(text, 4).filter(p => long(p.l) > 0.5);
    return [103, 112, 121, 135].map(y =>
      all.filter(({ l }) => Math.max(l.a[0], l.b[0]) < 102.5 && Math.min(l.a[1], l.b[1]) <= y && Math.max(l.a[1], l.b[1]) >= y).map(p => p.feed).sort(),
    );
  };
  const [there, back] = ["auto", "cw"].map(d => at(gcode(FRAME, { ...WIDE, wall_direction: d })));
  expect(there!.map(a => a.length)).toEqual([2, 2, 2, 2]);
  there!.forEach((a, i) => a.forEach((f, j) => expect(Math.abs(f / back![i]![j]! - 1)).toBeLessThan(0.02)));
  // More and more, until the gap is wide enough for a line of its own. Both walls get the same.
  const usual = pieces(gcode(FRAME, { ...WIDE, wall_generator: "classic" }), 4)[0]!.feed;
  expect(there![0]![0]! / usual).toBeGreaterThan(1.1);
  expect(there![2]![0]! / usual).toBeGreaterThan(there![0]![0]! / usual + 0.1);
  expect(Math.abs(there![3]![0]! / usual - 1)).toBeLessThan(0.01);
  for (const [a, b] of there!) expect(Math.abs(a! / b! - 1)).toBeLessThan(0.05);
});

test("the plastic is the same with every kind of seam", () => {
  for (const more of [{}, { seam_position: "back" }, { seam_position: "random" }, { wall_sequence: "outer wall/inner wall" }, { wall_direction: "cw" }, { enable_arc_fitting: "1" }] as Settings[]) {
    const [wide, usual] = ["arachne", "classic"].map(g => gcode(FRAME, { ...WIDE, ...more, wall_generator: g }));
    expect(Math.max(...[...wide!.matchAll(/; LINE_WIDTH: ([\d.]+)/g)].map(m => +m[1]!))).toBeGreaterThan(0.5);
    for (const layer of [2, 3]) expect([more, Math.abs(used(wide!, layer) / used(usual!, layer) - 1) < 0.01]).toEqual([more, true]);
  }
});

test("each wall is still closed", () => {
  const at = pieces(gcode(FRAME, { ...WIDE, seam_gap: "0" }), 4).map(p => p.l);
  const ends = at.filter((l, i) => !at[i + 1] || Math.hypot(at[i + 1]!.a[0] - l.b[0], at[i + 1]!.a[1] - l.b[1]) > 0.002);
  const starts = at.filter((l, i) => !i || Math.hypot(at[i - 1]!.b[0] - l.a[0], at[i - 1]!.b[1] - l.a[1]) > 0.002);
  expect(ends.length).toBe(2);
  expect(starts.every((s, i) => Math.hypot(s.a[0] - ends[i]!.b[0], s.a[1] - ends[i]!.b[1]) < 0.002)).toBe(true);
});

test("classic walls stay as they are", () => {
  const text = gcode(FRAME, { ...WIDE, wall_generator: "classic" });
  const feeds = pieces(text, 4).filter(p => long(p.l) > 2).map(p => p.feed);
  expect(pairs(feeds).every(([a, b]) => Math.abs(a / b - 1) < 0.01)).toBe(true);
  expect(text.includes("; FEATURE: Gap infill")).toBe(true);
});
