#!/usr/bin/env bash
# Builds the original Jedi Outcast single player (OpenJO) on Linux.
# Needs: cmake, ninja (or make), a C++ compiler, and the SDL2, OpenAL, zlib, libpng and libjpeg dev packages.
# Debian/Ubuntu: sudo apt install build-essential cmake ninja-build libsdl2-dev libopenal-dev zlib1g-dev libpng-dev libjpeg-dev
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/.." && pwd)"
engine="$root/openjk"
build="$root/build/linux"
install="$root/dist"

# The engine source is not stored in this repository: fetch OpenJK at the pinned commit.
commit="$(tr -d '[:space:]' < "$root/openjk.commit")"
if [ ! -d "$engine/.git" ]; then
  git init -q "$engine"
  git -C "$engine" remote add origin https://github.com/JACoders/OpenJK.git
fi
if [ "$(git -C "$engine" rev-parse -q --verify HEAD 2>/dev/null || true)" != "$commit" ]; then
  git -C "$engine" fetch -q --depth 1 origin "$commit"
  git -C "$engine" checkout -q --detach FETCH_HEAD
fi

generator=()
command -v ninja >/dev/null 2>&1 && generator=(-G Ninja)

cmake -S "$engine" -B "$build" "${generator[@]}" \
  -DCMAKE_BUILD_TYPE="${BUILD_TYPE:-Release}" -DCMAKE_INSTALL_PREFIX="$install" \
  -DBuildMPEngine=OFF -DBuildMPRdVanilla=OFF -DBuildMPDed=OFF -DBuildMPGame=OFF \
  -DBuildMPCGame=OFF -DBuildMPUI=OFF -DBuildMPRend2=OFF \
  -DBuildSPEngine=OFF -DBuildSPGame=OFF -DBuildSPRdVanilla=OFF \
  -DBuildJK2SPEngine=ON -DBuildJK2SPGame=ON -DBuildJK2SPRdVanilla=ON
cmake --build "$build" --parallel
cmake --install "$build"
echo
echo "Done. Copy everything inside $install/JediOutcast next to your Jedi Outcast base/ folder and run openjo_sp.x86_64."
