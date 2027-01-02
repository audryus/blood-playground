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

# The browser version of Godot is a 32-bit program: there a pointer, and every Godot type that is
# only a pointer inside, has 4 bytes. The glue always wrote 8. On 64-bit nothing changes.
cd glue
sed -i -E \
    -e 's/^typedef uint64_t (StringName|String);/typedef uintptr_t \1;/' \
    -e 's/^(static const uint8_t type_sizes.*)$/#define P sizeof(void *)\n\1/' \
    -e 's/^\t0, 1, 8, 8, 8, 8, 8, 16,/\t0, 1, 8, 8, P, 8, 8, 16,/' \
    -e 's/^\t16, 8, 8, 8, 8, 16, 16, 8, 8, (16, ){10}24, 0,$/\t16, P, P, 8, P, 16, 16, P, P, 2 * P, 2 * P, 2 * P, 2 * P, 2 * P, 2 * P, 2 * P, 2 * P, 2 * P, 2 * P, 24, 0,/' \
    -e 's/\*\(uint64_t \*\)value = 0;/*(void **)value = NULL;/' \
    core.c classes.c
[ "$(grep -c '2 \* P\|^typedef uintptr_t\|(void \*\*)value = NULL\|8, 8, P, 8' core.c classes.c | tr '\n' ' ')" = "core.c:5 classes.c:1 " ]
