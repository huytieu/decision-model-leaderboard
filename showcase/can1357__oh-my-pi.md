# can1357/oh-my-pi

oh-my-pi · Classification & routing · 40,891 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Oh My Pi includes an optional TypeSafe judgment provider for bounded decisions in coding-agent workflows.

From the catalog entry in `data/entries.json`.

## Use case

A developer uses a coding agent with an optional TypeSafe judgment provider. It makes bounded decisions inside coding-agent workflows.

Source: https://github.com/can1357/oh-my-pi/blob/main/README.md

## Screenshots

![omp TUI running Python code and rendering a chart.](https://raw.githubusercontent.com/can1357/oh-my-pi/main/assets/python.webp)

![omp TUI with TypeScript and Biome language servers active.](https://raw.githubusercontent.com/can1357/oh-my-pi/main/assets/lspv.webp)

![omp TUI: a live lldb-dap session against a native binary at /tmp/omp-native/demo. Adapter=lldb-dap, Status=stopped, Frame=xorshift32, Instruction pointer 0x10000055C, Location demo.c:6:10. Debug scopes and Debug variables cards show locals (x = 57351) and the agent confirms the math: x went from 7 → 57351 (= 7 ^ (7<<13)).](https://cdn.stencil.so/omp/clips/dap-poster.webp)

Source: https://github.com/can1357/oh-my-pi/blob/main/README.md

## Quickstart

From the README section "Install":

```sh
curl -fsSL https://omp.sh/install | sh
brew install can1357/tap/omp
bun install -g @oh-my-pi/pi-coding-agent
# Run without installing
nix run github:can1357/oh-my-pi

# Or install into the active profile (Nix < 2.30: `nix profile install`)
nix profile add github:can1357/oh-my-pi
```

Source: https://github.com/can1357/oh-my-pi/blob/main/README.md

## For coding agents

Installs the omp coding agent.

```sh
curl -fsSL https://omp.sh/install | sh
```

Source: https://github.com/can1357/oh-my-pi/blob/main/README.md

## Links

- Repository: https://github.com/can1357/oh-my-pi
- Catalog entry: https://github.com/can1357/oh-my-pi
- Homepage: https://omp.sh
- Fetched: 2026-12-10

[Back to the showcase](README.md)
