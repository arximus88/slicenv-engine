#!/usr/bin/env bash
# Cross-compiles the Blood engine for x86-64 Windows, on Linux: build/windows-blood/slicenv-engine.exe.
# Run build.sh first: it downloads Blood and tests the engine. Needs clang, lld and bsdtar or dpkg-deb.
# Blood expects the Windows SDK; this links against the free MinGW-w64 libraries instead.
set -euo pipefail
cd "$(dirname "$0")"
root=$(realpath ..)
BLOOD=${BLOOD:-$root/build/blood-0.0.30/blood}
out=$root/build/windows-blood
mingw=$root/build/mingw-w64-14.0.0
sha256=2802e3b2cc08c4732c1aae490457df5e8f2468ccb66d7974c8b4a76ea59ae449

if [[ ! -d "$mingw" ]]; then
  tmp=$(mktemp -d "$root/build/mingw.XXXXXXXX")
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL --retry 3 -o "$tmp/dev.deb" https://snapshot.debian.org/file/d8450d52318f08033da92c93adf6594adf045a71
  echo "$sha256  $tmp/dev.deb" | sha256sum --check --quiet
  mkdir "$tmp/root"
  if command -v dpkg-deb >/dev/null; then
    dpkg-deb -x "$tmp/dev.deb" "$tmp/root"
  else
    bsdtar -xOf "$tmp/dev.deb" 'data.tar*' | bsdtar -xf - -C "$tmp/root"
  fi
  mv -T "$tmp/root" "$mingw"
fi

mkdir -p "$out"
clang --target=x86_64-w64-windows-gnu -c tools/windows.s -o "$out/windows.o"
export SLICENV_MINGW_LIB=$mingw/usr/x86_64-w64-mingw32/lib SLICENV_WINDOWS_O=$out/windows.o
BLOOD_CC=$PWD/tools/windows-cc BLOOD_CPU=generic \
  "$BLOOD" build --release --opt 3 --target x86_64-pc-windows-msvc -o "$out/slicenv-engine.exe"
rm "$out/windows.o"
ls -l "$out"
