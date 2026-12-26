# make run             chat server on 127.0.0.1:9090; then `socat - TCP:localhost:9090` in
#                      two or more terminals
# make run PORT=7000
# make test / make build

PORT  ?= 9090
BLOOD ?= $(HOME)/.blood/bin/blood

.PHONY: run test build

run:
	$(BLOOD) run uringtcp.main -- $(PORT)

test:
	$(BLOOD) test

build:
	$(BLOOD) build uringtcp.main --release -o build/uringtcp
