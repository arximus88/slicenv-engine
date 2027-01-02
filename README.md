# slicenv-engine

Two slicing engines of [Slicenv](https://github.com/arximus88/slicenv) with the same command line, settings and tests:

| | [Rattle](https://github.com/openrattleorg/rattle) | [Blood](https://github.com/anomalyco/blood) |
|---|---|---|
| Folders | [`src`](src), [`slicing`](slicing) | [`blood`](blood) |
| What it is for | **Reliable.** A Rust-like language whose compiler checks proofs: no layer is written before a proved check of it | **New.** The faster one, and the place for what other slicers do not have |
| In Slicenv | slices for the printer from version 0.3 on, if you choose it | draws the layers while you edit |
| Printed with it | a cube and a small table on tree supports, both in PLA on a Bambu Lab A1 | nothing yet |

They compete, on purpose. Who can do what, next to OrcaSlicer, Bambu Studio, PrusaSlicer and Cura, is in the [plan](docs/PLAN.md), and how all six do on the same models is in the [comparison](docs/RIVALS.md).

**Both are an experiment.** What follows is about the Rattle engine, and nearly all of it goes for [Blood](#the-blood-engine) as well. `preview` draws the walls and the infill of every layer in milliseconds, for Slicenv to show while OrcaSlicer or Bambu Studio is still slicing. `slice` writes G-code for a printer. The goal is a full engine: see also [what happens to each of OrcaSlicer's settings](docs/SETTINGS.md). The documents in `docs` are in Ukrainian.

```sh
slicenv-engine preview MODEL.stl OUT.gcode [--first-layer UM] [--layer UM] [--width UM] [--walls N]
                 [--inner-width UM] [--infill PERCENT [--top LAYERS] [--bottom LAYERS]]
slicenv-engine slice MODEL.stl OUT.gcode --settings FILE [--progress]
slicenv-engine capabilities # {"preview":1,"slice":1,"progress":1,"labels":1,"engine":"rattle"}
slicenv-engine --version    # slicenv-engine 0.5.24 protocol 1
```

`MODEL.stl` is a binary STL in millimetres, already placed on the plate. Lengths are in micrometres. By default there is one wall and no infill; `--inner-width`, for everything but the outer wall, is the same as `--width`, `--top` is 4 and `--bottom` is 3. `OUT.gcode` has Bambu Studio's comments (`CHANGE_LAYER`, `Z_HEIGHT`, `FEATURE`, `LINE_WIDTH`) and is **for viewing only**. A one-line JSON report goes to stdout; `open_chains` above 0 means that the mesh has holes. `capabilities` lists the commands, each with the version of its options and output, and after 0.5.13 also says which of the two engines this is, `rattle` or `blood`; 0.1.1 and older do not have it. The exit code is 0 on success, 1 for a bad file and 2 for bad options.

## What is proved

The kernel in [`slicing`](slicing) works on whole micrometres and is proved, for every input that its contracts allow, to end without a panic, overflow or access out of bounds, and:

- each triangle that crosses a layer gives exactly one segment, inside the triangle's bounding box;
- a contour is drawn only after a proved check that it is closed;
- the lines of each kind, and those inside a part together, are printed in an order that has passed a proved check: each line is in it, and only once;
- a layer is written only after a proved check that no two lines of its walls and infill cross (they may touch); the two or three directions of a grid, triangles or cubes, which have to cross, are each checked with everything else;
- each E value is the exact volume of the path so far, rounded down.

The command line around it is proved memory safe and nothing more. Reading the STL, joining segments into contours, simplifying them, merging parts that overlap, moving the walls inwards and choosing the infill are only tested.

The layers are worked on by up to 16 threads. The G-code does not depend on how many there are.

## Walls and infill

Parts that overlap or touch are merged, and slits under 0.1 mm are closed. The outer wall keeps half a line from the contour, the second one is a whole line further, and the next ones overlap a little, as in OrcaSlicer. Where a detail is thinner than a line, `preview` draws its contour, down to 0.1 mm, and `slice` a line through its middle. `slice` does the same where a wall is up to 1.7 lines wide, if it is a wall of its own or stays that thin for over 4 mm: two lines there, as in OrcaSlicer without `detect_thin_wall`, would have up to twice the plastic.

A place is solid if one of the next `--top` layers does not cover it, or one of the last `--bottom` layers is not under it; the rest gets lines at 45 degrees, turned on every layer and joined along the walls. E is the volume of a line with round sides, so a cube with 100 % infill weighs what it should, within 2 %.

The first solid lines above sparse infill are bridges from one of its lines to the next. `slice` draws them across those lines, by default as round threads as wide as the nozzle, with their own speed and the fan of a bridge. Where one would end over nothing, it goes on to the next line below. Strips narrower than the gaps of the infill get usual lines. Where such a line, or one in a gap, goes over nothing for more than 2 mm, it is no faster than an internal bridge.

A bridge reaches 3 lines over what it lies on. Its lines go in the direction in which the most of them lie on something at both ends, and of such directions in the one with the shortest lines.

With `grid` for `sparse_infill_pattern`, `slice` draws half of the sparse lines each way on every layer. Their ends are joined along the walls, no piece of them twice. With `gyroid` it follows that surface: curves that change from layer to layer, and most of a layer is one path. Every other pattern gives the lines above. With `crosshatch` the lines go one way, higher up they bend into a zigzag, and that turns into lines of the other direction; they never cross in a layer. `triangles`, `tri-hexagon` and `cubic` have a third of the lines in each of three directions: three of them meet in a point, or leave hexagons between the triangles, or move with the height, so that they are the faces of cubes standing on a corner. With `concentric` the lines go along the walls, one in the other. `honeycomb` has six-sided cells; every third side of them has two lines, on each layer other ones. `lightning` has lines only under what lies on them: branches that grow out of the walls, each layer a little further than the last one, as far as `lightning_overhang_angle` lets them.

With `monotonicline` for `top_surface_pattern` or `bottom_surface_pattern`, `slice` draws single lines there, one after another in the same direction. With `only_one_wall_top`, a part of a layer with nothing at all above it has one wall; a step with more on top of it keeps them all.

Places too narrow for a line, down to 0.12 mm, get one along their middle that is as wide as they are.

## G-code for a printer

`slice` is an experiment. It writes a whole file for one filament: machine limits, temperatures, speed and acceleration of each feature, retraction with a wipe and a lift, the fan, and slower lines on layers that would not have time to cool.

`FILE` has the settings under OrcaSlicer's names, one `name = value` on a line, as in the `CONFIG_BLOCK` of its G-code. A missing setting, a value out of range or a model that does not fit on the plate is an error. So are rafts, more than one nozzle and G-code flavours other than Marlin and Klipper. Settings that the engine knows but does not follow, such as a draft shield or a `honeycomb` infill, are listed under `ignored` in the report if they ask for something else than it does.

The two spare bytes of each STL triangle may have the number of the object that it belongs to, 0 for none. With 2 to 64 objects and a Bambu Lab printer, what belongs to each of them, its supports included, is in a block of its own on every layer (`M624` ... `M625`), so the printer can leave out one that went wrong. Nothing after a block counts on anything in it. The brim, the skirt and supports that hold several objects are in no block.

With `--progress`, lines like `progress 40` go to stderr, in percent. If the lowest point of the model is not at 0, the model is put on the plate anyway, and the report says by how much in `moved_z_mm`.

A model with nothing to print on the first layer is an error. Parts that start in the air, with neither the model nor a support below them, are printed, but the report warns about them: `floating` is how many there are, and `floating_at` has a corner (`x`, `y`), the height of the underside (`z`) and the area (`mm2`) of the 20 biggest ones.

The start, end and layer change G-code come from the settings too, with OrcaSlicer's placeholders: `[name]`, `{expression}` and `{if}` with `{elsif}`, `{else}` and `{endif}`. A name that the engine does not know is an error, so nothing unfinished gets to a printer. For nine Bambu Lab printers with one nozzle (the A2L is not supported yet) the result is the same as OrcaSlicer 2.5.0 writes, give or take 0.002 mm.

What the start G-code does not heat, the bed or the nozzle, is heated before it, and both are turned off at the end in any case.

The seam of the outer wall is where `seam_position` says: `back`, `nearest`, `random`, or for `aligned` in a corner, best one that goes in, and near the seam of the layer below.

A skirt goes round everything, and a brim outside, inside holes or both. A wall that hangs over the layer below slows down gradually between the `overhang_*_speed` settings, and gets the fan of a bridge from `overhang_fan_threshold` on; one with nothing under it goes as fast as a bridge. In the G-code of Blood, where half of a line or more hangs over, it is called `Overhang wall`, as in OrcaSlicer.

The time comes from the speeds, accelerations and jerks of the printer. `M73` tells the printer how much is done and how many minutes are left. The print itself takes about as long as OrcaSlicer 2.5.0 says. Small layers take longer on an A1, because the time for a picture does not count as cooling here.

With `enable_support`, what hangs over further than `support_threshold_angle` allows gets an upright support, down to the plate or to the part: lines far apart, closer ones in the top layers, and gaps of whole layers above and below. Tree supports have the same roof on thin branches, which lean round the part, meet and get thicker on the way down. They stand on the part only where they cannot reach the plate. The places of a bridge whose lines lie on something at both ends get none if these are no longer than `max_bridge_length`, with `bridge_no_support` also under upright ones; 0 is any length then. A branch is drawn in one go where that is possible, first its inside and then the line round it.

A ceiling with a hole, as over the head of a screw that goes in from below, needs no support with `counterbore_hole_bridging`. With `partiallybridge` its first layer leaves out a slot as wide as the hole, from one side to the other, so that every line lies on something at both ends. The second layer goes across the slot and leaves out a square, and from the third one on the hole has its shape. With `sacrificiallayer` the first layer closes the hole, to be cut out after the print. The report says in `counterbores` how many there are. Places wider than 20 mm, holes that change in the next two layers and ceilings that do not lie on something all the way round stay as they are.

**Arc overhangs** are an experiment of ours, off by default, and no printer has tried them yet. With `arc_overhangs`, a flat shelf that holds on to the part on one side and ends in the air gets no support. Lines in the shape of waves grow from the part outwards, each one pressed against the side of the one before, and one line along the free edge closes them. `arc_overhang_reach` is how far a shelf may stick out, 10 mm unless set, and `arc_overhang_speed` how fast the waves go, 2 mm/s. The fan is at full speed there, and the next three layers are slow; in Blood only over the shelf and 2 mm round it. Every line is checked to lie next to an earlier one and to cross none; a shelf that fails gets supports as usual.

With `auto_brim`, only things that are over 6 times as high as their foot is wide, or that stand on less than 50 mm², get a brim. For those, each foot counts by itself, so a thing on a few tiny feet far apart gets one, too. Half a wall line or more over nothing is an `Overhang wall` in the G-code. This rule is ours, so its width is not the same as in OrcaSlicer. `brim_ears` draws round pieces, `brim_width` from the corner, only where corners are sharper than `brim_ears_max_angle`: those come off the plate first. `slicenv-engine` has them, the engine in Blood does not.

With `seam_slope_type`, a wall closes with a scarf seam: it starts low and thin, gets up to its height over `seam_slope_min_length`, and at the end goes on over that part with the plastic that is missing there, so there is no step. On a small loop a third of it is enough. The first layer, places that hang over by more than `scarf_overhang_threshold`, walls of changing width and, with `seam_slope_conditional`, sharp corners keep the usual seam.

With `ironing_type` `top` or `topmost`, the nozzle goes over what is seen from above once more, with the plastic of `ironing_flow`, so that it gets smoother. That is the last thing that it does on the layer, or on each object if there are several. `solid`, other patterns and a fan speed of its own are not supported.

With `fuzzy_skin` the visible walls go a little in and out, so that the surface is rough and hides the layers: `external` walls, those of a `hole`, `all` of them, or `allwalls` with the inner ones. They move by up to `fuzzy_skin_thickness` to each side, every `fuzzy_skin_point_distance`, and by less where there is no room, so that no two lines cross. All kinds of noise but `voronoi` are there, and so are waves (`ripple`). Only the lines move: `fuzzy_skin_mode` `extrusion` and `combined` are not supported.

`spiral_mode` prints a vase: `bottom_shell_layers` of a closed bottom, and above it one wall that goes up all the time, without a seam, a retraction or a travel move. With `spiral_mode_smooth` it also goes outwards or inwards bit by bit instead of by a small step once in every round, by up to `spiral_mode_max_xy_smoothing`. Settings that need more than one wall are turned off, and the model is taken as solid. It has to be one object with one part on each layer; anything else is an error. The engine in Blood has no vase mode.

With `enable_arc_fitting`, at least four lines in a row that stay within 0.012 mm of a circle are written as one arc (`G2`, `G3`).

The commands for a timelapse go after the walls of each layer, as in OrcaSlicer. The smooth one, which needs a wipe tower, is not there yet.

## Building

On x86-64 Linux with [Bazel](https://bazel.build), or Bazelisk. `toolchain.sh` downloads Open Rattle at a fixed commit and the compiler that we built from it (`toolchain.lock` pins both), so there is nothing to bootstrap.

```sh
./toolchain.sh && export RATTLE=$PWD/.rattle/rattle
./build.sh              # checks the proofs and builds for Linux
./build-windows.sh      # cross-compiles for Windows
bun test --parallel ./tools/tests   # tests, with Bun
tools/rivals.ts         # slices the same models with other slicers, see docs/RIVALS.md
uv run --script tools/fuzz.py   # compares the walls with Shapely on random scenes
./pack.sh               # dist/ for a release
```

The proofs are checked for Linux. Rattle has no model of Windows, so the Windows program comes from the same source, and is only tested. CI does all of this and runs the tests on Windows too; a tag `vX.Y.Z` makes a draft release.

To use a compiler of your own, set `RATTLE` to the `rattle` folder of an Open Rattle checkout that has one in `build/rattle`.

## The Blood engine

[`blood`](blood) has no proofs, only tests. What both engines have, they do by the same rules. What is new in it gets a setting of its own and is off by default, because its `preview` has to show what the Rattle engine will print.

So far there are five such things. One was the scarf seam, which `slicenv-engine` has now, too: with `seam_slope_type` a wall starts low and thin, gets up to its height on the way, and at the end goes on over that part with what is missing there, so there is no step where it closes. The `seam_slope_*` and `scarf_*` settings are OrcaSlicer's. The other is ironing of the top: with `ironing_type` `top` or `topmost` the nozzle goes over what is seen from above once more, with hardly any plastic. Lines and plastic are as in OrcaSlicer 2.5.5. With `support_ironing` it does the same on the highest layer of each support, so that the part above lies on something smoother; its lines go across those of the support, where OrcaSlicer's go along them and half of them would be over the gaps. No printer has tried any of this yet.

The third is **ribs under a roof**, for a smooth top on very little infill. `roof_span` is the engine's own setting: how far, in millimetres, the first solid lines over `grid` infill may go over nothing. 0 turns it off. Under each roof more lines grow between those of the grid, from both sides and by no more than `lightning_overhang_angle` allows, until they meet right under it, and the solid lines go across them. On 38 real models with the settings of the A1, by the engine's own estimate:

| | Time | Filament | Ways over nothing longer than 6 mm |
|---|---|---|---|
| `grid`, 15 % | 99.2 h | 1242 m | 0.1 m |
| `grid`, 5 %, `roof_span = 5` | **86.0 h** | **1080 m** | 0.0 m |

Parts with so little infill are weaker inside. No printer has tried this yet.

The fourth is **ways round other parts**, so that the nozzle does not hit a tall part or an edge that curled up. `travel_around` is the engine's own setting, too: how far, in millimetres, the nozzle stays away from the parts and supports that it only passes; 0 turns it off. It leaves a part on a side that is near, goes between the others, and comes to the next one in the same way. Only where there is no room does it go straight over them. On 11 plates with copies of real models, without supports and with `travel_around = 1.5`, by the G-code and the engine's own estimate:

| | Ways over a part that is only passed | Over any part, between two parts | Time |
|---|---|---|---|
| straight | 192 | 374 m | 101.1 h |
| `travel_around = 1.5` | **0** | **81 m** | 101.7 h |

Inside one part the ways are as before. No printer has tried this yet.

The fifth is **even walls**, against stripes where a part suddenly gets narrower. Its layers there have less time to cool, so they are printed slower, and a wall that is printed slower shines in another way. `wall_speed_change` is the engine's own setting: by how many percent the speed of the visible wall may change from one layer to the next. 0 turns it off. The walls of the layers below and above get slower step by step; the lines inside are as fast as ever. On 38 real models with the settings of the A1, by the G-code and the engine's own estimate:

| | Layers where the visible wall is over 25 % faster or slower than below | Time |
|---|---|---|
| as ever | 98 | 99.5 h |
| `wall_speed_change = 10` | 11 | 99.7 h |
| `wall_speed_change = 5` | 11 | 99.9 h |

In what is left, most of the wall hangs over and is slow for that. No printer has tried this yet.

Its `preview` is there for speed: on 56 real models it takes 6 ms (median) where the other one takes 25 ms, and 12 ms instead of 100 ms with two walls and solid layers. A release has it next to the engine as `slicenv-preview`.

By default it draws the outer wall only. `--walls`, `--inner-width`, `--infill`, `--top` and `--bottom` mean the same as for the engine, but `--top` and `--bottom` also work without `--infill`. The lines of the infill are not joined along the walls, and there are no bridges and no gap infill.

Its `slice` takes the same settings file, gives the same report and follows the same settings. On 46 real models without supports it is 5 times as fast as the engine (median), and no slower on any. With tree supports, on 26 of them, it was 9 times as fast. No printer has tried it yet. With `BLOOD=1` the engine's own tests of `slice` run on it.

```sh
./blood/build.sh           # downloads Blood 0.0.30, tests and builds build/slicenv-engine-blood
./blood/build-windows.sh   # cross-compiles build/windows-blood/slicenv-engine.exe
ENGINE=build/slicenv-engine-blood BLOOD=1 bun test --parallel ./tools/tests ./blood/tools
bun blood/tools/bench.ts bazel-bin/slicenv_engine build/slicenv-engine-blood
```

## License

[AGPL-3.0-or-later](LICENSE) from version 0.5.23 on, for both engines: whoever passes on a changed version, or lets others use one over a network, has to give them its source under the same license. Versions up to 0.5.22 stay under Apache-2.0. The kernel began as an experiment on top of Open Rattle, and what comes from there is under [Apache-2.0](LICENSE-APACHE); the head of each file says what applies to it. The binary contains Rattle's standard library, whose notices are in `NOTICE-rattle` in the release archive.
