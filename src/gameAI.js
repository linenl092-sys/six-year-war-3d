// 《總署長的六年》v5.3.4 純邏輯總署長 AI 模組（零 DOM / Three.js 依賴）
// 統一標準／鐵血參謀決策邏輯，難度差異 100% 由引擎 GAME_DIFFICULTIES 係數決定
import {
  HOME_ANCHORS,
  THEATER_BY_ID,
  UNIT_BY_ID,
  RULING_DOCTRINES,
  RULING_DOCTRINE_BY_ID,
  MILITARY_BRANCH_BY_ID,
  PROJECT_BY_ID,
  EMERGENCY_BY_ID
} from './gameEngine.js';

export const DIRECTOR_AI_STYLES = [
  {
    id: 'random',
    label: '隨機流派',
    shortLabel: '隨機',
    color: '#facc15',
    desc: '開局隨機擇一執政流派，觀看不同歷史分支走向。'
  },
  {
    id: 'doc_technocrat',
    label: '安西派',
    shortLabel: '安西派',
    color: '#22c55e',
    desc: '技術官僚統制：壓低炸膛與通膨，優先特一號固氮並積極推動藍線停戰。'
  },
  {
    id: 'doc_youth',
    label: '格雷派',
    shortLabel: '格雷派',
    color: '#ef4444',
    desc: '總體戰狂潮：強硬主戰擴張、陸權鋼鐵分支，全力打穿防線拒簽議和。'
  },
  {
    id: 'doc_military',
    label: '哈根派',
    shortLabel: '哈根派',
    color: '#f59e0b',
    desc: '陸軍鋼鐵統帥：高彈藥與多軍協同圍攻，鎖定陸權鋼鐵與重砲預備齊射。'
  },
  {
    id: 'doc_chamber',
    label: '貝克派',
    shortLabel: '貝克派',
    color: '#38bdf8',
    desc: '戰時商會黑市：穩定物價與閃擊截獲，依局勢彈性決定藍線止損或遠洋艦隊。'
  }
];

export const DIRECTOR_AI_STYLE_BY_ID = Object.fromEntries(DIRECTOR_AI_STYLES.map((s) => [s.id, s]));

const BASE_TARGET_PRIORITY = [
  'oslaiwen',
  'heiquan',
  'alvia',
  'dreva',
  'sefir',
  'sofiavia',
  'rilef_east',
  'alka',
  'kalmo',
  'klaiped',
  'sarato',
  'west_russ',
  'kals',
  'sewan_south',
  'valen_virot',
  'vyat',
  'malvi',
  'osviren'
];

const ANTI_MAGIC_PRIORITY = [
  'heiquan',
  'oslaiwen',
  'alvia',
  'rilef_east',
  'alka',
  'sefir',
  'sofiavia',
  'dreva',
  'kalmo',
  'klaiped',
  'sarato',
  'west_russ',
  'kals',
  'sewan_south',
  'valen_virot',
  'vyat',
  'malvi',
  'osviren'
];

const WEST_EXPEDITION_PRIORITY = [
  'dreva',
  'kalmo',
  'osviren',
  'heiquan',
  'oslaiwen',
  'alvia',
  'sefir',
  'rilef_east',
  'alka',
  'west_russ',
  'kals',
  'sewan_south',
  'klaiped',
  'valen_virot',
  'vyat',
  'malvi',
  'sarato'
];

const EAST_SARATO_PRIORITY = [
  'heiquan',
  'oslaiwen',
  'rilef_east',
  'alvia',
  'sefir',
  'alka',
  'sofiavia',
  'klaiped',
  'sarato',
  'sewan_south',
  'valen_virot',
  'malvi',
  'kals',
  'west_russ',
  'vyat',
  'dreva',
  'kalmo',
  'osviren'
];

const DUAL_BOTH_PRIORITY = [
  'dreva',
  'kalmo',
  'osviren',
  'alka',
  'klaiped',
  'sarato',
  'sewan_south',
  'valen_virot',
  'malvi',
  'heiquan',
  'oslaiwen',
  'rilef_east',
  'alvia',
  'sefir',
  'kals',
  'west_russ',
  'vyat'
];

const SOFIA_CORRIDOR_TARGETS = new Set(['heiquan', 'oslaiwen', 'alvia', 'rilef_east', 'alka', 'sefir', 'sofiavia']);
const WEST_PUSH_CORE_TARGETS = new Set(['dreva', 'kalmo', 'heiquan', 'oslaiwen']);
const HIGH_DEF_TARGETS = new Set(['sofiavia', 'dreva', 'sarato', 'kalmo', 'sefir', 'alka']);

function isDualCapitalMode(s) {
  return Boolean(
    s && (
      s.difficulty === 'inferno' ||
      s.flags?.continueAfterOsviren ||
      s.flags?.continueAfterSarato
    )
  );
}

function getEffectiveDoc(engine, style) {
  if (engine?.state?.doctrine && RULING_DOCTRINE_BY_ID[engine.state.doctrine]) {
    return engine.state.doctrine;
  }
  if (style && RULING_DOCTRINE_BY_ID[style]) {
    return style;
  }
  return pickDirectorAiDoctrine(engine, style);
}

function wantsImperialBayExpedition(s, doc) {
  if (!s || s.theaters?.osviren?.status === 'controlled') return false;
  if (isDualCapitalMode(s)) {
    if (s.theaters?.sarato?.status === 'controlled') return true;
    if (s.theaters?.sofiavia?.status === 'controlled') return true;
  }
  if (doc === 'doc_chamber') {
    return Boolean(s.flags?.truceRejected || s.turn > 12);
  }
  if (doc === 'doc_youth') {
    if (s.militaryBranch === 'branch_ocean_dreadnought') return true;
    if (s.theaters?.sofiavia?.status !== 'controlled') return false;
    if (s.theaters?.dreva?.status === 'controlled' || s.theaters?.kalmo?.status === 'controlled') {
      return true;
    }
    const saratoImminent =
      s.theaters?.klaiped?.status === 'controlled' &&
      (s.theaters?.valen_virot?.status === 'controlled' || s.theaters?.malvi?.status === 'controlled');
    return s.turn <= 19 && !saratoImminent;
  }
  return false;
}

function getFleetTargetLevel(s) {
  const oceanActive =
    s.militaryBranch === 'branch_ocean_dreadnought' ||
    s.policyOrders?.some((o) => o.kind === 'branch' && o.targetId === 'branch_ocean_dreadnought');
  if (oceanActive && s.units?.spec_victor?.unlocked) {
    return 1;
  }
  return 2;
}

function getProjectCostAtEquip40(engine, projectId) {
  const s = engine.state;
  const prevInd = { ...s.industry };
  const civilCap = engine.getCivilIndustryCap();
  const tmpCivil = Math.min(20, civilCap);
  engine.setIndustryPreset(100 - 40 - tmpCivil, 40, tmpCivil);
  const cost = engine.getProjectEffectiveCost(projectId);
  s.industry = prevInd;
  return cost;
}

/**
 * 依指定風格（或隨機）回傳執政流派 ID
 */
export function pickDirectorAiDoctrine(engine, style = 'random') {
  if (style && RULING_DOCTRINE_BY_ID[style]) {
    return style;
  }
  const rngFn = typeof engine?.rng === 'function' ? engine.rng : Math.random;
  const idx = Math.floor(rngFn() * RULING_DOCTRINES.length);
  const clampedIdx = Math.max(0, Math.min(RULING_DOCTRINES.length - 1, idx));
  return RULING_DOCTRINES[clampedIdx].id;
}

function chooseParliamentVoteOption(card, s, doc) {
  const fleetReady = (s.projects.dreadnought_fleet || 0) >= 2 || (
    s.militaryBranch === 'branch_ocean_dreadnought' &&
    (s.projects.dreadnought_fleet || 0) >= 1 &&
    Boolean(s.units.spec_victor?.unlocked)
  );

  switch (card.id) {
    case 'ev_y1q1_war_decree':
      if (s.difficulty === 'inferno') return 'total_mob';
      if (doc === 'doc_technocrat') return 'strict_ration';
      if (doc === 'doc_chamber') return s.grain < 40 ? 'strict_ration' : 'total_mob';
      return 'total_mob';

    case 'ev_y2q2_four_gen_dossier':
      if (doc === 'doc_technocrat' || doc === 'doc_chamber') return 'seal_dossier';
      return 'annihilation_charter';

    case 'ev_y2q4_blackstone_furnace':
      if (s.difficulty === 'inferno') return 'approve_blackstone';
      if (doc === 'doc_technocrat') {
        return (s.ammo >= 22 || (s.turn <= 11 && !s.flags.truceRejected && s.stability < 51))
          ? 'reject_blackstone'
          : 'approve_blackstone';
      }
      return 'approve_blackstone';

    case 'ev_y2q4_blueline_truce':
      if (doc === 'doc_technocrat') return 'sign_anxi_truce';
      if (doc === 'doc_chamber') {
        return (s.inflation >= 600 || s.oil < 25 || s.grain < 25 || s.stability < 50)
          ? 'sign_anxi_truce'
          : 'tear_telegram';
      }
      return 'tear_telegram';

    case 'ev_y4q4_youth_party_purge':
      if (doc === 'doc_youth') return 'back_grey';
      return 'shield_technocrats';

    case 'ev_y6q1_imperial_bay_vote':
      if (fleetReady && (doc === 'doc_chamber' || doc === 'doc_youth') && s.oil >= 14 && s.ammo >= 14) {
        return 'prepare_fleet_support';
      }
      if (fleetReady && s.oil >= 24 && s.ammo >= 24 && doc !== 'doc_technocrat') {
        return 'prepare_fleet_support';
      }
      return 'cancel_gamble';

    default:
      return card.choices[0]?.id;
  }
}

function chooseGeneralEventOption(card, s, doc) {
  const strikeThresh = doc === 'doc_chamber' ? 15 : 25;

  switch (card.id) {
    case 'ev_y1q2_greygull_talks':
      return 'cede_reef';

    case 'ev_y1q3_nongpa_aid':
      if (s.difficulty === 'inferno') {
        return (s.oil < 24 || s.grain < 26) ? 'stock_reserve' : (s.ammo >= 20 ? 'press_east' : 'stock_reserve');
      }
      if (doc !== 'doc_technocrat' && s.ammo >= 22) return 'press_east';
      return 'stock_reserve';

    case 'ev_y1q4_oil_tanks_67':
      return 'unseal_tanks';

    case 'ev_y2q1_barton_grain':
      if (s.grain >= 16) return 'prosecute_barton';
      return 'ignore_levy';

    case 'ev_y2q3_census_draft':
      if (doc === 'doc_technocrat') return 'moderate_draft';
      return s.troops < 65 && s.stability >= 44 ? 'full_draft' : 'moderate_draft';

    case 'ev_y3q1_nitrogen_split': {
      if (s.difficulty === 'inferno') {
        if (doc === 'doc_chamber') return s.grain >= 32 ? 'all_ammo' : 'split_fertilizer';
        if (doc === 'doc_military') return s.grain >= 22 ? 'all_ammo' : 'split_fertilizer';
        if (doc === 'doc_technocrat') return s.grain >= 35 ? 'all_ammo' : 'split_fertilizer';
        return 'split_fertilizer';
      }
      const pickAllAmmo = doc === 'doc_military' && s.grain >= 34 && s.stability >= 46;
      return pickAllAmmo ? 'all_ammo' : 'split_fertilizer';
    }

    case 'ev_y3q2_fold_one_debut':
      if (s.magicThreat >= 38 && s.ammo >= 16 && s.stability >= strikeThresh + 6) return 'rush_counter';
      if (doc !== 'doc_technocrat' && s.magicThreat >= 34 && s.ammo >= 22 && s.stability >= strikeThresh + 8) return 'rush_counter';
      return 'emergency_disperse';

    case 'ev_y3q3_machine_cannibalize':
      if (doc === 'doc_technocrat' || doc === 'doc_chamber') {
        return (s.ammo < 18 || s.oil < 15) ? 'cannibalize_now' : 'preserve_civil';
      }
      return s.ammo < 32 && s.stability >= 36 ? 'cannibalize_now' : 'preserve_civil';

    case 'ev_y4q1_stabilizer_misfire':
      return s.ammo >= 20 ? 'halt_rework' : 'force_quota';

    case 'ev_y4q3_cholera_siege':
      if (
        s.theaters.sofiavia?.status !== 'controlled' &&
        s.magicThreat >= 55 &&
        s.troops >= 45 &&
        s.stability >= strikeThresh + 12
      ) {
        return 'ignore_plague';
      }
      if (s.grain >= 16 && s.oil >= 14) return 'sanitary_truce';
      return 'ignore_plague';

    case 'ev_y5q2_air_raid_south':
      return 'raid_and_withdraw';

    case 'ev_y5q3_chimneys_dark':
      if (s.stability < 36 || s.inflation >= 1200) return 'liquidate_gold';
      return (s.oil < 16 || s.grain < 16) ? 'barter_scrip' : 'liquidate_gold';

    case 'ev_y6q3_verendan_mediation':
      if (doc === 'doc_technocrat' || doc === 'doc_chamber' || s.stability < 38) return 'accept_framework';
      return (s.ammo < 24 || s.oil < 18) && s.stability >= 36 ? 'last_surge' : 'accept_framework';

    // 動態危機卡
    case 'ev_crisis_oil_low':
      return s.stability >= strikeThresh + 10 ? 'strip_civil_oil' : 'halt_vehicles';

    case 'ev_crisis_grain_low':
      if (doc === 'doc_technocrat' || s.stability < strikeThresh + 12) return 'open_army_depots';
      return s.troops < 42 ? 'open_army_depots' : 'seize_occupied_grain';

    case 'ev_crisis_stability_low':
      if (s.grain >= 10 && s.oil >= 8) return 'emergency_concession';
      return 'martial_crackdown';

    case 'ev_crisis_nongpa_counter':
      return s.ammo >= (s.magicThreat >= 50 ? 14 : 20) ? 'shell_rail_junction' : 'absorb_raid';

    case 'ev_crisis_blackstone_unrest':
      return 'upgrade_shaft_safety';

    default:
      return scoreDynamicEventChoices(card, s, doc);
  }
}

/**
 * 通用沙盒選項評分器：對所有 48 張新增條件分支／人物事件卡安全試算 choice.apply，
 * 依當前危機指標與執政流派偏好選出最合理的決策選項，確保 0 例外與風格差異。
 */
function scoreDynamicEventChoices(card, s, doc) {
  const choices = Array.isArray(card?.choices) ? card.choices : [];
  if (choices.length === 0) return null;
  if (choices.length === 1) return choices[0].id;

  const docToFaction = {
    doc_technocrat: 'technocrat',
    doc_youth: 'youth',
    doc_military: 'military',
    doc_chamber: 'chamber'
  };
  const myFac = docToFaction[doc] || 'technocrat';
  const oilUrgent = s.oil < 28 ? 2.4 : s.oil < 45 ? 1.4 : 0.7;
  const grainUrgent = s.grain < 28 ? 2.5 : s.grain < 45 ? 1.4 : 0.7;
  const ammoUrgent = s.ammo < 28 ? 2.1 : s.ammo < 45 ? 1.3 : 0.8;
  const stabUrgent = s.stability < 36 ? 3.2 : s.stability < 52 ? 1.7 : 0.9;
  const magicUrgent = s.magicThreat >= 55 ? 2.8 : s.magicThreat >= 35 ? 1.6 : 0.9;

  let bestId = choices[0].id;
  let bestScore = -Infinity;

  for (const ch of choices) {
    const simTheaters = {};
    for (const [tid, th] of Object.entries(s.theaters || {})) {
      simTheaters[tid] = { ...th };
    }
    const sim = {
      oil: s.oil,
      grain: s.grain,
      ammo: s.ammo,
      stability: s.stability,
      magicThreat: s.magicThreat,
      magicThreatRevealed: s.magicThreatRevealed,
      troops: s.troops,
      inflation: s.inflation,
      totalDead: s.totalDead,
      republicDead: s.republicDead,
      flags: { ...(s.flags || {}) },
      theaters: simTheaters
    };
    try {
      if (typeof ch.apply === 'function') ch.apply(sim);
    } catch {
      // 試算例外時維持原數值
    }

    let score = 0;
    score += (sim.oil - s.oil) * oilUrgent;
    score += (sim.grain - s.grain) * grainUrgent;
    score += (sim.ammo - s.ammo) * ammoUrgent;
    score += (sim.stability - s.stability) * stabUrgent;
    score += (s.magicThreat - sim.magicThreat) * magicUrgent;
    score += (sim.troops - s.troops) * 0.6;
    if (s.inflation > 0) {
      score += ((s.inflation - sim.inflation) / s.inflation) * 35;
    }
    score -= (sim.totalDead - s.totalDead) * 0.05;

    // 戰區削防獎勵
    for (const [tid, th] of Object.entries(sim.theaters)) {
      const prev = s.theaters?.[tid]?.softened || 0;
      if ((th.softened || 0) > prev) {
        score += (th.softened - prev) * 0.7;
      }
    }

    // 執政流派信任加成
    if (ch.factionTrust && Number.isFinite(ch.factionTrust[myFac])) {
      score += ch.factionTrust[myFac] * 1.4;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = ch.id;
    }
  }
  return bestId;
}

function isDealSafeToSpend(deal, s, strikeThresh, isTrucePush) {
  if (isTrucePush) return Boolean(deal.canAfford);
  const c = deal.cost || {};
  if (s.oil - (c.oil || 0) < 10) return false;
  if (s.grain - (c.grain || 0) < 12) return false;
  if (s.ammo - (c.ammo || 0) < 12) return false;
  if (s.stability - (c.stability || 0) < strikeThresh + 6) return false;
  return Boolean(deal.canAfford);
}

/**
 * 自動裁示當前事件卡／160 席議會表決卡（含自動密室遊說）
 */
export function resolveDirectorAiEvent(engine, style = 'random') {
  const card = engine?.getCurrentEvent?.();
  if (!card || engine.state.ending) {
    return { ok: false, reason: '無待處理公文' };
  }
  const s = engine.state;
  const doc = getEffectiveDoc(engine, style);

  if (card.isParliamentVote) {
    const targetChoiceId = chooseParliamentVoteOption(card, s, doc);
    engine.selectVoteChoice(targetChoiceId);
    const isTrucePush = card.id === 'ev_y2q4_blueline_truce' && targetChoiceId === 'sign_anxi_truce';
    const strikeThresh = engine.getStrikeThreshold();
    const lobbied = [];

    for (let i = 0; i < 2; i++) {
      const fc = engine.computeParliamentForecast(card, targetChoiceId);
      if (!fc || fc.willPass || fc.dealsRemaining <= 0) break;
      const safeDeals = (fc.deals || [])
        .filter((d) => !d.alreadyUsed && !d.disabled && d.estGain > 0 && isDealSafeToSpend(d, s, strikeThresh, isTrucePush))
        .sort((a, b) => b.estGain - a.estGain);
      if (safeDeals.length === 0) break;
      const dealRes = engine.applyVoteLobbyDeal(safeDeals[0].id);
      if (!dealRes.ok) break;
      lobbied.push(safeDeals[0].shortLabel);
    }

    const castRes = engine.castParliamentVote();
    if (!castRes.ok) return castRes;
    const vr = castRes.result;
    const dealTxt = lobbied.length > 0 ? `（拉票：${lobbied.join('、')}）` : '';
    const summary = `議會表決《${card.title.replace(/[《》]/g, '')}》${vr.forSeats}:${vr.againstSeats}${vr.passed ? '通過' : '否決'}${dealTxt}`;
    return {
      ok: true,
      isParliamentVote: true,
      cardId: card.id,
      cardTitle: card.title,
      choiceId: targetChoiceId,
      passed: vr.passed,
      forSeats: vr.forSeats,
      againstSeats: vr.againstSeats,
      enactedLabel: vr.enactedChoiceLabel,
      dealsUsed: lobbied.length,
      summary,
      ending: castRes.ending
    };
  }

  const choiceId = chooseGeneralEventOption(card, s, doc);
  const chosenObj = card.choices.find((c) => c.id === choiceId) || card.choices[0];
  const res = engine.resolveEvent(chosenObj.id);
  if (!res.ok) return res;
  return {
    ok: true,
    isParliamentVote: false,
    cardId: card.id,
    cardTitle: card.title,
    choiceId: chosenObj.id,
    choiceLabel: chosenObj.label,
    summary: `公文裁示：${card.title.replace(/[《》]/g, '')} → ${chosenObj.tag || chosenObj.label}`,
    ending: res.ending
  };
}

function configureIndustryAndRation(engine, doc, summaries, { allowBuildEquip = true } = {}) {
  const s = engine.state;
  const income = engine.computeQuarterlyIncome();
  const civilCap = engine.getCivilIndustryCap();
  const misfire = income.misfireRate || 0;
  const sofiaAlive = s.theaters.sofiavia?.status !== 'controlled';
  const strikeThresh = engine.getStrikeThreshold();
  const wantsOsviren = wantsImperialBayExpedition(s, doc);
  const fleetTargetLv = getFleetTargetLevel(s);
  const westBaseReady = s.theaters.dreva?.status === 'controlled' || s.theaters.kalmo?.status === 'controlled';
  const kalmoHeld = s.theaters.kalmo?.status === 'controlled';
  const fleetLv = s.projects.dreadnought_fleet || 0;
  const fleetCostAt40 = getProjectCostAtEquip40(engine, 'dreadnought_fleet');
  const canBuildFleetBase =
    kalmoHeld ||
    (s.theaters.dreva?.status === 'controlled' && s.oil - fleetCostAt40.oil >= 14 && s.ammo - fleetCostAt40.ammo >= 15);
  const needExpeditionFleet = wantsOsviren && !sofiaAlive && canBuildFleetBase && fleetLv < fleetTargetLv;
  const canAffordExpeditionFleet =
    s.oil >= fleetCostAt40.oil &&
    s.ammo >= fleetCostAt40.ammo &&
    s.stability >= (fleetCostAt40.stability || 0);
  const dualMode = isDualCapitalMode(s);
  const wantChamberLv2Fleet =
    wantsOsviren &&
    !sofiaAlive &&
    (doc === 'doc_chamber' || (dualMode && doc === 'doc_technocrat')) &&
    s.militaryBranch === 'branch_ocean_dreadnought' &&
    fleetLv === 1 &&
    (doc === 'doc_technocrat' && dualMode ? s.turn < 21 : s.turn < 24) &&
    canAffordExpeditionFleet &&
    (
      (kalmoHeld && (
        s.ammo < 24 ||
        s.oil < 23 ||
        (s.units.spec_victor?.strength || 0) < 42 ||
        (s.oil - fleetCostAt40.oil >= 23 && s.ammo - fleetCostAt40.ammo >= 24)
      )) ||
      (!kalmoHeld && canBuildFleetBase)
    );
  const wantExpeditionFleetEquip =
    allowBuildEquip &&
    ((needExpeditionFleet && canAffordExpeditionFleet) || wantChamberLv2Fleet) &&
    s.stability >= strikeThresh + 8;

  const needNitrogen = (s.projects.nitrogen_proj || 0) < 2;
  const wantBigBuild = allowBuildEquip && (
    (needNitrogen && s.oil >= 5 && s.ammo >= 5) ||
    (sofiaAlive && (s.projects.drill_machine || 0) < 1 && s.oil >= 7 && s.ammo >= 8) ||
    ((s.projects.air_brigade || 0) < 1 && s.oil >= 7 && s.ammo >= 7) ||
    (needExpeditionFleet && canAffordExpeditionFleet) ||
    wantChamberLv2Fleet ||
    (kalmoHeld && fleetLv < 2 && s.oil >= fleetCostAt40.oil && s.ammo >= fleetCostAt40.ammo)
  );
  const needAntiInfOrMisfire = misfire >= 0.22 || s.inflation >= 700 || s.stability < 48;
  const targetAntiCivil = doc === 'doc_military' ? Math.min(30, civilCap) : Math.min(35, civilCap);

  let ammo = 50;
  let equip = 15;
  let civil = targetAntiCivil;

  if (wantExpeditionFleetEquip || (wantBigBuild && (needNitrogen || !needAntiInfOrMisfire || (s.stability >= 38 && s.inflation < 1200)))) {
    // 建大工程時把裝具拉到 40%，吃滿 -25% 工程油彈折減與 +4% 攻堅加成
    equip = 40;
    if (s.ammo < 26 || (s.ammo < 34 && income.ammo < 4)) {
      civil = Math.min(15, civilCap);
      ammo = 100 - equip - civil;
    } else if (misfire >= 0.22 || s.stability < 48 || s.inflation >= 1000) {
      civil = Math.min(25, civilCap);
      ammo = 100 - equip - civil;
    } else {
      civil = Math.min(20, civilCap);
      ammo = 100 - equip - civil;
    }
  } else if (needAntiInfOrMisfire || s.ammo < 36 || income.ammo < 4) {
    // 壓通膨／防炸膛／補彈：非哈根派切滿 35%（-8%/季抗通膨門檻），哈根派切滿上限 30%
    civil = targetAntiCivil;
    ammo = s.ammo < 42 ? Math.min(60, 100 - civil - 5) : Math.min(50, 100 - civil - 15);
    equip = Math.max(0, 100 - ammo - civil);
  } else {
    civil = targetAntiCivil;
    ammo = doc === 'doc_military' ? 55 : 50;
    equip = Math.max(0, 100 - ammo - civil);
  }

  engine.setIndustryPreset(ammo, equip, civil);
  const ind = engine.normalizeIndustry();
  const indText = `產能 ${ind.ammo}/${ind.equipment}/${ind.civil}`;
  const prevIdx = summaries.findIndex((msg) => msg.startsWith('產能 '));
  if (prevIdx >= 0) summaries[prevIdx] = indText;
  else summaries.push(indText);

  const nextIncome = engine.computeQuarterlyIncome();
  let ration = 'standard';
  if ((s.grain < 20 || (s.grain < 30 && nextIncome.grain < -5)) && s.stability >= 40) {
    ration = 'extreme';
  } else if ((s.stability < 50 && s.grain >= 44) || (s.stability < 36 && s.grain >= 22)) {
    ration = 'generous';
  }
  engine.setBreadRation(ration);
}

function schedulePolicyOrders(engine, doc, summaries) {
  const s = engine.state;
  const strikeThresh = engine.getStrikeThreshold();
  const sofiaAlive = s.theaters.sofiavia?.status !== 'controlled';
  const sofiaUrgentThresh = 34;
  const maxLoops = Math.max(1, engine.getLpMax() + 1);

  for (let loop = 0; loop < maxLoops; loop++) {
    if (engine.getRemainingLP() <= 0) break;
    let picked = false;

    const tryEmergency = (id) => {
      if (s.policyOrders.some((o) => o.kind === 'emergency' && o.targetId === id)) return false;
      const res = engine.toggleEmergencyOrder(id);
      if (res.ok) {
        summaries.push(`政令：${EMERGENCY_BY_ID[id]?.name || id}`);
        return true;
      }
      return false;
    };

    const tryProject = (id) => {
      if (s.policyOrders.some((o) => o.kind === 'project' && o.targetId === id)) return false;
      if ((s.projects[id] || 0) >= (PROJECT_BY_ID[id]?.maxLevel || 1)) return false;
      const res = engine.toggleProjectOrder(id);
      if (res.ok) {
        summaries.push(`工程：${PROJECT_BY_ID[id]?.shortName || id}`);
        return true;
      }
      return false;
    };

    const tryBranch = (id) => {
      if (s.militaryBranch || s.turn < 6) return false;
      if (s.policyOrders.some((o) => o.kind === 'branch')) return false;
      const res = engine.toggleBranchOrder(id);
      if (res.ok) {
        summaries.push(`分支：${MILITARY_BRANCH_BY_ID[id]?.shortName || id}`);
        return true;
      }
      return false;
    };

    const coreProjectsReady =
      (s.projects.nitrogen_proj || 0) >= 2 &&
      ((s.projects.drill_machine || 0) >= 1 || !sofiaAlive) &&
      (s.projects.air_brigade || 0) >= 1;

    const wantsOsviren = wantsImperialBayExpedition(s, doc);
    const fleetTargetLv = getFleetTargetLevel(s);
    const fleetLv = s.projects.dreadnought_fleet || 0;
    const westBaseReady = s.theaters.dreva?.status === 'controlled' || s.theaters.kalmo?.status === 'controlled';
    const kalmoHeld = s.theaters.kalmo?.status === 'controlled';
    const osvirenReady =
      kalmoHeld &&
      s.theaters.osviren?.status !== 'controlled' &&
      (fleetLv >= 2 || (
        s.militaryBranch === 'branch_ocean_dreadnought' &&
        fleetLv >= 1 &&
        Boolean(s.units.spec_victor?.unlocked) &&
        s.units.spec_victor.strength > 0
      ));

    // 1. 瀕臨罷工急穩：優先放糧安民止血
    if (s.stability < strikeThresh + 8 && s.grain >= 15) {
      if (tryEmergency('bread_ration_relief')) { picked = true; continue; }
    }

    // 2. 最高優先推進特一號固氮至 2 階（排在強徵前，避免缺彈誤刷強徵漏建）
    if ((s.projects.nitrogen_proj || 0) < 2) {
      if (tryProject('nitrogen_proj')) { picked = true; continue; }
    }

    const dualMode = isDualCapitalMode(s);
    // 3. 非安西派早建零耗彈「深井煤礦」（+6 彈/+2 穩／季，消除中盤彈藥貧血；煉獄模式安西派亦開放）
    if ((doc !== 'doc_technocrat' || dualMode) && (s.projects.blackstone_mine || 0) < 1 && s.stability >= strikeThresh + (dualMode ? 10 : 14)) {
      if (tryProject('blackstone_mine')) { picked = true; continue; }
    }

    // 3.5 西海遠征軍工分支與無畏艦高優先通道（高於一般放糧安民與次要搶修）
    if (wantsOsviren && !sofiaAlive) {
      const plannedNow35 = engine.getPlannedCostSummary();
      const availOil35 = s.oil - plannedNow35.oil;
      const availAmmo35 = s.ammo - plannedNow35.ammo;
      const effF35 = engine.getProjectEffectiveCost('dreadnought_fleet');
      const canBuildFleetNow =
        kalmoHeld ||
        (s.theaters.dreva?.status === 'controlled' && availOil35 - effF35.oil >= 14 && availAmmo35 - effF35.ammo >= 15);

      if (
        (doc === 'doc_chamber' || (dualMode && doc === 'doc_technocrat')) &&
        s.turn >= 6 &&
        !s.militaryBranch &&
        !s.policyOrders.some((o) => o.kind === 'branch')
      ) {
        if (tryBranch('branch_ocean_dreadnought')) { picked = true; continue; }
        if (doc === 'doc_chamber' && s.stability >= strikeThresh + 10 && s.inflation < 1600) {
          if (tryEmergency('doc_black_market')) { picked = true; continue; }
        }
      }

      if (canBuildFleetNow && fleetLv < fleetTargetLv) {
        if (tryProject('dreadnought_fleet')) { picked = true; continue; }
        if (
          doc === 'doc_chamber' &&
          (kalmoHeld || s.theaters.dreva?.status === 'controlled') &&
          s.stability >= strikeThresh + 10 &&
          s.inflation < 1600
        ) {
          const lackOil = Math.max(0, effF35.oil - availOil35);
          const lackAmmo = Math.max(0, effF35.ammo - availAmmo35);
          if ((lackOil > 0 || lackAmmo > 0) && lackOil <= 12 && lackAmmo <= 14) {
            if (tryEmergency('doc_black_market')) { picked = true; continue; }
          }
        }
      }

      // 貝克派（及煉獄安西派）1 階升 2 階高優先通道（使維克多勝率飆升並徹底解除北洋封鎖）
      if (
        (doc === 'doc_chamber' || (dualMode && doc === 'doc_technocrat')) &&
        s.militaryBranch === 'branch_ocean_dreadnought' &&
        fleetLv === 1 &&
        (doc === 'doc_technocrat' && dualMode ? s.turn < 21 : s.turn < 24) &&
        (
          (kalmoHeld && (
            availAmmo35 < 24 ||
            availOil35 < 23 ||
            (s.units.spec_victor?.strength || 0) < 42 ||
            (availOil35 - effF35.oil >= 23 && availAmmo35 - effF35.ammo >= 24)
          )) ||
          (!kalmoHeld && canBuildFleetNow)
        )
      ) {
        if (tryProject('dreadnought_fleet')) { picked = true; continue; }
      }

      if (
        kalmoHeld &&
        fleetLv >= fleetTargetLv &&
        doc === 'doc_chamber' &&
        (s.oil < 25 || s.ammo < 30) &&
        s.stability >= strikeThresh + 14 &&
        s.inflation < 1600
      ) {
        if (tryEmergency('doc_black_market')) { picked = true; continue; }
      }

      // 雙都模式：遠征派／陸權派於後盤缺油彈造 2 階無畏艦或攻堅時果斷急徵，避免卡在彈 0 空轉
      if (
        dualMode &&
        (kalmoHeld || s.theaters.dreva?.status === 'controlled') &&
        doc !== 'doc_technocrat' &&
        doc !== 'doc_chamber' &&
        s.turn >= 12 &&
        s.turn <= 23 &&
        (fleetLv < 2
          ? (availAmmo35 < effF35.ammo || availOil35 < effF35.oil)
          : (availAmmo35 < 24 || availOil35 < 23)) &&
        s.stability >= strikeThresh + 16 &&
        s.inflation < 2400
      ) {
        if (tryEmergency('emergency_requisition')) { picked = true; continue; }
      }

      // 雙都模式：尚待鎖定軍工分支時（doc_youth/doc_military 在 2 階無畏艦優先或已完工後）選陸權鋼鐵
      if (
        dualMode &&
        doc !== 'doc_technocrat' &&
        doc !== 'doc_chamber' &&
        s.turn >= 6 &&
        !s.militaryBranch &&
        !s.policyOrders.some((o) => o.kind === 'branch') &&
        (fleetLv >= 2 || (!canBuildFleetNow && !kalmoHeld))
      ) {
        if (tryBranch('branch_land_steel')) { picked = true; continue; }
      }

      // 格雷派等後盤第 20~23 季：已控卡爾莫且艦隊已達標，缺油彈時果斷急徵
      if (
        kalmoHeld &&
        fleetLv >= fleetTargetLv &&
        doc !== 'doc_technocrat' &&
        doc !== 'doc_chamber' &&
        s.turn >= 20 &&
        s.turn <= 23 &&
        (availAmmo35 < 24 || availOil35 < 23) &&
        s.stability >= strikeThresh + 18
      ) {
        if (tryEmergency('emergency_requisition')) { picked = true; continue; }
      }
    }

    // 4. 哈根派於通膨 >= 850 且存糧充裕時果斷用「放糧安民」壓通膨（雙都模式需先確保穩定偏低或無急建工程）
    if (
      doc === 'doc_military' &&
      s.inflation >= 850 &&
      s.grain >= 25 &&
      (!dualMode || s.stability < 62 || (!wantsOsviren && s.inflation >= 1600)) &&
      (coreProjectsReady || s.inflation >= 1000 || s.stability < 48)
    ) {
      if (tryEmergency('bread_ration_relief')) { picked = true; continue; }
    }

    // 5. 安西派藍線窗口穩度保護（煉獄模式無藍線停戰，跳過）
    if (!dualMode && doc === 'doc_technocrat' && s.turn >= 6 && s.turn <= 12 && !s.flags.truceRejected && s.stability < 50 && s.grain >= 15) {
      if (tryEmergency('bread_ration_relief')) { picked = true; continue; }
    }

    // 6. 一般穩定與高通膨放糧安民（雙都模式穩定 >= 60 時不為通膨浪費 LP 擠壓遠征工程）
    if (
      s.grain >= 15 && (
        s.stability < 38 ||
        (s.inflation >= 1600 && (!dualMode || s.stability < 65)) ||
        (coreProjectsReady && s.inflation >= 1000 && s.grain >= 28 && (!dualMode || s.stability < 58))
      )
    ) {
      if (tryEmergency('bread_ration_relief')) { picked = true; continue; }
    }

    // 7. 多線反撲止血（fortify_front）
    const hasShakenTheater = Object.values(s.theaters).some((th) => th.status === 'controlled' && (th.raidHits || 0) >= 1);
    const plannedBeforeFort = engine.getPlannedCostSummary();
    const allowFortifyForOsviren =
      !osvirenReady ||
      s.stability < strikeThresh + 12 ||
      (s.oil - plannedBeforeFort.oil - 3 >= 25 && s.ammo - plannedBeforeFort.ammo - 3 >= 30);
    if (
      allowFortifyForOsviren &&
      s.enemyIntents.length >= 2 &&
      (s.stability < strikeThresh + 14 || hasShakenTheater) &&
      (coreProjectsReady || s.stability < strikeThresh + 12) &&
      s.oil >= 8 &&
      s.ammo >= 10
    ) {
      if (tryEmergency('fortify_front')) { picked = true; continue; }
    }

    // 8. 油 / 糧 / 彈 / 穩極危時優先流派專屬政令或緊急調撥
    const crisisResource = s.oil < 12 || s.grain < 12 || s.ammo < 10 || s.stability < 30 || (dualMode && doc === 'doc_youth' && (s.oil < 20 || s.grain < 20));
    if (crisisResource) {
      if (doc === 'doc_technocrat' && s.oil < 14 && s.ammo >= 14) {
        if (tryEmergency('doc_synthetic_oil')) { picked = true; continue; }
      }
      if (doc === 'doc_chamber' && (s.oil < 14 || s.ammo < 14) && s.stability >= 26) {
        if (tryEmergency('doc_black_market')) { picked = true; continue; }
      }
      if (doc === 'doc_youth' && (s.oil < (dualMode ? 20 : 14) || s.grain < (dualMode ? 20 : 14)) && s.stability >= 34) {
        if (tryEmergency('doc_total_levy')) { picked = true; continue; }
      }
      if (s.stability < 32 && tryEmergency('fortify_front')) {
        picked = true;
        continue;
      }
      if (
        doc !== 'doc_technocrat' &&
        s.stability >= 38 &&
        s.inflation < 800 &&
        (s.oil < 10 || s.grain < 10 || s.ammo < 10)
      ) {
        if (tryEmergency('emergency_requisition')) { picked = true; continue; }
      }
    }

    // 9. 安西派前 3 季保留油彈協防黑泉／奧斯萊文（煉獄模式積極推進工程）
    const plannedNow = engine.getPlannedCostSummary();
    const remAmmoNow = s.ammo - plannedNow.ammo;
    const remOilNow = s.oil - plannedNow.oil;
    if (!dualMode && doc === 'doc_technocrat' && s.turn <= 3 && s.policyOrders.length >= 1 && (remAmmoNow < 22 || remOilNow < 14)) {
      break;
    }

    const allowDrillNow = dualMode || doc !== 'doc_technocrat' || (s.theaters.heiquan?.status === 'controlled' && s.turn >= 4) || s.magicThreat >= sofiaUrgentThresh;
    if (allowDrillNow && sofiaAlive && (s.projects.drill_machine || 0) < 1) {
      if (tryProject('drill_machine')) { picked = true; continue; }
    }
    if ((s.projects.air_brigade || 0) < 1 && (remAmmoNow >= 14 || !sofiaAlive || s.magicThreat < sofiaUrgentThresh)) {
      if (tryProject('air_brigade')) { picked = true; continue; }
    }

    // 10. 西線水泥塹壕網與互斥軍工分支（四代急迫時不搶攻堅彈藥）
    const reserveForSofia = sofiaAlive && s.magicThreat >= sofiaUrgentThresh;
    if (
      s.theaters.kalmo?.status !== 'controlled' &&
      (s.projects.trench_fort || 0) < 1 &&
      s.stability >= strikeThresh + 12 &&
      (!reserveForSofia || remAmmoNow >= 22)
    ) {
      if (tryProject('trench_fort')) { picked = true; continue; }
    }

    if (
      s.turn >= 6 &&
      !s.militaryBranch &&
      !s.policyOrders.some((o) => o.kind === 'branch') &&
      (!reserveForSofia || (remAmmoNow >= 28 && remOilNow >= 22))
    ) {
      let targetBranch = 'branch_land_steel';
      if (doc === 'doc_chamber' || (dualMode && doc === 'doc_technocrat')) {
        targetBranch = 'branch_ocean_dreadnought';
      } else if (doc === 'doc_technocrat') {
        targetBranch = (kalmoHeld || (s.theaters.dreva?.status === 'controlled' && s.oil >= 26 && s.ammo >= 26))
          ? 'branch_ocean_dreadnought'
          : 'branch_land_steel';
      }
      const skipLateLandBranch =
        (doc === 'doc_youth' || (dualMode && doc === 'doc_military')) && wantsOsviren && !sofiaAlive && s.turn >= 18 && westBaseReady && fleetLv < 2;
      if (!skipLateLandBranch && tryBranch(targetBranch)) { picked = true; continue; }
    }

    // 貝克派在四代急迫且缺彈時以黑市補油彈
    if (doc === 'doc_chamber' && reserveForSofia && s.ammo < 20 && s.stability >= 36 && s.inflation < 900) {
      if (tryEmergency('doc_black_market')) { picked = true; continue; }
    }

    // 11. 推進遠洋無畏艦隊（遠征派 1 階達標後僅在資源充裕時順手升 2 階；未控卡爾莫時保留攻城油彈）
    if (wantsOsviren && !sofiaAlive && westBaseReady && fleetLv < 2) {
      const effF = engine.getProjectEffectiveCost('dreadnought_fleet');
      const allowAtDreva = kalmoHeld || (remOilNow - effF.oil >= 14 && remAmmoNow - effF.ammo >= 15);
      const allowUpgradeTo2 =
        fleetLv < fleetTargetLv ||
        (!kalmoHeld && remOilNow - effF.oil >= 14 && remAmmoNow - effF.ammo >= 18) ||
        (kalmoHeld && ((remOilNow - effF.oil >= 24 && remAmmoNow - effF.ammo >= 26) || (s.units.spec_victor?.strength || 0) < 42));
      if (allowAtDreva && allowUpgradeTo2 && tryProject('dreadnought_fleet')) { picked = true; continue; }
    } else if (kalmoHeld && s.oil >= 24 && s.ammo >= 24 && (!reserveForSofia || remAmmoNow >= 34)) {
      if (tryProject('dreadnought_fleet')) { picked = true; continue; }
    }

    // 雙都模式：低彈藥備用強徵／焦土徵發（防止卡爾莫已控卻彈 0 空轉）
    if (dualMode && !sofiaAlive && doc !== 'doc_technocrat' && s.ammo < 14 && s.stability >= strikeThresh + 18 && s.inflation < 2200) {
      if (tryEmergency('emergency_requisition')) { picked = true; continue; }
    }

    // 12. 哈根派可於即將強攻索菲維亞或彈藥寬裕時施放重砲預備齊射
    const willHitSofia = sofiaAlive && s.magicThreat >= sofiaUrgentThresh && s.ammo >= 28;
    const allowBarrage = dualMode && !sofiaAlive && s.theaters.osviren?.status !== 'controlled' && fleetLv < 2
      ? s.ammo >= 42
      : (willHitSofia || s.ammo >= 36);
    if (doc === 'doc_military' && allowBarrage && tryEmergency('doc_heavy_barrage')) {
      picked = true;
      continue;
    }

    // 13. 次要固守搶修（不搶走即將攻打帝都灣或建最後一階艦隊之油彈）
    const saveAmmoForOsviren = osvirenReady || (wantsOsviren && !sofiaAlive && (kalmoHeld || (dualMode && s.theaters.dreva?.status === 'controlled')) && fleetLv < fleetTargetLv);
    if (
      s.enemyIntents.length >= 2 &&
      s.oil >= 18 &&
      s.ammo >= (dualMode && !sofiaAlive ? 30 : 22) &&
      (!saveAmmoForOsviren || remAmmoNow - 3 >= 32) &&
      tryEmergency('fortify_front')
    ) {
      picked = true;
      continue;
    }

    if (!picked) break;
  }
}

function getStrategicPriorityList(s, doc) {
  const sofiaAlive = s.theaters.sofiavia?.status !== 'controlled';
  const dualMode = isDualCapitalMode(s);
  if (dualMode) {
    const osvDone = s.theaters.osviren?.status === 'controlled';
    const sarDone = s.theaters.sarato?.status === 'controlled';
    if (!sofiaAlive) {
      if (osvDone && !sarDone) return [...EAST_SARATO_PRIORITY];
      if (sarDone && !osvDone) return [...WEST_EXPEDITION_PRIORITY];
      if (!osvDone && !sarDone) return [...DUAL_BOTH_PRIORITY];
    }
  }
  if (!sofiaAlive && wantsImperialBayExpedition(s, doc)) {
    return [...WEST_EXPEDITION_PRIORITY];
  }
  const list = sofiaAlive ? [...ANTI_MAGIC_PRIORITY] : [...BASE_TARGET_PRIORITY];
  const bump = (id) => {
    const idx = list.indexOf(id);
    if (idx > 0) {
      list.splice(idx, 1);
      list.unshift(id);
    }
  };
  const sofiaPrioThresh = 34;
  if (sofiaAlive && s.magicThreat >= sofiaPrioThresh) {
    const pushSofiaFirst =
      s.magicThreat >= 50 ||
      (s.theaters.sofiavia?.siegeLayer || 0) >= 1 ||
      (s.theaters.alka?.status === 'controlled' && s.theaters.sefir?.status === 'controlled');
    if (pushSofiaFirst) {
      bump('alvia');
      bump('rilef_east');
      bump('sefir');
      bump('alka');
      bump('sofiavia');
    } else {
      bump('alvia');
      bump('rilef_east');
      bump('sofiavia');
      bump('sefir');
      bump('alka');
    }
  }
  if (!dualMode && doc === 'doc_technocrat' && s.turn <= 8) {
    bump('heiquan');
    bump('oslaiwen');
  }
  return list;
}

function canAffordReserve(engine, preview, keepOil = 4, keepAmmo = 6) {
  const s = engine.state;
  const planned = engine.getPlannedCostSummary();
  const remOil = s.oil - planned.oil - (preview.oilCost || 0);
  const remAmmo = s.ammo - planned.ammo - (preview.ammoCost || 0);
  const remGrain = s.grain - planned.grain - (preview.grainCost || 0);
  return remOil >= keepOil && remAmmo >= keepAmmo && remGrain >= 0;
}

function pickBestAttackOption(engine, unitId, targetId, doc, misfireRate, reqOil, reqAmmo) {
  const avail = engine.getAvailableActionsForTarget(unitId, targetId);
  const assOpt = avail.find((x) => x.action === 'assault');
  const blzOpt = avail.find((x) => x.action === 'blitz');
  const assOk = assOpt && canAffordReserve(engine, assOpt, reqOil, reqAmmo);
  const blzOk = blzOpt && canAffordReserve(engine, blzOpt, reqOil, reqAmmo);
  if (!assOk && !blzOk) return null;
  if (blzOk && !assOk) return blzOpt;
  if (assOk && !blzOk) return assOpt;

  const s = engine.state;
  const preferBlitz =
    unitId === 'spec_lucas' ||
    doc === 'doc_chamber' ||
    misfireRate >= 0.16 ||
    s.ammo < 34 ||
    blzOpt.winPct >= 78;
  if (preferBlitz && (blzOpt.winPct >= 72 || blzOpt.winPct >= assOpt.winPct - 8)) {
    return blzOpt;
  }
  return assOpt;
}

function scheduleUnitOrders(engine, doc, summaries) {
  const s = engine.state;
  const activeUnits = engine.getActiveUnits();
  const assigned = new Set();
  const grainSt = engine.getGrainStatus();
  const misfireRate = engine.getStabilizerMisfireRate();
  const prioList = getStrategicPriorityList(s, doc);
  const sofiaAlive = s.theaters.sofiavia?.status !== 'controlled';
  const sofiaUrgentThresh = 34;
  const sofiaUrgent = sofiaAlive && s.magicThreat >= sofiaUrgentThresh;
  const heiquanHeld = s.theaters.heiquan?.status === 'controlled';
  const oslaiwenHeld = s.theaters.oslaiwen?.status === 'controlled';
  const strikeThresh = engine.getStrikeThreshold();
  const dualMode = isDualCapitalMode(s);
  const wantsOsviren = wantsImperialBayExpedition(s, doc);
  const westPushActive = wantsOsviren && !sofiaAlive && s.theaters.kalmo?.status !== 'controlled';
  const kalmoHeld = s.theaters.kalmo?.status === 'controlled';
  const osvirenEnemy = s.theaters.osviren?.status !== 'controlled';
  const saratoEnemy = s.theaters.sarato?.status !== 'controlled';
  const fleetLv = s.projects.dreadnought_fleet || 0;
  const fleetTargetLv = getFleetTargetLevel(s);
  const fleetPlanned = s.policyOrders.some((o) => o.kind === 'project' && o.targetId === 'dreadnought_fleet');
  const victorOceanReady =
    s.militaryBranch === 'branch_ocean_dreadnought' &&
    fleetLv >= 1 &&
    Boolean(s.units.spec_victor?.unlocked) &&
    s.units.spec_victor.strength > 0;
  const osvirenFleetReady = kalmoHeld && osvirenEnemy && (fleetLv >= 2 || victorOceanReady);
  const osvirenExpeditionActive = wantsOsviren && !sofiaAlive && kalmoHeld && osvirenEnemy;
  const osvirenNeedSaveForFleet =
    osvirenExpeditionActive &&
    (fleetLv < fleetTargetLv || (fleetPlanned && fleetLv + 1 >= fleetTargetLv));

  const assign = (unitId, action, targetId, note) => {
    const res = engine.setUnitOrder(unitId, action, targetId);
    if (res.ok) {
      assigned.add(unitId);
      const uShort = UNIT_BY_ID[unitId]?.shortName || unitId;
      const tShort = engine.getLocationName(targetId);
      summaries.push(`${uShort} ${note || action}→${tShort}`);
      return true;
    }
    return false;
  };

  // 1. 低戰力單位（< 42）優先回本土或安全前線整補（四代極危或終局前強攻帝都例外）
  if (grainSt.canRedeployHeal && s.troops >= 6) {
    for (const u of activeUnits) {
      if (u.strength >= 42) continue;
      if (sofiaUrgent && s.magicThreat >= 75 && u.id === 'spec_arnold' && u.strength >= 28) continue;
      if (
        osvirenFleetReady &&
        s.turn >= 23 &&
        (u.id === 'spec_victor' || (fleetLv >= 2 && (u.id === 'spec_lucas' || u.id === 'army_west'))) &&
        u.strength >= 28
      ) continue;
      const reach = engine.getReachableTargetsForUnit(u.id);
      const safeHomes = reach.friendly.filter((fid) => Boolean(HOME_ANCHORS[fid]));
      const dest = safeHomes[0] || reach.friendly[0];
      if (!dest) continue;
      const prev = engine.computeTacticPreview(u.id, 'redeploy', dest);
      if (prev && canAffordReserve(engine, prev, 2, 0)) {
        assign(u.id, 'redeploy', dest, '整補');
      }
    }
  }

  // 1.5 西線止血：優先用 army_west 駐防西線地峽（或已控德雷瓦）攔截帝國反撲
  // 若正值西海遠征主動強攻德雷瓦/卡爾莫且防線未動搖、穩定充裕，解除霍克軍永久駐防鎖死
  const westRaid = engine.getVisualEnemyIntents({ includePlanned: true })
    .find((it) => !it.countered && it.kind === 'empire_west_raid' && (it.targetId === 'yindong_west' || it.targetId === 'dreva'));
  const westTargetShaken = (s.theaters[westRaid?.targetId]?.raidHits || 0) >= 1;
  const freeHawkForWestPush = westPushActive && !westTargetShaken && s.stability >= strikeThresh + 14;
  if (
    westRaid &&
    !freeHawkForWestPush &&
    !assigned.has('army_west') &&
    s.units.army_west?.unlocked &&
    s.units.army_west.strength >= 30
  ) {
    const defOpt = engine.getAvailableActionsForTarget('army_west', westRaid.targetId).find((x) => x.action === 'defend');
    if (defOpt && canAffordReserve(engine, defOpt, 0, 0)) {
      assign('army_west', 'defend', westRaid.targetId, '駐防');
    }
  }

  // 2. 應對威脅已控防線動搖（raidHits >= 1）或高傷害反撲（農帕西援索菲維亞最優先破襲）
  const reserveArnoldForSofia = Boolean(
    sofiaUrgent &&
    (s.projects.drill_machine || 0) >= 1 &&
    !assigned.has('spec_arnold') &&
    s.units.spec_arnold?.unlocked &&
    s.units.spec_arnold.strength > 0 &&
    engine.getReachableTargetsForUnit('spec_arnold').enemy.includes('sofiavia')
  );

  function itIsMagicThreat(it) {
    return (it.kind === 'nongpa_plateau_push' && it.targetId === 'sofiavia') || (it.damage?.magicThreat || 0) > 0;
  }

  const intents = engine.getVisualEnemyIntents({ includePlanned: true })
    .filter((it) => !it.countered)
    .sort((a, b) => {
      const aMagic = itIsMagicThreat(a) ? 250 : 0;
      const bMagic = itIsMagicThreat(b) ? 250 : 0;
      const aHeiquan = (a.targetId === 'heiquan' && heiquanHeld) ? 180 : 0;
      const bHeiquan = (b.targetId === 'heiquan' && heiquanHeld) ? 180 : 0;
      const aOslaiwen = (a.targetId === 'oslaiwen' && oslaiwenHeld) ? 150 : 0;
      const bOslaiwen = (b.targetId === 'oslaiwen' && oslaiwenHeld) ? 150 : 0;
      const sa = aMagic + aHeiquan + aOslaiwen + ((s.theaters[a.targetId]?.raidHits || 0) >= 1 ? 120 : 0) + (a.damage?.ammo || 0) * 8 + (a.damage?.troops || 0) * 10 + (a.damage?.oil || 0) * 5 + (a.damage?.grain || 0) * 6 + (a.damage?.magicThreat || 0) * 10;
      const sb = bMagic + bHeiquan + bOslaiwen + ((s.theaters[b.targetId]?.raidHits || 0) >= 1 ? 120 : 0) + (b.damage?.ammo || 0) * 8 + (b.damage?.troops || 0) * 10 + (b.damage?.oil || 0) * 5 + (b.damage?.grain || 0) * 6 + (b.damage?.magicThreat || 0) * 10;
      return sb - sa;
    });

  const fortifiedPlanned = s.policyOrders.some((o) => o.kind === 'emergency' && o.targetId === 'fortify_front');
  for (const it of intents) {
    const isMagicPush = itIsMagicThreat(it);
    const shaken = !fortifiedPlanned && (s.theaters[it.targetId]?.raidHits || 0) >= 1;
    const highThreat =
      isMagicPush ||
      (it.damage?.ammo || 0) >= 4 ||
      (it.damage?.troops || 0) >= 3 ||
      (it.damage?.stability || 0) >= 3 ||
      (it.damage?.oil || 0) >= 4 ||
      (it.damage?.magicThreat || 0) >= 2;
    if (!shaken && !highThreat) continue;

    // 尚未動搖且具鐵路段時優先派維克多／阿諾德炸橋斷援 2 季
    if (it.railSegmentKey && it.sourceId && !HOME_ANCHORS[it.sourceId] && !shaken) {
      const reserveVictorForOsviren = osvirenFleetReady && victorOceanReady && !isMagicPush;
      const reserveArnoldForDreva =
        westPushActive &&
        !sofiaAlive &&
        s.theaters.dreva?.status !== 'controlled' &&
        (s.projects.drill_machine || 0) >= 1 &&
        !isMagicPush;
      const specOrder = ['spec_victor', 'spec_arnold'].filter((specId) => {
        if (specId === 'spec_victor' && reserveVictorForOsviren) return false;
        if (specId === 'spec_arnold' && reserveArnoldForDreva) return false;
        if (specId === 'spec_arnold' && reserveArnoldForSofia && !isMagicPush) return false;
        return true;
      });
      const sabTargets = isMagicPush
        ? [...new Set(['alka', 'sofiavia', it.sourceId])]
        : [it.sourceId];

      let sabotaged = false;
      for (const specId of specOrder) {
        if (assigned.has(specId)) continue;
        if (specId === 'spec_arnold' && reserveArnoldForSofia) {
          const sofiaOpt = pickBestAttackOption(engine, 'spec_arnold', 'sofiavia', doc, misfireRate, 0, 0);
          if (sofiaOpt && sofiaOpt.winPct >= 42) continue;
        }
        const u = s.units[specId];
        if (!u || !u.unlocked || u.strength <= 0) continue;
        for (const stgt of sabTargets) {
          const avail = engine.getAvailableActionsForTarget(specId, stgt);
          const sabOpt = avail.find((x) => x.action === 'sabotage');
          if (!sabOpt) continue;
          let keepSabOil = isMagicPush ? 1 : 2;
          let keepSabAmmo = isMagicPush ? 2 : 3;
          if (!isMagicPush && !shaken) {
            if (osvirenFleetReady || osvirenNeedSaveForFleet) {
              const effF = fleetLv < fleetTargetLv ? engine.getProjectEffectiveCost('dreadnought_fleet') : { oil: 0, ammo: 0 };
              keepSabOil = Math.max(25, (effF.oil || 0) + 8);
              keepSabAmmo = Math.max(30, (effF.ammo || 0) + 8);
            } else if (westPushActive && !['dreva', 'kalmo'].includes(stgt)) {
              keepSabOil = Math.max(keepSabOil, 16);
              keepSabAmmo = Math.max(keepSabAmmo, 22);
            } else if (dualMode && !sofiaAlive && westPushActive && ['dreva', 'kalmo'].includes(stgt)) {
              keepSabAmmo = Math.max(keepSabAmmo, 18);
            }
          }
          if (canAffordReserve(engine, sabOpt, keepSabOil, keepSabAmmo)) {
            if (assign(specId, 'sabotage', stgt, '破襲')) {
              sabotaged = true;
              break;
            }
          }
        }
        if (sabotaged) break;
      }
      if (sabotaged) continue;
    }

    // 若已動搖或無法破襲，派鄰近常規軍駐防重要已控城（0 保留門檻）
    const isFedBlockade = it.kind === 'federation_north_raid';
    const fedUrgent = isFedBlockade && (s.oil < 16 || s.grain < 18 || s.stability < strikeThresh + 8);
    if (!isMagicPush && (!isFedBlockade || fedUrgent) && (!HOME_ANCHORS[it.targetId] || fedUrgent) && (HOME_ANCHORS[it.targetId] || s.theaters[it.targetId]?.status === 'controlled')) {
      const skipWestHold = freeHawkForWestPush && it.targetId === 'yindong_west' && !shaken;
      const mustDef =
        !skipWestHold &&
        (shaken || fedUrgent || it.targetId === 'heiquan' || it.targetId === 'oslaiwen' || it.targetId === 'yindong_west');
      if (mustDef) {
        let keepDefOil = 0;
        let keepDefAmmo = 0;
        if (osvirenFleetReady) {
          if (it.targetId === 'kalmo' && shaken) {
            if (s.ammo >= 24 && s.oil >= 23) {
              keepDefOil = 23;
              keepDefAmmo = 24;
            }
          } else {
            keepDefOil = 25;
            keepDefAmmo = 30;
          }
        } else if (dualMode && !sofiaAlive && westPushActive && !shaken && !['heiquan', 'oslaiwen'].includes(it.targetId)) {
          keepDefOil = 12;
          keepDefAmmo = 18;
        }
        for (const defId of ['army_west', 'army_east', 'army_south']) {
          if (assigned.has(defId)) continue;
          const u = s.units[defId];
          if (!u || !u.unlocked || u.strength <= 0) continue;
          const defOpt = engine.getAvailableActionsForTarget(defId, it.targetId).find((x) => x.action === 'defend');
          if (defOpt && canAffordReserve(engine, defOpt, keepDefOil, keepDefAmmo)) {
            assign(defId, 'defend', it.targetId, '駐防');
            break;
          }
        }
      }
    }
  }

  // 2.5 索菲維亞專責強攻通道（統一警戒門檻 magicThreat >= 34%）
  const targetedCounts = new Map();
  const guaranteedTargets = new Set();
  for (const ord of Object.values(s.unitOrders)) {
    if (ord.action === 'assault' || ord.action === 'blitz' || ord.action === 'siege') {
      targetedCounts.set(ord.targetId, (targetedCounts.get(ord.targetId) || 0) + 1);
      if (ord.action === 'assault' || ord.action === 'blitz') {
        const pv = engine.computeTacticPreview(ord.unitId, ord.action, ord.targetId);
        if (pv && pv.winPct >= 75) guaranteedTargets.add(ord.targetId);
      }
    }
  }

  let sofiaSavingAmmo = false;
  if (sofiaUrgent) {
    const corridorSteps = [];
    const sofiaLayer = s.theaters.sofiavia?.siegeLayer || 0;
    if (!heiquanHeld) {
      corridorSteps.push({ tid: 'heiquan', minWin: 55, cands: ['spec_lucas', 'army_south', 'army_east', 'spec_arnold', 'spec_victor'] });
    }
    if (!oslaiwenHeld) {
      corridorSteps.push({ tid: 'oslaiwen', minWin: 55, cands: ['spec_lucas', 'army_east', 'army_south', 'spec_victor', 'spec_arnold'] });
    }

    const rushSofiaNow =
      sofiaLayer >= 1 ||
      s.magicThreat >= 50 ||
      s.theaters.alka?.status === 'controlled' ||
      (s.theaters.sefir?.status === 'controlled' && (s.projects.drill_machine || 0) >= 1);

    if (!rushSofiaNow) {
      if (s.theaters.rilef_east?.status !== 'controlled') {
        corridorSteps.push({ tid: 'rilef_east', minWin: 62, cands: ['spec_lucas', 'army_east', 'army_south', 'spec_victor'] });
      }
      if (s.theaters.alvia?.status !== 'controlled' && ((s.projects.air_brigade || 0) >= 1 || s.magicThreat >= 42)) {
        corridorSteps.push({ tid: 'alvia', minWin: 64, cands: ['spec_victor', 'spec_lucas', 'army_south', 'army_east'] });
      }
      if (s.theaters.alka?.status !== 'controlled') {
        corridorSteps.push({ tid: 'alka', minWin: 60, cands: ['spec_lucas', 'army_east', 'army_south', 'spec_victor'] });
      }
      if (s.theaters.sefir?.status !== 'controlled' && (s.projects.air_brigade || 0) >= 1) {
        corridorSteps.push({ tid: 'sefir', minWin: 62, cands: ['spec_victor', 'spec_lucas', 'army_south'] });
      }
    } else if (sofiaLayer === 0 && s.theaters.alka?.status !== 'controlled' && s.magicThreat < 58) {
      // 外圍未破時優先奪下阿爾卡（砍索菲維亞 -24 防並斷農帕西援）
      corridorSteps.push({ tid: 'alka', minWin: 60, cands: ['spec_lucas', 'army_east', 'army_south', 'spec_victor'] });
    }

    for (const step of corridorSteps) {
      for (const uid of step.cands) {
        if (assigned.has(uid)) continue;
        const u = s.units[uid];
        if (!u || !u.unlocked || u.strength <= 0) continue;
        const pick = pickBestAttackOption(engine, uid, step.tid, doc, misfireRate, 0, 0);
        if (pick && pick.winPct >= step.minWin) {
          if (assign(uid, pick.action, step.tid, `${pick.action === 'blitz' ? '閃擊' : '強攻'}(${pick.winPct}%)`)) {
            targetedCounts.set(step.tid, (targetedCounts.get(step.tid) || 0) + 1);
            if (pick.winPct >= 75) guaranteedTargets.add(step.tid);
            break;
          }
        }
      }
    }

    const sofiaUnitOrder = (s.projects.drill_machine || 0) >= 1
      ? ['spec_arnold', 'spec_lucas', 'army_south', 'army_east', 'spec_victor', 'army_west']
      : ['spec_lucas', 'spec_arnold', 'army_south', 'army_east', 'spec_victor', 'army_west'];
    const needCount = sofiaLayer === 0 ? 2 : (s.magicThreat >= 60 || doc === 'doc_military' ? 2 : 1);
    const minSofiaWin = s.magicThreat >= 58 ? 32 : (rushSofiaNow ? 42 : 62);
    let sofiaAssigned = targetedCounts.get('sofiavia') || 0;
    let sofiaReachableButBroke = false;

    for (const uid of sofiaUnitOrder) {
      if (sofiaAssigned >= needCount) break;
      if (assigned.has(uid)) continue;
      const u = s.units[uid];
      if (!u || !u.unlocked || u.strength <= 0) continue;
      const reach = engine.getReachableTargetsForUnit(uid);
      if (!reach.enemy.includes('sofiavia')) continue;
      const pick = pickBestAttackOption(engine, uid, 'sofiavia', doc, misfireRate, 0, 0);
      if (pick && pick.winPct >= minSofiaWin) {
        if (assign(uid, pick.action, 'sofiavia', `${pick.action === 'blitz' ? '閃擊' : '強攻'}(${pick.winPct}%)`)) {
          sofiaAssigned++;
          targetedCounts.set('sofiavia', sofiaAssigned);
        }
      } else if (!pick) {
        sofiaReachableButBroke = true;
      }
    }

    if (sofiaAssigned === 0 && (sofiaReachableButBroke || (rushSofiaNow && (s.ammo - engine.getPlannedCostSummary().ammo) < 20))) {
      sofiaSavingAmmo = true;
    }
  }

  // 2.6 帝都灣專責登陸與蓄力通道（排在一般外圍攻堅之前）
  let osvirenSavingResources = false;
  if (kalmoHeld && osvirenEnemy) {
    const osvMinWin = (dualMode && s.turn >= 23 && osvirenFleetReady) ? 35 : 52;
    const pickOsvirenAttack = (unitId, { preferBlitz = false, forceAction = null } = {}) => {
      const avail = engine.getAvailableActionsForTarget(unitId, 'osviren');
      const assOpt = avail.find((x) => x.action === 'assault');
      const blzOpt = avail.find((x) => x.action === 'blitz');
      const assOk =
        (!forceAction || forceAction === 'assault') &&
        assOpt &&
        !assOpt.osvirenTrap &&
        assOpt.winPct >= osvMinWin &&
        canAffordReserve(engine, assOpt, 0, 0);
      const blzOk =
        (!forceAction || forceAction === 'blitz') &&
        blzOpt &&
        !blzOpt.osvirenTrap &&
        blzOpt.winPct >= osvMinWin &&
        canAffordReserve(engine, blzOpt, 0, 0);
      if (!assOk && !blzOk) return null;
      if (assOk && !blzOk) return assOpt;
      if (blzOk && !assOk) return blzOpt;

      if (unitId === 'spec_victor') {
        if (fleetLv >= 2 && (blzOpt.winPct >= 82 || blzOpt.winPct >= assOpt.winPct - 4)) {
          return blzOpt;
        }
        if (fleetLv === 1) {
          const assEff = assOpt.winPct - (assOpt.misfireRate || 0) * 15;
          const blzEff = blzOpt.winPct - (blzOpt.misfireRate || 0) * 15;
          return assEff >= blzEff + 4 ? assOpt : blzOpt;
        }
      }
      if (blzOpt.winPct > assOpt.winPct + 3) return blzOpt;
      if (assOpt.winPct > blzOpt.winPct + 3) return assOpt;
      if (preferBlitz || unitId === 'spec_lucas' || doc === 'doc_chamber' || s.ammo < 36) {
        return blzOpt;
      }
      return assOpt;
    };

    const victorCanOceanDrop =
      s.militaryBranch === 'branch_ocean_dreadnought' &&
      fleetLv >= 1 &&
      Boolean(s.units.spec_victor?.unlocked) &&
      s.units.spec_victor.strength > 0;

    if (victorCanOceanDrop) {
      let victorAction = null;
      if (!assigned.has('spec_victor')) {
        const vPick = pickOsvirenAttack('spec_victor');
        if (vPick && assign('spec_victor', vPick.action, 'osviren', `${vPick.action === 'blitz' ? '閃擊' : '強攻'}(${vPick.winPct}%)`)) {
          victorAction = vPick.action;
          targetedCounts.set('osviren', (targetedCounts.get('osviren') || 0) + 1);
          if (vPick.winPct >= 75) guaranteedTargets.add('osviren');
        }
      }

      if (fleetLv >= 2) {
        const supportPool = ['spec_lucas', 'army_west', 'spec_arnold', 'army_east', 'army_south'];
        if (!victorAction) {
          const candidates = [];
          for (const uid of supportPool) {
            if (assigned.has(uid)) continue;
            const u = s.units[uid];
            if (!u || !u.unlocked || u.strength <= 0) continue;
            const opt = pickOsvirenAttack(uid, { preferBlitz: uid === 'spec_lucas' || doc === 'doc_chamber' });
            if (opt) candidates.push({ uid, opt });
          }
          candidates.sort((a, b) => b.opt.winPct - a.opt.winPct);
          if (candidates[0] && assign(candidates[0].uid, candidates[0].opt.action, 'osviren', `${candidates[0].opt.action === 'blitz' ? '閃擊' : '強攻'}(${candidates[0].opt.winPct}%)`)) {
            targetedCounts.set('osviren', (targetedCounts.get('osviren') || 0) + 1);
            if (candidates[0].opt.winPct >= 75) guaranteedTargets.add('osviren');
          }
        } else if (victorAction === 'blitz') {
          // 維克多 blitz (priority 5) 先手空降奪成就；若有充裕油彈再派陸軍 assault (priority 6) 協同補刀
          const backups = [];
          for (const uid of supportPool) {
            if (assigned.has(uid)) continue;
            const u = s.units[uid];
            if (!u || !u.unlocked || u.strength <= 0) continue;
            const opt = pickOsvirenAttack(uid, { forceAction: 'assault' });
            if (opt) backups.push({ uid, opt });
          }
          backups.sort((a, b) => b.opt.winPct - a.opt.winPct);
          if (backups[0] && assign(backups[0].uid, backups[0].opt.action, 'osviren', `協同強攻(${backups[0].opt.winPct}%)`)) {
            targetedCounts.set('osviren', (targetedCounts.get('osviren') || 0) + 1);
          }
        }
      }
    } else if (fleetLv >= 2) {
      const landPool = ['spec_lucas', 'army_west', 'spec_arnold', 'army_east', 'army_south', 'spec_victor'];
      const candidates = [];
      for (const uid of landPool) {
        if (assigned.has(uid)) continue;
        const u = s.units[uid];
        if (!u || !u.unlocked || u.strength <= 0) continue;
        const opt = pickOsvirenAttack(uid, { preferBlitz: uid === 'spec_lucas' || doc === 'doc_chamber' });
        if (opt) candidates.push({ uid, opt });
      }
      candidates.sort((a, b) => b.opt.winPct - a.opt.winPct);
      if (candidates[0]) {
        const first = candidates[0];
        if (assign(first.uid, first.opt.action, 'osviren', `${first.opt.action === 'blitz' ? '閃擊' : '強攻'}(${first.opt.winPct}%)`)) {
          targetedCounts.set('osviren', (targetedCounts.get('osviren') || 0) + 1);
          if (first.opt.winPct >= 75) guaranteedTargets.add('osviren');
          if (first.opt.winPct < 90 || doc === 'doc_youth') {
            const secondList = [];
            for (const uid of landPool) {
              if (assigned.has(uid)) continue;
              const u = s.units[uid];
              if (!u || !u.unlocked || u.strength <= 0) continue;
              const opt = pickOsvirenAttack(uid, { preferBlitz: uid === 'spec_lucas' || doc === 'doc_chamber' });
              if (opt) secondList.push({ uid, opt });
            }
            secondList.sort((a, b) => b.opt.winPct - a.opt.winPct);
            if (secondList[0] && assign(secondList[0].uid, secondList[0].opt.action, 'osviren', `協同(${secondList[0].opt.winPct}%)`)) {
              targetedCounts.set('osviren', (targetedCounts.get('osviren') || 0) + 1);
            }
          }
        }
      }
    }

    const osvirenAssigned = targetedCounts.get('osviren') || 0;
    if (osvirenAssigned === 0 && (osvirenFleetReady || osvirenNeedSaveForFleet)) {
      const plannedNow = engine.getPlannedCostSummary();
      const remOil = s.oil - plannedNow.oil;
      const remAmmo = s.ammo - plannedNow.ammo;
      if (osvirenFleetReady) {
        osvirenSavingResources = true;
      } else if (fleetLv < fleetTargetLv) {
        const effF = engine.getProjectEffectiveCost('dreadnought_fleet');
        if (remOil < Math.max(26, effF.oil + 8) || remAmmo < Math.max(30, effF.ammo + 8)) {
          osvirenSavingResources = true;
        }
      } else if (remOil < 26 || remAmmo < 30) {
        osvirenSavingResources = true;
      }
    }
  }

  // 2.7 雙都模式薩拉托總攻通道（奧斯維倫已陷時全力集中；雙都未陷時若可觸達則主動破襲／圍城／集火）
  if (dualMode && !sofiaAlive && saratoEnemy) {
    const sarMinWin = s.turn >= 22 ? 38 : 62;
    const saratoUnits = !osvirenEnemy
      ? ['spec_lucas', 'spec_arnold', 'army_east', 'army_south', 'spec_victor', 'army_west']
      : ['spec_lucas', 'army_east', 'army_south', 'spec_arnold'];
    const sarReachableUnits = saratoUnits.filter((uid) => {
      if (assigned.has(uid)) return false;
      const u = s.units[uid];
      return u && u.unlocked && u.strength > 0 && engine.getReachableTargetsForUnit(uid).enemy.includes('sarato');
    });
    if (sarReachableUnits.length > 0) {
      let sarAssigned = targetedCounts.get('sarato') || 0;
      const sarTargetCount = !osvirenEnemy ? 3 : 2;
      // 若尚未達勝率門檻且非最後 2 季，先試破襲薩拉托斷補（-18/-22 防）
      if (s.turn < 22 && !engine.isTheaterCutOffBySabotage('sarato', true)) {
        for (const specId of ['spec_arnold', 'spec_victor']) {
          if (!sarReachableUnits.includes(specId) || assigned.has(specId)) continue;
          const sabOpt = engine.getAvailableActionsForTarget(specId, 'sarato').find((x) => x.action === 'sabotage');
          if (sabOpt && canAffordReserve(engine, sabOpt, 2, 3)) {
            if (assign(specId, 'sabotage', 'sarato', '破襲')) break;
          }
        }
      }
      for (const uid of sarReachableUnits) {
        if (assigned.has(uid) || sarAssigned >= sarTargetCount) continue;
        const pick = pickBestAttackOption(engine, uid, 'sarato', doc, misfireRate, 0, 0);
        if (pick && pick.winPct >= sarMinWin) {
          if (assign(uid, pick.action, 'sarato', `${pick.action === 'blitz' ? '閃擊' : '強攻'}(${pick.winPct}%)`)) {
            sarAssigned++;
            targetedCounts.set('sarato', sarAssigned);
            if (pick.winPct >= 78) guaranteedTargets.add('sarato');
          }
        } else if (s.turn < 22 && (s.theaters.sarato?.softened || 0) < 36) {
          const sieOpt = engine.getAvailableActionsForTarget(uid, 'sarato').find((x) => x.action === 'siege');
          if (sieOpt && canAffordReserve(engine, sieOpt, 1, 2)) {
            if (assign(uid, 'siege', 'sarato', '圍城')) {
              sarAssigned++;
              targetedCounts.set('sarato', sarAssigned);
            }
          }
        }
      }
    }
  }

  // 3. 其餘軍團依戰略優先序評估攻堅 / 閃擊 / 圍城（避免多個軍團重複浪費彈藥撞向同一弱敵）
  const orderOfUnits = ['spec_lucas', 'spec_arnold', 'army_east', 'army_south', 'spec_victor', 'army_west'];

  for (const unitId of orderOfUnits) {
    if (assigned.has(unitId)) continue;
    const u = s.units[unitId];
    if (!u || !u.unlocked || u.strength <= 0) continue;
    const reach = engine.getReachableTargetsForUnit(unitId);

    // 若正為強攻索菲維亞或帝都灣跨海遠征蓄力，僅允許 0 耗彈整補，不浪費油彈於非關鍵目標
    if (sofiaSavingAmmo || (osvirenSavingResources && osvirenEnemy)) {
      if (grainSt.canRedeployHeal && u.strength < 92 && s.troops >= 8) {
        const home = reach.friendly.find((fid) => Boolean(HOME_ANCHORS[fid])) || u.location;
        const prev = engine.computeTacticPreview(unitId, 'redeploy', home);
        if (prev && canAffordReserve(engine, prev, 2, 0)) {
          assign(unitId, 'redeploy', home, '整補');
        }
      }
      continue;
    }

    let best = null;
    for (const tid of reach.enemy) {
      const def = THEATER_BY_ID[tid];
      if (!def) continue;
      // 未搶下黑泉前絕不把高油彈耗去硬撞德雷瓦
      if (!heiquanHeld && tid === 'dreva') continue;
      // 西海遠征尚未攻克奧斯維倫前，延後薩拉托避免提前觸發白石宮結局中斷遠征（雙都模式下攻陷薩拉托不中斷且有首城震懾獎勵）
      if (!dualMode && wantsOsviren && !sofiaAlive && osvirenEnemy && tid === 'sarato' && (s.turn < 24 || osvirenFleetReady)) continue;
      const plannedNow = engine.getPlannedCostSummary();
      const remAmmoNow = s.ammo - plannedNow.ammo;
      const remOilNow = s.oil - plannedNow.oil;
      // 四代急迫時，彈藥未充裕不亂花在非索菲維亞通道戰區
      if (sofiaUrgent && !SOFIA_CORRIDOR_TARGETS.has(tid) && remAmmoNow < 38) continue;
      // 西進奪取德雷瓦→卡爾莫期間，避免外圍無關目標耗乾油彈（雙都模式下仍允許推進東線薩拉托通道）
      if (westPushActive && !WEST_PUSH_CORE_TARGETS.has(tid) && !(dualMode && ['alka', 'klaiped', 'sarato'].includes(tid)) && (remAmmoNow < 30 || remOilNow < 22)) continue;
      // 第 1 季避免過度透支彈藥導致第 2 季蓋不出特一號固氮 Lv2
      if (s.turn === 1 && !['heiquan', 'oslaiwen'].includes(tid) && remAmmoNow < 28) continue;

      const alreadyTargeted = targetedCounts.get(tid) || 0;
      const isSofiaLayer0 = tid === 'sofiavia' && (s.theaters.sofiavia?.siegeLayer || 0) === 0;
      if (isSofiaLayer0) {
        if (alreadyTargeted >= 2) continue;
      } else {
        if (guaranteedTargets.has(tid)) continue;
        if (alreadyTargeted >= 2) continue;
        if (alreadyTargeted >= 1 && doc !== 'doc_military' && !HIGH_DEF_TARGETS.has(tid)) continue;
      }

      const prioIdx = prioList.indexOf(tid);
      const prioScore = prioIdx === -1 ? 0 : (prioList.length - prioIdx) * 8;
      const avail = engine.getAvailableActionsForTarget(unitId, tid);
      const assOpt = avail.find((x) => x.action === 'assault');
      const blzOpt = avail.find((x) => x.action === 'blitz');
      const sieOpt = avail.find((x) => x.action === 'siege');
      const isCoreTarget =
        tid === 'heiquan' ||
        tid === 'oslaiwen' ||
        (wantsOsviren && !sofiaAlive && (tid === 'dreva' || tid === 'kalmo'));
      const reqOil = isCoreTarget ? 0 : 3;
      const reqAmmo = isCoreTarget ? 0 : (s.turn <= 2 ? 10 : 4);
      const minDirectWin =
        (wantsOsviren && !sofiaAlive && s.turn >= 19 && (tid === 'dreva' || tid === 'kalmo')) ? 55 : 62;

      // 嚴格避開未建 2 階艦隊前的奧斯維倫 3% 自殺陷阱
      if ((assOpt?.osvirenTrap || blzOpt?.osvirenTrap) && tid === 'osviren') continue;

      const chosenAtk = pickBestAttackOption(engine, unitId, tid, doc, misfireRate, reqOil, reqAmmo);
      const bestRawAtk = [assOpt, blzOpt].filter(Boolean).sort((a, b) => b.winPct - a.winPct)[0];
      const saveAmmoToConquerWest =
        westPushActive &&
        (tid === 'dreva' || tid === 'kalmo') &&
        !chosenAtk &&
        bestRawAtk &&
        bestRawAtk.winPct >= 75;
      const forbidSiege =
        (tid === 'sofiavia' && sofiaUrgent) ||
        (sofiaUrgent && remAmmoNow < 26) ||
        (dualMode && s.turn <= 3 && !['heiquan', 'oslaiwen', 'sofiavia'].includes(tid) && remAmmoNow < 24) ||
        saveAmmoToConquerWest;

      let candidate = null;
      const coordBonus = (doc === 'doc_military' && alreadyTargeted >= 1 && HIGH_DEF_TARGETS.has(tid)) ? 45 : 0;

      if (chosenAtk && chosenAtk.winPct >= minDirectWin) {
        candidate = {
          action: chosenAtk.action,
          targetId: tid,
          opt: chosenAtk,
          score: prioScore + chosenAtk.winPct * 1.4 + coordBonus + (chosenAtk.action === 'blitz' && unitId === 'spec_lucas' ? 28 : 0),
          note: `${chosenAtk.action === 'blitz' ? '閃擊' : '強攻'}(${chosenAtk.winPct}%)`
        };
      } else if (
        !forbidSiege &&
        sieOpt &&
        chosenAtk &&
        chosenAtk.winPct >= 35 &&
        chosenAtk.winPct <= minDirectWin - 1 &&
        (HIGH_DEF_TARGETS.has(tid) || (chosenAtk.targetDefense || 0) >= 45) &&
        canAffordReserve(engine, sieOpt, isCoreTarget ? 0 : 2, isCoreTarget ? 0 : 4)
      ) {
        candidate = {
          action: 'siege',
          targetId: tid,
          opt: sieOpt,
          score: prioScore + 55 + coordBonus,
          note: '圍城'
        };
      } else if (
        !forbidSiege &&
        sieOpt &&
        canAffordReserve(engine, sieOpt, isCoreTarget ? 0 : 2, isCoreTarget ? 0 : 4) &&
        (s.theaters[tid]?.softened || 0) < 36
      ) {
        candidate = {
          action: 'siege',
          targetId: tid,
          opt: sieOpt,
          score: prioScore + 28 + coordBonus,
          note: '圍城'
        };
      } else if (chosenAtk && chosenAtk.winPct >= 50) {
        candidate = {
          action: chosenAtk.action,
          targetId: tid,
          opt: chosenAtk,
          score: prioScore + chosenAtk.winPct * 1.0 + coordBonus,
          note: `${chosenAtk.action === 'blitz' ? '閃擊' : '強攻'}(${chosenAtk.winPct}%)`
        };
      }

      if (candidate && (!best || candidate.score > best.score)) {
        best = candidate;
      }
    }

    if (best) {
      if (assign(unitId, best.action, best.targetId, best.note)) {
        targetedCounts.set(best.targetId, (targetedCounts.get(best.targetId) || 0) + 1);
        if ((best.action === 'assault' || best.action === 'blitz') && best.opt.winPct >= 75) {
          guaranteedTargets.add(best.targetId);
        }
      }
      continue;
    }

    // 若無合適進攻且戰力未滿，整補待機
    if (grainSt.canRedeployHeal && u.strength < 88 && s.troops >= 8) {
      const home = reach.friendly.find((fid) => Boolean(HOME_ANCHORS[fid])) || u.location;
      const prev = engine.computeTacticPreview(unitId, 'redeploy', home);
      if (prev && canAffordReserve(engine, prev, 2, 0)) {
        assign(unitId, 'redeploy', home, '整補');
      }
    }
  }
}

/**
 * 規劃本季總署長 AI 之內政、配給、政令 LP 與 6 支軍團戰術指令，回傳決策摘要陣列
 */
export function planDirectorAiTurn(engine, style = 'random') {
  if (!engine || engine.state.ending || engine.getCurrentEvent()) {
    return [];
  }
  const summaries = [];
  if (!engine.state.doctrine) {
    const docId = pickDirectorAiDoctrine(engine, style);
    const dRes = engine.selectDoctrine(docId);
    if (dRes.ok) {
      summaries.push(`定調【${dRes.doctrine.shortName}】`);
    }
  }
  const doc = getEffectiveDoc(engine, style);

  engine.clearAllOrders();
  configureIndustryAndRation(engine, doc, summaries, { allowBuildEquip: true });
  schedulePolicyOrders(engine, doc, summaries);
  if (!engine.state.policyOrders.some((o) => o.kind === 'project') && engine.state.industry.equipment === 40) {
    configureIndustryAndRation(engine, doc, summaries, { allowBuildEquip: false });
  }
  scheduleUnitOrders(engine, doc, summaries);

  return summaries;
}
