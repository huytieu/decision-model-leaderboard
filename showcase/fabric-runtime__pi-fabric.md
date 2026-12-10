# fabric-runtime/pi-fabric

pi-fabric · Inference engines & runtimes · 372 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Pi’s programmable runtime includes an optional Jev loop for observing state, making decisions and running bounded actions.

From the catalog entry in `data/entries.json`.

## Use case

A Pi user asks pi-fabric to build a ticket triage loop with an explicit review path and an evaluation budget. The optional Jev loop observes state, decides and runs bounded actions.

Source: https://github.com/fabric-runtime/pi-fabric/blob/main/README.md

## Screenshots

![fabric-runtime/pi-fabric GitHub card](https://opengraph.githubassets.com/1/fabric-runtime/pi-fabric)

Source: https://github.com/fabric-runtime/pi-fabric

## Quickstart

From the README section "Install":

```bash
pi install npm:pi-fabric
npx pi-fabric            # or: bunx pi-fabric
# or install globally onto PATH:
npm install -g pi-fabric # or: bun add -g pi-fabric
pi-fabric --help
pi-fabric daemon status
pi install git:github.com/fabric-runtime/pi-fabric
bun install
bun run build
pi install /absolute/path/to/pi-fabric
pi -e /absolute/path/to/pi-fabric
```

Source: https://github.com/fabric-runtime/pi-fabric/blob/main/README.md

## For coding agents

Runs a TypeScript program through fabric_exec that reads package.json and finds source files.

```ts
const [manifest, sources] = await Promise.all([
  pi.read({ path: "package.json" }),
  pi.find({ pattern: "**/*.ts", path: "src" }),
]);
return {
  package: JSON.parse(manifest).name,
  sourceCount: sources.split("\n").filter(Boolean).length,
};
```

Source: https://github.com/fabric-runtime/pi-fabric/blob/main/README.md

## Links

- Repository: https://github.com/fabric-runtime/pi-fabric
- Catalog entry: https://github.com/monotykamary/pi-fabric
- Homepage: https://www.npmjs.com/package/pi-fabric
- Fetched: 2026-12-10

[Back to the showcase](README.md)
