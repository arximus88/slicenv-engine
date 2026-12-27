# slicenv-engine

The slicing engine of [Slicenv](https://github.com/arximus88/slicenv), written in [Rattle](https://github.com/openrattleorg/rattle), a Rust-like language whose compiler checks proofs about the code.

**It cannot print yet.** Version 0.1 draws a fast preview: the walls and the infill of every layer, in milliseconds, for Slicenv to show while OrcaSlicer or Bambu Studio is still slicing. The goal is a full engine.

```sh
slicenv-engine preview MODEL.stl OUT.gcode [--first-layer UM] [--layer UM] [--width UM] [--walls N]
                 [--inner-width UM] [--infill PERCENT [--top LAYERS] [--bottom LAYERS]]
slicenv-engine --version    # slicenv-engine 0.1.1 protocol 1
```

`MODEL.stl` is a binary STL in millimetres, already placed on the plate. Lengths are in micrometres. By default there is one wall and no infill; `--inner-width`, for everything but the outer wall, is the same as `--width`, `--top` is 4 and `--bottom` is 3. `OUT.gcode` has Bambu Studio's comments (`CHANGE_LAYER`, `Z_HEIGHT`, `FEATURE`, `LINE_WIDTH`) and is **for viewing only**. A one-line JSON report goes to stdout; `open_chains` above 0 means that the mesh has holes. The exit code is 0 on success, 1 for a bad file and 2 for bad options.

## What is proved

The kernel in [`slicing`](slicing) works on whole micrometres and is proved, for every input that its contracts allow, to end without a panic, overflow or access out of bounds, and:

- each triangle that crosses a layer gives exactly one segment, inside the triangle's bounding box;
- a contour is drawn only after a proved check that it is closed;
- a layer is written only after a proved check that no two lines of its walls and infill cross (they may touch);
- each E value is the exact volume of the path so far, rounded down.

The command line around it is proved memory safe and nothing more. Reading the STL, joining segments into contours, simplifying them, merging parts that overlap, moving the walls inwards and choosing the infill are only tested.

## Walls and infill

Parts that overlap or touch are merged, and slits under 0.1 mm are closed. The outer wall keeps half a line from the contour, the second one is a whole line further, and the next ones overlap a little, as in OrcaSlicer. Where a detail is thinner than a line, its contour is drawn instead, down to 0.1 mm.

A place is solid if one of the next `--top` layers does not cover it, or one of the last `--bottom` layers is not under it; the rest gets lines at 45 degrees, turned on every layer. E is the volume of a line with round sides, so a cube with 100 % infill weighs what it should, within 2 %.

Still missing: filling of gaps narrower than a line, directions for bridges, and everything that a printer needs, such as temperatures, speeds, retraction and cooling.

## Building

On x86-64 Linux with [Bazel](https://bazel.build), or Bazelisk. `toolchain.sh` downloads Open Rattle at a fixed commit and the compiler that we built from it (`toolchain.lock` pins both), so there is nothing to bootstrap.

```sh
./toolchain.sh && export RATTLE=$PWD/.rattle/rattle
./build.sh              # checks the proofs and builds for Linux
./build-windows.sh      # cross-compiles for Windows
python3 tools/test.py   # tests
uv run --script tools/fuzz.py   # compares the walls with Shapely on random scenes
./pack.sh               # dist/ for a release
```

The proofs are checked for Linux. Rattle has no model of Windows, so the Windows program comes from the same source, and is only tested. CI does all of this and runs the tests on Windows too; a tag `vX.Y.Z` makes a draft release.

To use a compiler of your own, set `RATTLE` to the `rattle` folder of an Open Rattle checkout that has one in `build/rattle`.

## License

Apache-2.0. The kernel began as an experiment on top of Open Rattle. The binary contains Rattle's standard library, whose notices are in `NOTICE-rattle` in the release archive.
