#!/bin/sh
# Puts everything the page needs into web/dist/. That folder can go on any static web server.
set -eu
cd "$(dirname "$0")"
from=../project/assets
mkdir -p dist/three dist/assets/characters dist/assets/dungeon dist/assets/weapons dist/assets/sounds
cp page/* dist/
cp -r vendor/three/. dist/three/
cp $from/LICENSE-* dist/assets/
cp $from/characters/*.glb dist/assets/characters/
cp $from/dungeon/*.glb dist/assets/dungeon/
cp $from/weapons/*.gltf $from/weapons/*.bin $from/weapons/*.png dist/assets/weapons/
cp $from/sounds/*.ogg dist/assets/sounds/
