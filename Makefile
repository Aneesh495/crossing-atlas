.PHONY: build test demo bootstrap

build:
	npm exec -- tsc -p tsconfig.json

test: build
	node --test $(shell find dist/test -name '*.test.js')

demo: build
	node dist/cli/main.js demo

bootstrap:
	npm install
