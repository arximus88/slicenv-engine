// SPDX-License-Identifier: AGPL-3.0-or-later
// Writes the STL and reads the G-code of the tests.

export type Point = [number, number];
export type Corner = [number, number, number];
export type Triangle = [Corner, Corner, Corner];

/// Fails the test, and says what it saw.
export function check(good: unknown, ...seen: unknown[]): asserts good {
  if (!good) throw new Error(seen.length ? seen.map(s => (typeof s === "string" ? s : Bun.inspect(s, { depth: 4 })).slice(0, 2000)).join(" ") : "this does not hold");
}

export const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
export const sum = (all: Iterable<number>) => {
  let out = 0;
  for (const a of all) out += a;
  return out;
};
/// The biggest and the smallest, of however many there are. Without any there is an error, as nothing would be tested.
export const max = (all: Iterable<number>) => ends(all)[1];
export const min = (all: Iterable<number>) => ends(all)[0];
function ends(all: Iterable<number>): [number, number] {
  let low = Infinity;
  let high = -Infinity;
  for (const a of all) {
    low = Math.min(low, a);
    high = Math.max(high, a);
  }
  if (low > high) throw new Error("there is nothing to compare");
  return [low, high];
}
/// What is left over after dividing, never negative.
export const mod = (a: number, b: number) => ((a % b) + b) % b;
export const round = (a: number, digits = 0) => Math.round(a * 10 ** digits) / 10 ** digits;
/// Each one with the next one; with `closed` the last one with the first one, too.
export const pairs = <T>(all: readonly T[], closed = false): [T, T][] =>
  all.slice(0, closed ? undefined : -1).map((a, i) => [a, all[(i + 1) % all.length]!]);
export const range = (from: number, to?: number) => Array.from({ length: Math.max(0, to === undefined ? from : to - from) }, (_, i) => (to === undefined ? i : from + i));
/// Whether two values have the same content.
export const same = (a: unknown, b: unknown) => Bun.deepEquals(a, b);

/// A binary STL, with the number of the object of each triangle in the two bytes that are left.
export function stl(tris: readonly Triangle[], labels?: readonly number[]): Uint8Array {
  const out = new DataView(new ArrayBuffer(84 + 50 * tris.length));
  out.setUint32(80, tris.length, true);
  tris.forEach((t, i) => {
    t.flat().forEach((c, k) => out.setFloat32(96 + 50 * i + 4 * k, c, true));
    out.setUint16(132 + 50 * i, labels?.[i] ?? 0, true);
  });
  return new Uint8Array(out.buffer);
}

const split = (text: string) => text.replace(/\n$/, "").split("\n");
const after = (line: string) => Number(line.slice(line.indexOf(":") + 1));

export type Layer = { z: number; height: number; walls: Record<string, Point[][]>; lines: Record<string, Point[][]>; plastic: number };

/// The layers of a preview with their closed walls and their lines by feature, and the volume of plastic; also checks each E
/// against the path.
export function layers(text: string): Layer[] {
  const out: Layer[] = [];
  let at: Point = [NaN, NaN];
  let [e, width] = [0, 0.42];
  let walls: Point[][] = [];
  const last = () => out[out.length - 1]!;
  for (const line of split(text)) {
    if (line.startsWith("; Z_HEIGHT:")) out.push({ z: after(line), height: NaN, walls: {}, lines: {}, plastic: 0 });
    else if (line.startsWith("; LAYER_HEIGHT:")) last().height = after(line);
    else if (line.startsWith("; FEATURE:")) {
      const name = line.split(": ")[1]!;
      walls = (name.endsWith("wall") ? last().walls : last().lines)[name] ??= [];
    } else if (line.startsWith("; LINE_WIDTH:")) width = after(line);
    else if (line === "G92 E0") e = 0;
    else if (line.startsWith("G0 X") || line.startsWith("G1 X")) {
      const w: Record<string, number> = {};
      for (const m of line.matchAll(/([XYE])(-?[0-9.]+)/g)) w[m[1]!] = Number(m[2]);
      const p: Point = [w.X!, w.Y!];
      if (line.startsWith("G0")) walls.push([p]);
      else {
        const { height } = last();
        const perE = (Math.PI * 0.875 ** 2) / (Math.max(width - height * (1 - Math.PI / 4), width / 2) * height);
        // E has five decimals, which is more of the path for a narrow line.
        check(Math.abs((w.E! - e) * perE - dist(at, p)) < 0.0017 + 1e-5 * perE + 1e-4 * dist(at, p), line);
        last().plastic += (w.E! - e) * Math.PI * 0.875 ** 2;
        e = w.E!;
        walls[walls.length - 1]!.push(p);
      }
      at = p;
    }
  }
  for (const layer of out) check(Object.values(layer.walls).flat().every(p => same(p[0], p[p.length - 1])), "a wall is not closed");
  return out;
}

/// What a printer does that skips one of the objects.
export function without(text: string, label: number): string {
  const names = text.match(/; model label id: (.*)/)![1]!.split(",");
  const out: string[] = [];
  let skip = false;
  for (const line of split(text)) {
    if (line.startsWith("M624 ")) {
      const bits = Buffer.from(line.split(/\s+/)[1]!, "base64").readBigUInt64LE();
      check(bits && bits < 1n << BigInt(names.length), line);
      skip = bits === 1n << BigInt(names.indexOf(String(label)));
    }
    if (!skip) out.push(line);
    if (line === "M625") skip = false;
  }
  return out.join("\n") + "\n";
}

/// The area inside a closed path, whose last point is its first one. Negative if it goes clockwise.
export const area = (p: readonly Point[]) => sum(pairs(p).map(([a, b]) => a[0] * b[1] - b[0] * a[1])) / 2;

export const HIDDEN = ["Sparse infill", "Internal solid infill", "Internal Bridge", "Gap infill", "Support", "Support interface"];

/// Whether two lines go through each other, and do not only touch.
function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  // A way that ends on a round wall may go along it, and an arc is only this near to the points that it was made from.
  if (Math.min(Math.abs(side(c, d, a)), Math.abs(side(c, d, b))) < 0.02 * dist(c, d)) return false;
  return side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9;
}

/// A printed line: the millimetres of filament in it, mm/s, mm/s² and the fan from 0 to 255.
export type Line = { layer: number; feature: string; over: boolean; a: Point; b: Point; feed: number; speed: number; push: number | undefined; fan: number; z: number };
/// A way without pulling the filament back: the line of G-code, and how many lines are printed before it.
export type Way = { layer: number; a: Point; b: Point; line: string; before: number };

/// How far the middle of an arc may be from the corners it goes through, in mm.
const BULGE = 0.05;

/// What a printer would do with a file. Fails on a command that could harm it or the part.
export class Print {
  arcs = 0;
  lines: Line[] = [];
  /// The layer and the new value.
  fans: [number, number][] = [];
  /// The seconds of each layer.
  times: number[] = [];
  heat: Record<string, number> = {};
  /// The layer and the command, of all that heat.
  steps: [number, string][] = [];
  low: Way[] = [];

  /// With `skip` the printer leaves out what is between M622 and M623. With `lazy` the filament may stay where it is on ways
  /// that nobody sees.
  constructor(text: string, { plate = [0, 0, 256, 256], hop = 0.4, least = 1, lazy = false, skip = false, rising = Infinity } = {}) {
    const [left, front, right, back_] = plate as [number, number, number, number];
    let x: number | undefined;
    let y: number | undefined;
    let [z, back, speed, layer, fan, depth, top, done] = [0, 0, 0, -1, 0, 0, NaN, 0];
    let [feature, last] = ["", ""];
    let over = false;
    let push: number | undefined;
    let relative = false;
    for (const line of split(text)) {
      if (line === "; CHANGE_LAYER") {
        layer += 1;
        this.times.push(0);
      } else if (line.startsWith("; FEATURE:")) {
        // Such a part of a wall is still a part of that wall.
        over = line === "; FEATURE: Overhang wall";
        if (!over) feature = line.split(": ")[1]!;
      } else if (line.startsWith("; Z_HEIGHT:")) top = after(line);
      const code = line.split(";")[0]!.trim().split(/\s+/);
      const name = code[0]!;
      if (name === "M622" || name === "M623") depth += name === "M622" ? 1 : -1;
      if ((skip && depth) || !name) continue;
      const word: Record<string, number> = {};
      for (const c of code.slice(1)) if (/^[A-Z]-?[0-9.]+$/.test(c)) word[c[0]!] = Number(c.slice(1));
      if (["M104", "M109", "M140", "M190"].includes(name)) {
        check(word.S !== undefined, line);
        this.heat[name] = word.S;
        this.steps.push([layer, line]);
      } else if (name === "M83") relative ||= layer >= 0 || line.includes("use relative"); // The start G-code may move in its own way before this.
      else if (name === "M82") relative = false;
      else if (name === "M106") {
        check(word.S !== undefined, line);
        fan = word.S;
        this.fans.push([layer, fan]);
      } else if (name === "M204" && word.S !== undefined) push = word.S;
      else if (["G0", "G1", "G2", "G3"].includes(name) && relative) {
        const arc = name === "G2" || name === "G3";
        check(code.slice(1).every(c => (arc ? "XYZIJEFP" : "XYZEF").includes(c[0]!)), line);
        speed = word.F ?? speed;
        check(speed > 0, line);
        const to = [word.X ?? x, word.Y ?? y, word.Z ?? z] as [number | undefined, number | undefined, number];
        const known = x !== undefined && to[0] !== undefined;
        const [from, end] = [[x, y], [to[0], to[1]]] as [Point, Point];
        let far = known ? dist(from, end) : 0;
        const feed = word.E ?? 0;
        let way: Point[] = [from, end];
        if (arc && layer >= 0 && word.X === undefined) {
          // A circle on the way up, all of it over the plate.
          const r = Math.hypot(word.I!, word.J!);
          check(back > 0 && !feed && to[2] > z && word.P === 1, line);
          const c = [x! + word.I!, y! + word.J!] as Point;
          check(left <= c[0] - r && c[0] + r <= right && front <= c[1] - r && c[1] + r <= back_, line);
          far = 2 * Math.PI * r;
        } else if (arc && layer >= 0) {
          // The arc as short lines, with both ends as far from the centre.
          const c = [x! + word.I!, y! + word.J!] as Point;
          const r = dist(c, from);
          check(feed > 0 && Math.abs(dist(c, end) - r) < 0.003, line);
          const [a, b] = [from, end].map(q => Math.atan2(q[1] - c[1], q[0] - c[0])) as Point;
          const turn = name === "G3" ? mod(b - a, 2 * Math.PI) : -mod(a - b, 2 * Math.PI);
          const n = Math.max(2, Math.ceil(Math.abs(turn) * 30));
          way = [from, ...range(1, n).map((i): Point => [c[0] + r * Math.cos(a + (turn * i) / n), c[1] + r * Math.sin(a + (turn * i) / n)]), end];
          far = Math.abs(turn) * r;
          this.arcs += 1;
        }
        if (layer >= 0) this.times[layer]! += (60 * Math.max(far, Math.abs(to[2] - z), far ? 0 : Math.abs(feed))) / speed;
        if (word.X !== undefined) check(left <= end[0] && end[0] <= right && front <= end[1] && end[1] <= back_, line);
        if (feed > 0 && word.X !== undefined) {
          check((this.heat.M109 ?? 0) >= 150, "cold extrusion");
          // The wall of a vase goes up from layer `rising` on.
          check(back === 0 && (layer >= rising ? [z, to[2]].every(v => v > top - 0.41 && v < top + 1e-9) && to[2] >= z : Math.abs(z - top) < 1e-9), line);
          last = feature;
          done = Math.max(done, z);
          for (const [a, b] of pairs(way)) this.lines.push({ layer, feature, over, a, b, feed: feed / (way.length - 1), speed: speed / 60, push, fan, z: to[2] });
        } else if (feed > 0) {
          check(round(back - feed, 5) <= 0, line);
          back = 0;
        } else if (feed < 0) back = round(back - feed, 5);
        else if (word.X !== undefined && x !== undefined && far >= least) {
          const unseen = (feature === "Outer wall" && last === "Inner wall" && far < 3) || (lazy && (HIDDEN.includes(feature) || feature === "Inner wall"));
          if (back === 0 && z === to[2] && unseen) this.low.push({ layer, a: from, b: end, line, before: this.lines.length });
          // A long way over the part is made with the filament pulled back, and high or on the way up from above everything that is printed.
          else check(back > 0 && (z >= Math.min(top + hop, top + 100) - 1e-9 || (to[2] > z && z >= done - 1e-9) || (layer >= rising && z >= done + hop - 1e-9)), line);
        }
        [x, y, z] = to;
      }
    }
    const seen = new Map<number, { a: Point; b: Point; when: number }[]>();
    if (this.low.length)
      this.lines.forEach((l, i) => {
        if (HIDDEN.includes(l.feature) || l.feature === "Inner wall") return;
        // A visible wall is the edge of the part, other lines only matter once they are there.
        if (!seen.has(l.layer)) seen.set(l.layer, []);
        seen.get(l.layer)!.push({ a: l.a, b: l.b, when: l.feature === "Outer wall" ? -1 : i });
      });
    for (const { layer: k, a, b, line, before } of this.low) {
      // A wall printed as an arc is up to BULGE off its corners, so a way beside it may seem to cross it. One that really
      // does still crosses when it is moved to either side by that much.
      const met = [0, 1, -1].map(side => {
        const far = dist(a, b) || 1;
        const [x, y] = [((b[1] - a[1]) * side * BULGE) / far, ((a[0] - b[0]) * side * BULGE) / far];
        const [p, q]: Point[] = [[a[0] + x, a[1] + y], [b[0] + x, b[1] + y]];
        return (seen.get(k) ?? []).find(({ a: c, b: d, when }) => {
          const near = [0, 1].every(i => Math.min(c[i]!, d[i]!) < Math.max(p![i]!, q![i]!) && Math.max(c[i]!, d[i]!) > Math.min(p![i]!, q![i]!));
          return when < before && near && crosses(p!, q!, c, d);
        });
      });
      check(!met.every(m => m), k, line, "crosses what is seen", met[0]);
    }
    check(back > 0, "the filament is left in the nozzle");
    check(this.heat.M104 === 0 && this.heat.M140 === 0, "the heaters stay on");
  }
}
