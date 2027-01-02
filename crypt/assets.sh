#!/bin/sh
# Downloads the models and sounds (all CC0) at pinned commits into project/assets/.
set -eu
out=project/assets
kk=https://raw.githubusercontent.com/KayKit-Game-Assets
adv=$kk/KayKit-Character-Pack-Adventures-1.0/672074b73ba276876a19e8816ecdc5241817ab47/addons/kaykit_character_pack_adventures
ske=$kk/KayKit-Character-Pack-Skeletons-1.0/15b62b9bad122f72926c10fb14d622c73819fa54/addons/kaykit_character_pack_skeletons
dun=$kk/KayKit-Dungeon-Remastered-1.0/b0ca9bd96a8072ab36a3a5464f00ed1e06a16d07/addons/kaykit_dungeon_remastered
fps=https://raw.githubusercontent.com/KenneyNL/Starter-Kit-FPS/185fd2326d74a5cf858cffc616f87cf9696f9cc0
plt=https://raw.githubusercontent.com/KenneyNL/Starter-Kit-3D-Platformer/3fa8a04b1c01ab23db43123d4ce814a34c3fc7f0

get() { # url, file
    [ -s "$out/$2" ] && return 0
    mkdir -p "$(dirname "$out/$2")"
    curl -fsSL --retry 3 "$1" -o "$out/$2.part"
    mv "$out/$2.part" "$out/$2"
    echo "  $2"
}

get "$adv/LICENSE.txt" LICENSE-kaykit-adventurers.txt
get "$ske/LICENSE.txt" LICENSE-kaykit-skeletons.txt
get "$dun/Assets/LICENSE.txt" LICENSE-kaykit-dungeon.txt
get "$fps/README.md" LICENSE-kenney-fps-kit.md
get "$plt/README.md" LICENSE-kenney-platformer-kit.md

get "$adv/Characters/gltf/Rogue_Hooded.glb" characters/hero.glb
get "$ske/Characters/gltf/Skeleton_Minion.glb" characters/minion.glb
get "$ske/Characters/gltf/Skeleton_Warrior.glb" characters/warrior.glb
get "$ske/Characters/gltf/Skeleton_Rogue.glb" characters/runner.glb
for name in arrow.gltf arrow.bin rogue_texture.png; do get "$adv/Assets/gltf/$name" "weapons/$name"; done
for name in Blade Axe; do
    for ext in gltf bin; do get "$ske/Assets/gltf/Skeleton_$name.$ext" "weapons/Skeleton_$name.$ext"; done
done
get "$ske/Assets/gltf/skeleton_texture.png" weapons/skeleton_texture.png

for name in floor_tile_large floor_tile_large_rocks wall wall_arched wall_corner wall_cracked \
    pillar_decorated column crates_stacked barrel_large barrel_small_stack box_stacked \
    torch_mounted banner_patternA_red banner_shield_red bottle_A_green; do
    get "$dun/Assets/gltf/$name.gltf.glb" "dungeon/$name.glb"
done

for name in blaster enemy_attack enemy_destroy enemy_hurt jump_a weapon_change; do
    get "$fps/sounds/$name.ogg" "sounds/$name.ogg"
done
for name in coin fall break; do get "$plt/sounds/$name.ogg" "sounds/$name.ogg"; done
echo "assets ready in $out"
