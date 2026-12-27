#!/usr/bin/env bash
# Build the alternative preview in isolation. A local Blood installation can be
# selected with BLOOD=/absolute/path/to/blood (the manifest pins its version).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p ../build
if [[ -z "${BLOOD:-}" ]]; then
  if [[ "$(uname -sm)" != "Linux x86_64" ]]; then
    BLOOD=blood
  else
    toolchain=../build/blood-0.0.25
    BLOOD="$toolchain/blood"
    if [[ ! -x "$BLOOD" ]]; then
      tmp=$(mktemp -d ../build/blood-install.XXXXXXXX)
      trap 'rm -rf "$tmp"' EXIT
      curl -fsSL --retry 3 -o "$tmp/release.tar.gz" \
        https://github.com/anomalyco/blood/releases/download/v0.0.25/blood-0.0.25-linux-x86_64.tar.gz
      echo "0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84  $tmp/release.tar.gz" | sha256sum --check --quiet
      mkdir "$tmp/compiler"
      tar -xzf "$tmp/release.tar.gz" -C "$tmp/compiler"
      mv -T "$tmp/compiler" "$toolchain"
    fi
  fi
fi
"$BLOOD" check
"$BLOOD" lint
"$BLOOD" test --release
"$BLOOD" build --release --opt 3 -o ../build/slicenv-engine-blood
