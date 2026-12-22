#!/usr/bin/env bash
# Cross-compiles the engine for x86-64 Windows, on Linux: build/windows/slicenv-engine.exe.
# RATTLE is as for build.sh, which has to pass first: it checks the proofs, and nothing is proved here,
# since Rattle has no model of Windows. LINK_WINDOWS is Rattle's Windows linker; by default it is
# $RATTLE/build/link_windows, and is built there if it is missing.
set -euo pipefail
cd "$(dirname "$0")"
: "${RATTLE:?set RATTLE to the rattle folder of an Open Rattle checkout}"
here=$PWD out=$PWD/build/windows
RATTLE=$(realpath "$RATTLE")
rattle=$RATTLE/build/rattle
linker=${LINK_WINDOWS:-$RATTLE/build/link_windows}
libraries=core,os,access,heap,global,alloc,std

cd "$RATTLE"
# shellcheck source=/dev/null
source bootstrap/steps.sh

if [ ! -x "$linker" ]; then
  mkdir -p build/link_windows.work
  compile "$rattle" build/link_windows.work compiler/cli/link_windows
  link "$rattle" build/link_windows.work link_windows
  install build/link_windows.work/link_windows "$linker"
  rm -rf build/link_windows.work
fi

rm -rf "$out"
mkdir -p "$out"

# windows_step STEP NAME ARGUMENT...
windows_step() {
  "$rattle" "$1" --target x86_64-windows --library-crates $libraries --crate-name "$2" --output "$out/$2.$1" "${@:3}"
}

# front NAME ROOT DEPENDENCY...
front() {
  local name=$1 root=$2 dependency options=() step
  for dependency in "${@:3}"; do
    options+=(--interface "$out/$dependency.interface" --codegen-interface "$out/$dependency.codegen-interface")
  done
  for step in interface codegen-interface bodies; do
    windows_step $step "$name" "${options[@]}" "$root"
  done
}

names=()
for crate in $(TARGET=x86_64-windows crates library/std); do
  names+=("$(name "$crate")")
  front "$(name "$crate")" "$(root "$crate")" $(for d in $(TARGET=x86_64-windows dependencies "$crate"); do name "$d"; done)
done
# From here, so that the program names its source by a relative path.
cd "$here"
front slicing slicing/src/lib.rt core std
front slicenv_engine src/main.rt core std slicing
names+=(slicing slicenv_engine)

below=() objects=()
for crate in "${names[@]}"; do
  windows_step object "$crate" -O3 "$out/$crate.bodies" "${below[@]}"
  below+=("$out/$crate.bodies")
  objects=("$out/$crate.object" "${objects[@]}")
done
"$linker" link --unproved --target x86_64-windows --library-crates $libraries --crate-name slicenv_engine \
  --output "$out/slicenv-engine.exe" "${objects[@]}"
find "$out" -type f ! -name '*.exe' -delete
ls -l "$out"
