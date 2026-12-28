# make run     build everything, then serve http://127.0.0.1:8080 with the Blood server
# make dev     build the island, then Vite's dev server with hot reload (http://localhost:5173)
# make test    run every Blood test (the money maths, the whole island, the server) - no browser
# make build   the island (wasm), the React bundle (frontend/dist) and the server (build/server)
# make check   type, ownership and lint checks
#
# The wasm build needs wasm-ld (LLVM's lld), like life-wasm does. The frontend needs Node and npm;
# the first build runs `npm ci` to install what frontend/package-lock.json lists.

BLOOD ?= $(HOME)/.blood/bin/blood
PORT  ?= 8080
WASM  := frontend/public/ledger.wasm
BIN   := build/server

.PHONY: run dev test build wasm frontend server check clean

run: build
	./$(BIN) $(PORT)

dev: wasm frontend/node_modules
	cd frontend && npm run dev

build: wasm frontend server

wasm:
	@mkdir -p frontend/public
	$(BLOOD) build ledger.root --release --target wasm32-unknown-unknown --emit cdylib --opt z -o $(WASM)

# Vite copies public/ledger.wasm into dist/, so the island must be built first.
frontend: wasm frontend/node_modules
	cd frontend && npm run build

frontend/node_modules: frontend/package-lock.json
	cd frontend && npm ci --no-fund --no-audit
	@touch $@

server:
	@mkdir -p build
	$(BLOOD) build server.main --release -o $(BIN)

test:
	$(BLOOD) test

check:
	$(BLOOD) check && $(BLOOD) lint

clean:
	rm -rf build $(WASM) frontend/dist
