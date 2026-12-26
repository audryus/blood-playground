# make run     build, then serve the page at http://localhost:8000
# make test    run the rules tests (no browser needed)
# make build   compile life.blood to web/life.wasm
# make check   type, ownership and lint checks
#
# Needs wasm-ld from LLVM 23, the same version as clang (Arch: sudo pacman -S lld).
# Another one: make build BLOOD_WASM_LD=/path/to/wasm-ld

BLOOD ?= $(HOME)/.blood/bin/blood
PORT  ?= 8000
WASM  := web/life.wasm

.PHONY: run test build check clean

run: build
	@echo "open http://localhost:$(PORT)"
	python3 -m http.server $(PORT) --bind 127.0.0.1 -d web

build:
	$(BLOOD) build life.root --release --target wasm32-unknown-unknown --emit cdylib -o $(WASM)

test:
	$(BLOOD) test

check:
	$(BLOOD) check && $(BLOOD) lint

clean:
	rm -f $(WASM)
