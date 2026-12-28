# make run     build the app and the server, then serve http://127.0.0.1:8080
# make test    run every test (board, protocol, the whole SPA, the server's pieces) - no browser
# make build   compile the client to static/app.wasm and the server to build/server
# make check   type, ownership and lint checks
#
# The wasm build needs wasm-ld (LLVM's lld), like life-wasm does.

BLOOD ?= $(HOME)/.blood/bin/blood
PORT  ?= 8080
WASM  := static/app.wasm
BIN   := build/server

.PHONY: run test build wasm server check clean

run: build
	./$(BIN) $(PORT)

build: wasm server

wasm:
	$(BLOOD) build client.root --release --target wasm32-unknown-unknown --emit cdylib --opt z -o $(WASM)

server:
	@mkdir -p build
	$(BLOOD) build server.main --release -o $(BIN)

test:
	$(BLOOD) test

check:
	$(BLOOD) check && $(BLOOD) lint

clean:
	rm -rf build $(WASM)
