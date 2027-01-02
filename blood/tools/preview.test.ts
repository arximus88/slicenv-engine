// SPDX-License-Identifier: AGPL-3.0-or-later
// `preview` on small models: `ENGINE=build/slicenv-engine-blood bun test ./blood/tools/preview.test.ts`.
import { expect, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import { area, dist, max, min, pairs, round, stl, sum, type Point } from "../../tools/gcode";
import { ask, box, inFolder, type Result } from "../../tools/tests/scene";
import { model, read, rect, ring, shell, stl as solid, type Read } from "./exact";

type Arg = string | number | bigint;
type Out = { r: Result; text: string | undefined; files: string[] };

function run(data: Uint8Array, options: readonly Arg[] = [], more: { env?: Record<string, string>; before?: string } = {}): Out {
  return inFolder(d => {
    const [file, out] = [join(d, "m.stl"), join(d, "o.gcode")];
    writeFileSync(file, data);
    if (more.before !== undefined) writeFileSync(out, more.before);
    const r = ask(["preview", file, out, ...options.map(String)], more.env);
    return { r, text: existsSync(out) ? readFileSync(out, "utf8") : undefined, files: readdirSync(d).sort() };
  });
}

/** A box of 10 x 10 mm, whose walls are two shells of four corners. */
const cube = (height: number, z = 0, top = z + height) => {
  const data = solid(model("", height, [shell(rect(0, 0, 10, 10))]));
  const v = new DataView(data.buffer);
  for (let i = 0; i < v.getUint32(80, true); i++)
    for (let j = 0; j < 3; j++) {
      const at = 104 + 50 * i + 12 * j;
      v.setFloat32(at, v.getFloat32(at, true) === 0 ? z : top, true);
    }
  return data;
};

const flat = (w: readonly (readonly number[])[]) => w.map((p): Point => [p[0]!, p[1]!]);
/** The walls of each layer, with the plastic that belongs to them. */
const walls = (o: Out) =>
  read(o.text!).map(l =>
    l.walls.map(w => {
      if (w.some(p => Math.abs(p[2] - p[3]) > 1e-6)) throw new Error(`the plastic of ${w} is wrong`);
      return flat(w);
    }),
  );
const report = (o: Out) => JSON.parse(o.r.out);

/** Checks all that holds for every preview of closed outer walls. */
function right({ r, text }: Out, want: { layers: number; loops: number; triangles: number; first?: number; layer?: number; width?: number }): Read[] {
  const { layers, loops, triangles, first = 200, layer = 200, width = 420 } = want;
  expect([r.code, r.err]).toEqual([0, ""]);
  expect(r.out.endsWith("\n") && r.out.split("\n").length === 2).toBe(true);
  expect(JSON.parse(r.out)).toEqual({ layers, loops, open_chains: 0, open_layers: 0, triangles });
  expect(text!.split(/\r?\n/).slice(0, 6)).toEqual(["; HEADER_BLOCK_START", "; Slicenv fast preview, not for printing", `; total layer number: ${layers}`, "; HEADER_BLOCK_END", "G90", "M82"]);
  const all = read(text!);
  expect([all.length, sum(all.map(l => l.walls.length))]).toEqual([layers, loops]);
  const f = Math.fround;
  all.forEach((l, k) => {
    const [top, h] = [(first + k * layer) / 1000, (k ? layer : first) / 1000];
    const got = [l.z, l.values.nozzle!, l.values.LAYER_HEIGHT!, l.values.LINE_WIDTH!];
    expect(got.every((a, i) => Math.abs(a - [top, top, h, width / 1000][i]!) < 1e-9) ? "" : `${got}`).toBe("");
    for (const wall of l.walls) {
      expect(flat([wall[0]!])).toEqual(flat([wall.at(-1)!]));
      for (const [a, b] of pairs(wall)) {
        // Slicenv leaves out moves that are shorter.
        const [x, y] = [f(f(b[0]) - f(a[0])), f(f(b[1]) - f(a[1]))];
        if (!(f(f(x * x) + f(y * y)) > f(1e-8))) throw new Error(`Slicenv does not see the move ${a} -> ${b}`);
        if (!(b[2] > a[2] && Math.abs(b[2] - b[3]) < 1e-6)) throw new Error(`bad E ${a[2]} -> ${b[2]}, exactly ${b[3]}`);
      }
    }
  });
  return all;
}

test("the version", () => {
  const r = ask(["--version"]);
  expect(r.code).toBe(0);
  expect(r.out).toMatch(/^slicenv-engine \d+\.\d+\.\d+ protocol 1\n$/);
});

test("a cube keeps its place", () => {
  const got = right(run(stl(box(-5, 100, 0, 15, 120, 20))), { layers: 100, loops: 100, triangles: 12 });
  for (const { walls: [wall] } of got) {
    expect(Math.abs(area(flat(wall!)) - 19.58 ** 2)).toBeLessThan(0.01);
    expect([min(wall!.map(p => p[0])), max(wall!.map(p => p[0]))]).toEqual([-4.79, 14.79]);
  }
});

test("the first layer and the heights", () => {
  const got = right(run(stl(box(0, 0, 0, 10, 10, 1)), ["--first-layer", 300, "--layer", 100]), { layers: 8, loops: 8, triangles: 12, first: 300, layer: 100 });
  expect(got.map(l => round(l.z, 3))).toEqual([0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
  // A layer is there only if its middle is inside the model.
  expect([0.29, 0.31, 0.05].map(z => walls(run(stl(box(0, 0, 0, 10, 10, z)))).length)).toEqual([1, 2, 0]);
});

test("a hole grows", () => {
  const got = walls(run(stl([...box(0, 0, 0, 20, 20, 2), ...box(5, 5, 0, 15, 15, 2, true)])));
  expect(got.length).toBe(10);
  for (const layer of got) {
    const a = layer.map(area).sort((x, y) => x - y);
    expect(a.length).toBe(2);
    expect(Math.abs(a[0]! + 10.42 ** 2) < 0.01 && Math.abs(a[1]! - 19.58 ** 2) < 0.01).toBe(true);
  }
});

test("a thin detail is still drawn", () => {
  const got = walls(run(stl(box(0, 0, 0, 10, 0.3, 1))));
  expect(got.length).toBe(5);
  for (const layer of got) expect(layer.length === 1 && Math.abs(area(layer[0]!) - 3) < 0.01).toBe(true);
});

test("an open mesh is counted", () => {
  const open = run(stl(box(0, 0, 0, 10, 10, 2).slice(0, -1)));
  expect(open.r.code).toBe(0);
  expect(report(open).open_chains).toBeGreaterThan(0);
  expect(report(open).open_layers).toBeGreaterThan(0);
  expect(report(run(stl(box(0, 0, 0, 10, 10, 2)))).open_chains).toBe(0);
});

test("paths may have spaces and any letters", () => {
  inFolder(d => {
    const folder = join(d, "Тека Ї й");
    mkdirSync(folder);
    const [file, out] = [join(folder, "модель 1.stl"), join(folder, "шари.gcode")];
    writeFileSync(file, stl(box(0, 0, 0, 10, 10, 2)));
    expect(ask(["preview", file, out]).code).toBe(0);
    expect(read(readFileSync(out, "utf8")).length).toBe(10);
  });
});

const GOOD = cube(1);
/** With another number as the first coordinate. */
const patched = (v: number) => {
  const data = GOOD.slice();
  new DataView(data.buffer).setFloat32(96, v, true);
  return data;
};

test("bad input is an error, and what was there stays", () => {
  const text = new TextEncoder();
  const bad: [Uint8Array, Arg[]][] = [
    ...[text.encode(""), text.encode("solid x\n"), GOOD.slice(0, -1), GOOD.slice(0, -5), new Uint8Array(84), new Uint8Array(84).fill(255, 80), patched(NaN), patched(Infinity), patched(400000)]
      .map((data): [Uint8Array, Arg[]] => [data, []]),
    [cube(100.002), ["--first-layer", 1, "--layer", 1]],
  ];
  for (const [data, options] of bad) {
    const fresh = run(data, options);
    expect([fresh.r.code, fresh.r.out, fresh.r.err !== "", fresh.files]).toEqual([1, "", true, ["m.stl"]]);
    const old = run(data, options, { before: "keep it\n" });
    expect([old.r.code, old.r.out, old.r.err !== "", old.text, old.files]).toEqual([1, "", true, "keep it\n", ["m.stl", "o.gcode"]]);
  }
  const option = run(GOOD, ["--layer", 10001], { before: "keep it\n" });
  expect([option.r.code, option.text]).toEqual([2, "keep it\n"]);
  inFolder(d => {
    const out = join(d, "o.gcode");
    writeFileSync(out, "keep it\n");
    const r = ask(["preview", join(d, "missing.stl"), out]);
    expect([r.code, r.out, r.err !== "", readFileSync(out, "utf8")]).toEqual([1, "", true, "keep it\n"]);
  });
});

test("the model is never written over", () => {
  inFolder(d => {
    const [file, sub] = [join(d, "m.stl"), join(d, "sub")];
    writeFileSync(file, GOOD);
    mkdirSync(sub);
    for (const target of [file, [sub, "..", "m.stl"].join(sep), sub]) {
      const r = ask(["preview", file, target]);
      expect([r.code, r.out, r.err !== ""]).toEqual([1, "", true]);
      expect(Buffer.from(GOOD).equals(readFileSync(file))).toBe(true);
      expect(readdirSync(d).sort()).toEqual(["m.stl", "sub"]);
    }
  });
});

test("wrong options are told", () => {
  inFolder(d => {
    const [file, out] = [join(d, "m.stl"), join(d, "o.gcode")];
    writeFileSync(file, GOOD);
    const values: [string, Arg][] = [
      ["--first-layer", 0], ["--first-layer", 10001], ["--layer", 0], ["--layer", 10001], ["--width", 0], ["--width", 10001], ["--width", "x"],
      ["--layer", -5], ["--layer", "200.5"], ["--layer", 2n ** 64n], ["--walls", 0], ["--walls", 101], ["--top", -1], ["--bottom", 101],
      ["--infill", 101], ["--infill", -1], ["--inner-width", 0], ["--inner-width", 10001], ["--what", 5],
    ];
    const usual = ["preview", file, out];
    for (const args of [[], ["--version", "extra"], ["slice", file, out], ["preview", file], [...usual, "--layer"], [...usual, "--layer", "200", "extra"], ...values.map(v => [...usual, ...v.map(String)])]) {
      const r = ask(args);
      expect([args.slice(3), r.code, r.out, r.err !== "", existsSync(out)]).toEqual([args.slice(3), 2, "", true, false]);
    }
  });
  const most = { first: 10000, layer: 10000, width: 10000 };
  right(run(cube(10), ["--first-layer", 10000, "--layer", 10000, "--width", 10000]), { layers: 1, loops: 1, triangles: 16, ...most });
});

test("noise of f32 and models that are not on the plate", () => {
  expect(Math.abs(right(run(cube(100.3)), { layers: 501, loops: 501, triangles: 16 }).at(-1)!.z - 100.2)).toBeLessThan(1e-9);
  right(run(cube(100.30001)), { layers: 502, loops: 502, triangles: 16 });
  for (const [z, top] of [[100, 100.3], [100.1, 100.4], [-128.4005, -128.1005]] as const) {
    const [layer] = right(run(cube(0.3, z, top)), { layers: 1, loops: 1, triangles: 16 });
    expect(Math.abs(layer!.z - 0.2)).toBeLessThan(1e-9);
    expect([...new Set(layer!.walls[0]!.map(p => round(p[0], 3)))].sort()).toEqual([0.21, 9.79]);
  }
});

test("odd heights", () => {
  const odd = { first: 201, layer: 113, width: 451 };
  for (const [height, n] of [[0.1004, 0], [0.1005, 0], [0.1006, 1], [0.2575, 1], [0.2576, 2]] as const)
    right(run(cube(height), ["--first-layer", 201, "--layer", 113, "--width", 451]), { layers: n, loops: n, triangles: 16, ...odd });
  for (const [height, n] of [[0.09988, 0], [0.10012, 1]] as const) right(run(cube(height)), { layers: n, loops: n, triangles: 16 });
});

test("tiny moves and the smallest lines", () => {
  const unit = { first: 1, layer: 1, width: 1 };
  const small = (height: number, points: Point[]) => solid(model("", height, [shell(points)], 1, 1, 1));
  const options = (first: number, layer: number, width: number) => ["--first-layer", first, "--layer", layer, "--width", width];
  right(run(small(0.002, rect(0, 0, 0.0005, 0.00008)), options(1, 1, 1)), { layers: 2, loops: 0, triangles: 16, ...unit });
  for (const [x, s] of [[0, 0.00006], [100, 0.00008]] as const) {
    const points: Point[] = [[x, 0], [x + 0.0003, 0], [x + 0.0003, s], [x + 0.0003 + s, s], [x + 0.0003 + s, 0.0003], [x, 0.0003]];
    right(run(small(0.002, points), options(1, 1, 1)), { layers: 2, loops: 2, triangles: 24, ...unit });
  }
  const tiny = small(0.006, rect(0, 0, 0.000101, 0.000101));
  for (const [layer, n] of [[1, 6], [2, 3], [3, 3]] as const) right(run(tiny, options(1, layer, 1)), { layers: n, loops: n, triangles: 16, ...unit, layer });
});

/** The lines of each layer by feature. */
function features(o: Out): Record<string, Point[][]>[] {
  const out: Record<string, Point[][]>[] = [];
  let name = "";
  for (const line of o.text!.split(/\r?\n/)) {
    if (line === "; CHANGE_LAYER") out.push({});
    else if (line.startsWith("; FEATURE: ")) name = line.slice(11);
    const to = /^G([01]) X(\S+) Y(\S+)/.exec(line);
    if (!to) continue;
    const paths = (out.at(-1)![name] ??= []);
    if (to[1] === "0") paths.push([]);
    paths.at(-1)!.push([Number(to[2]), Number(to[3])]);
  }
  return out;
}
const long = (paths: Point[][] | undefined) => sum((paths ?? []).flatMap(p => pairs(p)).map(([a, b]) => dist(a, b)));
const SHELL = ["--walls", 3, "--top", 4, "--bottom", 3];

test("inner walls and solid layers", () => {
  // A plinth 10 mm wide and 2 mm high under a tower 4 mm wide.
  const [low, high] = [solid(model("", 2, [shell(rect(0, 0, 10, 10))])), solid(model("", 4, [shell(rect(3, 3, 4, 4))]))];
  const data = new Uint8Array([...low, ...high.slice(84)]);
  new DataView(data.buffer).setUint32(80, (data.length - 84) / 50, true);
  const shown = run(data, SHELL);
  expect([shown.r.code, report(shown).loops]).toEqual([0, 20]);
  const got = features(shown);
  const room = 10 - 6 * 0.42;
  got.forEach((layer, k) => {
    const side = k < 10 ? 10 : 4;
    // Inner walls are 1.5 and 2.5 lines in, less a hundredth of a line.
    expect(Math.abs(long(layer["Inner wall"]) - sum([1, 2].map(n => 4 * (side - 2 * 0.42 * (n + 0.49)))))).toBeLessThan(1e-4);
    const kinds = ["Bottom surface", "Internal solid infill", "Top surface"].filter(f => layer[f]);
    expect([k, ...kinds]).toEqual([k, ...(k === 0 ? ["Bottom surface"] : [1, 2, 6, 7, 8, 16, 17, 18].includes(k) ? ["Internal solid infill"] : k === 9 || k === 19 ? ["Top surface"] : [])]);
    for (const c of kinds.flatMap(f => layer[f]!.flat(2))) expect(c >= 1.26 - 1e-5 && c <= 10 - 1.26 + 1e-5).toBe(true);
  });
  expect(Math.abs(long(got[0]!["Bottom surface"]) * 0.42 - room ** 2)).toBeLessThan(1.5);
  // The top of the plinth goes round the tower, never under it.
  const top = got[9]!["Top surface"]!;
  expect(Math.abs(long(top) * 0.42 - (room ** 2 - 16))).toBeLessThan(1.5);
  const under = (v: number) => v > 3.01 && v < 6.99;
  expect(top.some(p => pairs(p).some(([a, b]) => under((a[0] + b[0]) / 2) && under((a[1] + b[1]) / 2)))).toBe(false);
  const plain = run(data);
  expect(features(plain).map(l => l["Outer wall"])).toEqual(got.map(l => l["Outer wall"]));
  expect(plain.text!.includes("Inner wall") || plain.text!.includes("Top surface")).toBe(false);
});

test("a line in the middle of an exact fit", () => {
  const got = features(run(solid(model("", 1, [shell(rect(0, 0, 30, 1.26))])), ["--walls", 2]));
  expect(got.length).toBe(5);
  for (const l of got) expect(long(l["Inner wall"])).toBeGreaterThan(55);
});

test("sparse infill", () => {
  for (const percent of [10, 15, 50]) {
    const got = features(run(cube(6), ["--walls", 2, "--infill", percent]));
    expect(got.length).toBe(30);
    // 4 solid layers at the top and 3 at the bottom, as in the engine.
    got.forEach((layer, k) => expect([k, "Sparse infill" in layer]).toEqual([k, k >= 3 && k < 26]));
    const inside = (10 - 4 * 0.42) ** 2;
    for (const layer of got.slice(3, 26)) expect(Math.abs((long(layer["Sparse infill"]) * 0.42) / inside - percent / 100)).toBeLessThan(0.03);
    expect(got[10]!["Sparse infill"]).toEqual(got[12]!["Sparse infill"]!);
    expect(got[10]!["Sparse infill"]).not.toEqual(got[11]!["Sparse infill"]!);
  }
});

test("full infill is solid", () => {
  const got = features(run(cube(4), ["--infill", 100, "--top", 0, "--bottom", 0]));
  expect(got.length).toBe(20);
  for (const l of got) expect(Object.keys(l).sort()).toEqual(["Internal solid infill", "Outer wall"]);
  expect(Math.abs((long(got[5]!["Internal solid infill"]) * 0.42) / (10 - 2 * 0.42) ** 2 - 1)).toBeLessThan(0.03);
});

test("inner lines have a width of their own", () => {
  const o = run(cube(4), ["--walls", 3, "--inner-width", 600, "--infill", 20]);
  // One outer line of 0.42, and one and a half inner ones, a little less.
  expect(features(o)[8]!["Inner wall"]!.map(p => round(min(p.map(q => q[0])), 3)).sort()).toEqual([0.714, 1.314]);
  let [name, width]: [string, string | undefined] = ["", undefined];
  for (const line of o.text!.split(/\r?\n/)) {
    if (line.startsWith("; LINE_WIDTH: ")) width = line.slice(14);
    else if (line.startsWith("; FEATURE: ")) [name, width] = [line.slice(11), line.endsWith("Outer wall") ? "0.420" : undefined];
    else if (line.startsWith("G1 X") && width !== (name === "Outer wall" ? "0.420" : "0.600")) throw new Error(`${name} is ${width} wide`);
  }
});

test("the number of threads changes nothing", () => {
  const tube = [shell(ring(48, 20, 10.3, 12.7, 0, 0), ring(48, 15, 14.1, 11.2, 0, 0)), shell(ring(24, 6, 10.3, 12.7, 0, 0).toReversed(), ring(24, 5, 14.1, 11.2, 0, 0).toReversed())];
  const cone = [shell(ring(48, 20, 0, 0, 0, 0), ring(48, 12, 0, 0, 0, 0))];
  const scenes: [ReturnType<typeof shell>[], Arg[]][] = [[tube, []], [cone, SHELL], [[...cone, shell(ring(4, 5, 0, 0, 0, 0))], ["--walls", 2, "--infill", 15]]];
  for (const [shells, options] of scenes) {
    const [one, ...more] = ["1", "4", "4", "8"].map(n => run(solid(model("", 60, shells)), options, { env: { BLOOD_THREADS: n } }));
    if (!options.length) right(one!, { layers: 300, loops: 600, triangles: 288 });
    expect(one!.r.code).toBe(0);
    for (const o of more) expect(o.r.out === one!.r.out && o.text === one!.text).toBe(true);
  }
});
