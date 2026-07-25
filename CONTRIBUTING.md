# Contributing

## Setup

```bash
git clone https://github.com/<your-username>/stackforge-cli.git
cd stackforge-cli
npm install
npm run build
```

## Workflow

1. `npm run dev -- generate -c examples/example.stack.json -o /tmp/stackforge-dev` to run the CLI against the example config without building first.
2. Add/update tests in `tests/` for any schema or generator change — `npm test`.
3. `npm run lint && npm run typecheck` before opening a PR.
4. If you add a new resource type, add a new `templates/*.tf.hbs` file, wire it into `TEMPLATE_FILES` in `src/generators/terraform.ts`, and cover it with a generator test.

## Adding a new Terraform resource template

Templates are plain Handlebars files rendered against the config's environment + service data (see `buildContext` in `src/generators/terraform.ts` for what's available in scope). Keep new templates additive — someone with an existing `stack.config.json` and no knowledge of your new resource should still get a working `generate` run.
