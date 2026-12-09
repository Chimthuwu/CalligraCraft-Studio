# CalligraCraft Studio

A focused lettering and effects studio for expressive hand-drawn marks, angular chisel-marker typography, live gradient ink, and fast transparent PNG export.

## Development

```bash
pnpm install
pnpm dev
```

The first release is a browser-based drawing studio. Artwork is created on a transparent canvas; the checkerboard is only a workspace aid and is not included in PNG exports.

## Initial feature set

- Chisel-point marker with adjustable width, angle, opacity, and stroke smoothing.
- Solid ink and live gradient ink.
- Canvas-wide, stroke-following, chisel-edge, and radial gradient modes.
- Editable gradient colours and reusable gradient presets.
- Undo and redo.
- Non-destructive outline effects.
- Transparent PNG export.
- Local project save/load in the browser.

## Stack

React, Vite, and the Canvas 2D API. The document model stores editable stroke data and effect settings rather than flattening the artwork while drawing.
