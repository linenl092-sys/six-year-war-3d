// v7.0 多資源美術資產清單（立繪、事件插畫與終局橫幅）
// 全部採相對路徑 ./assets/...，同時相容 GitHub Pages 與 Electron app:// 協議

export const PORTRAIT_PATHS = {
  // 已生成之 8 位《東大陸輕戰棋》名將油畫立繪
  cmd_lucas: './assets/portraits/cmd_lucas.jpg',
  cmd_victor: './assets/portraits/cmd_victor.jpg',
  cmd_hawke: './assets/portraits/cmd_hawke.jpg',
  cmd_arnold: './assets/portraits/cmd_arnold.jpg',
  cmd_lorenz: './assets/portraits/cmd_lorenz.jpg',
  cmd_soren: './assets/portraits/cmd_soren.jpg',
  cmd_lynn: './assets/portraits/cmd_lynn.jpg',
  cmd_admiral: './assets/portraits/cmd_admiral.jpg',
  // 已生成之 4 位執政流派領袖油畫立繪（12 / 12 全數補齊）
  doc_technocrat: './assets/portraits/doc_technocrat.jpg',
  doc_youth: './assets/portraits/doc_youth.jpg',
  doc_military: './assets/portraits/doc_military.jpg',
  doc_chamber: './assets/portraits/doc_chamber.jpg'
};

export const DIRECTOR_UNIT_PORTRAITS = {
  army_west: 'cmd_hawke',
  spec_lucas: 'cmd_lucas',
  spec_arnold: 'cmd_arnold',
  spec_victor: 'cmd_victor'
};

export const ILLUSTRATION_PATHS = {
  ev_war_decree: './assets/illustrations/ev_war_decree.jpg',
  ev_armored_front: './assets/illustrations/ev_armored_front.jpg',
  ev_zephyr_magic: './assets/illustrations/ev_zephyr_magic.jpg',
  ev_parliament_crisis: './assets/illustrations/ev_parliament_crisis.jpg',
  ev_nitrogen_factory: './assets/illustrations/ev_nitrogen_factory.jpg',
  ev_naval_bay: './assets/illustrations/ev_naval_bay.jpg',
  ev_winter_siege: './assets/illustrations/ev_winter_siege.jpg',
  ev_street_unrest: './assets/illustrations/ev_street_unrest.jpg',
  end_victory: './assets/illustrations/end_victory.jpg',
  end_catastrophe: './assets/illustrations/end_catastrophe.jpg'
};

const VICTORY_ENDINGS = new Set([
  'canon_victory',
  'anxi_truce',
  'hell_osviren',
  'dual_capital_conquest',
  'eastern_hegemon'
]);

export function getPortraitUrl(id) {
  return (id && PORTRAIT_PATHS[id]) || null;
}

export function getDirectorUnitPortraitUrl(unitId) {
  const pid = DIRECTOR_UNIT_PORTRAITS[unitId];
  return pid ? getPortraitUrl(pid) : null;
}

export function getEventIllustrationUrl(ev) {
  if (!ev) return ILLUSTRATION_PATHS.ev_war_decree;
  if (ev.isParliamentVote) return ILLUSTRATION_PATHS.ev_parliament_crisis;
  const id = String(ev.id || '').toLowerCase();
  const text = `${ev.title || ''} ${ev.category || ''} ${ev.code || ''}`;
  // 1. 海空遠征、北洋密談與艦隊海戰
  if (
    id.includes('imperial_bay') ||
    id.includes('fleet') ||
    id.includes('greygull') ||
    id.includes('air_raid_south') ||
    /帝都灣|艦隊|水兵|海戰|遠洋|碼頭|灰鷗/.test(text)
  ) {
    return ILLUSTRATION_PATHS.ev_naval_bay;
  }
  // 2. 特一號固氮總廠、高爐深井、煤炭礦區與重工產能
  if (
    id.includes('nitrogen') ||
    id.includes('blackstone') ||
    id.includes('chimneys') ||
    id.includes('coal_mine') ||
    id.includes('machine_cannibalize') ||
    id.includes('black_market_ammo') ||
    id.includes('becker_03') ||
    id.includes('becker_04') ||
    /固氮|高爐|深井|煤田|煤炭|煙囪|兵工廠|機器拆借|硝石|銅礦/.test(text)
  ) {
    return ILLUSTRATION_PATHS.ev_nitrogen_factory;
  }
  // 3. 冬線圍城、霍亂壕溝、坑道工兵、戰俘營與前線家書
  if (
    id.includes('winter') ||
    id.includes('cholera') ||
    id.includes('siege') ||
    id.includes('hawke_01') ||
    id.includes('hawke_02') ||
    id.includes('arnold_01') ||
    id.includes('front_05') ||
    id.includes('pow_camp') ||
    id.includes('lucas_05') ||
    id.includes('verendan_doctors') ||
    /圍城|凍傷|冬線|坑道|霍亂|傷寒|家書|退伍|戰俘|醫護|戰損/.test(text)
  ) {
    return ILLUSTRATION_PATHS.ev_winter_siege;
  }
  // 4. 魔法世代、穩定器過載、折界一號與風息天塹
  if (
    id.includes('magic') ||
    id.includes('four_gen') ||
    id.includes('zephyr') ||
    id.includes('fold') ||
    id.includes('stabilizer') ||
    id.includes('victor_0') ||
    /魔法|四代|折界|天塹|空運|穩定器|空間|極光|空降/.test(text)
  ) {
    return ILLUSTRATION_PATHS.ev_zephyr_magic;
  }
  // 5. 後方街頭、麵包配給、廣場演說、青年黨清洗與通膨擠兌
  if (
    id.includes('grain_low') ||
    id.includes('stability_low') ||
    id.includes('purge') ||
    id.includes('grey_0') ||
    id.includes('inflation_run') ||
    id.includes('becker_05') ||
    id.includes('lost_city_panic') ||
    /暴動|罷工|清洗|廣場|火炬|搶購|擠兌|避難|街頭|麵包|暗殺|報館/.test(text)
  ) {
    return ILLUSTRATION_PATHS.ev_street_unrest;
  }
  // 6. 議會表決、糧帳、公債與財政商會
  if (
    id.includes('parliament') ||
    id.includes('grain') ||
    id.includes('barton') ||
    id.includes('truce') ||
    id.includes('census') ||
    id.includes('bread') ||
    id.includes('strike') ||
    id.includes('inflation') ||
    id.includes('anxi_01') ||
    id.includes('anxi_04') ||
    id.includes('anxi_06') ||
    id.includes('becker_01') ||
    id.includes('becker_06') ||
    id.includes('hagen_03') ||
    id.includes('hagen_05') ||
    /議會|糧|配給|密談|戶籍|徵兵|通膨|商會|黑市|民生|公債|貨幣|帳冊/.test(text)
  ) {
    return ILLUSTRATION_PATHS.ev_parliament_crisis;
  }
  // 7. 裝甲列車、鐵路突破與前線戰役
  if (
    id.includes('rail') ||
    id.includes('bridge') ||
    id.includes('armor') ||
    id.includes('dreva') ||
    id.includes('sofiavia') ||
    id.includes('nongpa') ||
    id.includes('oil') ||
    id.includes('push') ||
    id.includes('lucas_0') ||
    id.includes('anxi_02') ||
    /鐵路|橋|裝甲|戰線|援軍|反撲|油罐|突擊|決戰|列車|油庫/.test(text)
  ) {
    return ILLUSTRATION_PATHS.ev_armored_front;
  }
  return ILLUSTRATION_PATHS.ev_war_decree;
}

export function getEndingIllustrationUrl(endingId) {
  return VICTORY_ENDINGS.has(endingId)
    ? ILLUSTRATION_PATHS.end_victory
    : ILLUSTRATION_PATHS.end_catastrophe;
}

export function getWargameBannerUrl(kind = 'setup') {
  if (kind === 'victory_rep' || kind === 'victory_coa') return ILLUSTRATION_PATHS.end_victory;
  if (kind === 'defeat') return ILLUSTRATION_PATHS.end_catastrophe;
  return ILLUSTRATION_PATHS.ev_armored_front;
}
