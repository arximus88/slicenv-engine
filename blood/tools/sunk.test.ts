// SPDX-License-Identifier: AGPL-3.0-or-later
// Ceilings with a hole: where the hole gets its shape, each corner has lines of its own direction.
import { expect, test } from "bun:test";
import { Print, dist, stl, type Corner, type Line, type Point, type Triangle } from "../../tools/gcode";
import { box, gcode } from "../../tools/tests/scene";

/** A hole with `n` corners. */
function hole(n: number, r: number, z0: number, z1: number, x: number, y: number, turn: number): Triangle[] {
  const at = (i: number, z: number): Corner => [x + r * Math.cos(turn + (2 * Math.PI * i) / n), y + r * Math.sin(turn + (2 * Math.PI * i) / n), z];
  return Array.from({ length: n }, (_, i): Triangle[] => [
    [at(i + 1, z0), at(i, z0), at(i, z1)],
    [at(i + 1, z0), at(i, z1), at(i + 1, z1)],
    [[x, y, z0], at(i, z0), at(i + 1, z0)],
    [[x, y, z1], at(i + 1, z1), at(i, z1)],
  ]).flat();
}

function away(q: Point, l: Line): number {
  const [x, y] = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
  const t = Math.min(1, Math.max(0, ((q[0] - l.a[0]) * x + (q[1] - l.a[1]) * y) / (x * x + y * y || 1)));
  return Math.hypot(q[0] - l.a[0] - x * t, q[1] - l.a[1] - y * t);
}

test("each corner at a screw hole has its own bridge", () => {
  let loose = 0;
  let bridges = 0;
  for (const n of [4, 6, 64]) {
    for (const turn of [0, 0.3, 0.8]) {
      const model = stl([...box(100, 100, 0, 124, 124, 8), ...hole(64, 8, 0, 4, 112, 112, 0), ...hole(n, 4.8, 4, 8, 112.6, 112, turn)]);
      const p = new Print(gcode(model, { wall_loops: "1", sparse_infill_density: "100%", counterbore_hole_bridging: "partiallybridge" }));
      const below = p.lines.filter(l => l.layer === 21);
      for (const l of p.lines) {
        if (l.layer !== 22 || l.feature !== "Bridge" || dist(l.a, l.b) < 1) continue;
        bridges += dist(l.a, l.b);
        if ([l.a, l.b].some(q => !below.some(o => away(q, o) < 0.6))) loose += dist(l.a, l.b);
      }
    }
  }
  expect(bridges).toBeGreaterThan(100);
  expect(loose).toBeLessThan(0.1 * bridges);
});

test("the lines beside a slot begin at its edge", () => {
  let loose = 0;
  let bridges = 0;
  for (const turn of [0.05, 0.2, 0.37, 0.64, 0.93]) {
    const model = stl([...box(100, 100, 0, 124, 124, 8), ...hole(4, 8, 0, 4, 112, 112, turn), ...hole(64, 1.9, 4, 8, 112.6, 112, 0)]);
    const p = new Print(gcode(model, { wall_loops: "1", sparse_infill_density: "100%", counterbore_hole_bridging: "partiallybridge" }));
    for (const k of [20, 21]) {
      const below = p.lines.filter(l => l.layer === k - 1);
      for (const l of p.lines) {
        if (l.layer !== k || l.feature !== "Bridge" || dist(l.a, l.b) < 1) continue;
        bridges += dist(l.a, l.b);
        // A line that is half on another one has a bend where they meet, over nothing.
        if ([l.a, l.b].some(q => !below.some(o => away(q, o) < 0.6))) loose += dist(l.a, l.b);
      }
    }
  }
  expect(bridges).toBeGreaterThan(1000);
  expect(loose).toBeLessThan(0.002 * bridges);
});
