#!/usr/bin/env node
/** Write accurate delivery documentation after the final pack export exists. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const slash = value => value.replaceAll(path.sep, '/');
const bullet = values => values.map(value => `- ${value}`).join('\n');
const exists = async filename => fs.access(filename).then(() => true, () => false);

export async function writePackDocs(outputDirectory) {
  const out = path.resolve(outputDirectory);
  const manifest = JSON.parse(await fs.readFile(path.join(out, 'pack.json'), 'utf8'));
  const { pack, assets } = manifest;
  const clips = assets.flatMap(asset => asset.clips.map(clip => ({ asset, clip })));
  const animated = assets.filter(asset => asset.clips.length > 0);
  const statics = assets.filter(asset => asset.clips.length === 0);
  const designSummary = pack.uiSpec ? `${pack.uiSpec.logicalComponents} logical UI components plus ${pack.uiSpec.namedStateVariants} named state variants (${assets.length} exported assets).` : `${assets.length} sprite designs: ${animated.length} animated and ${statics.length} static.`;
  const frameCount = clips.reduce((sum, { clip }) => sum + clip.frames, 0);
  const backgrounds = [];
  for (const background of pack.backgrounds ?? []) {
    const filename = path.join(out, background.path);
    if (!(await exists(filename))) throw new Error(`Background is not ready: ${background.path}`);
    const image = await sharp(filename).metadata();
    backgrounds.push({ ...background, width: image.width, height: image.height });
  }
  const rates = [...new Set(clips.map(({ clip }) => clip.fps))];
  const durations = [...new Set(clips.map(({ clip }) => clip.durationMs))];
  const animatedSizes = [...new Set(animated.map(asset => `${asset.width} × ${asset.height}`))];
  const sizes = [...new Set(assets.map(asset => `${asset.width} × ${asset.height}`))];
  const grids = [];
  for (const { asset, clip } of clips) {
    const atlas = JSON.parse(await fs.readFile(path.join(out, clip.atlas), 'utf8'));
    const columns = atlas.meta.size.w / asset.width;
    const rows = atlas.meta.size.h / asset.height;
    grids.push({ asset: asset.id, clip: clip.id, columns, rows, width: atlas.meta.size.w, height: atlas.meta.size.h, unusedCells: columns * rows - clip.frames });
  }
  const commonGrid = grids.length && grids.every(grid => ['columns', 'rows', 'width', 'height', 'unusedCells'].every(key => grid[key] === grids[0][key])) ? grids[0] : null;
  const timing = rates.length === 1 && durations.length === 1
    ? `${rates[0]} fps, ${durations[0] / 1000}-second loops`
    : `Timing is specified per clip in pack.json and each atlas JSON`;
  const gridSummary = commonGrid
    ? `${commonGrid.columns} columns × ${commonGrid.rows} rows, ${commonGrid.width} × ${commonGrid.height} pixels${commonGrid.unusedCells ? `; ${commonGrid.unusedCells} unused transparent cell${commonGrid.unusedCells === 1 ? '' : 's'} after the final frame` : ''}`
    : 'Grid sizes vary by clip; each atlas JSON records the exact sheet dimensions and frame rectangles';
  const inventory = assets.map(asset => `| ${asset.label} | ${asset.id} | ${asset.clips.length ? asset.clips.map(clip => `\`${clip.id}\``).join(', ') : 'Static'} |`).join('\n');
  const backgroundSummary = backgrounds.map(background => `${background.label} — ${background.width} × ${background.height} PNG`).join('; ');
  const sourceFiles = (await fs.readdir(path.join(out, 'source')).catch(() => [])).filter(name => /\.(mjs|py|json)$/.test(name));
  const first = clips[0];
  const firstBase = first ? `${first.asset.id}-${first.clip.id}` : null;
  const firstAtlas = first ? JSON.parse(await fs.readFile(path.join(out, first.clip.atlas), 'utf8')) : null;
  const firstKeys = firstAtlas ? Object.keys(firstAtlas.frames) : [];
  const regularFrameNames = firstKeys.every((key, index) => key === `${firstBase}-${String(index).padStart(3, '0')}.png`);
  const frameOrderCode = regularFrameNames && first
    ? `Array.from({ length: ${first.clip.frames} }, (_, index) =>\n  '${firstBase}-' + String(index).padStart(3, '0') + '.png'\n)`
    : JSON.stringify(firstKeys, null, 2);
  const pivot = pack.suggestedFootPivot;
  const pivotText = pivot
    ? `The suggested foot anchor is (${pivot.x}, ${pivot.y}) in normalized image coordinates measured from the top-left. Convert Y when your engine uses a bottom-left pivot convention${pivot.y === .85 ? ' (0.85 from the top is 0.15 from the bottom)' : ''}. Props may need their own anchors.`
    : 'Choose a pivot once for each sprite and keep it identical across every frame in its animation.';

  const readme = `# ${pack.title}

${pack.subtitle ?? 'Original illustrated characters and props for 2D games.'}

${pack.style ?? 'Original non-pixel illustrated artwork with editable vector sprite sources.'}

## Included

${bullet([
    designSummary,
    `${clips.length} animation clips; ${frameCount.toLocaleString('en-US')} transparent PNG frames at ${animatedSizes.join(' or ')} pixels.`,
    `${timing}. All ${clips.filter(({ clip }) => clip.loop).length} looping clips omit a duplicate endpoint frame.`,
    `${clips.length} transparent spritesheets with TexturePacker-style JSON frame rectangles and timing metadata.`,
    `${clips.length} APNG animations for viewing and playback in software that supports APNG.`,
    `${assets.length} editable static SVGs and ${assets.length} static transparent PNGs.`,
    backgrounds.length ? `${backgrounds.length} illustrated scene backgrounds: ${backgroundSummary}.` : 'Background files are listed separately in pack.json.',
  ])}

## ${pack.uiSpec ? 'UI component and state inventory' : 'Sprite inventory'}

| Sprite | File ID | Clips |
| --- | --- | --- |
${inventory}

## Files

| Location | Contents |
| --- | --- |
| \`preview.html\` | Interactive PNG-frame preview with play/pause, speed and clip controls; APNG previews |
| \`png/static/\` | One transparent poster image per sprite |
| \`png/frames/<sprite>/<clip>/\` | Ordered frame sequences, beginning with \`000.png\` |
| \`spritesheets/\` | One transparent sheet and JSON atlas per animation |
| \`apng/\` | Animated PNG clips with their original alpha and timing |
| \`svg/static/\` | Editable vector poster frames |
| \`backgrounds/\` | Full-size scene backgrounds |
| \`source/\` | Animation generator source, exporter tools and background creation prompts |
| \`pack.json\` | Exact inventory, clip timing and relative file paths |
| \`integrity.json\` | Export validation results |
| \`ENGINE-IMPORT.md\` | Godot, Unity and Phaser import guidance |
| \`listing-draft.json\` | Listing metadata and asset inventory |

Spritesheet layout: ${gridSummary}. Read frame rectangles from the atlas for exact placement. Empty cells are padding and are not animation frames.

## Preview and use

${pack.uiSpec ? 'Open `UI-demo.html` to try the working controls. `UI-COMPONENTS.md` maps component IDs, state variants, transitions and nine-slice guidance.\n\n' : ''}Open \`preview.html\` in a browser. If local-file restrictions prevent its images from loading, serve this folder with \`python3 -m http.server 8000\` and open \`http://localhost:8000/preview.html\`. The player advances the actual delivered PNG frames.

Use PNG frame sequences or sprite atlases for engine animation. APNG is a convenient preview format; engine support varies. Each animation keeps a fixed transparent canvas, so preserve that canvas and a consistent pivot when importing. ${pivotText}

The backgrounds are flat scene illustrations. They are not delivered as seamless tiles or separated parallax layers. The supplied animations and graphics do not include game logic, collision shapes, skeletal-rig files, audio or a playable game.

## Editing and regeneration

Edit the SVG poster frames directly in a vector editor. To change animation poses, colors or timing, edit the JavaScript SVG generators in \`source/\` and export the frames again. The SVG poster files themselves are static; animated playback is supplied as PNG sequences, sprite atlases and APNG.

The regeneration tools require Node.js 20 or later, the \`sharp\` Node package, Python 3 and Pillow. The copied source files are: ${sourceFiles.map(name => `\`${name}\``).join(', ') || 'listed in source/'}.

From the extracted pack folder:

\`\`\`sh
npm install --prefix source --no-save sharp
python3 -m pip install Pillow
node source/export-pack.mjs source/${pack.id}.mjs .
node source/validate-pack.mjs .
\`\`\`

The exporter rebuilds its SVG/PNG/frame/atlas/APNG folders. Hand-written documentation and previews are retained. To rebuild only the download archive after editing those files:

\`\`\`sh
python3 source/pack-tools.py zip .
\`\`\`

Export validation checks dimensions, visible artwork and transparency, canvas-edge clipping, changing frames, loop continuity, exact atlas pixel placement and APNG frame/timing/pixel fidelity. The ZIP is CRC checked after packaging.

## Creation notes

The sprites were created as original SVG artwork with articulated, programmatic animation. The scene backgrounds were generated with the built-in image generation tool; prompts and source details are recorded in \`source/image-prompts.json\`.

Version ${pack.version ?? '1.0.0'}.
`;

  const engineGuide = `# Importing ${pack.title}

Use the transparent PNG sequences or PNG spritesheets for engine animation. The APNG files are previews and may require a decoder in a game engine. All frames use a fixed ${sizes.join(' or ')}-pixel canvas. The examples below describe the usual import workflow; editor labels may differ by engine version.

## Shared settings

${bullet([
    `${timing}. Preserve each clip's frame order, fps and loop flag from pack.json.`,
    'Use smooth/linear texture filtering for the illustrated edges; adjust it only for a deliberate visual treatment.',
    'Keep alpha enabled and avoid a solid-color matte.',
    'Use the same pivot on every frame of one sprite. Automatic trimming or inconsistent pivots can cause jitter.',
    `${pivotText}`,
    `Spritesheet layout: ${gridSummary}. Import only the frames listed in JSON.`,
    'If an engine or target device cannot accept a sheet of this size, use individual PNG frames or re-export smaller frame canvases.',
  ])}

## Godot — AnimatedSprite2D

1. Copy the desired \`png/frames/<sprite>/<clip>/\` folder into the project.
2. Add an \`AnimatedSprite2D\` node and create a \`SpriteFrames\` resource.
3. Create one animation for each delivered clip. Add its numbered PNGs in ascending order, from \`000.png\` onward.
4. Set the animation speed to the clip's fps and enable looping for clips whose \`loop\` value is true.
5. Keep the sprite centered consistently and set an offset or parent anchor to position its feet. Add collision shapes and gameplay logic separately.

For a spritesheet workflow, use the SpriteFrames editor's sprite-sheet frame selector. Divide the selected sheet into its documented columns and rows and select the occupied cells in row-major order, left to right and then top to bottom. Leave the unused transparent cell unselected.

## Unity — Sprite Editor and Animation

1. Copy the selected PNG sheet into \`Assets\`. In its texture import settings, choose a sprite texture type and multiple-sprite mode; retain its alpha and sufficient maximum texture size.
2. Open the Sprite Editor and slice by cell size using the frame width and height from \`pack.json\` (${sizes.join(' or ')} pixels for this export). Use one consistent pivot. Apply the slices.
3. Exclude unused transparent cells. Build an animation from the occupied slices in the exact order recorded in the atlas JSON. Check the first pose against \`000.png\`; do not rely on automatically assigned slice names to establish playback order.
4. Set the Animation clip's sample rate to the delivered fps, and enable its loop setting when the manifest's \`loop\` flag is true.
5. Set a consistent pixels-per-unit value across the pack to choose your game's world scale. Add an Animator/controller, colliders and gameplay behavior as needed.

An alternative is to import the separate numbered PNG frames as single sprites and create the animation from them in numeric order. The TexturePacker-style JSON is reference metadata here; importing it directly requires a compatible importer or your own conversion.

## Phaser — JSON atlas

Each \`spritesheets/*.json\` is a JSON-hash atlas paired with the same-named PNG. Frame keys include the sprite, clip and three-digit frame number. For example, the first delivered clip can be loaded and animated with:

\`\`\`js
// In preload():
this.load.atlas(
  '${firstBase ?? 'sprite-clip'}',
  '${first?.clip.spritesheet ?? 'spritesheets/sprite-clip.png'}',
  '${first?.clip.atlas ?? 'spritesheets/sprite-clip.json'}'
);

// In create():
const textureKey = '${firstBase ?? 'sprite-clip'}';
const orderedFrames = ${frameOrderCode};
this.anims.create({
  key: textureKey,
  frames: orderedFrames.map(frame => ({ key: textureKey, frame })),
  frameRate: ${first?.clip.fps ?? 24},
  repeat: ${first?.clip.loop ? -1 : 0}
});
const sprite = this.add.sprite(400, 300, textureKey);
sprite.play(textureKey);
\`\`\`

Use the manifest to create one animation per clip. Serve the assets through your game development server so browser image requests can load normally. The atlas records untrimmed source dimensions and top-left frame rectangles; no empty padding cell appears in its frame list.

## Backgrounds and static props

Load \`backgrounds/*.png\` as ordinary opaque scene images. Preserve their aspect ratio and decide their world scale and camera coverage in your project. They are flat illustrations, so build additional parallax layers or collision geometry separately.

Load the two categories of static image from \`png/static/\`: poster frames of animated sprites and props with no animation clips. The manifest identifies the true static props through an empty \`clips\` array; no fabricated animations are included for them.
`;

  const cover = (await Promise.all(['preview/thumbnail.webp', 'preview/cover.png', 'cover.png', 'cover.webp', 'cover.jpg'].map(async filename => await exists(path.join(out, filename)) ? filename : null))).find(Boolean);
  const listing = {
    schemaVersion: 1,
    title: pack.title,
    slug: pack.id,
    version: pack.version ?? '1.0.0',
    category: pack.uiSpec ? 'Game UI assets' : '2D game assets',
    summary: `${pack.uiSpec ? pack.uiSpec.logicalComponents+' UI components + '+pack.uiSpec.namedStateVariants+' states' : assets.length+' original designs'}, ${clips.length} animations, ${frameCount} transparent frames and ${backgrounds.length} environments.`,
    descriptionMarkdown: `${pack.subtitle ?? pack.title}\n\n${pack.style ?? 'Original non-pixel illustrated game graphics.'}\n\n${bullet([
      designSummary,
      `${clips.length} clips and ${frameCount} transparent ${animatedSizes.join(' / ')} PNG frames; ${timing}.`,
      'PNG sequences, transparent spritesheets, JSON atlases, APNG previews and editable static SVGs.',
      `${backgrounds.length} full-scene illustrated backgrounds.`,
      'Generator source, interactive local preview and engine import notes included.',
    ])}\n\nSprites are original SVG artwork with programmatic articulated animation. Backgrounds were created with built-in image generation; prompts are included.`,
    tags: pack.tags ?? ['2d', 'non-pixel-art', 'animated', 'characters', 'props', 'vector-source'],
    inventory: {
      ...(pack.uiSpec ? {logicalComponents:pack.uiSpec.logicalComponents,namedStateVariants:pack.uiSpec.namedStateVariants} : {}),
      sprites: assets.length, animatedSprites: animated.length, staticSprites: statics.length,
      animationClips: clips.length, loopingClips: clips.filter(({ clip }) => clip.loop).length,
      pngAnimationFrames: frameCount, spriteSizes: sizes,
      fps: rates, clipDurationMs: durations,
      backgrounds: backgrounds.map(({ id, label, path: filename, width, height }) => ({ id, label, path: filename, width, height })),
    },
    formats: ['SVG', 'PNG', 'APNG', 'JSON'],
    sourceIncluded: true,
    creation: pack.creation ?? {},
    preview: 'preview.html',
    animatedPreview: 'preview/showcase.gif',
    screenshots: ['preview/cover.png', 'preview/all-assets.png', ...backgrounds.map(background => background.path)],
    download: `../${pack.id}.zip`,
    ...(cover ? { cover } : {}),
  };
  await fs.writeFile(path.join(out, 'README.md'), readme);
  await fs.writeFile(path.join(out, 'ENGINE-IMPORT.md'), engineGuide);
  await fs.writeFile(path.join(out, 'listing-draft.json'), `${JSON.stringify(listing, null, 2)}\n`);
  console.log(`Documentation written from manifest: ${assets.length} sprites, ${clips.length} clips, ${frameCount} frames, ${backgrounds.length} backgrounds`);
  return { assets: assets.length, clips: clips.length, frames: frameCount, backgrounds: backgrounds.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) { console.error('Usage: node scripts/asset-packs/write-pack-docs.mjs <pack-directory>'); process.exitCode = 1; }
  else await writePackDocs(process.argv[2]).catch(error => { console.error(error.message); process.exitCode = 1; });
}
