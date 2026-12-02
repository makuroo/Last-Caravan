# Saffron Caravan

Miniature-manuscript animal traders, patterned silks and working caravan mechanisms

Original self-contained SVG miniature-manuscript illustration with delicate gold contours, individually drawn paisley and botanical motifs, jewel colours and ornamental textiles; no pixel art

## Included

- 14 sprite designs: 11 animated and 3 static.
- 17 animation clips; 496 transparent PNG frames at 512 × 512 pixels.
- Timing is specified per clip in pack.json and each atlas JSON. All 9 looping clips omit a duplicate endpoint frame.
- 17 transparent spritesheets with TexturePacker-style JSON frame rectangles and timing metadata.
- 17 APNG animations for viewing and playback in software that supports APNG.
- 14 editable static SVGs and 14 static transparent PNGs.
- 2 illustrated scene backgrounds: Spice Arcade — 1920 × 1080 PNG; Silken Courtyard — 1920 × 1080 PNG.

## Sprite inventory

| Sprite | File ID | Clips |
| --- | --- | --- |
| Sefu · mongoose caravan master | sefu-caravan-master | `walk`, `bargain`, `unfurl-map` |
| Nara · ibis route navigator | nara-navigator | `walk`, `navigate`, `fan-map` |
| Dune · camel porter | dune-porter | `walk`, `bell-idle`, `unload` |
| Rocking spice balance | spice-balance | `weigh` |
| Opening spice merchant chest | spice-chest | `open` |
| Working silk-loom shuttle | silk-loom | `weave` |
| Opening ornamental caravan arch | caravan-arch | `open` |
| Hanging silk-trade lantern | trade-lantern | `sway` |
| Turning hand spice mill | spice-mill | `grind` |
| Flowing patterned silk ribbon | silk-ribbon | `flow` |
| Trade reward coin flourish | trade-reward | `reward` |
| Glazed indigo dye jar | indigo-dye-jar | Static |
| Patterned caravan cushions | caravan-cushions | Static |
| Ornate route master satchel | route-satchel | Static |

## Files

| Location | Contents |
| --- | --- |
| `preview.html` | Interactive PNG-frame preview with play/pause, speed and clip controls; APNG previews |
| `png/static/` | One transparent poster image per sprite |
| `png/frames/<sprite>/<clip>/` | Ordered frame sequences, beginning with `000.png` |
| `spritesheets/` | One transparent sheet and JSON atlas per animation |
| `apng/` | Animated PNG clips with their original alpha and timing |
| `svg/static/` | Editable vector poster frames |
| `backgrounds/` | Full-size scene backgrounds |
| `source/` | Animation generator source, exporter tools and background creation prompts |
| `pack.json` | Exact inventory, clip timing and relative file paths |
| `integrity.json` | Export validation results |
| `ENGINE-IMPORT.md` | Godot, Unity and Phaser import guidance |
| `listing-draft.json` | Listing metadata and asset inventory |

Spritesheet layout: Grid sizes vary by clip; each atlas JSON records the exact sheet dimensions and frame rectangles. Read frame rectangles from the atlas for exact placement. Empty cells are padding and are not animation frames.

## Preview and use

Open `preview.html` in a browser. If local-file restrictions prevent its images from loading, serve this folder with `python3 -m http.server 8000` and open `http://localhost:8000/preview.html`. The player advances the actual delivered PNG frames.

Use PNG frame sequences or sprite atlases for engine animation. APNG is a convenient preview format; engine support varies. Each animation keeps a fixed transparent canvas, so preserve that canvas and a consistent pivot when importing. Choose a pivot once for each sprite and keep it identical across every frame in its animation.

The backgrounds are flat scene illustrations. They are not delivered as seamless tiles or separated parallax layers. The supplied animations and graphics do not include game logic, collision shapes, skeletal-rig files, audio or a playable game.

## Editing and regeneration

Edit the SVG poster frames directly in a vector editor. To change animation poses, colors or timing, edit the JavaScript SVG generators in `source/` and export the frames again. The SVG poster files themselves are static; animated playback is supplied as PNG sequences, sprite atlases and APNG.

The regeneration tools require Node.js 20 or later, the `sharp` Node package, Python 3 and Pillow. The copied source files are: `build-batch-03-preview.mjs`, `build-showcase.py`, `collection-batch-03.mjs`, `export-pack.mjs`, `image-prompts.json`, `pack-tools.py`, `saffron-caravan.mjs`, `validate-pack.mjs`, `write-pack-docs.mjs`.

From the extracted pack folder:

```sh
npm install --prefix source --no-save sharp
python3 -m pip install Pillow
node source/export-pack.mjs source/saffron-caravan.mjs .
node source/validate-pack.mjs .
```

The exporter rebuilds its SVG/PNG/frame/atlas/APNG folders. Hand-written documentation and previews are retained. To rebuild only the download archive after editing those files:

```sh
python3 source/pack-tools.py zip .
```

Export validation checks dimensions, visible artwork and transparency, canvas-edge clipping, changing frames, loop continuity, exact atlas pixel placement and APNG frame/timing/pixel fidelity. The ZIP is CRC checked after packaging.

## Creation notes

The sprites were created as original SVG artwork with articulated, programmatic animation. The scene backgrounds were generated with the built-in image generation tool; prompts and source details are recorded in `source/image-prompts.json`.

Version 1.0.0.
