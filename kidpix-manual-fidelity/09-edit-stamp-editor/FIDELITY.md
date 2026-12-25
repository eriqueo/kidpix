# P6 — Manual section 09 fidelity sign-off

Stylistic equivalent to the classic Kid Pix Stamp Editor (manual section 09).
Authorized fan reproduction — no original asset is shipped; original assets
were not consulted. Behavior matches the documented Kid Pix Stamp Editor:
fixed-size pixel grid with paint, erase, mirror H/V, rotate, clear, single-
level undo.

## Behavior parity table

| Manual section 09 behavior        | This implementation                                     | Match |
|-----------------------------------|---------------------------------------------------------|-------|
| Pixel grid for the active stamp   | 32×32 canvas-backed grid, 12 px/cell                    | ✓     |
| Paint with current color          | Click/drag → `grid.paint(x,y)` using `currentColor`     | ✓     |
| Erase pixels                      | Dedicated "Erase" toolbar swatch → transparent          | ✓     |
| Palette of swatches               | Reads `KiddoPaint.Colors.Current.Palette` at open       | ✓     |
| Mirror horizontal                 | `Transforms.mirrorH` — reflects about vertical axis     | ✓     |
| Mirror vertical                   | `Transforms.mirrorV` — reflects about horizontal axis   | ✓     |
| Rotate                            | `Transforms.rotateCW` — 90° per click                   | ✓     |
| Clear                             | `Transforms.clear` — all cells null                     | ✓     |
| Undo last action                  | Snapshot per stroke + `undoLastStroke`                  | ✓     |
| Edits applied to main canvas stamp | Override map + `Overrides.canvasFor()`                 | ✓     |
| Edits survive session reload      | localStorage mirror under `kidpix.stampEditor...v2`     | ✓     |

## Smoke flow (paint → edit → stamp → save)

1. Select Stamp tool. The sprites submenu shows + an extra `#editstamp` (✎) button.
2. Click the ✎ button → modal overlay appears, seeded with current stamp.
3. Pick a swatch from the palette row; click/drag on grid → cells fill.
4. Tap the mirror, turn, clear or undo picture buttons — Undo restores the last step.
   "Put the first picture back" restores the original stamp.
5. Tap Save ✓ → the editor closes and the stamp's button shows the new picture.
6. Tap the main canvas — the edited stamp is placed.
7. Reload → in-session edit survives via localStorage.

`tests/e2e/stamps.spec.ts` runs this flow in a browser. Unit tests cover the
load, save and transform rules.

## Ambiguities resolved

- **Grid size:** chosen 32×32 (canonical KP2 size) — SPEC.md.
- **Rotate semantics:** 90° CW only, square grids only — SPEC.md.
- **Undo depth:** single-level (per stroke / per transform) — SPEC.md.
- **Palette source:** active paint palette at open time — SPEC.md.
- **Persistence:** in-memory primary + best-effort localStorage — SPEC.md.

## Known limitations / out of scope (per spec)

- Non-square grids are not supported (rotate would alias; manual scope is
  fixed-size).
- No multi-level undo (manual showed a single Undo step).
- No per-stamp-set serialization to disk — overrides are keyed by stamp
  identifier only.
- No drag-rectangle / fill / shape primitives — manual section 09 covers
  paint + transforms only.
