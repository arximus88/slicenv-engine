// SPDX-License-Identifier: AGPL-3.0-or-later
// Walls that hang over have a name of their own, and what stands on tiny feet gets a brim.
import { expect, test } from "bun:test";
import { Print, dist, stl, sum, type Corner, type Line, type Triangle } from "../../tools/gcode";
import { HANG, block, box, firstLayer, gcode, type Settings } from "../../tools/tests/scene";

const long = (lines: Line[]) => sum(lines.map(l => dist(l.a, l.b)));

/** A block whose right side goes outwards by `step` mm in each layer. */
function lean(step: number): Uint8Array {
  const at = (x: number, z: number): Corner[] => [[100, 100, z], [x, 100, z], [x, 120, z], [100, 120, z]];
  return stl(block([...at(120, 0), ...at(120 + 20 * step, 4)]));
}

test("half a line over nothing is an overhang, less is not", () => {
  // The lines are 0.42 mm wide.
  for (const [step, name] of [[0.1, false], [0.18, false], [0.25, true], [0.4, true]] as const) {
    const p = new Print(gcode(lean(step), HANG));
    for (const feature of ["Outer wall", "Inner wall"]) {
      const on = p.lines.filter(l => l.layer === 10 && l.feature === feature);
      const side = on.filter(l => Math.min(l.a[0], l.b[0]) > 120.2 && Math.abs(l.a[0] - l.b[0]) < 0.01);
      expect(long(side)).toBeGreaterThan(18);
      if (feature === "Outer wall") expect(side.every(l => l.over === name)).toBe(true);
      // The other three sides stand upright.
      expect(on.some(l => l.over && Math.max(l.a[0], l.b[0]) < 110)).toBe(false);
    }
  }
});

test("the name ends with the overhang", () => {
  const text = gcode(lean(0.25), HANG);
  const names = [...text.matchAll(/^; FEATURE: (.*)$/gm)].map(m => m[1]!);
  names.forEach((n, i) => { if (n === "Overhang wall") expect(names[i + 1]).toMatch(/^(Outer|Inner) wall$/); });
  expect(names).toContain("Overhang wall");
});

test("tiny feet far apart get a brim, and wide ones or a low thing do not", () => {
  const brim = (tris: readonly Triangle[], c: Settings = {}) => long(firstLayer(new Print(gcode(stl(tris), { brim_type: "auto_brim", ...c })), "Brim"));
  const on = (size: number, height: number) => [[100, 100], [135, 100], [118, 130]].flatMap(([x, y]) => box(x!, y!, 0, x! + size, y! + size, height));
  const top = (height: number) => box(100, 100, height, 145, 140, height + 3);
  expect(brim([...on(2, 15), ...top(15)])).toBeGreaterThan(300);
  expect(brim([...on(6, 15), ...top(15)])).toBe(0);
  expect(brim(on(2, 1.6))).toBe(0);
});
