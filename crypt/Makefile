# make run          build, then play
# make demo         build, then watch the bot play
# make test         Blood tests for the rules, the level and the camera - no Godot needed
# make godot-test   build, then press keys and play a full game in headless Godot (CHECK PASS)
# make check        type, ownership and lint checks
# make shots        let the bot play in a window and save pictures into pictures/
# make edit         open the project in the Godot editor
# make vendor       clone godot-blood at the pinned commit and patch it for Blood 0.0.30 (once)
# make assets       download the models and sounds, about 19 MB (once)
#
# Needs Godot 4.7.x: `godot` on PATH, or GODOT=/path/to/godot

BLOOD  ?= $(HOME)/.blood/bin/blood
GODOT  ?= godot
REPO   := https://github.com/rayonx/godot-blood.git
REV    := d7042bd2f5f5e9bd988e9c61f037f9a5c85f1a52
VENDOR := vendor/godot-blood
LIB    := project/bin/libcrypt.so
MODELS := project/assets/characters/hero.glb
IMPORT := project/.godot/crypt-imported

.PHONY: vendor assets test build run demo godot-test shots edit check clean

vendor: $(VENDOR)/.patched

$(VENDOR)/.patched: patch-binding.sh
	[ -d $(VENDOR) ] || git clone -q $(REPO) $(VENDOR)
	git -C $(VENDOR) checkout -q --force $(REV)
	sh patch-binding.sh
	touch $@

assets: $(MODELS)

$(MODELS):
	sh assets.sh

test: vendor
	$(BLOOD) test game

build: vendor
	@mkdir -p project/bin
	$(BLOOD) build game --emit cdylib -o $(LIB)

# Godot has to turn the models into its own format once. It also has to know about our library
# before that, and it would write this list only after a first start of the editor.
$(IMPORT): $(MODELS) | build
	@mkdir -p project/.godot
	printf 'res://crypt.gdextension\n' > project/.godot/extension_list.cfg
	$(GODOT) --headless --path project --import
	touch $@

run: build $(IMPORT)
	$(GODOT) --path project

demo: build $(IMPORT)
	$(GODOT) --path project -- --autopilot

godot-test: build $(IMPORT)
	$(GODOT) --headless --fixed-fps 60 --path project --script res://check.gd

shots: build $(IMPORT)
	@mkdir -p pictures
	$(GODOT) --fixed-fps 60 --path project --script res://shots.gd

edit: build $(IMPORT)
	$(GODOT) --editor --path project

check: vendor
	$(BLOOD) check game && $(BLOOD) lint game/*.blood

clean:
	rm -rf project/bin project/.godot pictures
