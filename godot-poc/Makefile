# make vendor       clone godot-blood at the pinned commit and patch it for Blood 0.0.30 (once)
# make test         Blood tests for the simulation - no Godot needed
# make build        compile orbits to project/bin/liborbits.so
# make run          build, then open the scene in a Godot window
# make godot-test   build, then run project/check.gd headless (prints CHECK PASS)
# make edit         build, then open the project in the Godot editor
# make check        type, ownership and lint checks for orbits
#
# Needs Godot 4.7.x: `godot` on PATH, or GODOT=/path/to/Godot_v4.7.2-stable_linux.x86_64

BLOOD  ?= $(HOME)/.blood/bin/blood
GODOT  ?= godot
REPO   := https://github.com/rayonx/godot-blood.git
REV    := d7042bd2f5f5e9bd988e9c61f037f9a5c85f1a52
VENDOR := vendor/godot-blood
LIB    := project/bin/liborbits.so

.PHONY: vendor test build run godot-test edit check clean

vendor: $(VENDOR)/.patched

$(VENDOR)/.patched: patch-binding.sh
	[ -d $(VENDOR) ] || git clone -q $(REPO) $(VENDOR)
	git -C $(VENDOR) checkout -q --force $(REV)
	sh patch-binding.sh
	touch $@

test: vendor
	$(BLOOD) test orbits

build: vendor
	@mkdir -p project/bin
	$(BLOOD) build orbits --emit cdylib -o $(LIB)

# Godot writes .godot/extension_list.cfg on first editor import; headless runs need it up front.
project/.godot/extension_list.cfg:
	@mkdir -p project/.godot
	printf 'res://orbits.gdextension\n' > $@

run: build project/.godot/extension_list.cfg
	$(GODOT) --path project

godot-test: build project/.godot/extension_list.cfg
	$(GODOT) --headless --fixed-fps 60 --path project --script res://check.gd

edit: build project/.godot/extension_list.cfg
	$(GODOT) --editor --path project

check: vendor
	$(BLOOD) check orbits && $(BLOOD) lint orbits/sim.blood orbits/sim_tests.blood orbits/node.blood

clean:
	rm -rf project/bin project/.godot
