#!/usr/bin/env node
/** Export original vector art as production-ready transparent game assets.
 * Usage: node scripts/asset-packs/export-pack.mjs ./art.mjs [output/directory]
 * Art modules export {pack, assets}; see validateModule() for the compact contract.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { validatePack } from './validate-pack.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const safeId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const usage = 'Usage: node scripts/asset-packs/export-pack.mjs <art-module.mjs> [output-directory]';

function validateModule(pack, assets) {
  if (!pack || !safeId.test(pack.id) || !pack.title) throw new Error('pack requires a kebab-case id and title');
  if (!Array.isArray(assets) || !assets.length) throw new Error('assets must be a non-empty array');
  const ids = new Set();
  for (const asset of assets) {
    if (!safeId.test(asset.id) || ids.has(asset.id)) throw new Error(`Invalid or duplicate asset id: ${asset.id}`);
    ids.add(asset.id);
    for (const key of ['width', 'height']) {
      if (!Number.isInteger(asset[key]) || asset[key] < 1 || asset[key] > 4096) throw new Error(`${asset.id}: ${key} must be an integer from 1 to 4096`);
    }
    if (typeof asset.svg !== 'function') throw new Error(`${asset.id}: svg(t, clip) is required`);
    if (!Array.isArray(asset.clips)) throw new Error(`${asset.id}: clips must be an array (use [] for static assets)`);
    const clips = new Set();
    for (const clip of asset.clips) {
      if (!safeId.test(clip.id) || clips.has(clip.id)) throw new Error(`${asset.id}: invalid or duplicate clip id ${clip.id}`);
      clips.add(clip.id);
      if (!Number.isInteger(clip.frames) || clip.frames < 2 || clip.frames > 240) throw new Error(`${asset.id}/${clip.id}: frames must be an integer from 2 to 240`);
      if (!Number.isFinite(clip.fps) || clip.fps < 1 || clip.fps > 120) throw new Error(`${asset.id}/${clip.id}: fps must be between 1 and 120`);
      if (typeof clip.loop !== 'boolean') throw new Error(`${asset.id}/${clip.id}: loop must be true or false`);
    }
  }
}

function relative(...parts) { return parts.join('/'); }
function frameName(i) { return `${String(i).padStart(3, '0')}.png`; }
function requireSvg(svg, id) {
  if (typeof svg !== 'string' || !/<svg\b/.test(svg)) throw new Error(`${id} did not return SVG markup`);
  if (/<(?:image|foreignObject)\b/i.test(svg)) throw new Error(`${id} contains an embedded image or foreignObject; the editable source must be self-contained vector art`);
  return svg;
}

async function render(svg, width, height, filename) {
  await sharp(Buffer.from(svg), { density: 72, limitInputPixels: false })
    .resize(width, height, { fit: 'fill' }).ensureAlpha().png({ compressionLevel: 9 }).toFile(filename);
}

export async function exportPack(moduleFilename, outputDirectory) {
  const modulePath = path.resolve(moduleFilename);
  const { pack, assets } = await import(`${pathToFileURL(modulePath).href}?export=${Date.now()}`);
  validateModule(pack, assets);
  const out = path.resolve(outputDirectory || `output/asset-packs/${pack.id}`);
  await fs.mkdir(out, { recursive: true });
  // Own only export folders, preserving hand-written documentation and previews.
  for (const folder of ['svg/static', 'svg/animated', 'png/static', 'png/frames', 'spritesheets', 'apng']) {
    await fs.rm(path.join(out, folder), { recursive: true, force: true });
    await fs.mkdir(path.join(out, folder), { recursive: true });
  }
  const manifest = {
    schemaVersion: 1,
    pack,
    format: { color: 'sRGB RGBA', frameOrigin: 'top-left', alpha: 'straight', phaseSampling: 'Loops: t = frameIndex / frameCount. One-shots: t = frameIndex / (frameCount - 1), including the final pose.' },
    assets: [],
  };
  let totalFrames = 0;
  for (const asset of assets) {
    const { id, label = id, width, height } = asset;
    const entry = { id, label, width, height, svg: relative('svg/static', `${id}.svg`), png: relative('png/static', `${id}.png`), clips: [] };
    if (asset.pivot) entry.pivot = { ...asset.pivot, units: 'normalized image coordinates', origin: 'top-left' };
    if (asset.sliceInsets) entry.sliceInsets = { ...asset.sliceInsets };
    if (asset.category) entry.category = asset.category;
    for (const key of ['states', 'componentId', 'state']) if (asset[key] !== undefined) entry[key] = asset[key];
    const staticSvg = requireSvg(asset.svg(asset.posterTime ?? 0, asset.clips[0]), id);
    await fs.writeFile(path.join(out, entry.svg), staticSvg);
    await render(staticSvg, width, height, path.join(out, entry.png));
    for (const clip of asset.clips) {
      const basename = `${id}-${clip.id}`;
      const folder = relative('png/frames', id, clip.id);
      await fs.mkdir(path.join(out, folder), { recursive: true });
      const columns = Math.min(clip.frames, clip.columns ?? Math.ceil(Math.sqrt(clip.frames)));
      if (!Number.isInteger(columns) || columns < 1) throw new Error(`${basename}: columns must be a positive integer`);
      const rows = Math.ceil(clip.frames / columns);
      const durations = Array.from({ length: clip.frames }, (_, i) => Math.round((i + 1) * 1000 / clip.fps) - Math.round(i * 1000 / clip.fps));
      const sheetWidth = columns * width;
      const sheetHeight = rows * height;
      // Copy straight RGBA bytes rather than alpha-compositing: premultiplication
      // can otherwise round semitransparent edge colors and change alpha by 1.
      const sheetPixels = Buffer.alloc(sheetWidth * sheetHeight * 4);
      const atlasFrames = {};
      for (let i = 0; i < clip.frames; i += 1) {
        const name = frameName(i);
        const filename = path.join(out, folder, name);
        const svg = requireSvg(asset.svg(i / (clip.loop ? clip.frames : clip.frames - 1), clip), `${id}/${clip.id}/${name}`);
        await render(svg, width, height, filename);
        const x = (i % columns) * width;
        const y = Math.floor(i / columns) * height;
        const framePixels = await sharp(filename).ensureAlpha().raw().toBuffer();
        for (let row = 0; row < height; row += 1) {
          const sourceOffset = row * width * 4;
          const destinationOffset = ((y + row) * sheetWidth + x) * 4;
          framePixels.copy(sheetPixels, destinationOffset, sourceOffset, sourceOffset + width * 4);
        }
        atlasFrames[`${basename}-${name}`] = {
          frame: { x, y, w: width, h: height }, rotated: false, trimmed: false,
          spriteSourceSize: { x: 0, y: 0, w: width, h: height }, sourceSize: { w: width, h: height }, duration: durations[i],
          ...(asset.pivot ? { pivot: { x: asset.pivot.x, y: asset.pivot.y } } : {}),
        };
      }
      const sheet = relative('spritesheets', `${basename}.png`);
      await sharp(sheetPixels, { raw: { width: sheetWidth, height: sheetHeight, channels: 4 } })
        .png({ compressionLevel: 9 }).toFile(path.join(out, sheet));
      const atlas = relative('spritesheets', `${basename}.json`);
      await fs.writeFile(path.join(out, atlas), `${JSON.stringify({
        frames: atlasFrames,
        meta: {
          app: 'Dorbli asset pack exporter', version: '1', image: `${basename}.png`, format: 'RGBA8888',
          size: { w: columns * width, h: rows * height }, scale: '1', fps: clip.fps, loop: clip.loop,
          frameTags: [{ name: clip.id, from: 0, to: clip.frames - 1, direction: 'forward' }],
        },
      }, null, 2)}\n`);
      const clipEntry = {
        id: clip.id, label: clip.label ?? clip.id, fps: clip.fps, frames: clip.frames, loop: clip.loop,
        durationMs: durations.reduce((a, b) => a + b, 0), frameDurationsMs: durations,
        frameDirectory: folder, framePattern: '%03d.png', spritesheet: sheet, atlas,
        apng: relative('apng', `${basename}.apng`),
      };
      if (typeof asset.animatedSvg === 'function') {
        const svg = requireSvg(asset.animatedSvg(clip), `${basename} animatedSvg`);
        clipEntry.animatedSvg = relative('svg/animated', `${basename}.svg`);
        await fs.writeFile(path.join(out, clipEntry.animatedSvg), svg);
      }
      entry.clips.push(clipEntry);
      totalFrames += clip.frames;
    }
    manifest.assets.push(entry);
    process.stdout.write(`Rendered ${id}: ${asset.clips.length} clip(s)\n`);
  }
  await fs.writeFile(path.join(out, 'pack.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  const apngResult = spawnSync('python3', [path.join(HERE, 'pack-tools.py'), 'apng', out], { encoding: 'utf8' });
  if (apngResult.status !== 0) throw new Error(`APNG export failed: ${apngResult.stderr || apngResult.stdout}`);
  const report = await validatePack(out);
  await fs.writeFile(path.join(out, 'integrity.json'), `${JSON.stringify(report, null, 2)}\n`);
  if (!report.ok) throw new Error(`Export integrity failed; see ${path.join(out, 'integrity.json')}`);
  const zipResult = spawnSync('python3', [path.join(HERE, 'pack-tools.py'), 'zip', out], { encoding: 'utf8' });
  if (zipResult.status !== 0) throw new Error(`ZIP export failed: ${zipResult.stderr || zipResult.stdout}`);
  process.stdout.write(`${assets.length} assets · ${totalFrames} frames · ${report.clips} clips verified\n${zipResult.stdout}`);
  return { out, manifest, report };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) { process.stderr.write(`${usage}\n`); process.exitCode = 1; }
  else { await exportPack(process.argv[2], process.argv[3]).catch(error => { console.error(error.message); process.exitCode = 1; }); }
}
