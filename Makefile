# Root content corpus engineering entry points.
# All commands are run from the repository root via `make <target>`.

NODE ?= node
ROOT := $(abspath $(dir $(lastword $(MAKEFILE_LIST))))
SCRIPT := $(ROOT)/scripts/build-manifest.mjs
MANIFEST := $(ROOT)/config/content-manifest.json
UNIT_TESTS := $(ROOT)/tests/unit/*.test.mjs
LEGACY_TESTS := $(ROOT)/test/*.test.mjs
COVERAGE_CONFIG := $(ROOT)/config/test-coverage.json

.PHONY: all help manifest check-manifest test test-unit test-legacy test-coverage check verify clean

all: check

help:
	@echo "Available targets:"
	@echo "  make manifest        Regenerate $(MANIFEST) from root Markdown files"
	@echo "  make check-manifest  Verify committed manifest against current files"
	@echo "  make test            Run all unit tests (node --test)"
	@echo "  make test-unit       Run tests/unit/ suite only"
	@echo "  make test-legacy     Run legacy test/ suite only"
	@echo "  make test-coverage   Run tests with V8 coverage and verify $(COVERAGE_CONFIG)"
	@echo "  make check           Run tests and manifest verification"
	@echo "  make verify          Alias of make check"
	@echo "  make clean           Remove temporary build artifacts"

manifest:
	$(NODE) "$(SCRIPT)" --root "$(ROOT)" --out "$(MANIFEST)"

check-manifest:
	$(NODE) "$(SCRIPT)" --root "$(ROOT)" --out "$(MANIFEST)" --check

test:
	$(NODE) --test "$(LEGACY_TESTS)" "$(UNIT_TESTS)"

test-unit:
	$(NODE) --test "$(UNIT_TESTS)"

test-legacy:
	$(NODE) --test "$(LEGACY_TESTS)"

test-coverage:
	$(NODE) --experimental-test-coverage --test "$(LEGACY_TESTS)" "$(UNIT_TESTS)"

check: test check-manifest

verify: check

clean:
	rm -rf "$(ROOT)/.cache" "$(ROOT)/coverage" "$(MANIFEST).tmp"
