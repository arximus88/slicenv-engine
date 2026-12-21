#!/usr/bin/env bash
# Tests the built engine and packs it for a release: dist/slicenv-engine-<version>-linux-x86_64.tar.gz
set -euo pipefail
cd "$(dirname "$0")"
: "${RATTLE:?set RATTLE to the rattle folder of an Open Rattle checkout}"
python3 -I tools/test.py
version=$(bazel-bin/slicenv_engine --version | cut -d' ' -f2)
name=slicenv-engine-$version-linux-x86_64
rm -rf "dist/$name" "dist/$name.tar.gz"
mkdir -p "dist/$name"
install -m755 bazel-bin/slicenv_engine "dist/$name/slicenv-engine"
install -m644 LICENSE "dist/$name/LICENSE"
install -m644 "$RATTLE/NOTICE" "dist/$name/NOTICE-rattle"
tar --sort=name --owner=0 --group=0 --mtime=@0 -C "dist/$name" -czf "dist/$name.tar.gz" .
sha256sum "dist/$name.tar.gz"
