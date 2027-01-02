// SPDX-License-Identifier: AGPL-3.0-or-later
// The walls of `preview` against exact ones: `ENGINE=build/slicenv-engine-blood bun test ./blood/tools/accuracy.test.ts`.
// With `SHOW=1` it says how far off they are.
import { describe, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ask, inFolder } from "../../tools/tests/scene";
import type { Point } from "../../tools/gcode";
import { follow, inset, judge, METRICS, model, plan, rect, ring, shell, stl, type Case } from "./exact";

// One side leans in by about 4.5 mm per mm of height, the opposite one hangs out.
const LEANING = [shell(ring(5, 15, 104.3, 97.1), ring(5, 9, 111.7, 98.2))];
// Leaning faces are flat only up to f32, and the diagonals of their triangles cross the low and high
// layers nearer to a corner than the wall's own corner moves. Moving such a point turns the wall back.
const BOSS = [shell(ring(4, 2, 171.3, 163.7), ring(4, 1.5, 171.4, 163.6))];
const STEP: Point[] = [[-5, -4], [5, -4], [5, 4], [0.3, 4], [0.3, 4.012], [-0.3, 4.012], [-0.3, 4], [-5, 4]];
const CHAMFER: Point[] = [[-5, -4], [4.9, -4], [5, -3.9], [5, 4], [-5, 4]];
const [PIN, FIN] = [rect(100.1, 50.2, 0.3, 0.3), rect(101, 50.2, 10, 0.3)];
const CASES: Case[] = [
  model("leaning walls", 3, LEANING),
  model("odd heights", 3, LEANING, 251, 151, 451),
  model("small leaning boss", 2, BOSS),
  model("720 diagonals", 0.6, [shell(ring(720, 40, 120.3, 118.7, 0.1))]),
  model("facets and hole", 0.8, [
    shell(ring(256, 12, 0.0123, -0.0377), ring(256, 11, 0.0123, -0.0377)),
    shell(ring(256, 5, 0.0123, -0.0377).toReversed()),
  ]),
  model("12 um step", 0.6, [shell(STEP)]),
  model("0.1 mm chamfer", 0.6, [shell(CHAMFER, undefined, inset(rect(-5, -4, 10, 8), 0.21))]),
  model("thin details", 0.6, [shell(PIN, undefined, PIN), shell(FIN, undefined, FIN), shell(rect(101, 52, 1, 1))]),
];

describe("walls are exact:", () => {
  for (const c of CASES)
    test(c.name, () =>
      inFolder(d => {
        const [file, out] = [join(d, "m.stl"), join(d, "o.gcode")];
        writeFileSync(file, stl(c));
        const r = ask(["preview", file, out, "--first-layer", `${c.first}`, "--layer", `${c.layer}`, "--width", `${c.width}`]);
        expect([r.code, r.err]).toEqual([0, ""]);
        const [problems, worst] = judge(c, readFileSync(out, "utf8"));
        if (process.env.SHOW) for (const m of METRICS) console.log(`${c.name}, ${plan(c).length} layers, ${m}: ${worst[m]!.error.toExponential(1)} mm, limit ${worst[m]!.limit.toExponential(1)}`);
        expect(JSON.parse(r.out).open_chains).toBe(0);
        expect(problems).toEqual([]);
        expect(Object.keys(worst).sort()).toEqual(METRICS.toSorted());
        for (const m of METRICS) expect(worst[m]!.ratio <= 1 ? "" : `${m} is off by ${worst[m]!.error} at ${worst[m]!.where}`).toBe("");
      }),
    );
});

test("the measure sees what is wrong", () => {
  const square = rect(0, 0, 10, 10);
  expect(follow(square, square)).toEqual([0, 0, 1]);
  // Another start and a point more are fine, a corner less is not.
  expect(follow([[10, 0], [10, 4], [10, 10], [0, 10], [0, 0]], square)).toEqual([0, 0, 1]);
  const [far, cut, laps] = follow([[0, 0], [10, 0], [10, 10]], square);
  expect([Math.round(far * 1000), cut, laps]).toEqual([7071, 1, 1]);
  expect(follow([...square, ...square], square)[2]).toBe(2);
  expect(follow(square.toReversed(), square)[2]).toBe(-1);
  // A way back of 2 mm along a side.
  expect(follow([[0, 0], [6, 0], [4, 0], [10, 0], [10, 10], [0, 10]], square)).toEqual([1, 0, 1]);
});
