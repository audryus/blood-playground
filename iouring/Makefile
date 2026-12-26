# make run                    one ring on http://127.0.0.1:8080
# make run RINGS=6 PORT=9000  six rings (one per thread) on port 9000
# make test / make build / make bench

RINGS ?= 1
PORT  ?= 8080
BLOOD ?= $(HOME)/.blood/bin/blood

.PHONY: run test build bench

run:
	RINGS=$(RINGS) $(BLOOD) run iouring.main -- $(PORT)

test:
	$(BLOOD) test

build:
	$(BLOOD) build iouring.main --release -o build/iouring

bench: build
	cd bench && go build -o ../build/gosrv ./gosrv && go build -o ../build/load ./load
	cd bench && python3 bench.py
