// SPDX-License-Identifier: Apache-2.0
// Supports, refusal and ignored settings, jerk, z-hops, retraction, speeds, flow, fans and travel order.
import { Print, check, dist, max, min, pairs, range, round, same, stl, sum, type Line, type Point, type Triangle } from "../gcode";
import { IN_BLOOD, SUPPORT, block, box, gcode, prism, report, sliced, test, type Settings } from "./scene";

const sortedKeys = (m: Map<number, unknown>) => [...m.keys()].sort((a, b) => a - b);

test("slice does not pull back between branches", () => {
  // Under a wide roof the branches stand close to each other, and near its legs there are walls that must stay clean.
  const roof = stl([...box(100, 100, 0, 104, 130, 8), ...box(136, 100, 0, 140, 130, 8), ...box(100, 100, 8, 140, 130, 9)]);
  const branches = { ...SUPPORT, support_type: "tree(auto)", brim_type: "outer_only", brim_width: "3" };
  const ways = (v: string) => {
    const p = new Print(gcode(roof, { ...branches, reduce_infill_retraction: v }), { lazy: true });
    // Not from a brim or a wall to a support.
    check(p.low.every(w => w.layer > 0 || p.lines[w.before]?.feature !== "Support" || p.lines[w.before - 1]?.feature === "Support"));
    return p.low.filter(w => w.layer > 1 && p.lines[w.before]?.feature === "Support");
  };
  const all = ways("1");
  check(ways("0").length === 0 && all.length > 100, all.length);
  // Most are from one branch to the next one. Ways inside a branch may be longer, but no branch is as wide as 7 mm.
  const high = all.filter(w => w.layer === 32).map(w => dist(w.a, w.b));
  check(high.length > 30 && max(all.map(w => dist(w.a, w.b))) < 7.5, high.length);
  // All keep away from the legs: nothing gets on their walls.
  check(all.every(w => [w.a, w.b].every(q => q[0] > 103.79 + 0.39 && q[0] < 136.21 - 0.39)), all);
});

test("slice support", () => {
  const held = (tris: readonly Triangle[], c: Settings = {}): [Map<number, Line[]>, string[]] => {
    const [r, text] = sliced(stl(tris), { ...SUPPORT, ...c });
    check(r.code === 0 && text !== undefined, r.err);
    const p = new Print(text);
    const layers = new Map<number, Line[]>();
    for (const l of p.lines) {
      if (l.feature.startsWith("Support")) {
        let list = layers.get(l.layer);
        if (!list) layers.set(l.layer, (list = []));
        list.push(l);
      }
    }
    return [layers, JSON.parse(r.out).ignored];
  };
  const tee = [...box(120, 120, 0, 130, 140, 6), ...box(105, 120, 6, 145, 140, 8)];
  const [layers, ignored] = held(tee);
  // One layer of air under what is held, and before that two with lines close together.
  check(same(sortedKeys(layers), range(29)) && same(ignored, []));
  check(
    same(
      [26, 27, 28].map(k => new Set(layers.get(k)!.map(l => l.feature))),
      [new Set(["Support"]), new Set(["Support interface"]), new Set(["Support interface"])],
    ),
  );
  check(
    same(new Set(layers.get(10)!.map(l => round(l.speed))), new Set([150])) &&
      same(new Set(layers.get(28)!.map(l => round(l.speed))), new Set([80])),
  );
  // Beside the part there are 0.35 mm, and half a line.
  check(
    [...layers.values()]
      .flat()
      .filter(l => 120.5 < l.a[1] && l.a[1] < 139.5)
      .every(l => Math.min(Math.abs(l.a[0] - 120), Math.abs(l.a[0] - 130)) > 0.53 && !(120 < l.a[0] && l.a[0] < 130)),
  );
  const min1 = min(layers.get(1)!.map(l => l.a[0]));
  check(min(layers.get(0)!.map(l => l.a[0])) < 103.5 && 104 < min1 && min1 < 105.5);
  check(same(sortedKeys(held(tee, { support_top_z_distance: "0.4" })[0]), range(28)));
  // On the part there is a gap as well, and nothing at all if it may only stand on the plate.
  const cee = [...box(120, 120, 0, 140, 140, 2), ...box(120, 120, 2, 125, 140, 6), ...box(120, 120, 6, 140, 140, 8)];
  check(same(sortedKeys(held(cee)[0]), range(11, 29)));
  check(held(cee, { support_on_build_plate_only: "1" })[0].size === 0);
  check(same(sortedKeys(held(tee, { support_on_build_plate_only: "1" })[0]), range(29)));
  // Things that hold themselves, and types that are not done like that.
  check(
    held(box(120, 120, 0, 130, 140, 6))[0].size === 0 &&
      same(held(tee, { support_type: "normal(manual)" }), [new Map(), ["support_type"]]),
  );
  // A side that leans out by 50 degrees stands, and one by 65 does not.
  const lean = (angle: number): Triangle[] => {
    const d = 6 * Math.tan((angle * Math.PI) / 180);
    return block([[120, 120, 0], [130, 120, 0], [130, 130, 0], [120, 130, 0], [120, 120, 6], [130 + d, 120, 6], [130 + d, 130, 6], [120, 130, 6]]);
  };
  check(held(lean(50))[0].size === 0 && held(lean(65))[0].size > 25);
  // On the plate it keeps a layer of air as well, where the part is wider just above.
  const flare = [...box(120, 120, 0, 130, 130, 0.2), ...box(116, 116, 0.2, 134, 134, 0.4), ...box(100, 100, 0.4, 150, 150, 2)];
  check(!(held(flare)[0].get(0) ?? []).some(l => [l.a, l.b].some(([x, y]) => 116 < x && x < 134 && 116 < y && y < 134)));
  // Where walls leave no room for it further down, it stands on them, a layer above.
  for (const gap of [0.025, 0.05]) {
    const tight = [
      ...box(120, 120, 0, 130, 121, 8),
      ...box(130, 120, 6, 132, 121, 8),
      ...box(120, 118, 0, 134, 120 - gap, 3),
      ...box(120, 121 + gap, 0, 134, 123, 3),
    ];
    const got = held(tight, { line_width: "0.42", initial_layer_line_width: "0.5" })[0];
    check(got.size === 0 || [0, 16].includes(min(got.keys())), gap, sortedKeys(got));
  }
  // A brim outside leaves alone what stands in a hole.
  const ring = [...box(100, 100, 0, 140, 140, 8), ...box(110, 110, 0, 130, 130, 6, true), ...box(110, 110, 6, 130, 130, 8)];
  check(held(ring, { brim_type: "outer_only", brim_width: "10" })[0].has(0));
  // The brim and the skirt go round it.
  for (const c of [{ brim_type: "outer_only", brim_width: "3" }, { skirt_loops: "2", skirt_distance: "2" }]) {
    const [ls] = held(tee, c);
    check(ls.size === 29);
  }
});

test("slice tree support", () => {
  const held = (tris: readonly Triangle[], c: Settings = {}): Map<number, Line[]> => {
    const [r, text] = sliced(stl(tris), { ...SUPPORT, support_type: "tree(auto)", ...c });
    check(r.code === 0 && text !== undefined && same(JSON.parse(r.out).ignored, []), r);
    const layers = new Map<number, Line[]>();
    for (const l of new Print(text).lines) {
      if (l.feature.startsWith("Support")) {
        let list = layers.get(l.layer);
        if (!list) layers.set(l.layer, (list = []));
        list.push(l);
      }
    }
    return layers;
  };
  const spots = (ls: readonly Line[]) => {
    const out = new Map<string, Point>();
    for (const l of ls) {
      for (const p of [l.a, l.b]) {
        const q: Point = [round(p[0]), round(p[1])];
        out.set(`${q[0]},${q[1]}`, q);
      }
    }
    return out;
  };
  const tee = [...box(120, 120, 0, 130, 140, 16), ...box(105, 120, 16, 145, 140, 18)];
  let layers = held(tee);
  check(same(sortedKeys(layers), range(79)));
  // The same roof with the same gap as over upright ones, on thin branches that become a few thick ones.
  const roof = held(tee, { support_type: "normal(auto)" });
  check(
    same(new Set([77, 78].flatMap(k => layers.get(k)!.map(l => l.feature))), new Set(["Support interface"])) &&
      layers.get(78)!.length === roof.get(78)!.length,
  );
  check(
    spots(layers.get(1)!).size < spots(layers.get(70)!).size &&
      sum(range(1, 77).flatMap(k => layers.get(k)!.map(l => l.feed))) < 0.85 * sum(range(1, 77).flatMap(k => roof.get(k)!.map(l => l.feed))),
  );
  check(
    [...layers.values()]
      .flat()
      .flatMap(l => [l.a, l.b])
      .every(([x, y]) => !(119.5 < x && x < 130.5 && 119.5 < y && y < 140.5)),
  );
  // Over a wide foot the branches lean out to the plate, if they are high enough, and a low one stands on it.
  const foot = (z: number) => [...box(120, 120, 0, 140, 140, 2), ...box(120, 120, 2, 125, 140, z), ...box(120, 120, z, 140, 140, z + 2)];
  const over = (ls: readonly Line[]) => [...spots(ls).values()].some(([x, y]) => 126 < x && x < 138 && 122 < y && y < 138);
  const [high, low] = [held(foot(20)), held(foot(5))];
  check(!over(high.get(11)!) && high.has(0) && over(low.get(11)!) && !over(low.get(10) ?? []));
  // On the plate only, what no branch can hold stays bare.
  const closed = [...box(100, 100, 0, 140, 140, 2), ...box(118, 118, 2, 122, 122, 5), ...box(110, 110, 5, 130, 130, 7)];
  check(held(closed, { support_on_build_plate_only: "1" }).size === 0 && min(held(closed).keys()) === 11);
  // A branch that does get to the plate is not cut where it passes over the part's foot, and no roof goes further than the branches.
  const post = [...box(120, 120, 0, 140, 140, 1), ...box(120, 120, 1, 124, 140, 16), ...box(120, 120, 16, 140, 140, 18)];
  check(held(post, { support_on_build_plate_only: "1" }).get(78)!.length === held(post).get(78)!.length);
  // One that cannot go on in a narrow hole does not take what it holds with it.
  const ring = (a: number, b: number, x0: number, y0: number, x1: number, y1: number) => [
    ...box(100, 100, a, 112, 112, b),
    ...box(x0, y0, a, x1, y1, b, true),
  ];
  const wide = [102, 102, 110, 110] as const;
  for (const m of [0, 0.2]) {
    const pit = [
      ...box(100, 100, 0, 112, 112, 1),
      ...ring(1, 6, 103.8 - m, 104.1 - m, 108.6 + m, 109.4 + m),
      ...ring(6, 12, ...wide),
      ...box(100, 100, 12, 112, 112, 13.2),
    ];
    layers = held(pit);
    check((layers.get(58)?.length ?? 0) > 5 && layers.has(31), sortedKeys(layers));
  }
  // At the edge of the plate there is room for branches as well.
  const beam = [...box(0.6, 20, 0, 3.6, 23, 12), ...box(0.6, 50, 0, 3.6, 53, 12), ...box(0.6, 20, 12, 3.6, 53, 13.6)];
  layers = held(beam);
  const ys = new Set(layers.get(56)!.flatMap(l => [l.a, l.b]).map(([, y]) => round(y / 5)));
  check(range(5, 10).every(k => ys.has(k)) && layers.has(0));
  // The roof ends where the part does. Under a thin fin it may be wider.
  for (const kind of ["tree(auto)", "normal(auto)"]) {
    const ends = held(tee, { support_type: kind }).get(78)!.flatMap(l => [l.a, l.b]);
    check(Math.abs(min(ends.map(([x]) => x)) - 105.21) < 0.03 && Math.abs(max(ends.map(([, y]) => y)) - 139.79) < 0.03, kind);
    const fin = held(
      [...box(120, 120, 0, 130, 140, 16), ...box(105, 120, 16, 120, 120.5, 18), ...box(120, 120, 16, 130, 140, 18)],
      { support_type: kind },
    );
    check(min(fin.get(78)!.flatMap(l => [l.a, l.b]).map(p => p[0])) < 106, kind);
  }
  // Lower than a branch is, or narrower.
  check(held([...box(120, 120, 0, 130, 130, 0.6), ...box(110, 120, 0.6, 130, 130, 2)]).size > 0);
});

test("slice gives a tall tree a wide foot", () => {
  // How much wider the support under a small roof is on the plate than a little above.
  const foot = (high: number, c: Settings = {}) => {
    const tris = [...box(100, 100, 0, 106, 106, high + 2), ...box(106, 101, high, 121, 105, high + 2)];
    const p = new Print(gcode(stl(tris), { ...SUPPORT, support_type: "tree(auto)", ...c }));
    const ends = (layer: number) => p.lines.filter(l => l.layer === layer && l.feature === "Support").flatMap(l => [l.a[1], l.b[1]]);
    const size = (layer: number) => max(ends(layer)) - min(ends(layer));
    return (size(0) - size(4)) / 2;
  };
  const [low, tall] = [foot(8), foot(50)];
  check(low > 1.6 && low < 3 && tall > low + 1 && tall < 6, low, tall);
  // Or as wide as it is asked to be.
  const own = (v: string) => foot(50, { tree_support_auto_brim: "0", tree_support_brim_width: v });
  const [none, some] = [own("0"), own("5")];
  check(Math.abs(none) < 0.5 && Math.abs(some - none - 5) < 0.4, none, some);
  check(same(report(stl(box(100, 100, 0, 110, 110, 1)), { ...SUPPORT, support_type: "tree(auto)", tree_support_auto_brim: "0", tree_support_brim_width: "5" }).ignored, []));
});

test("slice roof comes off with the tree", () => {
  const tee = [...box(120, 120, 0, 130, 140, 16), ...box(105, 120, 16, 145, 140, 18)];
  const layers = (c: Settings = {}): Map<number, Line[]> => {
    const [r, text] = sliced(stl(tee), { ...SUPPORT, support_type: "tree(auto)", ...c });
    check(r.code === 0 && text !== undefined && same(JSON.parse(r.out).ignored, []), r);
    const out = new Map<number, Line[]>();
    for (const l of new Print(text).lines) {
      if (l.feature.startsWith("Support")) {
        let list = out.get(l.layer);
        if (!list) out.set(l.layer, (list = []));
        list.push(l);
      }
    }
    return out;
  };
  const long = (ls: readonly Line[]) => sum(ls.map(l => dist(l.a, l.b)));
  // The branches get wider under the roof.
  check(long(layers().get(76)!) > 1.8 * long(layers({ tree_support_top_rate: "1" }).get(76)!));
  // The two layers of the roof cross, if nobody asked for lines in one direction.
  const way = (ls: readonly Line[]) => {
    const up = sum(ls.filter(l => (l.b[0] - l.a[0]) * (l.b[1] - l.a[1]) > 1).map(l => dist(l.a, l.b)));
    return up > 0.5 * long(ls);
  };
  const [crossed, plain] = [layers(), layers({ support_interface_pattern: "rectilinear" })];
  check(
    way(crossed.get(77)!) !== way(crossed.get(78)!) &&
      way(plain.get(77)!) === way(plain.get(78)!) &&
      way(plain.get(78)!) === way(crossed.get(78)!),
  );
  // Lower down no branch goes along the side of the post.
  const beside = range(10, 60)
    .flatMap(k => crossed.get(k)!)
    .flatMap(l => [l.a, l.b])
    .filter(([, y]) => 119 < y && y < 141)
    .map(([x]) => Math.max(120 - x, x - 130));
  check(min(beside) > 1.3, min(beside));
});

test("slice inner wall starts away from the seam", () => {
  // The nozzle comes from another tower, and the corner with the seam is the nearest one for one of them.
  for (const at of [[130, 100], [70, 100], [100, 130], [100, 70], [130, 130], [70, 70]] as const) {
    const [r, text] = sliced(stl([...box(100, 100, 0, 110, 110, 3), ...box(at[0], at[1], 0, at[0] + 10, at[1] + 10, 3)]), {
      seam_position: "aligned",
    });
    check(r.code === 0 && text !== undefined, r);
    const first = new Map<string, Point[]>();
    let last: Line | undefined;
    for (const l of new Print(text).lines) {
      if ((l.feature === "Inner wall" || l.feature === "Outer wall") && (!last || dist(last.b, l.a) > 0.1 || last.feature !== l.feature)) {
        // From close by it comes without a drop.
        if (l.feature === "Outer wall" || !last || dist(last.b, l.a) > 1.1) {
          const key = `${l.layer}:${l.feature}`;
          let list = first.get(key);
          if (!list) first.set(key, (list = []));
          list.push(l.a);
        }
      }
      last = l;
    }
    for (const k of range(2, 15)) {
      const inner = first.get(`${k}:Inner wall`);
      const outer = first.get(`${k - 1}:Outer wall`);
      check(inner && inner.length > 0 && outer && inner.every(a => outer.every(b => dist(a, b) > 1.9)), at, k);
    }
  }
});

test("slice pulls back before it wipes", () => {
  const cube = stl(box(100, 100, 0, 120, 120, 2));
  const both = (c: Settings = {}) =>
    [
      ...gcode(cube, { outer_wall_speed: "200", inner_wall_speed: "200", wipe_speed: "80%", ...c }).matchAll(
        /(?:G1 E-([\d.]+)(?: F\d+)?\n(?:M73.*\n)?)?; WIPE_START\n((?:G1 X.*\n)+); WIPE_END/g,
      ),
    ].map((m): [string, string] => [m[1] ?? "", m[2]!]);
  for (const [before, way] of both()) {
    // What is left goes with the wipe, and no faster than the motor may pull.
    const e = [...way.matchAll(/E-([\d.]+)/g)].map(m => Number(m[1]));
    check(Math.abs(Number(before || 0) + sum(e) - 0.8) < 1e-4, before, way);
  }
  check(both().some(([b]) => Number(b || 0) > 0.3));
  check(both({ retract_before_wipe: "100%" }).every(([b]) => b !== "" && Number(b) > 0.79));
});

test("slice branch is one path", () => {
  // A slab high on a post: what is inside a branch and the line round it are drawn without a break.
  const [r, text] = sliced(stl([...box(120, 120, 0, 126, 126, 24), ...box(110, 110, 24, 136, 136, 26)]), {
    ...SUPPORT,
    support_type: "tree(auto)",
  });
  check(r.code === 0 && text !== undefined, r);
  const paths = new Map<number, Point[][]>();
  for (const l of new Print(text).lines) {
    if (l.feature === "Support" && l.layer > 0) {
      let here = paths.get(l.layer);
      if (!here) paths.set(l.layer, (here = []));
      const prev = here[here.length - 1];
      if (prev && same(prev[prev.length - 1], l.a)) prev.push(l.b);
      else here.push([l.a, l.b]);
    }
  }
  // Paths that lie on each other belong to the same branch.
  const beside = (p: readonly Point[], q: readonly Point[]) => min(p.flatMap(a => q.map(b => dist(a, b)))) < 0.8;
  const breaks = sum([...paths.values()].flatMap(here => here.map((p, i) => (here.slice(0, i).some(q => beside(p, q)) ? 1 : 0))));
  const total = sum([...paths.values()].map(here => here.length));
  check(total > 200 && breaks < 0.3 * total, breaks, total);
});

test("slice refuses what it cannot do", () => {
  const cube = stl(box(100, 100, 0, 120, 120, 2));
  const bad: [string, string | undefined][] = [
    ["spiral_mode", "1"], ["raft_layers", "2"], ["z_offset", "0.1"], ["gcode_flavor", "reprapfirmware"],
    ["nozzle_diameter", "0.4,0.4"], ["nozzle_temperature", "20"], ["nozzle_temperature", undefined], ["nozzle_temperature", "nan"],
    ["outer_wall_speed", "0"], ["layer_height", "0.5"], ["printable_area", undefined], ["printable_height", "1"],
    ["curr_bed_type", "Glass"], ["bed_exclude_area", "0x0,110x0,110x110,0x110"], ["textured_plate_temp", "500"],
    ["machine_start_gcode", "M104 S{no_such_setting}"], ["layer_change_gcode", "{if layer_num > 3}M1"],
    ["machine_end_gcode", "G1 X[first_layer_center]"],
  ];
  for (const [name, value] of bad) {
    const [r, text] = sliced(cube, { [name]: value });
    check(r.code === 1 && r.err.trim() && text === undefined, name, value, r);
  }
  for (const data of [
    stl(box(-5, 0, 0, 15, 20, 2)),
    stl(box(250, 0, 0, 260, 20, 2)),
    stl(box(100, 100, 0, 120, 120, 2).slice(0, -1)),
    stl(box(100, 100, 0, 120, 120, 0.05)),
  ]) {
    const [r, text] = sliced(data);
    check(r.code === 1 && r.err.trim() && text === undefined, r);
  }
  const [r] = sliced(cube, { draft_shield: "enabled", brim_type: "brim_ears" });
  check(same(JSON.parse(r.out).ignored, ["draft_shield", "brim_type"]));
});

test("slice names what it leaves out", () => {
  const cube = stl(box(100, 100, 0, 120, 120, 2));
  const left = (c: Settings = {}): string[] => {
    const [r] = sliced(cube, c);
    check(r.code === 0, r);
    return JSON.parse(r.out).ignored;
  };
  // These ask for what the engine does anyway, also if written in another way.
  check(
    same(
      left({
        sparse_infill_pattern: "grid",
        infill_direction: "45.0",
        infill_wall_overlap: "15%",
        print_sequence: "by layer",
        bridge_density: "100%",
        post_process: "",
      }),
      [],
    ),
  );
  const items: [string, string][] = [
    ["sparse_infill_pattern", "quartercubic"], ["infill_direction", "30"], ["infill_wall_overlap", "15"], ["top_surface_pattern", "concentric"],
    ["print_sequence", "by object"], ["reduce_crossing_wall", "1"], ["filament_shrink", "99%"], ["post_process", "x.py"],
  ];
  for (const [name, value] of items) check(same(left({ [name]: value }), [name]), name);
  // Supports only matter if there are any.
  check(same(left({ support_base_pattern: "honeycomb" }), []));
});

test("slice is silent about nothing", () => {
  /// A setting that is changed and does nothing is named, but not with the values of the usual profiles.
  const cube = stl(box(100, 100, 0, 120, 120, 2));
  const left = (c: Settings = {}): string[] => report(cube, c).ignored;
  const usual: Settings = {
    infill_anchor: "400%", infill_anchor_max: "20", top_bottom_infill_wall_overlap: "25%", precise_outer_wall: "1", resolution: "0.012",
    machine_min_travel_rate: "0,0", slice_closing_radius: "0.049", gap_fill_target: "nowhere", ensure_vertical_shell_thickness: "ensure_all",
    skirt_start_angle: "-135", bridge_line_width: "100%",
  };
  check(same(left(usual), []));
  const items: [string, string][] = [
    ["wipe_inward", "1"], ["infill_anchor", "2"], ["precise_outer_wall", "0"], ["gap_fill_target", "everywhere"],
    ["slicing_mode", "even_odd"], ["extra_brim_width", "2"],
  ];
  for (const [name, value] of items) check(same(left({ [name]: value }), [name]), name);
  check(
    same(left({ set_other_flow_ratios: "1", overhang_flow_ratio: "0.9" }), ["overhang_flow_ratio"]) &&
      same(left({ overhang_flow_ratio: "0.9" }), []),
  );
  check(same(left({ support_ironing: "1" }), []) && same(left({ ...SUPPORT, support_ironing: "1" }), IN_BLOOD ? [] : ["support_ironing"]));
});

test("slice jerk", () => {
  const cube = stl(box(100, 100, 0, 120, 120, 2));
  const limits: Settings = { machine_max_jerk_x: "20", machine_max_jerk_y: "20" };
  const own: Settings = {
    outer_wall_jerk: "7", inner_wall_jerk: "0", infill_jerk: "12", top_surface_jerk: "6", initial_layer_jerk: "5", travel_jerk: "30",
    initial_layer_travel_jerk: "50%",
  };
  check(!gcode(cube, own).includes("M205"));
  let text = gcode(cube, { default_jerk: "9", ...own, ...limits });
  new Print(text);
  const seen = new Map<string, [boolean, string, Set<number | undefined>]>();
  let now: number | undefined;
  let feature = "";
  let layer = -1;
  for (const line of text.split("\n")) {
    layer += line === "; CHANGE_LAYER" ? 1 : 0;
    if (line.startsWith("; FEATURE:")) feature = line.slice(11);
    const m = line.match(/^M205 X(\S+) Y(\S+)$/);
    if (m) {
      check(m[1] === m[2]);
      now = Number(m[1]);
    } else if (/^G1 X\S+ Y\S+ E[\d.]/.test(line)) {
      const later = layer > 0;
      const key = `${later ? 1 : 0}:${feature}`;
      let entry = seen.get(key);
      if (!entry) seen.set(key, (entry = [later, feature, new Set()]));
      entry[2].add(now);
    }
  }
  // 30 is more than the printer allows, and nothing for inner walls means the usual one.
  const want: Record<string, Set<number>> = { "Outer wall": new Set([7]), "Inner wall": new Set([9]), "Top surface": new Set([6]) };
  check([...seen.values()].filter(([later]) => later).every(([, n, v]) => same(v, want[n] ?? new Set([12]))), seen);
  const early = [...seen.values()].filter(([later]) => !later);
  check(
    early.length > 0 && early.every(([, , v]) => same(v, new Set([5]))) && text.includes("M205 X20 Y20") && text.includes("M205 X15 Y15"),
    seen,
  );
  // A higher jerk makes the print shorter.
  const [slow, fast] = ["2", "20"].map(j => report(cube, { default_jerk: j, ...limits }).seconds as number) as [number, number];
  check(slow > fast, slow, fast);
  text = gcode(cube, { default_jerk: "9", gcode_flavor: "klipper", accel_to_decel_enable: "1", accel_to_decel_factor: "25%", ...limits });
  check(
    text.includes("SET_VELOCITY_LIMIT SQUARE_CORNER_VELOCITY=9") &&
      text.includes("M204 S6000\nSET_VELOCITY_LIMIT ACCEL_TO_DECEL=1500 MINIMUM_CRUISE_RATIO=0.75\n"),
  );
});

test("slice goes up on the way", () => {
  const data = stl([...box(60, 60, 0, 80, 80, 3), ...box(140, 60, 0, 160, 80, 3)]);
  const ways = (text: string) => [...text.matchAll(/G1 X\S+ Y\S+ Z\S+/g)];
  const turns = (text: string) => [...text.matchAll(/G17\nG2 Z(\S+) I(\S+) J(\S+) P1/g)];
  const plain = gcode(data);
  check(ways(plain).length === 0 && turns(plain).length === 0);
  const slope = sliced(data, { z_hop_types: "Slope Lift", travel_slope: "3" });
  const p = new Print(slope[1]!);
  check(ways(slope[1]!).length > 0 && turns(slope[1]!).length === 0);
  // It is no faster: where the slope ends the Z axis stops, which its small jerk makes nearly a stop for all of them.
  const [usual, sloped] = [report(data).seconds as number, JSON.parse(slope[0].out).seconds as number];
  check(Math.abs(sloped / usual - 1) < 0.02, sloped, usual);
  // 0.4 mm up at 3 degrees are 7.6 mm along the way.
  let at: Point | undefined;
  const long: number[] = [];
  for (const line of slope[1]!.split("\n")) {
    const w: Record<string, number> = {};
    if (line.startsWith("G1 ")) for (const m of line.split(";")[0]!.matchAll(/([XYZ])(-?[\d.]+)/g)) w[m[1]!] = Number(m[2]);
    if (Object.keys(w).length === 3) long.push(dist(at!, [w.X!, w.Y!]));
    if ("X" in w) at = [w.X!, w.Y!];
  }
  check(max(long) < 11.6 && long.some(d => Math.abs(d - 7.63) < 0.02), [...new Set(long)].sort((a, b) => a - b).slice(-5));
  check(p.lines.length === new Print(plain).lines.length);
  const spiral = gcode(data, { z_hop_types: "Spiral Lift" });
  new Print(spiral);
  check(turns(spiral).length > 0 && ways(spiral).length === 0);
  // By itself it takes a circle only where a wall hangs over.
  check(turns(gcode(data, { z_hop_types: "Auto Lift" })).length === 0);
  const over = stl([...box(60, 60, 0, 80, 80, 2), ...box(59.7, 59.7, 2, 80.3, 80.3, 4), ...box(140, 60, 0, 160, 80, 4)]);
  const both = gcode(over, { z_hop_types: "Auto Lift" });
  new Print(both);
  check(turns(both).length > 0 && ways(both).length > 0);
  // At the edge of the plate there is no room for a circle.
  new Print(gcode(stl([...box(1, 1, 0, 21, 21, 2), ...box(234, 1, 0, 255, 21, 2)]), { z_hop_types: "Spiral Lift" }));
});

test("slice hops only between two heights", () => {
  const data = stl([...box(60, 60, 0, 80, 80, 4), ...box(140, 60, 0, 160, 80, 4)]);
  const text = gcode(data, { retract_lift_above: "1", retract_lift_below: "3" });
  const high = new Map<number, number>();
  for (const line of text.split("; CHANGE_LAYER").slice(1)) {
    const top = Number(line.match(/Z_HEIGHT: (\S+)/)![1]);
    high.set(top, max([...line.split("; FEATURE: Custom")[0]!.matchAll(/G1 Z([\d.]+)/g)].map(m => Number(m[1]))));
  }
  check(
    [...high.entries()].filter(([t]) => t > 0.3).every(([t, z]) => Math.abs(z - t - (0.99 < t && t < 3.21 ? 0.4 : 0)) < 1e-6),
    high,
  );
});

test("slice keeps the filament between layers", () => {
  // A tall post: every layer starts where the last one ended.
  const post = stl(box(100, 100, 0, 104, 104, 6));
  const count = (c: Settings = {}) =>
    gcode(post, {
      sparse_infill_density: "0", top_shell_layers: "0", bottom_shell_layers: "0", retraction_minimum_travel: "8", layer_change_gcode: "", ...c,
    }).split("WIPE_START").length - 1;
  const [off, on, def] = [count({ retract_when_changing_layer: "0" }), count({ retract_when_changing_layer: "1" }), count()];
  check(off < 3 && 25 < on && on === def);
  const text = gcode(post, { retract_after_wipe: "25%", retract_before_wipe: "50%" });
  const ends = [
    ...text.matchAll(/G1 E-([\d.]+)(?: F\d+)?\n(?:M73.*\n)?; WIPE_START\n(?:G1 X.*\n)+; WIPE_END\n(?:M73.*\n)?G1 E-([\d.]+)/g),
  ].map((m): [string, string] => [m[1]!, m[2]!]);
  check(ends.length > 0 && ends.every(([a, b]) => Number(a) >= 0.4 && Math.abs(Number(b) - (0.8 - Number(a)) / 4) < 1e-4), ends.slice(0, 3));
  new Print(text);
});

test("slice small loops go slower", () => {
  const hole = prism(range(40).map((i): Point => [110 + 2 * Math.cos((2 * Math.PI * i) / 40), 110 - 2 * Math.sin((2 * Math.PI * i) / 40)]), 3);
  const data = stl([...box(100, 100, 0, 120, 120, 3), ...hole]);
  const speeds = (c: Settings = {}): [Set<number>, Set<number>] => {
    const p = new Print(gcode(data, { slow_down_for_layer_cooling: "0", enable_arc_fitting: "0", ...c }));
    const near = (l: Line) => dist(l.a, [110, 110]) < 4;
    const walls = p.lines.filter(l => l.layer === 5 && l.feature.endsWith("wall"));
    return [new Set(walls.filter(near).map(l => round(l.speed))), new Set(walls.filter(l => !near(l)).map(l => round(l.speed)))];
  };
  const plain = speeds();
  check(same(speeds({ small_perimeter_threshold: "0", small_perimeter_speed: "10" }), plain));
  const [small, large] = speeds({ small_perimeter_threshold: "3", small_perimeter_speed: "30%" });
  check(same(small, new Set([60])) && same(large, plain[1]), small, large);
  check(same(speeds({ small_perimeter_threshold: "3", small_perimeter_speed: "0" })[0], new Set([100])));
});

test("slice flow of each feature", () => {
  const data = stl(box(100, 100, 0, 120, 120, 3));
  const feeds = (c: Settings = {}) => {
    const out = new Map<string, [number, number]>();
    for (const l of new Print(gcode(data, { skirt_loops: "1", skirt_distance: "3", brim_type: "outer_only", brim_width: "2", ...c })).lines) {
      const key = `${l.layer > 0 ? 1 : 0}:${l.feature}`;
      let x = out.get(key);
      if (!x) out.set(key, (x = [0, 0]));
      x[0] += l.feed;
      x[1] += dist(l.a, l.b);
    }
    return new Map([...out.entries()].map(([n, [e, d]]) => [n, e / d]));
  };
  const plain = feeds();
  const names: Record<string, string> = {
    "Outer wall": "outer_wall", "Inner wall": "inner_wall", "Sparse infill": "sparse_infill", "Internal solid infill": "internal_solid_infill",
  };
  const own: Settings = Object.fromEntries(Object.values(names).map((n, i) => [`${n}_flow_ratio`, `0.${90 - 5 * i}`]));
  // Nothing without the setting that turns them on.
  check(same(feeds(own), plain));
  const some = feeds({ set_other_flow_ratios: "1", first_layer_flow_ratio: "1.1", brim_flow_ratio: "0.8", ...own });
  for (const [key, e] of some) {
    const later = key.startsWith("1:");
    const feature = key.slice(2);
    const want =
      Number(own[`${names[feature]}_flow_ratio`] ?? 1) * (later || feature === "Skirt" || feature === "Brim" ? 1 : 1.1) * (feature === "Brim" ? 0.8 : 1);
    check(Math.abs(e / plain.get(key)! - want) < 0.003, later, feature, e / plain.get(key)!, want);
  }
});

test("slice walls go the other way", () => {
  const data = stl([...box(100, 100, 0, 120, 120, 1), ...box(105, 105, 0, 115, 115, 1, true)]);
  const turns = (c: Settings = {}) => {
    const out = new Map<boolean, number>();
    for (const l of new Print(gcode(data, c)).lines) {
      if (l.feature === "Outer wall" && l.layer === 2) {
        const hole = 104 < l.a[0] && l.a[0] < 116 && 104 < l.a[1] && l.a[1] < 116;
        out.set(hole, (out.get(hole) ?? 0) + (l.a[0] - 110) * (l.b[1] - 110) - (l.b[0] - 110) * (l.a[1] - 110));
      }
    }
    return out;
  };
  const [usual, other] = [turns(), turns({ wall_direction: "cw" })];
  check(usual.get(false)! > 0 && 0 > usual.get(true)! && other.get(true)! > 0 && 0 > other.get(false)!);
});

test("slice fans start slowly and turn", () => {
  const cube = stl(box(100, 100, 0, 120, 120, 3));
  const side: Settings = { auxiliary_fan: "1", additional_cooling_fan_speed: "70", close_additional_fan_first_x_layers: "1" };
  const fan = (c: Settings = {}) => [...gcode(cube, { ...side, ...c }).matchAll(/M106 P2 S(\d+)/g)].map(m => Number(m[1]));
  check(
    same(fan(), fan({ additional_fan_full_speed_layer: "2" })) &&
      same(fan(), [0, 178, 0]) &&
      same(fan({ additional_fan_full_speed_layer: "5" }), [0, 44, 89, 133, 178, 0]),
  );
  const speeds = (c: Settings = {}) =>
    new Set([...gcode(cube, { fan_min_speed: "10", fan_max_speed: "10", ...c }).matchAll(/M106 S(\d+)/g)].map(m => Number(m[1])));
  check(same(speeds(), new Set([0, 26, 255])) && same(speeds({ part_cooling_fan_min_pwm: "30" }), new Set([0, 77, 255])));
});

test("slice small infill and short gaps", () => {
  const data = stl(box(100, 100, 0, 106, 106, 4));
  const sparse = (c: Settings = {}) => new Print(gcode(data, c)).lines.some(l => l.feature === "Sparse infill");
  check(sparse() && !sparse({ minimum_sparse_infill_area: "40" }));
  const thin = stl(box(100, 100, 0, 120, 101.5, 2));
  const gaps = (c: Settings = {}) => new Print(gcode(thin, c)).lines.filter(l => l.feature === "Gap infill").length;
  const [g1, g0, gbig] = [gaps({ filter_out_gap_fill: "1" }), gaps(), gaps({ filter_out_gap_fill: "99999" })];
  check(g1 === g0 && g0 > 0 && gbig === 0);
});

test("slice finishes one part after the other", () => {
  /// The nozzle comes to each part once on a layer, and to each hole with all its walls.
  const data = stl([60, 100, 140].flatMap(x => [60, 100].flatMap(y => box(x, y, 0, x + 20, y + 20, 2))));
  let p = new Print(gcode(data, { reduce_infill_retraction: "1" }), { lazy: true });
  for (const k of range(10)) {
    const parts = p.lines.filter(l => l.layer === k).map(l => `${Math.floor(l.a[0] / 40)},${Math.floor(l.a[1] / 40)}`);
    check(new Set(parts).size === 6 && pairs(parts).filter(([a, b]) => a !== b).length === 5, k);
  }
  const holes = range(4).flatMap(x =>
    range(3).flatMap(y =>
      prism(
        range(24).map((i): Point => [105 + 10 * x + 2 * Math.cos((2 * Math.PI * i) / 24), 105 + 10 * y - 2 * Math.sin((2 * Math.PI * i) / 24)]),
        2,
      ),
    ),
  );
  const text = gcode(stl([...box(100, 100, 0, 140, 130, 2), ...holes]), { reduce_infill_retraction: "1" });
  p = new Print(text, { lazy: true });
  for (const k of range(1, 9)) {
    const walls = p.lines.filter(l => l.layer === k && l.feature.endsWith("wall"));
    for (const x of range(4)) {
      for (const y of range(3)) {
        const at = walls.flatMap((l, i) => (dist(l.a, [105 + 10 * x, 105 + 10 * y]) < 3.5 ? [i] : []));
        const feats = at.map(i => walls[i]!.feature);
        check(at[at.length - 1]! - at[0]! === at.length - 1 && same(feats, [...feats].sort()), k, x, y);
      }
    }
  }
  // Once for each of the 13 rings of walls, and a few times for what is between them.
  const wipes = text.split("WIPE_START").length - 1;
  check(wipes < 10 * 24, wipes);
});

test("slice goes from the inner wall to the seam beside it", () => {
  for (const data of [
    stl(box(100, 100, 0, 140, 130, 3)),
    stl(prism(range(90).map((i): Point => [120 + 20 * Math.cos((2 * Math.PI * i) / 90), 120 + 20 * Math.sin((2 * Math.PI * i) / 90)]), 3)),
  ]) {
    const p = new Print(gcode(data));
    for (const [a, b] of pairs(p.lines)) {
      if (a.layer === b.layer && b.layer > 0 && a.feature === "Inner wall" && b.feature === "Outer wall") {
        check(dist(a.b, b.a) < 3, a, b);
      }
    }
  }
});

test("slice holds no bridge that is short enough", () => {
  // The top goes 8 mm from one foot to the other.
  const held = (tris: Triangle[], c: Settings) => gcode(stl(tris), { ...SUPPORT, ...c }).includes("; FEATURE: Support");
  const foot = (x: number) => box(x, 100, 0, x + 8, 120, 4);
  const legs = [...foot(100), ...foot(116), ...box(100, 100, 4, 124, 120, 8)];
  // This one reaches out on one side as well, and the other only there.
  const more = [...foot(100), ...foot(116), ...box(100, 100, 4, 132, 120, 8)];
  const arm = [...foot(100), ...box(100, 100, 4, 108, 128, 8)];
  for (const support_type of ["tree(auto)", "normal(auto)"]) {
    const c = { support_type, bridge_no_support: "1" };
    check(held(legs, { support_type }) && held(legs, { ...c, max_bridge_length: "7" }), support_type);
    check(!held(legs, { ...c, max_bridge_length: "9" }) && !held(legs, c), support_type);
    check(held(more, c) && held(arm, c), support_type);
    // A narrow gap is not something to lie on, and lines along the feet do not lie on them.
    check(held([...foot(100), ...foot(116), ...box(100, 100, 4, 115, 120, 8)], c), support_type);
    check(held(legs, { ...c, bridge_angle: "90" }) && !held(legs, { ...c, bridge_angle: "180" }), support_type);
    // Of a wide one only what is beside a hole, or reaches past a foot, is held.
    const wide = (y: number, more: Triangle[]) => [...box(100, 100, 0, 108, 180, 4), ...box(116, 100, 0, 124, y, 4), ...box(100, 100, 4, 124, 180, 8), ...more];
    for (const [tris, low, high] of [[wide(180, box(110, 138, 4, 114, 142, 8, true)), 137, 143], [wide(176, []), 175, 181]] as [Triangle[], number, number][]) {
      const p = new Print(gcode(stl(tris), { ...SUPPORT, ...c }));
      const ys = p.lines.filter(l => l.feature.startsWith("Support") && l.layer > 8).flatMap(l => [l.a[1], l.b[1]]);
      check(ys.length > 20 && min(ys) > low - 2 && max(ys) < high + 2, support_type, ys.length, min(ys), max(ys));
    }
    // In OrcaSlicer the length alone is enough for a tree.
    check(held(legs, { support_type, max_bridge_length: "9" }) === (support_type === "normal(auto)"), support_type);
  }
});
