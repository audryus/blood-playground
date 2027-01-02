#!/usr/bin/env -S python3 -I
"""Blood's linker for the Godot web build (BLOOD_WASM_LD).

Takes the object files that Blood wants to link, and lets Emscripten make a side module from them.
Blood's own link flags are for a standalone file, so they are not used.
"""
import os
import shlex
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
EMCC = os.path.join(HERE, "../vendor/emsdk/upstream/emscripten/emcc")

args = sys.argv[1:]
if "--version" in args:
    wasm_ld = os.path.join(HERE, "../vendor/emsdk/upstream/bin/wasm-ld")
    os.execv(wasm_ld, [wasm_ld, "--version"])
words = []
for arg in args:
    if arg.startswith("@"):
        with open(arg[1:], encoding="utf8") as file:
            words += shlex.split(file.read())
    else:
        words.append(arg)
objects = [word for word in words if word.endswith((".o", ".a"))]
out = words[words.index("-o") + 1]
env = dict(os.environ, EM_CONFIG=os.path.join(HERE, "../vendor/emsdk/.emscripten"))
sys.exit(subprocess.run([
    EMCC, "-O3", "-fPIC", "-msimd128", "-sSIDE_MODULE=2", "-sEXPORTED_FUNCTIONS=_godot_blood_init",
    "-sWASM_BIGINT", "-sSUPPORT_LONGJMP=wasm", "-Wl,--fatal-warnings",
    os.path.join(HERE, "runtime.c"), *objects, "-o", out,
], env=env).returncode)
