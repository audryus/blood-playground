# make run     build the island and the server, then serve http://127.0.0.1:8080
# make test    run every test (model, pages, live sessions, clock) - no browser needed
# make build   compile countdown to static/countdown.wasm and the server to build/server
# make check   type, ownership and lint checks
#
# The island needs wasm-ld (LLVM's lld), like life-wasm does.

BLOOD ?= $(HOME)/.blood/bin/blood
PORT  ?= 8080
WASM  := static/countdown.wasm
BIN   := build/server

.PHONY: run test build wasm server check clean

run: build
	./$(BIN) $(PORT)

build: wasm server

wasm:
	$(BLOOD) build countdown.root --release --target wasm32-unknown-unknown --emit cdylib --opt z -o $(WASM)

server:
	@mkdir -p build
	$(BLOOD) build server.main --release -o $(BIN)

test:
	$(BLOOD) test

check:
	$(BLOOD) check && $(BLOOD) lint

clean:
	rm -rf build $(WASM)
