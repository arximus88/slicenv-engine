// SPDX-License-Identifier: AGPL-3.0-or-later
// Ways round other parts: `ENGINE=build/slicenv-engine-blood bun test ./blood/tools/round.test.ts`.
import { expect, test } from "bun:test";
import { stl, type Point, type Triangle } from "../../tools/gcode";
import { box, gcode, SUPPORT, type Settings } from "../../tools/tests/scene";

type Rect = [number, number, number, number];
const AROUND: Settings = { travel_around: "1.5" };

// Towers on both sides of one end of a long bar: its middle is far away, so it is printed first or last.
const spots: Rect[] = [
  [60, 70, 70, 80], [80, 70, 90, 80], [100, 70, 110, 80],
  [55, 90, 235, 96],
  [60, 106, 70, 116], [80, 106, 90, 116], [100, 106, 110, 116],
];
const tower = ([x0, y0, x1, y1]: Rect, z = 4) => box(x0, y0, 0, x1, y1, z);
const plate = (rects: Rect[], z = 4): Uint8Array => stl(rects.flatMap(r => tower(r, z)));
const labelled = (rects: Rect[]) => stl(rects.flatMap(r => tower(r)), rects.flatMap((r, i) => tower(r).map(() => i + 1)));

/** The ways between two printed lines, each with all its corners, and the printed lines. */
function ways(text: string): { way: Point[]; layer: number }[] {
  const out: { way: Point[]; layer: number }[] = [];
  let way: Point[] = [];
  let at: Point | undefined;
  let layer = -1;
  // The end G-code is the printer's own.
  for (const line of text.slice(0, text.lastIndexOf("; FEATURE")).split("\n")) {
    if (line.startsWith("; CHANGE_LAYER")) layer++;
    const g = /^G[0-3] .*?(?=.*[XY])/.exec(line);
    if (!g) continue;
    const num = (c: string) => Number(new RegExp(`${c}(-?[0-9.]+)`).exec(line)?.[1] ?? NaN);
    const to: Point = [num("X"), num("Y")];
    if (Number.isNaN(to[0])) to[0] = at![0];
    if (Number.isNaN(to[1])) to[1] = at![1];
    if (num("E") > 0) {
      if (way.length > 1) out.push({ way, layer });
      way = [];
    } else {
      if (!way.length && at) way.push(at);
      way.push(to);
    }
    at = to;
  }
  return out;
}
const points = (way: Point[]): Point[] =>
  way.slice(1).flatMap((b, i) => {
    const a = way[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1));
    return Array.from({ length: n + 1 }, (_, k): Point => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  });
const within = (p: Point, r: Rect, room: number) => p[0] > r[0] - room && p[0] < r[2] + room && p[1] > r[1] - room && p[1] < r[3] + room;
/** How many ways come nearer than `room` to a part where they neither start nor end. */
const over = (text: string, rects: Rect[], room: number) =>
  ways(text).filter(({ way }) =>
    rects.some(r => !within(way[0]!, r, 2) && !within(way[way.length - 1]!, r, 2) && points(way).some(p => within(p, r, room))),
  ).length;

test("the nozzle goes round the other parts", () => {
  const text = gcode(plate(spots), AROUND);
  expect(over(gcode(plate(spots)), spots, 0)).toBeGreaterThan(10);
  // The corners of the fence are cut off a little, and the wall is half a line inside.
  expect(over(text, spots, 0.8)).toBe(0);
  // Only the ways are different.
  const lines = (t: string) => t.split("\n").filter(l => /^G[1-3] .*E[0-9]/.test(l) && /[XY]/.test(l)).length;
  expect(lines(text)).toBe(lines(gcode(plate(spots))));
});

test("the nozzle leaves a part on its nearest side", () => {
  const bars: Rect[] = [0, 1, 2, 3, 4].map(i => [40, 60 + 12 * i, 200, 65 + 12 * i]);
  const inside = (text: string) => {
    let n = 0;
    for (const { way } of ways(text)) {
      const of = (p: Point) => bars.findIndex(r => within(p, r, 0));
      if (of(way[0]!) !== of(way[way.length - 1]!)) n += points(way).filter(p => of(p) >= 0).length * 0.1;
    }
    return n;
  };
  const [straight, round] = [gcode(plate(bars)), gcode(plate(bars), AROUND)].map(inside);
  expect(straight! > 500).toBe(true);
  expect(round! < straight! / 5).toBe(true);
});

test("the ways stay on the plate and out of its forbidden corner", () => {
  // Past the end of the bar there is no room, or it is forbidden, and then there is none past the other end.
  for (const [area, shut] of [["54x60,256x60,256x120,54x120", ""], ["50x60,256x60,256x120,50x120", "50x86,54x86,54x100,50x100"], ["54x60,236x60,236x120,54x120", ""]] as const) {
    const text = gcode(plate(spots), { ...AROUND, printable_area: area, bed_exclude_area: shut });
    const edges = area.split(",").map(p => p.split("x").map(Number));
    const [x0, y0, x1, y1] = [edges[0]![0]!, edges[0]![1]!, edges[2]![0]!, edges[2]![1]!];
    for (const { way } of ways(text).slice(1))
      for (const p of points(way)) {
        expect(p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1).toBe(true);
        if (shut) expect(within(p, [50, 86, 54, 100], 0)).toBe(false);
      }
  }
});

test("objects that the printer may leave out are gone round, too", () => {
  const conf: Settings = { printer_model: "Bambu Lab A1" };
  const [straight, round] = [gcode(labelled(spots), conf), gcode(labelled(spots), { ...conf, ...AROUND })];
  expect(round!.includes("M624")).toBe(true);
  expect(over(straight!, spots, 0)).toBeGreaterThan(10);
  expect(over(round!, spots, 0.8)).toBe(0);
});

test("supports are gone round", () => {
  // Three tables beside each other, each on one leg with a support under the rest.
  const table = (x: number): Triangle[] => [...box(x, 100, 0, x + 6, 106, 6), ...box(x, 100, 6, x + 20, 106, 8)];
  const model = stl([40, 80, 120, 160].flatMap(table));
  for (const type of ["normal(auto)", "tree(auto)"]) {
    const conf: Settings = { ...SUPPORT, support_type: type };
    // What is printed of each table on a layer below its top, but for its leg.
    const props = [40, 80, 120, 160].map((x): Rect => [x + 7.5, 100.5, x + 19, 105.5]);
    const low = (text: string) => over(text.split("; CHANGE_LAYER").slice(0, 25).join("; CHANGE_LAYER") + "; FEATURE", props, 0);
    expect(low(gcode(model, { ...conf, ...AROUND })) <= low(gcode(model, conf))).toBe(true);
    expect(low(gcode(model, { ...conf, ...AROUND }))).toBe(0);
  }
});

test("without the setting nothing changes", () => {
  expect(gcode(plate(spots), { travel_around: "0" }) === gcode(plate(spots))).toBe(true);
  // One part has nothing to go round.
  expect(gcode(plate([[60, 60, 90, 90]]), AROUND) === gcode(plate([[60, 60, 90, 90]]))).toBe(true);
});
