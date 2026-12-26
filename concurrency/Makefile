# make run      run the tour: every demo, with timings
# make test     tests on real threads, then on the deterministic scheduler
# make build    release binary at build/conc
# make check    type, ownership and lint checks
#
# BLOOD_THREADS=2 make run   limits the thread pool (default: one per CPU)

BLOOD ?= $(HOME)/.blood/bin/blood

.PHONY: run test build check clean

run:
	$(BLOOD) run --release conc.main

test:
	$(BLOOD) test
	$(BLOOD) test --engine vm -k deterministic

build:
	$(BLOOD) build conc.main --release -o build/conc

check:
	$(BLOOD) check && $(BLOOD) lint

clean:
	rm -rf build
