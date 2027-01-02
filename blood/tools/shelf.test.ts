// SPDX-License-Identifier: AGPL-3.0-or-later
// Shelves in the air without a support. What one shelf looks like is tested in tools/tests/print.test.ts.
import { expect, test } from "bun:test";
import { Print, max, stl, type Triangle } from "../../tools/gcode";
import { SUPPORT, box, gcode, sliced, type Settings } from "../../tools/tests/scene";

const ARCS: Settings = { ...SUPPORT, support_type: "tree(auto)", arc_overhangs: "1" };
const shelf = (x: number): Triangle[] => [...box(x, 100, 0, x + 10, 120, 6), ...box(x, 100, 6, x + 18, 120, 8)];

test("each object has its own shelf in its own block", () => {
  const tris = [...shelf(60), ...shelf(120)];
  const two = stl(tris, tris.map((_, i) => (i < 24 ? 1 : 2)));
  const [r, text] = sliced(two, { ...ARCS, printer_model: "Bambu Lab A1" });
  expect(JSON.parse(r.out).arcs).toBe(2);
  const layer = text!.split("; CHANGE_LAYER")[31]!;
  const blocks = layer.split("; start printing object").slice(1).map(b => b.split("; stop printing object")[0]!);
  expect(blocks.length).toBe(2);
  const places = blocks.map(b => {
    const waves = b.slice(b.indexOf("; FEATURE: Bridge"));
    expect(waves.length).toBeGreaterThan(1000);
    // Nothing of the object comes after its waves.
    expect(waves.match(/; FEATURE: /g)!.length).toBe(1);
    return [...waves.matchAll(/^G[123] X([\d.]+)[^\n]* E0?\.\d/gm)].map(m => +m[1]!);
  });
  const mine = places.map(x => [60, 120].filter(from => x.length > 50 && x.every(v => v > from && v < from + 18.1)));
  expect(mine.flat().sort((a, b) => a - b)).toEqual([60, 120]);
});

test("the fan is at full speed on a shelf and what is over it is slow", () => {
  // Without a fan for bridges, and too big to be slow for cooling.
  const p = new Print(gcode(stl(shelf(100)), { ...ARCS, enable_overhang_bridge_fan: "0", arc_overhang_speed: "3" }));
  const waves = p.lines.filter(l => l.layer === 30 && l.feature === "Bridge");
  expect(waves.length).toBeGreaterThan(50);
  expect(waves.every(l => l.fan === 255 && Math.abs(l.speed - 3) < 0.01)).toBe(true);
  const fastest = (k: number, from: number, to: number) => max(p.lines.filter(l => l.layer === k && [l.a, l.b].every(q => q[0] > from - 0.01 && q[0] < to + 0.01)).map(l => l.speed));
  for (const k of [31, 32, 33]) {
    expect(fastest(k, 108, 118)).toBeLessThanOrEqual(40.01);
    // Long lines are fast up to there.
    expect(fastest(k, 100, 108)).toBeGreaterThan(100);
  }
  expect(fastest(34, 108, 118)).toBeGreaterThan(40.01);
});

test("without a shelf nothing changes", () => {
  const model = stl([...box(100, 100, 0, 120, 120, 4), ...box(104, 104, 4, 112, 112, 8)]);
  expect(gcode(model, ARCS) === gcode(model, { ...ARCS, arc_overhangs: "0" })).toBe(true);
});
