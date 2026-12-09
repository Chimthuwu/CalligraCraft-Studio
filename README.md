# CalligraCraft Studio

A dual-platform lettering and effects studio for expressive hand-drawn marks, angular chisel-marker typography, live gradient ink, and transparent PNG export.

## Platforms

- **Web:** React + Vite, intended for Cloudflare Pages at `https://calligra-craft.pages.dev`.
- **Desktop:** Electron wrapper around the same React application. Windows NSIS installer is the initial packaging target.

Both platforms share the same drawing controls, Canvas renderer, effects and editable document format.

## Run the web app

```bash
pnpm install
pnpm dev
```

## Run the Electron app during development

```bash
pnpm install
pnpm dev:electron
```

## Build

```bash
pnpm build                 # Web production build
pnpm build:desktop         # Windows installer
pnpm build:desktop:dir     # Unpacked desktop build for smoke testing
```

## Deploy to Cloudflare Pages

Cloudflare Pages project: `calligra-craft` (`https://calligra-craft.pages.dev`), connected to this GitHub repository on `main`. The project build command is `npm run build` and output directory is `dist`. For a manual deployment, authenticate Wrangler and run:

```bash
pnpm deploy:pages
```

The Pages output directory is configured in `wrangler.jsonc` as `./dist`. The custom domain `calligra-craft.pages.dev` must be assigned to that Pages project in Cloudflare.

## Current MVP

- Transparent 1600 × 1200 canvas.
- Chisel marker with adjustable width, angle and opacity.
- Live solid/gradient ink with canvas-wide, stroke-following, chisel-edge and radial modes.
- Gradient colour stops and four starting presets.
- Adjustable, non-destructive outline around combined artwork.
- Eraser, undo, redo and clear.
- Transparent PNG export.
- Browser-local project save and editable JSON import/export.
- Electron native Open, Save and PNG export dialogs through a restricted preload bridge.

## Architecture

React + Vite with a Canvas 2D renderer. The document stores stroke points, brush settings and gradient configuration, then reconstructs artwork and effects. The canvas bitmap is not the document source of truth.

Electron uses context isolation, disabled Node integration, a sandboxed renderer and a narrow IPC surface exposed by the preload script. The web build does not require Electron APIs.

## Verification status

A GitHub Actions workflow is configured to build the web app and package a Windows installer. The current MVP still needs hands-on drawing tests and automated behaviour tests. The first implementation also needs performance profiling with longer drawings.

## Follow-on work

Pointer-pressure and nib-feel tuning, smoothing controls, document-size presets, more flexible gradient-stop editing, selection/move/transform, layer management, large-document rendering optimisation, and broader desktop packaging.
