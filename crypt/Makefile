# make run          build, then play (Godot)
# make web          build the browser version, then serve it at http://localhost:8000
# make demo         build, then watch the bot play
# make test         Blood tests for the rules, the level and the camera - no Godot needed
# make publish      test the browser version, then put it on GitHub Pages
# make web-test     play a full game in the wasm file with Node, then on the page in a headless
#                   browser (RULES CHECK PASS, PAGE CHECK PASS)
# make godot-web    the Godot game itself in the browser (Emscripten, about 1 GB, once)
# make godot-web-test   the same page checks for that version (PAGE CHECK PASS, two times)
# make godot-test   build, then press keys and play a full game in headless Godot (CHECK PASS)
# make check        type, ownership and lint checks
# make shots        let the bot play in a window and save pictures into pictures/
# make edit         open the project in the Godot editor
# make vendor       clone godot-blood at the pinned commit and patch it for Blood 0.0.30 (once)
# make assets       download the models and sounds, about 19 MB (once)
#
# Needs Godot 4.7.x: `godot` on PATH, or GODOT=/path/to/godot
# The browser version needs wasm-ld (Arch: lld), and `make web-test` Node 22+ and a Chromium
# browser: BROWSER=brave, chromium, ...
# `make godot-web` needs git, Python and exactly Godot 4.7.2: the web template has that version.

BLOOD  ?= $(HOME)/.blood/bin/blood
GODOT  ?= godot
PORT   ?= 8000
export BROWSER ?= brave
REPO   := https://github.com/rayonx/godot-blood.git
REV    := d7042bd2f5f5e9bd988e9c61f037f9a5c85f1a52
VENDOR := vendor/godot-blood
LIB    := project/bin/libcrypt.so
MODELS := project/assets/characters/hero.glb
IMPORT := project/.godot/crypt-imported

WASM   := web/dist/crypt.wasm
THREE  := web/vendor/three/three.module.js

EMSDK    := vendor/emsdk/.emscripten
TEMPLATE := vendor/godot-web.zip
GODOT_WEB := godot-web/dist
# Objects made by godot-web/cc.py must not mix with normal ones. Blood wants this folder outside
# the project.
WEB_CACHE := $(HOME)/.cache/blood-godot-web

.PHONY: godot-web godot-web-build godot-web-test publish web web-build web-test vendor assets test build run demo godot-test shots edit check clean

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
	$(BLOOD) test game web

build: vendor
	@mkdir -p project/bin
	$(BLOOD) build node --emit cdylib -o $(LIB)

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

$(THREE): web/three.sh
	cd web && sh three.sh

web-build: vendor $(MODELS) $(THREE)
	sh web/dist.sh
	$(BLOOD) build crypt_web.root --release --target wasm32-unknown-unknown --emit cdylib -o $(WASM)

web: web-build
	@echo "open http://localhost:$(PORT)"
	python3 -m http.server $(PORT) --bind 127.0.0.1 -d web/dist

web-test: web-build
	node web/rules_check.mjs
	node web/page_check.mjs

# The version of Emscripten that Godot 4.7 is built with.
$(EMSDK):
	[ -d vendor/emsdk ] || git clone -q --depth 1 -b 4.0.20 https://github.com/emscripten-core/emsdk.git vendor/emsdk
	cd vendor/emsdk && ./emsdk install 4.0.20 && ./emsdk activate 4.0.20

$(TEMPLATE): godot-web/templates.py
	python3 -I godot-web/templates.py $@

vendor/.godot-web-cache: godot-web/cc.py $(VENDOR)/.patched $(EMSDK)
	rm -rf $(WEB_CACHE)
	touch $@

godot-web-build: build $(IMPORT) $(TEMPLATE) vendor/.godot-web-cache
	BLOOD_CACHE_DIR=$(WEB_CACHE) BLOOD_CC=$(CURDIR)/godot-web/cc.py BLOOD_WASM_LD=$(CURDIR)/godot-web/ld.py \
	  $(BLOOD) build node --release --target wasm32-unknown-unknown --emit cdylib -o project/bin/libcrypt.wasm
	@mkdir -p $(GODOT_WEB)
	$(GODOT) --headless --quiet --path project --export-release Web
	cp project/assets/LICENSE-* $(GODOT_WEB)/

godot-web: godot-web-build
	@echo "open http://localhost:$(PORT)"
	python3 -m http.server $(PORT) --bind 127.0.0.1 -d $(GODOT_WEB)

godot-web-test: godot-web-build
	node godot-web/page_check.mjs hands & hands=$$!; \
	node godot-web/page_check.mjs bot; bot=$$?; \
	wait $$hands && [ $$bot = 0 ]

publish: web-test
	sh web/publish.sh

shots: build $(IMPORT)
	@mkdir -p pictures
	$(GODOT) --fixed-fps 60 --path project --script res://shots.gd

edit: build $(IMPORT)
	$(GODOT) --editor --path project

check: vendor
	$(BLOOD) check game node web && $(BLOOD) lint game/*.blood node/*.blood web/*.blood

clean:
	rm -rf project/bin project/.godot pictures web/dist $(GODOT_WEB)
