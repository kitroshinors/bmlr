# Root content corpus engineering entry points.
# All commands are run from the repository root via `make <target>`.

NODE ?= node
ROOT := $(abspath $(dir $(lastword $(MAKEFILE_LIST))))
SCRIPT := $(ROOT)/scripts/build-manifest.mjs
MANIFEST := $(ROOT)/config/content-manifest.json

.PHONY: all help manifest check-manifest test check verify clean

all: check
