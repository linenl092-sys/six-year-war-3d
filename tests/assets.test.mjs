import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PORTRAIT_PATHS,
  ILLUSTRATION_PATHS,
  getEventIllustrationUrl,
} from '../src/assetsManifest.js';
import { BGM_TRACKS, SFX_FILES } from '../src/soundEngine.js';
import { EVENT_CARDS } from '../src/gameData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function resolveRel(relPath) {
  assert.ok(relPath.startsWith('./'), `Expected relative ./ path, got ${relPath}`);
  return path.join(rootDir, relPath.slice(2));
}

test('All 12 portrait oil-painting assets exist and are non-empty JPEGs', () => {
  const entries = Object.entries(PORTRAIT_PATHS);
  assert.equal(entries.length, 12);
  for (const [id, rel] of entries) {
    const fp = resolveRel(rel);
    assert.ok(fs.existsSync(fp), `Missing portrait file for ${id}: ${fp}`);
    const stat = fs.statSync(fp);
    assert.ok(stat.size > 10_000, `Portrait file too small for ${id}: ${stat.size} bytes`);
  }
});

test('All 10 illustration oil-painting assets exist and cover all 72 event cards', () => {
  const entries = Object.entries(ILLUSTRATION_PATHS);
  assert.equal(entries.length, 10);
  for (const [id, rel] of entries) {
    const fp = resolveRel(rel);
    assert.ok(fs.existsSync(fp), `Missing illustration file for ${id}: ${fp}`);
    const stat = fs.statSync(fp);
    assert.ok(stat.size > 20_000, `Illustration file too small for ${id}: ${stat.size} bytes`);
  }

  const eventKeys = Object.keys(ILLUSTRATION_PATHS).filter((k) => k.startsWith('ev_'));
  assert.equal(eventKeys.length, 8);
  const hitCounts = new Map(eventKeys.map((k) => [ILLUSTRATION_PATHS[k], 0]));
  for (const ev of EVENT_CARDS) {
    const url = getEventIllustrationUrl(ev);
    assert.ok(hitCounts.has(url), `Unexpected illustration URL for ${ev.id}: ${url}`);
    hitCounts.set(url, hitCounts.get(url) + 1);
  }
  for (const [url, cnt] of hitCounts.entries()) {
    assert.ok(cnt >= 3, `Expected illustration ${url} to match >= 3 events, got ${cnt}`);
  }
});

test('All MP3 BGM tracks and SFX files exist, are non-empty, and stay compact', () => {
  const bgmEntries = Object.entries(BGM_TRACKS);
  assert.equal(bgmEntries.length, 5);
  let totalBytes = 0;
  for (const [id, meta] of bgmEntries) {
    assert.ok(meta.file.endsWith('.mp3'), `BGM ${id} must use .mp3: ${meta.file}`);
    const fp = resolveRel(meta.file);
    assert.ok(fs.existsSync(fp), `Missing BGM file for ${id}: ${fp}`);
    const sz = fs.statSync(fp).size;
    assert.ok(sz > 50_000, `BGM file unexpectedly small for ${id}: ${sz}`);
    totalBytes += sz;
  }

  const sfxEntries = Object.entries(SFX_FILES);
  assert.equal(sfxEntries.length, 12);
  for (const [id, rel] of sfxEntries) {
    assert.ok(rel.endsWith('.mp3'), `SFX ${id} must use .mp3: ${rel}`);
    const fp = resolveRel(rel);
    assert.ok(fs.existsSync(fp), `Missing SFX file for ${id}: ${fp}`);
    const sz = fs.statSync(fp).size;
    assert.ok(sz > 2_000, `SFX file unexpectedly small for ${id}: ${sz}`);
    totalBytes += sz;
  }

  // 壓縮後總音訊應小於 2.0 MB（原本未壓縮 WAV 為 5.14 MB）
  assert.ok(totalBytes < 2 * 1024 * 1024, `Total MP3 audio too large: ${totalBytes} bytes`);

  // 確認舊 .wav 檔已全數清除
  for (const sub of ['bgm', 'sfx']) {
    const dir = path.join(rootDir, 'assets', 'audio', sub);
    const wavs = fs.readdirSync(dir).filter((f) => f.endsWith('.wav'));
    assert.equal(wavs.length, 0, `Stale .wav files found in ${sub}: ${wavs.join(', ')}`);
  }
});
