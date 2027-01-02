#!/usr/bin/env -S python3 -I
"""Blood's C compiler for the Godot web build (BLOOD_CC).

Blood 0.0.30 can target wasm32, but only as a standalone file. Godot loads an extension as an
Emscripten "side module", so its code must be position independent and made for Emscripten. This
passes Blood's calls to Emscripten's clang with those flags, and changes one thing in the code: see
`share_memory`.
"""
import os
import re
import sys

UPSTREAM = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../vendor/emsdk/upstream")
CLANG = os.path.join(UPSTREAM, "bin/clang")


def share_memory(code):
    """Blood's runtime has its own allocator, which thinks that it owns the whole memory. In a side
    module the memory belongs to Godot, so this sends all allocations to runtime.c."""

    def replace(name, new):
        nonlocal code
        code, count = re.subn(r"^define ([^\n]*@" + name + r"\([^\n]*?\)).*?^}$", new, code, flags=re.S | re.M)
        if count != 1:
            sys.exit(f"cc.py: Blood's runtime changed: {count} definitions of {name}")

    for name in ("malloc", "free", "calloc", "realloc", "posix_memalign"):
        replace(name, lambda m: "declare " + m[1].replace("hidden ", ""))
    replace("__blood_wasm_alloc", lambda m: f"define {m[1]} {{\n  %p = call ptr @crypt_alloc(i32 %size, i32 %align)\n  ret ptr %p\n}}")
    replace("__blood_wasm_free", lambda m: f"define {m[1]} {{\n  call void @free(ptr %p)\n  ret void\n}}")
    # Only the old allocator used these. The linker must not look for the heap of a standalone file.
    replace("__blood_wasm_grow_to", lambda m: f"define {m[1]} {{\n  ret i1 false\n}}")
    # A relative address to another constant cannot be in a side module, so put the two together.
    name = re.search(r'^@\.rt_site_name = [^\n]*constant (\[\d+ x i8\] c"[^\n]*?")[^\n]*$', code, re.M)
    code, count = re.subn(
        r"^@\.rt_site = [^\n]*$",
        lambda m: f"@.rt_site = private unnamed_addr constant {{ i32, i32, {name[1].split(' c')[0]} }} {{ i32 8, i32 0, {name[1]} }}, align 4",
        code, flags=re.M)
    if count != 1:
        sys.exit("cc.py: Blood's runtime changed: no rt_site")
    return code + "\ndeclare ptr @crypt_alloc(i32, i32)\n"


args = sys.argv[1:]
if not {"--version", "-dumpversion", "-###"} & set(args):
    for i, arg in enumerate(args):
        if arg.startswith("--target="):
            args[i] = "--target=wasm32-unknown-emscripten"
        elif arg.endswith(".ll"):
            with open(arg, encoding="utf8") as file:
                code = file.read()
            # runtime.c has the function that Godot calls. The flag below does this for the C files.
            new = code.replace(' "wasm-export-name"="godot_blood_init"', "").replace("@godot_blood_init", "@crypt_blood_init")
            if re.search(r"^define [^\n]*@__blood_wasm_grow_to\(", code, re.M):
                new = share_memory(new)
            if new != code:
                args[i] = arg[:-3] + ".shared.ll"
                with open(args[i], "w", encoding="utf8") as file:
                    file.write(new)
    args = ["-fPIC", "-Dgodot_blood_init=crypt_blood_init", "-isystem", os.path.join(UPSTREAM, "emscripten/cache/sysroot/include")] + args
os.execv(CLANG, [CLANG] + args)
