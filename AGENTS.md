# AGENTS.md

Guidance for coding agents working in `vs-code-effects`.

## Overview

This repository contains **Black-Hole Break** (`black-hole-break/`), a VS Code extension that triggers timed eye-rest breaks by animating visible editor code away using non-destructive VS Code text decorations, leaving the editor empty during the rest, and playing the animation in reverse to restore the code.

Supported effects (`blackHoleBreak.effect`): `blackHole` (default), `wormhole`, `supernova`, `dipole`, `gravity`, and `dust`.

A browser-based Monaco preview and GIF recorder lives in `preview/`.

## Repository Layout

- `black-hole-break/` — VS Code extension (CommonJS JavaScript, no build step, no runtime dependencies)
  - `extension.js` — Extension entry point (`DustBreak` controller, commands, config, status bar, event listeners)
  - `package.json` — Extension manifest, commands, `blackHoleBreak.*` settings, `test` and `package` scripts
  - `src/blackhole.js` — Shared grain engine (1–3 char chunks, vectors, timing, spiral stages) and black hole styling
  - `src/cosmic.js` — Pure effect specs (`SPECS`) for `blackHole`, `wormhole`, `supernova`, and `dipole` (no `vscode` dependency)
  - `src/cosmic-renderer.js` — `CosmicRenderer`: applies any cosmic spec as VS Code decorations
  - `src/gravity.js` — `gravity` effect pure logic (no `vscode` dependency)
  - `src/gravity-renderer.js` — `GravityRenderer`: VS Code decorations for `gravity`
  - `src/core.js` — `dust` effect pure logic and `activeHours` / `activeDays` schedule parser (no `vscode` dependency)
  - `src/renderer.js` — `DustRenderer`: VS Code decorations for `dust`
  - `src/timeline.js` — Frame-rate-independent, reversible animation clock (`Timeline`)
  - `src/timer.js` — Focused active-time counter (`BreakTimer`)
  - `test/` — Node built-in test runner suite (`*.test.js`), including `extension.test.js` which mocks `vscode`
  - `media/` — Preview GIFs (`preview-*.gif`)
- `preview/` — Browser preview (`index.html`) using `monaco-editor` and Playwright GIF recorder (`record.mjs`)
- `install.sh` — Runs tests, packages `.vsix`, uninstalls legacy `local-dev.dust-break`, and installs `black-hole-break`
- `.github/workflows/ci.yml` — Runs `npm test` and `npx --yes @vscode/vsce package` in `black-hole-break/` on Node 20

## Commands

Run from `black-hole-break/` (or pass `--prefix black-hole-break`):

```bash
# Run unit and integration tests (Node built-in test runner; takes ~35s due to timer/animation tests)
npm test

# Run a single test file
node --test test/cosmic.test.js

# Package the extension as a .vsix (matches CI)
npx --yes @vscode/vsce package
```

Build and install locally (macOS/Linux, requires `code` CLI on PATH):

```bash
./install.sh
```

Browser preview and GIF recording (from `preview/`, requires `npm install` first):

```bash
npm run serve
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run record:all
```

## Architecture & Conventions

- **Runtime & style**: Plain CommonJS (`'use strict'`, `require`/`module.exports`), Node 18+ (CI uses Node 20), VS Code engine `^1.85.0`. Avoid adding a transpiler/bundler or runtime dependencies to `black-hole-break/`.
- **Keep pure logic separate from `vscode`**:
  - `src/cosmic.js`, `src/blackhole.js`, `src/gravity.js`, `src/core.js`, `src/timeline.js`, and `src/timer.js` must not `require('vscode')` so they stay unit-testable in Node and reusable in `preview/`.
  - `extension.js`, `src/cosmic-renderer.js`, `src/gravity-renderer.js`, and `src/renderer.js` handle VS Code APIs and decoration lifecycle (`dispose()` / cleanup).
- **Non-destructive decorations**: Effects must only use VS Code text decorations (`createTextEditorDecorationType` / `setDecorations`) and never mutate document text. Ensure all decorations are cleared and disposed when a break ends or is interrupted.
- **Reversibility**: Animation state at time `t` should be a pure, monotonic function of `t` so `Timeline` can play forward and reverse cleanly at any `fps`.
- **Adding a new effect**:
  - *Cosmic spec* (grains moving relative to anchor points): add a spec to `SPECS` in `black-hole-break/src/cosmic.js` (`name`, `DURATION`, `TYPE_COUNT`, `GONE`, `FLASH`, `profile`, `anchors()`, `anchorIndex()`, `stageOptions()`, `overlays()`, `flashLevel()`, `flashOptions()`). `CosmicRenderer` and `preview/index.html` will pick it up.
  - *Custom renderer*: implement the renderer interface (`kind`, `duration`, `begin`, `add`, `sync`, `invalidate`, `setMessage`, `render`, `clear`, `dispose`, and optional `setReturning`) and wire it in `black-hole-break/extension.js`.
  - Update the `blackHoleBreak.effect` enum and `enumDescriptions` in `black-hole-break/package.json` and add tests in `black-hole-break/test/`.

## Verification

Before finishing changes to the extension:
1. Run `npm --prefix black-hole-break test` and confirm all tests pass.
2. If you changed packaging, manifest (`package.json`), or `.vscodeignore`, verify `npm --prefix black-hole-break run package` succeeds.
