# make run     build the server, then serve http://127.0.0.1:8090 on DATABASE_URL
# make test    run the tests (they need DATABASE_URL; without it they pass doing nothing)
# make build   compile the server to build/pg-tx
# make check   type, ownership and lint checks
#
# DATABASE_URL comes from the environment, or from a .env file here (see .env.example).

BLOOD ?= $(HOME)/.blood/bin/blood
PORT  ?= 8090
BIN   := build/pg-tx

-include .env
export DATABASE_URL

.PHONY: run test build check clean

run: build
	./$(BIN) $(PORT)

build:
	@mkdir -p build
	$(BLOOD) build pgtx.main --release -o $(BIN)

test:
	$(BLOOD) test

check:
	$(BLOOD) check
	$(BLOOD) lint

clean:
	rm -rf build
