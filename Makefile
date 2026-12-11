.PHONY: bootstrap doctor build test demo bench acceptance verify docs generate safe-check race soak held-out replay play

bootstrap:
	npm install

build:
	npm exec -- tsc -p tsconfig.json

doctor: build
	node dist/src/cli/main.js doctor

test: build
	node --test $(shell find dist/test -name '*.test.js')

demo: build
	node dist/src/cli/main.js demo

bench: build
	node dist/src/cli/main.js bench

acceptance: build
	node dist/src/cli/main.js acceptance

verify: build
	node dist/src/cli/main.js verify --dir $(DIR)

docs:
	mkdir -p docs/diagrams/rendered
	@for f in docs/diagrams/*.dot; do \
		dot -Tsvg "$$f" -o "docs/diagrams/rendered/$$(basename $$f .dot).svg" || exit 1; \
	done

generate: build
	node dist/src/cli/main.js generate

safe-check: build
	node dist/src/cli/main.js safe-check

race: build
	node dist/src/cli/main.js race

soak: build
	node dist/src/cli/main.js soak --ticks $(or $(TICKS),20000)

held-out: build
	node dist/src/cli/main.js held-out --count $(or $(COUNT),10000)

replay: build
	node dist/src/cli/main.js replay

play: build
	node dist/src/cli/main.js serve
