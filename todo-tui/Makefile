# make run     open the to-do list in this terminal
# make test    run the tests (no terminal needed)
# make build   release binary at build/todo
# make check   type, ownership and lint checks

BLOOD ?= $(HOME)/.blood/bin/blood

.PHONY: run test build check clean

run:
	$(BLOOD) run todo.main

test:
	$(BLOOD) test

build:
	$(BLOOD) build todo.main --release -o build/todo

check:
	$(BLOOD) check && $(BLOOD) lint

clean:
	rm -rf build
