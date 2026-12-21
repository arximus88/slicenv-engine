#!/usr/bin/env bash
# Proves the engine and builds it. RATTLE is the `rattle` folder of a checkout of
# https://github.com/openrattleorg/rattle with its compiler built (build/rattle).
set -euo pipefail
cd "$(dirname "$0")"
: "${RATTLE:?set RATTLE to the rattle folder of an Open Rattle checkout}"
bazel build --jobs="${JOBS:-6}" --override_module=rattle="$RATTLE" //:slicenv_engine
