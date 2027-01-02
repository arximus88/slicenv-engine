// SPDX-License-Identifier: AGPL-3.0-or-later
// Measures the G-code of `preview` against exact walls.
//
// Each model is made of closed shells whose corners run straight from a bottom ring to a top ring, so
// the exact section at any height is known without slicing, from the very f32 numbers in the STL. The
// exact wall is that section at the true middle of the layer, h/2 even where h is odd, moved half a line
// into the material with full mitres (no corner is sharper than 60 degrees, where protocol 1 caps them).
// Two kinds of shell state their wall outright: one thinner than a line is drawn along its own contour,
// as in protocol 1, and a chamfer too short to survive the move leaves the corner of the plain box.
//
// Only the printed text is measured. Where a contour starts, the order of contours and extra points on
// a straight edge don't matter.
import { dist, max, min, mod, pairs, stl as write, sum, area as closedArea, type Corner, type Point, type Triangle } from "../../tools/gcode";

export const TURN = 2 * Math.PI;
const FILAMENT = Math.PI * 0.875 ** 2; // mm²

// Five decimals put a vertex up to 7e-6 mm away, and f32 near 100 mm bends a flat wall by about as
// much again; a mitre makes both a little larger. The rest is left for the engine's own arithmetic.
const XY_LIMIT = 5e-5; // mm
// E has seven decimals, rounded either way. An engine may take lengths before or after it rounds XY:
// each vertex then changes the path by about 4e-6 mm at random, so n of them by 4e-6 * sqrt(n). The
// limit is six times that. An error that every move repeats grows with n and soon passes it.
const E_STEP = 1e-7; // mm of filament
const WALK = 2.5e-5; // mm of path
// A printed vertex this close along the wall counts as the corner; the smallest edge here is 0.012 mm.
const NEAR = 0.005;

export type Shell = { bottom: Point[]; top: Point[]; wall?: Point[] };
export type Case = { name: string; height: number; shells: Shell[]; first: number; layer: number; width: number };
/// A point of a wall: x, y, E, the exact E, and the moves since E was reset.
export type Step = [number, number, number, number, number];
export type Read = { z: number; values: Record<string, number>; walls: Step[][] };

// Models. A ring is a list of corners: anticlockwise round material, clockwise round a hole.

const rounded = (r: readonly Point[]) => r.map(([x, y]): Point => [Math.fround(x), Math.fround(y)]);
export const shell = (bottom: readonly Point[], top: readonly Point[] = bottom, wall?: readonly Point[]): Shell => ({
  bottom: rounded(bottom),
  top: rounded(top),
  ...(wall && { wall: rounded(wall) }),
});
/// A model with the usual layers, unless others are given.
export const model = (name: string, height: number, shells: Shell[], first = 200, layer = 200, width = 420): Case => ({ name, height, shells, first, layer, width });

/// A regular polygon; `wave` pushes every other corner out.
export const ring = (n: number, r: number, cx: number, cy: number, wave = 0, from = 0.3): Point[] =>
  Array.from({ length: n }, (_, i): Point => {
    const a = (TURN * (i + from)) / n;
    return [cx + (r + wave * (i % 2)) * Math.cos(a), cy + (r + wave * (i % 2)) * Math.sin(a)];
  });
export const rect = (x: number, y: number, w: number, h: number): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/// Where the lines of neighbouring edges meet after each moves `d` to its left.
export function inset(r: readonly Point[], d: number): Point[] {
  const normals = pairs(r, true).map(([a, b]): Point => [(a[1] - b[1]) / dist(a, b), (b[0] - a[0]) / dist(a, b)]);
  return r.map(([x, y], i): Point => {
    const [u, v] = [normals[mod(i - 1, r.length)]!, normals[i]!];
    const k = d / (1 + u[0] * v[0] + u[1] * v[1]);
    return [x + (u[0] + v[0]) * k, y + (u[1] + v[1]) * k];
  });
}

export function stl(c: Case): Uint8Array {
  const tris: Triangle[] = [];
  for (const s of c.shells) {
    const n = s.bottom.length;
    const [low, high] = ([[s.bottom, 0], [s.top, c.height]] as const).map(([r, z]) => r.map(([x, y]): Corner => [x, y, z])) as [Corner[], Corner[]];
    const [under, over] = [low, high].map(r => [0, 1, 2].map(k => sum(r.map(p => p[k]!)) / n) as Corner) as [Corner, Corner];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, top, d] = [low[i]!, low[j]!, high[j]!, high[i]!];
      tris.push([a, b, top], [a, top, d], [under, b, a], [over, d, top]);
    }
  }
  return write(tris);
}

// The exact answer.

/// The top and the height of each layer whose middle is inside the model.
export function plan(c: Case): [number, number][] {
  const out: [number, number][] = [];
  for (let top = c.first, h = c.first; (top - h / 2) / 1000 < Math.fround(c.height); top += c.layer, h = c.layer) out.push([top / 1000, h / 1000]);
  return out;
}

function exactWalls(c: Case, z: number): Point[][] {
  const t = z / Math.fround(c.height);
  return c.shells.map(s => s.wall ?? inset(s.bottom.map(([x, y], i): Point => [x + (s.top[i]![0] - x) * t, y + (s.top[i]![1] - y) * t]), c.width / 2000));
}

// The printed answer.

function decimal(text: string): number {
  if (!/^-?\d+(\.\d+)?$/.test(text)) throw new Error(`not a G-code number: ${text}`);
  return Number(text);
}

export function read(text: string): Read[] {
  const layers: Read[] = [];
  let at: Point = [NaN, NaN];
  let [e, fed, moves] = [0, 0, 0];
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith(";")) {
      const [, key, value] = /^;\s*([^:]*):?\s*(.*?)\s*$/.exec(line)!;
      if (key === "Z_HEIGHT") layers.push({ z: decimal(value!), values: {}, walls: [] });
      else if (key === "LAYER_HEIGHT" || key === "LINE_WIDTH") layers.at(-1)!.values[key] = decimal(value!);
      continue;
    }
    const [code, ...words] = line.split(";")[0]!.trim().split(/\s+/);
    if (code === "G91" || code === "M83") throw new Error(`${code}: protocol 1 is absolute`);
    if (code !== "G0" && code !== "G1" && code !== "G92") continue;
    const w: Record<string, number> = Object.fromEntries(words.map(t => [t[0], decimal(t.slice(1))]));
    if (code === "G92") {
      [e, fed, moves] = [w.E ?? e, w.E ?? fed, 0];
      continue;
    }
    const layer = layers.at(-1);
    if (w.Z !== undefined) layer!.values.nozzle = w.Z;
    if (w.X === undefined && w.Y === undefined) continue;
    const to: Point = [w.X ?? at[0], w.Y ?? at[1]];
    if (code === "G0") layer!.walls.push([]);
    else {
      fed += feed(dist(at, to), layer!.values.LAYER_HEIGHT!, layer!.values.LINE_WIDTH!);
      e = w.E ?? e;
      moves++;
    }
    layer!.walls.at(-1)!.push([...to, e, fed, moves]);
    at = to;
  }
  return layers.map(l => ({ ...l, walls: l.walls.filter(w => w.length > 1) }));
}

// Measuring.

const feed = (length: number, h: number, w: number) => (length * h * w) / FILAMENT;
const eLimit = (moves: number, h: number, w: number) => E_STEP + feed(WALK * Math.sqrt(moves), h, w);
const area = (r: readonly Point[]) => closedArea([...r, r[0]!]);
const boxOf = (r: readonly Point[]) => [min(r.map(p => p[0])), min(r.map(p => p[1])), max(r.map(p => p[0])), max(r.map(p => p[1]))];

/// How far `p` is from the line from `a` to `b`, and the part of it before the nearest point.
function off(p: Point, a: Point, b: Point): [number, number] {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const n = dx * dx + dy * dy;
  const t = n ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / n)) : 0;
  return [Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t];
}

/// Walks the printed ring round the exact one: the largest distance, the corners cut off, and the laps.
///
/// Each printed move is held against just the stretch of the exact wall it stands for, so a face that
/// is missing, doubled or out of order shows even if every printed point lies on the wall. A move
/// back along the wall counts as half its length: no steady walk along both rings stays closer.
export function follow(path: readonly Point[], exact: readonly Point[]): [number, number, number] {
  const n = exact.length;
  const edges = pairs(exact, true);
  const starts = [0];
  for (const [a, b] of edges) starts.push(starts.at(-1)! + dist(a, b));
  const total = starts.pop()!;
  let far = 0;
  const at = path.map(p => {
    let best: [number, number, number] = [Infinity, 0, 0];
    edges.forEach(([a, b], i) => {
      const [d, t] = off(p, a, b);
      if (d < best[0]) best = [d, t, i];
    });
    far = Math.max(far, best[0]);
    return (starts[best[2]]! + best[1] * dist(...edges[best[2]]!)) % total;
  });
  let [cut, walked] = [0, 0];
  at.forEach((from, k) => {
    const [a, b, end] = [path[k]!, path[(k + 1) % path.length]!, at[(k + 1) % at.length]!];
    const [ahead, back] = [mod(end - from, total), mod(from - end, total)];
    let [s, length] = [from, ahead];
    if (Math.abs(back - dist(a, b)) < Math.abs(ahead - dist(a, b))) {
      far = Math.max(far, back / 2);
      walked -= back;
      [s, length] = [end, back];
    } else walked += ahead;
    let i = starts.findIndex(x => x > s);
    if (i < 0) i = n;
    for (; ; i++) {
      const into = starts[i % n]! + total * Math.floor(i / n) - s;
      if (into >= length) break;
      far = Math.max(far, off(exact[i % n]!, a, b)[0]);
      if (into > NEAR && into < length - NEAR) cut++;
    }
  });
  return [far, cut, Math.round(walked / total)];
}

/// For each metric its worst error: how many times the limit, the error itself, the limit, and where.
export type Worst = Record<string, { ratio: number; error: number; limit: number; where: string }>;
export const METRICS = ["XY", "E path", "E wall"];

/// What is wrong with the structure, and the worst errors.
export function judge(c: Case, text: string): [string[], Worst] {
  const problems: string[] = [];
  const worst: Worst = {};
  const note = (metric: string, error: number, limit: number, where: string) => {
    if (!(error / limit <= (worst[metric]?.ratio ?? -1))) worst[metric] = { ratio: error / limit, error, limit, where };
  };
  const [layers, wanted] = [read(text), plan(c)];
  if (layers.length !== wanted.length) problems.push(`${layers.length} layers, not ${wanted.length}`);
  const width = c.width / 1000;
  wanted.slice(0, layers.length).forEach(([top, h], k) => {
    const layer = layers[k]!;
    const where = `Z ${top}`;
    const said = [layer.z, layer.values.nozzle, layer.values.LAYER_HEIGHT, layer.values.LINE_WIDTH];
    const meant = [top, top, h, width];
    if (!said.every((a, i) => a !== undefined && Math.abs(a - meant[i]!) <= 1e-9)) problems.push(`${where}: Z, nozzle, height, width are ${said}, not ${meant}`);
    const exact = exactWalls(c, top - h / 2);
    const walls = [...layer.walls];
    if (walls.length !== exact.length) problems.push(`${where}: ${walls.length} contours, not ${exact.length}`);
    exact.forEach((ideal, number) => {
      if (!walls.length) return;
      const name = `${where} contour ${number}`;
      const flat = (w: Step[]) => w.map((p): Point => [p[0], p[1]]);
      const away = walls.map(w => Math.hypot(...boxOf(flat(w)).map((v, i) => v - boxOf(ideal)[i]!)));
      const wall = walls.splice(away.indexOf(min(away)), 1)[0]!;
      const path = flat(wall);
      if (dist(path[0]!, path.at(-1)!) === 0) path.pop();
      else problems.push(`${name}: not closed`);
      const [far, cut, laps] = follow(path, ideal);
      if (area(path) * area(ideal) <= 0) problems.push(`${name}: runs the wrong way`);
      else if (laps !== 1) problems.push(`${name}: goes round ${laps} times`);
      if (cut) problems.push(`${name}: cuts off ${cut} of ${ideal.length} corners`);
      if (pairs(wall).some(([a, b]) => b[2] < a[2])) problems.push(`${name}: E goes back`);
      note("XY", far, XY_LIMIT, name);
      wall.slice(1).forEach(([, , e, fed, moves], i) => note("E path", Math.abs(e - fed), eLimit(moves, h, width), `${name} move ${i + 1}`));
      const around = sum(pairs(ideal, true).map(([a, b]) => dist(a, b)));
      note("E wall", Math.abs(wall.at(-1)![2] - wall[0]![2] - feed(around, h, width)), eLimit(wall.length - 1, h, width), name);
    });
  });
  return [problems, worst];
}
