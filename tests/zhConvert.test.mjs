import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ZH_STORAGE_KEY,
  ZH_VARIANTS,
  normalizeZhVariant,
  toSimplified,
  convertForVariant,
  matchesZhSearch,
} from '../src/zhConvert.js';
import { NATIONS_DATA } from '../data/nations.js';
import { BATTLES_DATA, MINOR_BATTLES } from '../data/battles.js';
import { TIMELINE_DATA } from '../data/timeline.js';
import { ETHNIC_SUBTYPES, DEMON_TRIBES, RACE_RULES } from '../data/worldSettings.js';
import { MAGIC_TECH_DATA } from '../data/magicTech.js';
import { DEMOGRAPHICS_DATA } from '../data/demographics.js';

test('zhConvert exports constants and normalizes variant values', () => {
  assert.equal(ZH_STORAGE_KEY, 'syw_zh_variant_v1');
  assert.equal(normalizeZhVariant('zh-CN'), ZH_VARIANTS.CN);
  assert.equal(normalizeZhVariant('zh-cn'), ZH_VARIANTS.CN);
  assert.equal(normalizeZhVariant('cn'), ZH_VARIANTS.CN);
  assert.equal(normalizeZhVariant('zh-Hans'), ZH_VARIANTS.CN);
  assert.equal(normalizeZhVariant('hans'), ZH_VARIANTS.CN);
  assert.equal(normalizeZhVariant('sc'), ZH_VARIANTS.CN);
  assert.equal(normalizeZhVariant('zh-TW'), ZH_VARIANTS.TW);
  assert.equal(normalizeZhVariant('zh-Hant'), ZH_VARIANTS.TW);
  assert.equal(normalizeZhVariant('tw'), ZH_VARIANTS.TW);
  assert.equal(normalizeZhVariant(''), ZH_VARIANTS.TW);
  assert.equal(normalizeZhVariant(null), ZH_VARIANTS.TW);
  assert.equal(normalizeZhVariant(undefined), ZH_VARIANTS.TW);
  assert.equal(normalizeZhVariant('en-US'), ZH_VARIANTS.TW);
});

test('zhConvert handles context-sensitive terms and UI overrides accurately', () => {
  const cases = [
    ['閱讀原著', '阅读原著'],
    ['讀原著', '读原著'],
    ['看著', '看着'],
    ['隨著', '随着'],
    ['沿著', '沿着'],
    ['顯著', '显著'],
    ['著名', '著名'],
    ['著作', '著作'],
    ['覆蓋', '覆盖'],
    ['覆滅', '覆灭'],
    ['傾覆', '倾覆'],
    ['反覆', '反复'],
    ['回覆', '回复'],
    ['答覆', '答复'],
    ['火力支援', '火力支援'],
    ['十六國檔案', '十六国档案'],
    ['乾坤', '乾坤'],
    ['乾燥', '干燥'],
    ['乾淨', '干净'],
    ['乾旱', '干旱'],
    ['瞭望', '瞭望'],
    ['瞭解', '了解'],
    ['神祇', '神祇'],
    ['徵兵', '征兵'],
    ['特徵', '特征'],
    ['象徵', '象征'],
    ['夥伴', '伙伴'],
    ['重砲', '重炮'],
    ['軌道砲', '轨道炮'],
    ['繫留水雷', '系留水雷'],
    ['共和歷', '共和历'],
    ['防重疊', '防重叠'],
    ['摺疊', '折叠'],
    ['滑鼠', '鼠标'],
    ['螢幕', '屏幕'],
    ['快捷鍵', '快捷键'],
    ['游標卡尺', '游标卡尺'],
    ['預設陣地', '预设阵地'],
    ['匯入河口', '汇入河口'],
    ['牠們', '它们'],
    ['妳好', '你好'],
    ['白族戰爭・戰略沙盤', '白族战争・战略沙盘'],
    ['《白族戰爭》設定集與圖鑑', '《白族战争》设定集与图鉴'],
    ['第一部：建國開戰與藍線', '第一部：建国开战与蓝线'],
    ['第二部：綠線與鐵壁', '第二部：绿线与铁壁'],
  ];

  for (const [src, expected] of cases) {
    assert.equal(toSimplified(src), expected, `Conversion mismatch for "${src}"`);
  }

  assert.equal(convertForVariant('閱讀原著', ZH_VARIANTS.TW), '閱讀原著');
  assert.equal(convertForVariant('閱讀原著', ZH_VARIANTS.CN), '阅读原著');
  assert.equal(toSimplified(''), '');
  assert.equal(toSimplified('2,278 / 600 km (Erna-Sarato)'), '2,278 / 600 km (Erna-Sarato)');
});

test('zhConvert converts all 16 nation names and key cities accurately', () => {
  const expectedNations = new Map([
    ['兩姑寺共和國', '两姑寺共和国'],
    ['染柒帝國', '染柒帝国'],
    ['維提方亞', '维提方亚'],
    ['希洛蒂納', '希洛蒂纳'],
    ['黎萊弗', '黎莱弗'],
    ['艾達旦聯邦', '艾达旦联邦'],
    ['農帕', '农帕'],
    ['南班時', '南班时'],
    ['安薩思', '安萨思'],
    ['烏利克地', '乌利克地'],
    ['尚旺脫', '尚旺脱'],
    ['花加', '花加'],
    ['胡澎', '胡澎'],
    ['俄尼西亞', '俄尼西亚'],
    ['格什', '格什'],
    ['然安', '然安'],
  ]);

  assert.equal(NATIONS_DATA.length, 16);
  for (const n of NATIONS_DATA) {
    assert.ok(expectedNations.has(n.name), `Missing expected mapping for nation "${n.name}"`);
    assert.equal(toSimplified(n.name), expectedNations.get(n.name));
  }

  const cityCases = [
    ['二納市', '二纳市'],
    ['殷東市', '殷东市'],
    ['索菲維亞', '索菲维亚'],
    ['沙吉達爾高原', '沙吉达尔高原'],
    ['奧斯維倫', '奥斯维伦'],
    ['塞菲爾', '塞菲尔'],
    ['卡迪斯', '卡迪斯'],
    ['塔林加', '塔林加'],
    ['科倫港', '科伦港'],
    ['馬爾維', '马尔维'],
  ];
  for (const [src, exp] of cityCases) {
    assert.equal(toSimplified(src), exp);
  }
});

test('matchesZhSearch supports bidirectional Traditional and Simplified matching', () => {
  assert.equal(matchesZhSearch('两姑寺', '兩姑寺共和國'), true);
  assert.equal(matchesZhSearch('兩姑寺', '两姑寺共和国'), true);
  assert.equal(matchesZhSearch('索菲维亚', '第一次索菲維亞圍城戰'), true);
  assert.equal(matchesZhSearch('索菲維亞', '第二次索菲维亚终局围城战'), true);
  assert.equal(matchesZhSearch('铁壁', '第二部：綠線與鐵壁'), true);
  assert.equal(matchesZhSearch('鐵壁', '第二部：绿线与铁壁'), true);
  assert.equal(matchesZhSearch('重炮', '固定式初代魔導重砲'), true);
  assert.equal(matchesZhSearch('', '任何文字'), true);
  assert.equal(matchesZhSearch('不存在關鍵詞', '兩姑寺共和國'), false);
});

test('zhConvert converts entire data/*.js canon corpus without errors or mangled ASCII/numbers', () => {
  const datasets = [
    NATIONS_DATA,
    BATTLES_DATA,
    MINOR_BATTLES,
    TIMELINE_DATA,
    ETHNIC_SUBTYPES,
    DEMON_TRIBES,
    RACE_RULES,
    MAGIC_TECH_DATA,
    DEMOGRAPHICS_DATA,
  ];

  let strCount = 0;
  function check(val) {
    if (typeof val === 'string') {
      strCount++;
      const out = toSimplified(val);
      assert.equal(typeof out, 'string');
      // 保留所有純 ASCII 數字片段順序一致
      const numsIn = val.match(/\d+/g) || [];
      const numsOut = out.match(/\d+/g) || [];
      assert.deepEqual(numsOut, numsIn, `Numbers altered in: ${val.slice(0, 60)}`);
      // 不可殘留「砲」或誤轉之「原着」
      assert.equal(out.includes('砲'), false, `Residual 砲 in: ${out.slice(0, 80)}`);
      assert.equal(out.includes('原着'), false, `Mistranslated 原着 in: ${out.slice(0, 80)}`);
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) check(item);
      return;
    }
    if (val && typeof val === 'object') {
      for (const v of Object.values(val)) check(v);
    }
  }

  for (const ds of datasets) check(ds);
  assert.ok(strCount > 500, `Expected >500 strings in data/*.js, checked ${strCount}`);
});
