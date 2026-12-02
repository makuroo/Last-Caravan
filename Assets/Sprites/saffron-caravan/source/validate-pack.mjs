#!/usr/bin/env node
/** Validate exported files independently of the SVG drawing code. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';

const sha256 = data => createHash('sha256').update(data).digest('hex');

async function pixels(filename) {
  const { data, info } = await sharp(filename).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let minX = info.width, minY = info.height, maxX = -1, maxY = -1;
  let transparent = 0, solid = 0;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const alpha = data[(y * info.width + x) * 4 + 3];
      if (alpha === 0) transparent += 1;
      if (alpha > 8) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); solid += 1; }
    }
  }
  return { data, width: info.width, height: info.height, hash: sha256(data), transparent, solid, bounds: { minX, minY, maxX, maxY } };
}

function meanDelta(a, b) {
  let delta = 0;
  for (let i = 0; i < a.length; i += 1) delta += Math.abs(a[i] - b[i]);
  return delta / a.length;
}

export async function validatePack(outputDirectory) {
  const out = path.resolve(outputDirectory);
  const manifest = JSON.parse(await fs.readFile(path.join(out, 'pack.json'), 'utf8'));
  const report = {
    schemaVersion: 1, ok: true, assets: manifest.assets.length,
    staticAssets: manifest.assets.filter(asset => asset.clips.length === 0).length,
    animatedAssets: manifest.assets.filter(asset => asset.clips.length > 0).length,
    clips: 0, frames: 0, failures: [], warnings: [], clipChecks: [],
  };
  const fail = message => { report.ok = false; report.failures.push(message); };
  for (const asset of manifest.assets) {
    const staticPixels = await pixels(path.join(out, asset.png));
    if (staticPixels.width !== asset.width || staticPixels.height !== asset.height) fail(`${asset.id}: static PNG dimensions`);
    if (!staticPixels.transparent || !staticPixels.solid) fail(`${asset.id}: static PNG must contain both artwork and transparency`);
    if (staticPixels.bounds.minX <= 0 || staticPixels.bounds.minY <= 0 || staticPixels.bounds.maxX >= asset.width - 1 || staticPixels.bounds.maxY >= asset.height - 1) fail(`${asset.id}: static artwork touches the canvas edge (possible clipping)`);
    for (const clip of asset.clips) {
      report.clips += 1;
      const key = `${asset.id}/${clip.id}`;
      const atlas = JSON.parse(await fs.readFile(path.join(out, clip.atlas), 'utf8'));
      const atlasFrames = Object.values(atlas.frames);
      const sheetPath = path.join(out, clip.spritesheet);
      const sheetInfo = await sharp(sheetPath).metadata();
      if (atlasFrames.length !== clip.frames) fail(`${key}: atlas frame count`);
      if (sheetInfo.width !== atlas.meta.size.w || sheetInfo.height !== atlas.meta.size.h) fail(`${key}: atlas sheet dimensions`);
      const hashes = new Set();
      const rawFrames = [];
      const unionBounds = { minX: asset.width, minY: asset.height, maxX: -1, maxY: -1 };
      const actualFiles = (await fs.readdir(path.join(out, clip.frameDirectory))).filter(name => /\.png$/i.test(name));
      if (actualFiles.length !== clip.frames) fail(`${key}: frame folder count`);
      for (let i = 0; i < clip.frames; i += 1) {
        report.frames += 1;
        const name = `${String(i).padStart(3, '0')}.png`;
        const frame = await pixels(path.join(out, clip.frameDirectory, name));
        rawFrames.push(frame.data);
        hashes.add(frame.hash);
        if (frame.width !== asset.width || frame.height !== asset.height) fail(`${key}/${name}: dimensions`);
        if (!frame.solid || !frame.transparent) fail(`${key}/${name}: missing artwork or transparent background`);
        for (const edge of ['minX', 'minY']) unionBounds[edge] = Math.min(unionBounds[edge], frame.bounds[edge]);
        for (const edge of ['maxX', 'maxY']) unionBounds[edge] = Math.max(unionBounds[edge], frame.bounds[edge]);
        const rectangle = atlasFrames[i]?.frame;
        if (!rectangle || rectangle.w !== asset.width || rectangle.h !== asset.height) { fail(`${key}/${name}: atlas dimensions`); continue; }
        const sheetFrame = await sharp(sheetPath).extract({ left: rectangle.x, top: rectangle.y, width: rectangle.w, height: rectangle.h }).ensureAlpha().raw().toBuffer();
        if (!sheetFrame.equals(frame.data)) fail(`${key}/${name}: atlas pixels differ from frame`);
      }
      if (hashes.size < 2) fail(`${key}: animation contains no distinct images`);
      if (unionBounds.minX <= 0 || unionBounds.minY <= 0 || unionBounds.maxX >= asset.width - 1 || unionBounds.maxY >= asset.height - 1) fail(`${key}: visible artwork touches the canvas edge (possible clipping)`);
      const deltas = rawFrames.slice(1).map((frame, i) => meanDelta(rawFrames[i], frame));
      const wrapDelta = meanDelta(rawFrames.at(-1), rawFrames[0]);
      const averageDelta = deltas.reduce((sum, value) => sum + value, 0) / deltas.length;
      if (clip.loop && wrapDelta > Math.max(0.5, averageDelta * 3)) fail(`${key}: loop seam is much larger than adjacent frame changes`);
      const check = {
        id: key, frames: clip.frames, distinctFrames: hashes.size, width: asset.width, height: asset.height,
        transparent: true, bounds: unionBounds, atlasMatchesFrames: true,
        meanAdjacentDelta: Number(averageDelta.toFixed(4)), loopWrapDelta: Number(wrapDelta.toFixed(4)),
      };
      report.clipChecks.push(check);
    }
  }
  // Pillow decodes every APNG frame, verifies timing, transparency and exact pixel fidelity.
  const helper = path.join(path.dirname(fileURLToPath(import.meta.url)), 'pack-tools.py');
  const apngCheck = spawnSync('python3', [helper, 'verify-apng', out], { encoding: 'utf8' });
  if (apngCheck.status !== 0) fail(`APNG integrity: ${apngCheck.stderr.trim()}`);
  else report.apng = apngCheck.stdout.trim();
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) { console.error('Usage: node scripts/asset-packs/validate-pack.mjs <pack-directory>'); process.exitCode = 1; }
  else {
    const report = await validatePack(process.argv[2]);
    await fs.writeFile(path.join(path.resolve(process.argv[2]), 'integrity.json'), `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify({ ok: report.ok, assets: report.assets, clips: report.clips, frames: report.frames, failures: report.failures }, null, 2));
    if (!report.ok) process.exitCode = 1;
  }
}
