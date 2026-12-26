#!/usr/bin/env bash
# Builds a release binary at build/ui-bench. `./build.sh run [--animate]` also runs it.
#
# Linux needs wgpu-native v29 (default: ~/.local/wgpu-native, override with WGPU_NATIVE_DIR).
# Blood only accepts C headers found under the C compiler's own prefix, so this script
# makes a small toolchain in build/cc: a clang wrapper plus a copy of the wgpu headers.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"

WGPU="${WGPU_NATIVE_DIR:-$HOME/.local/wgpu-native}"
CC_DIR="$PWD/build/cc"
mkdir -p "$CC_DIR/bin" "$CC_DIR/include"
rm -rf "$CC_DIR/include/webgpu"
cp -RL "$WGPU/include/webgpu" "$CC_DIR/include/webgpu"
# Like Leech's flake: the ui C files name their libraries with inline asm, which
# Blood's flags reject, so compile them with -U__ELF__ and link the libraries here.
cat > "$CC_DIR/bin/clang" <<WRAPPER
#!/usr/bin/env bash
link=(-L"$WGPU/lib" -Wl,-rpath,"$WGPU/lib")
libs=(-Wl,--push-state,--no-as-needed -lvulkan -Wl,--pop-state
      -lwayland-client -lxkbcommon -lxcb -lxcb-randr -lwgpu_native
      -lharfbuzz -lfontconfig -lfreetype -ldbus-1)
flags=()
for arg in "\$@"; do
    case "\$arg" in
        -c|-S|-E|-M|-MM|-fsyntax-only) link=(); libs=() ;;
        */linux/*.c) flags=(-U__ELF__) ;;
    esac
done
exec /usr/bin/clang -Qunused-arguments -DUI_LINUX_HAS_WGPU=1 -isystem "$CC_DIR/include" \
    -isystem /usr/include/freetype2 -isystem /usr/include/harfbuzz \
    -isystem /usr/include/dbus-1.0 -isystem /usr/lib/dbus-1.0/include \
    "\${flags[@]}" "\${link[@]}" "\$@" "\${libs[@]}"
WRAPPER
chmod +x "$CC_DIR/bin/clang"

BLOOD_CC="$CC_DIR/bin/clang" blood build ui_bench.main --release -o build/ui-bench
if [[ "${1:-}" == "run" ]]; then
    shift
    exec ./build/ui-bench "$@"
fi
