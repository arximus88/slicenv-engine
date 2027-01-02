// SPDX-License-Identifier: AGPL-3.0-or-later
// Visible walls that change their speed slowly from layer to layer.
import { expect, test } from "bun:test";
import { Print, max, stl, type Triangle } from "../../tools/gcode";
import { box, gcode, type Settings } from "../../tools/tests/scene";

const EVEN: Settings = { wall_speed_change: "5" };
/** A wide block with a thin post on it that has to cool, and a wide plate on that. */
const post = (from: number, to: number): Triangle[] => [...box(80, 80, 0, 140, 140, from), ...box(105, 105, from, 113, 113, to), ...box(104, 104, to, 114, 114, to + 4)];

const walls = (p: Print): number[] => {
  const out: number[] = [];
  for (const l of p.lines) if (l.feature === "Outer wall") out[l.layer] = Math.max(out[l.layer] ?? 0, l.speed);
  return out;
};
const jump = (v: number[]) => max(v.slice(2).map((s, i) => Math.max(s / v[i + 1]!, v[i + 1]! / s)));

test("the visible wall does not get slow from one layer to the next", () => {
  const model = stl(post(12, 20));
  const [plain, even] = [new Print(gcode(model)), new Print(gcode(model, EVEN))];
  expect(jump(walls(plain))).toBeGreaterThan(2);
  expect(jump(walls(even))).toBeLessThan(1.055);
  // No wall is faster than before, and none is slower than it has to be.
  const [a, b] = [walls(plain), walls(even)];
  expect(b.every((s, k) => s <= a[k]! + 0.02)).toBe(true);
  expect(b[2]).toBe(a[2]!);
  expect(Math.min(...b.slice(1))).toBeCloseTo(Math.min(...a.slice(1)), 1);
  // The lines inside are as fast as ever, and each layer has its time to cool.
  const inside = (p: Print, k: number) => max(p.lines.filter(l => l.layer === k && l.feature === "Inner wall").map(l => l.speed));
  expect(inside(even, 58)).toBe(inside(plain, 58));
  expect(even.times.slice(1, -1).every((t, k) => t > Math.min(plain.times[k + 1]!, 5.9) - 0.05)).toBe(true);
  // All is in the same places.
  const places = (p: Print) => p.lines.map(l => `${l.layer} ${l.feature} ${l.a} ${l.b} ${l.feed}`).join("\n");
  expect(places(even) === places(plain)).toBe(true);
});

test("walls are even where the engine goes on to the next layers", () => {
  // It plans 512 layers at a time.
  for (const at of [500, 512, 520]) expect(jump(walls(new Print(gcode(stl(post(at * 0.2, at * 0.2 + 4)), EVEN))))).toBeLessThan(1.055);
});

test("even walls are off by default", () => {
  const model = stl(post(4, 8));
  expect(gcode(model, { wall_speed_change: "0" }) === gcode(model)).toBe(true);
});
