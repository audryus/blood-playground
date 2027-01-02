#!/bin/sh
# godot-blood was written for Blood 0.0.23. Blood 0.0.28+ also wants to know that the values which
# cross into Godot own their data (`std.Storable`). This adds that bound, and names the trait in the
# calls that are ambiguous with two bounds. Run by `make vendor`, on a clean clone.
set -eu
cd vendor/godot-blood/godot
sed -i -E \
    -e 's/\b([A-Z]): \?Discard \+ Convert\b/\1: ?Discard + std.Storable + Convert/g' \
    -e 's/\b([A-Z])\.(kind|is_text)\(\)/Convert.\2<\1>()/g' \
    -e 's/\b([A-Z])\.(into_value|from_value)\(/Convert.\2<\1>(/g' \
    methods.blood library.blood value.blood
