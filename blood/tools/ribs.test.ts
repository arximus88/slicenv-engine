// SPDX-License-Identifier: AGPL-3.0-or-later
// Ribs under a roof: `ENGINE=build/slicenv-engine-blood bun test ./blood/tools/ribs.test.ts`.
import { expect, test } from "bun:test";
import { Print, dist, max, min, stl, sum, type Line, type Point, type Triangle } from "../../tools/gcode";
import { box, gcode, prism, sliced, turned, type Settings } from "../../tools/tests/scene";

const WIDE: Settings = { sparse_infill_pattern: "grid", sparse_infill_density: "5%" };
const RIBS: Settings = { ...WIDE, roof_span: "5" };
const hole: Point[] = [[115, 112], [115, 125], [128, 125], [128, 112]];
const MODELS: Record<string, Triangle[]> = {
  box: box(100, 100, 0, 150, 140, 16),
  turned: turned(box(-20, -25, 0, 20, 25, 16), 20),
  hole: [...box(100, 100, 0, 150, 140, 14), ...prism(hole, 14)],
  steps: [...box(100, 100, 0, 125, 140, 6), ...box(125, 100, 0, 150, 140, 18)],
  low: box(100, 100, 0, 150, 140, 3),
};

const near = (p: Point, l: Line) => {
  const [u, v] = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - l.a[0]) * u + (p[1] - l.a[1]) * v) / (u * u + v * v || 1)));
  return Math.hypot(l.a[0] + u * t - p[0], l.a[1] + v * t - p[1]);
};
const byLayer = (text: string) => {
  const out = new Map<number, Line[]>();
  for (const l of new Print(text).lines) out.set(l.layer, [...(out.get(l.layer) ?? []), l]);
  return out;
};
const along = (l: Line, step: number): Point[] => {
  const n = Math.max(1, Math.ceil(dist(l.a, l.b) / step));
  return Array.from({ length: n + 1 }, (_, i) => [l.a[0] + ((l.b[0] - l.a[0]) * i) / n, l.a[1] + ((l.b[1] - l.a[1]) * i) / n]);
};

/** The longest way of a bridge over sparse infill where nothing is below it. */
function longest(layers: Map<number, Line[]>): number {
  let most = 0;
  for (const [k, lines] of layers)
    for (const l of lines.filter(l => l.feature === "Internal Bridge")) {
      let way = 0;
      for (const p of along(l, 0.25)) {
        way = min((layers.get(k - 1) ?? []).map(b => near(p, b))) < 0.45 ? 0 : way + 0.25;
        most = Math.max(most, way);
      }
    }
  return most;
}

test("ribs hold the first solid lines every so often", () => {
  for (const [name, model] of Object.entries(MODELS)) {
    if (name === "low") continue;
    const [wide, ribs] = [WIDE, RIBS].map(s => longest(byLayer(gcode(stl(model), s))));
    expect([name, wide! > 8]).toEqual([name, true]);
    expect([name, ribs! <= 5]).toEqual([name, true]);
  }
});

test("no rib is printed over nothing", () => {
  for (const [name, model] of Object.entries(MODELS))
    for (const lean of [45, 60]) {
      // As far as it may lean, and the width of a line.
      const most = 0.2 * Math.tan((lean * Math.PI) / 180) + 0.1;
      const layers = byLayer(gcode(stl(model), { ...RIBS, lightning_overhang_angle: String(lean) }));
      for (const [k, lines] of layers) {
        const below = layers.get(k - 1);
        if (!below) continue;
        for (const l of lines.filter(l => l.feature === "Sparse infill"))
          for (const p of along(l, 0.5)) {
            const far = min(below.map(b => near(p, b)));
            // Where a rib starts, its first piece is a little longer, but still beside a wall or across a line of the grid.
            const wall = () => min(lines.filter(o => o.feature === "Inner wall").map(o => near(p, o))) < 0.85;
            const held = far <= most || min(lines.filter(o => o !== l && Math.abs((o.b[0] - o.a[0]) * (l.b[0] - l.a[0]) + (o.b[1] - o.a[1]) * (l.b[1] - l.a[1])) < 0.9 * dist(o.a, o.b) * dist(l.a, l.b)).map(o => near(p, o))) < 0.7 || wall();
            if (!held) throw new Error(`${name} ${lean} layer ${k} at ${p}: ${far}`);
          }
      }
    }
});

test("ribs take far less plastic than a dense grid, and nothing far from a roof", () => {
  const tall = stl(box(100, 100, 0, 150, 140, 40));
  const sparse = (s: Settings) => new Print(gcode(tall, s)).lines.filter(l => l.feature === "Sparse infill");
  const [wide, ribs, dense] = [WIDE, RIBS, { ...WIDE, sparse_infill_density: "15%" }].map(sparse);
  const long = (l: Line[]) => sum(l.map(l => dist(l.a, l.b)));
  expect(long(ribs!) < 0.55 * long(dense!)).toBe(true);
  const at = (l: Line[], k: number) => l.filter(l => l.layer === k).map(l => `${[l.a, l.b]}`).sort().join(" ");
  for (const k of [20, 60, 100]) expect(at(ribs!, k) === at(wide!, k)).toBe(true);
  expect(max(ribs!.map(l => l.layer))).toBe(max(wide!.map(l => l.layer)));
});

test("without the setting nothing changes, and what it does not fit is said", () => {
  const model = stl(MODELS.steps!);
  expect(gcode(model, { ...RIBS, roof_span: "0" }) === gcode(model, WIDE)).toBe(true);
  // These lines are closer already.
  expect(gcode(model, { sparse_infill_density: "40%", sparse_infill_pattern: "grid", roof_span: "5" }) === gcode(model, { sparse_infill_density: "40%", sparse_infill_pattern: "grid" })).toBe(true);
  const ignored = (s: Settings) => JSON.parse(sliced(model, s)[0].out).ignored;
  expect(ignored(RIBS)).toEqual([]);
  expect(ignored({ ...RIBS, sparse_infill_pattern: "gyroid" })).toEqual(["roof_span"]);
});
