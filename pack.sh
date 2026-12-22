#!/usr/bin/env bash
# Tests the built engine and packs it for a release: dist/slicenv-engine-<version>-linux-x86_64.tar.gz, and
# -windows-x86_64.zip if build-windows.sh made one. The .exe is tested on Windows, not here.
set -euo pipefail
cd "$(dirname "$0")"
: "${RATTLE:?set RATTLE to the rattle folder of an Open Rattle checkout}"
python3 -I tools/test.py
version=$(bazel-bin/slicenv_engine --version | cut -d' ' -f2)
rm -rf dist

# lay_out SYSTEM PROGRAM NAME
lay_out() {
  folder=dist/slicenv-engine-$version-$1
  mkdir -p "$folder"
  install -m755 "$2" "$folder/$3"
  install -m644 LICENSE "$folder/LICENSE"
  install -m644 "$RATTLE/NOTICE" "$folder/NOTICE-rattle"
}

lay_out linux-x86_64 bazel-bin/slicenv_engine slicenv-engine
tar --sort=name --owner=0 --group=0 --mtime=@0 -C "$folder" -czf "$folder.tar.gz" .
if [ -f build/windows/slicenv-engine.exe ]; then
  lay_out windows-x86_64 build/windows/slicenv-engine.exe slicenv-engine.exe
  python3 -I - "$folder" <<'PYTHON'
import sys, zipfile
from pathlib import Path
folder = Path(sys.argv[1])
with zipfile.ZipFile(f"{folder}.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for file in sorted(folder.iterdir()):
        z.writestr(zipfile.ZipInfo(file.name), file.read_bytes(), zipfile.ZIP_DEFLATED)
PYTHON
fi
sha256sum dist/*.tar.gz dist/*.zip 2> /dev/null || true
