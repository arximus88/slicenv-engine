#!/usr/bin/env bash
# Puts the Open Rattle that this engine is built with into .rattle: its source at a fixed commit, and the
# compiler that we built from it, so that nobody has to bootstrap it for hours. `toolchain.lock` pins both.
# Then: export RATTLE=$PWD/.rattle/rattle
set -euo pipefail
cd "$(dirname "$0")"
source ./toolchain.lock
if [ ! -d .rattle/.git ]; then
  git init -q .rattle
  git -C .rattle remote add origin https://github.com/openrattleorg/rattle.git
fi
git -C .rattle fetch -q --depth 1 origin "$COMMIT"
git -C .rattle checkout -q --detach FETCH_HEAD
archive=.rattle/$ARCHIVE
curl -fsSL --retry 3 -o "$archive" "https://github.com/arximus88/slicenv-engine/releases/download/$TAG/$ARCHIVE"
echo "$SHA256  $archive" | sha256sum --check --quiet
mkdir -p .rattle/rattle/build
tar -xzf "$archive" -C .rattle/rattle/build rattle link_windows
rm "$archive"
echo "Open Rattle $COMMIT is in $PWD/.rattle/rattle"
