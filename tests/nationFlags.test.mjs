import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { NATION_FLAGS, FACTION_FLAGS, getNationFlagMeta, renderFlagHtml } from '../src/nationFlags.js';
import { NATIONS_DATA } from '../data/nations.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('All 16 canon nations have valid offline 3:2 SVG flags with zero duplicate IDs', () => {
  assert.equal(NATIONS_DATA.length, 16);
  assert.equal(Object.keys(NATION_FLAGS).length, 16);

  for (const n of NATIONS_DATA) {
    const meta = getNationFlagMeta(n.id);
    assert.ok(meta, `Missing flag definition for nation ${n.id}`);
    assert.equal(meta.id, n.id);
    assert.ok(meta.title && meta.description, `Missing title/description for ${n.id}`);
    assert.ok(meta.svg.includes('viewBox="0 0 60 40"'), `Flag ${n.id} must use 60x40 viewBox`);
    assert.equal(/\bid\s*=/.test(meta.svg), false, `Flag ${n.id} must not contain inline id= attributes`);
    const svgNoNs = meta.svg.replace('xmlns="http://www.w3.org/2000/svg"', '');
    assert.equal(/https?:\/\//i.test(svgNoNs), false, `Flag ${n.id} must not reference external URLs`);

    const html = renderFlagHtml(n.id, { size: 'lg', decorative: false });
    assert.ok(html.includes('nation-flag-wrap'));
    assert.ok(html.includes('flag-lg'));
    assert.ok(html.includes('role="img"'));
  }

  // 確認模組體積輕量 (< 40 KB)
  const moduleBytes = fs.statSync(path.join(rootDir, 'src', 'nationFlags.js')).size;
  assert.ok(moduleBytes < 40 * 1024, `nationFlags.js too large: ${moduleBytes} bytes`);
});

test('Four novel canon flags are marked canon:true and occupied flag swap works', () => {
  const canonIds = {
    lianggusi: '藍白雙星旗',
    empire: '青銅雙頭鷹旗',
    rilef: '綠底金穗旗',
    nongpa: '雙劍日輪紅徽旗',
  };

  const canonCount = Object.values(NATION_FLAGS).filter((f) => f.canon).length;
  assert.equal(canonCount, 4);

  for (const [id, title] of Object.entries(canonIds)) {
    const meta = getNationFlagMeta(id);
    assert.equal(meta.canon, true, `${id} should be canon`);
    assert.equal(meta.title, title);
  }

  const occupiedHtml = renderFlagHtml('rilef', { size: 'xs', occupiedBy: 'lianggusi' });
  assert.ok(occupiedHtml.includes('is-occupied-flag'));
  assert.ok(occupiedHtml.includes('藍白雙星旗（佔領控制）'));
  assert.equal(renderFlagHtml('unknown_id'), '');
});

test('Hupeng uses dignified emblem and dedicated Anti-White Coalition war flag exists', () => {
  const hupeng = getNationFlagMeta('hupeng');
  assert.equal(hupeng.title, '赤橙金弦徽旗');

  const coalition = getNationFlagMeta('coalition');
  assert.ok(coalition);
  assert.equal(coalition, FACTION_FLAGS.coalition);
  assert.equal(coalition.title, '星盾十字旗');
  assert.ok(coalition.svg.includes('viewBox="0 0 60 40"'));
  assert.equal(/\bid\s*=/.test(coalition.svg), false);
  const svgNoNs = coalition.svg.replace('xmlns="http://www.w3.org/2000/svg"', '');
  assert.equal(/https?:\/\//i.test(svgNoNs), false);

  const html = renderFlagHtml('coalition', { size: 'sm', decorative: false });
  assert.ok(html.includes('flag-sm'));
  assert.ok(html.includes('星盾十字旗'));
});
