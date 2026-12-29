import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COUNTRIES_GEO,
  CITIES_DATA
} from '../data/mapGeo.js';
import {
  PHASE_META,
  NATION_BY_ID,
  CASUALTY_BY_ID,
  NATION_POLYGONS,
  PARSED_BATTLES,
  PARSED_MINOR_BATTLES,
  REFERENCE_ERNA_SARATO_KM,
  getPhaseForMonth,
  getPhaseMeta,
  formatMonthLabel,
  getCityOwnerAtMonth,
  getPlateStatusAtMonth,
  getCumulativeCasualtyRatio,
  getCumulativeDeadAtMonth,
  getMonthEntry,
  getSnapshotStats,
  computeDistanceKm
} from '../src/state.js';

test('0–72 月時間軸邊界與越界夾限', () => {
  const m0 = getMonthEntry(0);
  const m72 = getMonthEntry(72);
  assert.ok(m0 && typeof m0 === 'object');
  assert.ok(m72 && typeof m72 === 'object');

  assert.equal(getMonthEntry(-10).month ?? 0, m0.month ?? 0);
  assert.equal(getMonthEntry(120).month ?? 72, m72.month ?? 72);

  assert.match(formatMonthLabel(0), /戰前/);
  assert.match(formatMonthLabel(1), /1\s*年/);
  assert.match(formatMonthLabel(13), /2\s*年/);
  assert.match(formatMonthLabel(72), /6\s*年/);
});

test('藍／綠／黃三階段切換與 meta 對齊', () => {
  assert.equal(getPhaseForMonth(0), 'prewar');
  assert.equal(getPhaseForMonth(-5), 'prewar');
  assert.equal(getPhaseForMonth(1), 'blue');
  assert.equal(getPhaseForMonth(24), 'blue');
  assert.equal(getPhaseForMonth(25), 'green');
  assert.equal(getPhaseForMonth(48), 'green');
  assert.equal(getPhaseForMonth(49), 'yellow');
  assert.equal(getPhaseForMonth(72), 'yellow');
  assert.equal(getPhaseForMonth(99), 'yellow');

  for (const m of [0, 1, 24, 25, 48, 49, 72]) {
    const pid = getPhaseForMonth(m);
    assert.deepEqual(getPhaseMeta(m), PHASE_META[pid]);
  }
});

test('資料庫對齊：16 國、8 大戰役、19 次級交鋒與基準距離', () => {
  const geoIds = Object.keys(COUNTRIES_GEO);
  assert.equal(geoIds.length, 16);
  for (const id of geoIds) {
    assert.ok(NATION_BY_ID[id], `缺少 NATION_BY_ID[${id}]`);
    assert.ok(CASUALTY_BY_ID[id], `缺少 CASUALTY_BY_ID[${id}]`);
    assert.ok(Array.isArray(NATION_POLYGONS[id]) && NATION_POLYGONS[id].length > 0, `缺少 NATION_POLYGONS[${id}]`);
  }

  assert.equal(PARSED_BATTLES.length, 8);
  assert.equal(PARSED_MINOR_BATTLES.length, 19);

  const erna = CITIES_DATA.find((c) => c.id === 'erna');
  const sarato = CITIES_DATA.find((c) => c.id === 'sarato');
  assert.ok(erna && sarato);
  const km = computeDistanceKm(erna.coords, sarato.coords);
  assert.ok(Math.abs(km - REFERENCE_ERNA_SARATO_KM) < 1e-6);
});

test('控制權推演與死難比例單調性', () => {
  let prevRatio = -1;
  let prevDead = -1;

  for (let m = 0; m <= 72; m += 6) {
    assert.equal(getPlateStatusAtMonth('lianggusi', 0, m).status, 'core');

    const ratio = getCumulativeCasualtyRatio(m);
    const dead = getCumulativeDeadAtMonth(m);
    assert.ok(Number.isFinite(ratio) && ratio >= 0 && ratio <= 1);
    assert.ok(Number.isFinite(dead) && dead >= 0);
    assert.ok(ratio >= prevRatio, `月 ${m} 死難比例下降`);
    assert.ok(dead >= prevDead, `月 ${m} 累積死難數下降`);
    prevRatio = ratio;
    prevDead = dead;

    const stats = getSnapshotStats(m);
    assert.ok(stats && typeof stats === 'object');
    for (const val of Object.values(stats)) {
      if (typeof val === 'number') {
        assert.ok(Number.isFinite(val), `stats 在月 ${m} 出現非有限數值`);
      }
    }
  }

  const erna = CITIES_DATA.find((c) => c.id === 'erna');
  assert.equal(getCityOwnerAtMonth(erna, 0), 'lianggusi');
  assert.equal(getCityOwnerAtMonth(erna, 72), 'lianggusi');
});
