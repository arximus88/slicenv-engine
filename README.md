# slicenv-engine

The slicing engine of [Slicenv](https://github.com/arximus88/slicenv), written in [Rattle](https://github.com/openrattleorg/rattle), a Rust-like language whose compiler checks proofs about the code.

**It cannot print yet.** Version 0.1 draws a fast preview: the outer wall of every layer, in milliseconds, for Slicenv to show while OrcaSlicer or Bambu Studio is still slicing. The goal is a full engine.

```sh
slicenv-engine preview MODEL.stl OUT.gcode [--first-layer UM] [--layer UM] [--width UM]
slicenv-engine --version    # slicenv-engine 0.1.0 protocol 1
```

`MODEL.stl` is a binary STL in millimetres, already placed on the plate. Options are in micrometres. `OUT.gcode` has Bambu Studio's comments (`CHANGE_LAYER`, `Z_HEIGHT`, `FEATURE`, `LINE_WIDTH`) and is **for viewing only**. A one-line JSON report goes to stdout; `open_chains` above 0 means that the mesh has holes. The exit code is 0 on success, 1 for a bad file and 2 for bad options.

## What is proved

The kernel in [`slicing`](slicing) works on whole micrometres and is proved, for every input that its contracts allow, to end without a panic, overflow or access out of bounds, and:

- each triangle that crosses a layer gives exactly one segment, inside the triangle's bounding box;
- a contour is drawn only after a proved check that it is closed;
- each E value is the exact volume of the path so far, rounded down.

The command line around it is proved memory safe and nothing more. Reading the STL, joining segments into contours, simplifying them and moving the wall half a line inwards are only tested. Overlapping parts are not merged.

## Building

x86-64 Linux, with an Open Rattle checkout whose compiler is built (its README says how; it takes hours). Version 0.1.0 was built with Open Rattle commit `02d36809c`.

```sh
export RATTLE=/path/to/rattle/rattle
./build.sh              # checks the proofs and builds
python3 tools/test.py   # tests
./pack.sh               # dist/*.tar.gz for a release
```

## License

Apache-2.0. The kernel began as an experiment on top of Open Rattle. The binary contains Rattle's standard library, whose notices are in `NOTICE-rattle` in the release archive.
