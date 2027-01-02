// SPDX-License-Identifier: AGPL-3.0-or-later
// How fast two engines are, one against the other:
//
//   bun blood/tools/bench.ts BASELINE CANDIDATE [model.stl ...] [--settings FILE] [--runs 9] [--json]
//
// With a settings file it times `slice`, without one `preview`. Without models it makes three.
// The engines take turns, and each has to give the same answer every time.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { stl, type Corner, type Triangle } from "../../tools/gcode";
import { box } from "../../tools/tests/scene";

type Report = { layers: number; triangles: number; open_layers: number };
type Slice = { ms: number; report: Report; lines: number; bytes: number; hash: string };
type Times = { median: number; min: number; max: number; spread: number; samples: number[]; slice: Omit<Slice, "ms"> };
type Case = { name: string; triangles: number; baseline: Times; candidate: Times; speedup: number; same: boolean };

/** Two triangles on four corners, counter-clockwise from outside. */
const quad = (a: Corner, b: Corner, c: Corner, d: Corner): Triangle[] => [[a, b, c], [a, c, d]];
const count = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));

/** 100 hollow pillars of five heights. */
function pillars(): Triangle[] {
  return count(100, i => {
    const [x, y] = [10 * (i % 10), 10 * Math.floor(i / 10)];
    const h = 16 + 4 * ((3 * (i % 10) + 5 * Math.floor(i / 10)) % 5);
    return [...box(x, y, 0, x + 8, y + 8, h), ...box(x + 1.6, y + 1.6, 0, x + 6.4, y + 6.4, h, true)];
  }).flat();
}

/** A ball 60 mm high, of 20 000 triangles. */
function ball(): Triangle[] {
  const [around, up] = [144, 70];
  const at = (i: number, j: number): Corner => {
    const [a, b] = [(2 * Math.PI * (i % around)) / around, (Math.PI * j) / up];
    const r = j % up === 0 ? 0 : 30 * Math.sin(b);
    return [30 + r * Math.cos(a), 30 + r * Math.sin(a), 30 - 30 * Math.cos(b)];
  };
  return count(up, j =>
    count(around, i => {
      const [a, b] = quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)) as [Triangle, Triangle];
      return j === 0 ? [b] : j === up - 1 ? [a] : [a, b];
    }).flat(),
  ).flat();
}

/** A low plate with waves on top: 82 000 triangles in 13 layers. */
function waves(): Triangle[] {
  const n = 200;
  const top = (i: number, j: number): Corner => [0.7 * i, 0.7 * j, 1.6 + 0.85 * Math.sin(0.14 * i) * Math.cos(0.14 * j) + 0.15 * Math.sin(0.09 * (i + j))];
  const low = ([x, y]: Corner): Corner => [x, y, 0];
  const rim = [...count(n, i => top(i, 0)), ...count(n, j => top(n, j)), ...count(n, i => top(n - i, n)), ...count(n, j => top(0, n - j))];
  return [
    ...count(n * n, k => [k % n, Math.floor(k / n)] as const).flatMap(([i, j]) => quad(top(i, j), top(i + 1, j), top(i + 1, j + 1), top(i, j + 1))),
    ...rim.flatMap((a, k): Triangle[] => {
      const b = rim[(k + 1) % rim.length]!;
      return [...quad(low(a), low(b), b, a), [[0.35 * n, 0.35 * n, 0], low(b), low(a)]];
    }),
  ];
}

function fail(why: string): never {
  console.error(`error: ${why}`);
  process.exit(1);
}

function version(engine: string): string {
  const r = Bun.spawnSync([engine, "--version"]);
  const says = r.stdout.toString().trim();
  if (r.exitCode !== 0 || !/^slicenv-engine \S+ protocol 1$/.test(says)) fail(`${engine} is no engine with protocol 1: ${says.split("\n")[0]}`);
  return says;
}

function once(engine: string, model: string, out: string, settings?: string): Slice {
  rmSync(out, { force: true });
  const from = performance.now();
  const r = Bun.spawnSync([engine, settings ? "slice" : "preview", model, out, ...(settings ? ["--settings", settings] : [])], { timeout: 300_000 });
  const ms = performance.now() - from;
  const who = `${engine} on ${basename(model)}`;
  if (r.exitCode !== 0) fail(`${who}: ${r.stderr.toString().trim() || `code ${r.exitCode}`}`);
  const report: Report = JSON.parse(r.stdout.toString());
  const data = readFileSync(out);
  const text = data.toString("latin1");
  const layers = text.match(/^; CHANGE_LAYER\r?$/gm)?.length ?? 0;
  if (layers === 0 || layers !== report.layers) fail(`${who}: ${layers} layers in the G-code, ${report.layers} in the report`);
  return { ms, report, lines: text.match(/^G[1-3] .*E/gm)?.length ?? 0, bytes: data.length, hash: Bun.hash(data).toString(16) };
}

/** The value below which a part of the sorted `all` is. */
const part = (all: readonly number[], share: number) => {
  const at = share * (all.length - 1);
  const low = all[Math.floor(at)]!;
  return low + (all[Math.ceil(at)]! - low) * (at - Math.floor(at));
};

function times(slices: readonly Slice[], who: string): Times {
  const { ms: _, ...slice } = slices[0]!;
  if (slices.some(s => s.hash !== slice.hash || !Bun.deepEquals(s.report, slice.report))) fail(`${who} is not the same every time`);
  const samples = slices.map(s => s.ms);
  const sorted = samples.toSorted((a, b) => a - b);
  return { median: part(sorted, 0.5), min: sorted[0]!, max: sorted.at(-1)!, spread: part(sorted, 0.75) - part(sorted, 0.25), samples, slice };
}

const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: { settings: { type: "string" }, runs: { type: "string", default: "9" }, json: { type: "boolean", default: false } },
});
const runs = Number(o.runs);
if (positionals.length < 2 || !Number.isInteger(runs) || runs < 1) {
  fail("bun blood/tools/bench.ts BASELINE CANDIDATE [model.stl ...] [--settings FILE] [--runs 9] [--json]");
}
const engines = positionals.slice(0, 2).map(e => Bun.which(e) ?? resolve(e)) as [string, string];
const versions = engines.map(version);
const folder = mkdtempSync(join(tmpdir(), "slicenv-bench-"));
process.on("exit", () => rmSync(folder, { recursive: true, force: true }));

let models = positionals.slice(2);
if (models.length === 0) {
  models = Object.entries({ pillars, ball, waves }).map(([name, make]) => {
    const file = join(folder, `${name}.stl`);
    writeFileSync(file, stl(make()));
    return file;
  });
}

const cases = models.map((model): Case => {
  const all: [Slice[], Slice[]] = [[], []];
  // The first turn only brings the files into memory.
  for (let run = 0; run <= runs; run++) {
    for (const i of run % 2 ? [1, 0] : [0, 1]) {
      const slice = once(engines[i]!, model, join(folder, `${i}.gcode`), o.settings);
      if (run > 0) all[i]!.push(slice);
    }
  }
  const name = basename(model, ".stl");
  const [baseline, candidate] = [times(all[0], `the baseline on ${name}`), times(all[1], `the candidate on ${name}`)];
  return { name, triangles: baseline.slice.report.triangles, baseline, candidate, speedup: baseline.median / candidate.median, same: baseline.slice.hash === candidate.slice.hash };
});
const speedup = Math.exp(cases.reduce((s, c) => s + Math.log(c.speedup), 0) / cases.length);

if (o.json) {
  console.log(JSON.stringify({ baseline: versions[0], candidate: versions[1], runs, cases, speedup }, null, 2));
} else {
  console.log(`baseline  ${positionals[0]} (${versions[0]})\ncandidate ${positionals[1]} (${versions[1]})`);
  for (const c of cases) {
    console.log(`\n${c.name}: ${c.triangles} triangles, ${c.speedup.toFixed(2)} times as fast${c.same ? ", the same G-code" : ""}`);
    for (const who of ["baseline", "candidate"] as const) {
      const t = c[who];
      console.log(
        `  ${who.padEnd(10)}${t.median.toFixed(2).padStart(9)} ms  (${t.min.toFixed(2)} to ${t.max.toFixed(2)}, middle half ${t.spread.toFixed(2)})` +
          `  ${t.slice.report.layers} layers, ${t.slice.lines} lines, ${(t.slice.bytes / 1e6).toFixed(2)} MB`,
      );
    }
  }
  console.log(`\nall in all: ${speedup.toFixed(2)} times as fast`);
}
