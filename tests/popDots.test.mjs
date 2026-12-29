import test from 'node:test';
import assert from 'node:assert/strict';

import {
  NATION_POLYGONS,
  PARSED_RAILWAYS,
  PARSED_RESOURCES,
  PARSED_BATTLES
} from '../src/state.js';
import { CITIES_DATA } from '../data/mapGeo.js';
import { isPointInPolygon } from '../src/geo.js';
import { getAllRiverSamplePoints } from '../src/rivers.js';
import { createTerrainHeightSampler } from '../src/terrainRelief.js';
import {
  POP_DOTS,
  POP_DOT_STATS,
  getPopDotCountsAtMonth
} from '../src/popDots.js';

test('總人口點守恆 2,278 點、終局熄滅 600 點', () => {
  assert.equal(POP_DOTS.length, 2278);
  assert.equal(POP_DOT_STATS.totalDots, 2278);
  assert.equal(POP_DOT_STATS.totalFinalDead, 600);
  assert.equal(POP_DOT_STATS.offLandCount, 0);

  assert.deepEqual(getPopDotCountsAtMonth(0), { alive: 2278, dead: 0, total: 2278 });
  assert.deepEqual(getPopDotCountsAtMonth(72), { alive: 1678, dead: 600, total: 2278 });
});

test('0–72 月存活與熄滅數量守恆且死難單調不減', () => {
  let prevDead = -1;
  for (const m of [0, 6, 12, 24, 36, 48, 60, 72]) {
    const c = getPopDotCountsAtMonth(m);
    assert.equal(c.total, 2278);
    assert.equal(c.alive + c.dead, 2278);
    assert.ok(c.dead >= prevDead, `月 ${m} 熄滅點數下降`);
    prevDead = c.dead;
  }
});

test('所有人口點座標有限、不越界、落於所屬陸地多邊形內且零雪峰點位', () => {
  const sampler = createTerrainHeightSampler(
    NATION_POLYGONS,
    CITIES_DATA,
    PARSED_RAILWAYS,
    PARSED_RESOURCES,
    PARSED_BATTLES,
    getAllRiverSamplePoints()
  );
  let highPeakCount = 0;

  for (let i = 0; i < POP_DOTS.length; i++) {
    const d = POP_DOTS[i];
    assert.ok(Number.isFinite(d.x) && Number.isFinite(d.y), `第 ${i} 點含 NaN/Infinity`);
    assert.ok(d.x >= 0 && d.x <= 1000, `第 ${i} 點 x 越界: ${d.x}`);
    assert.ok(d.y >= 0 && d.y <= 620, `第 ${i} 點 y 越界: ${d.y}`);

    const poly = NATION_POLYGONS[d.nationId]?.[d.pathIndex];
    assert.ok(poly, `第 ${i} 點所屬板塊不存在: ${d.nationId}:${d.pathIndex}`);
    assert.equal(
      isPointInPolygon({ x: d.x, y: d.y }, poly),
      true,
      `第 ${i} 點落於所屬板塊 ${d.nationId}:${d.pathIndex} 之外`
    );

    const h = sampler.sampleHeight(`${d.nationId}:${d.pathIndex}`, d.x, d.y);
    if (h > 1.4) highPeakCount++;
  }

  assert.equal(highPeakCount, 0, `雪峰區 (h > 1.4) 仍有 ${highPeakCount} 個不合理人口點`);
});
