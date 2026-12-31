# make vendor       clone bloodlathe at the pinned commit into vendor/ (once)
# make setup        vendor, then bloodlathe's own setup: Blood 0.0.25, packages, first tool
# make skeletons    list every skeleton, with a picture of them side by side
# make test         Blood tests of the whole bloodlathe workspace
# make show N=NAME  open a built character in the stage (a page in the browser)
# make next N=NAME  what a character needs now
#
# Everything else: cd vendor/bloodlathe && ./bloodlathe help

REPO   := https://github.com/Sstobo/bloodlathe.git
REV    := 18f1665d24f8c48da2ca93828a3e8141fca4241c
VENDOR := vendor/bloodlathe
BL     := cd $(VENDOR) && ./bloodlathe

.PHONY: vendor setup skeletons test show next

vendor: $(VENDOR)/bloodlathe

$(VENDOR)/bloodlathe:
	git clone -q $(REPO) $(VENDOR)
	git -C $(VENDOR) checkout -q $(REV)

setup: vendor
	$(BL) setup

skeletons: vendor
	$(BL) skeletons

test: vendor
	cd $(VENDOR) && $(HOME)/.blood/bin/blood test

show: vendor
	$(BL) show $(N)

next: vendor
	$(BL) next $(N)
