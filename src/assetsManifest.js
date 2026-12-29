// v7.0 多資源美術資產清單（立繪、事件插畫與終局橫幅）
// 全部採相對路徑 ./assets/...，同時相容 GitHub Pages 與 Electron app:// 協議

export const PORTRAIT_PATHS = {
  // 已生成之 7 位《東大陸輕戰棋》名將油畫立繪
  cmd_lucas: './assets/portraits/cmd_lucas.jpg',
  cmd_victor: './assets/portraits/cmd_victor.jpg',
  cmd_hawke: './assets/portraits/cmd_hawke.jpg',
  cmd_arnold: './assets/portraits/cmd_arnold.jpg',
  cmd_lorenz: './assets/portraits/cmd_lorenz.jpg',
  cmd_soren: './assets/portraits/cmd_soren.jpg',
  cmd_lynn: './assets/portraits/cmd_lynn.jpg',
  // 已生成之執政流派領袖油畫立繪（其餘 4 位待配額重置或手動補圖後取消註解即可自動啟用）
  // cmd_admiral: './assets/portraits/cmd_admiral.jpg',
  doc_technocrat: './assets/portraits/doc_technocrat.jpg'
  // doc_youth: './assets/portraits/doc_youth.jpg',
  // doc_military: './assets/portraits/doc_military.jpg',
  // doc_chamber: './assets/portraits/doc_chamber.jpg'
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
  if (
    id.includes('magic') ||
    id.includes('four_gen') ||
    id.includes('zephyr') ||
    id.includes('fold') ||
    id.includes('stabilizer') ||
    /魔法|四代|折界|天塹|空運|穩定器|空間/.test(text)
  ) {
    return ILLUSTRATION_PATHS.ev_zephyr_magic;
  }
  if (
    id.includes('parliament') ||
    id.includes('grain') ||
    id.includes('barton') ||
    id.includes('truce') ||
    id.includes('greygull') ||
    id.includes('census') ||
    id.includes('bread') ||
    id.includes('strike') ||
    id.includes('inflation') ||
    /議會|糧|配給|密談|戶籍|徵兵|罷工|通膨|商會|黑市|民生/.test(text)
  ) {
    return ILLUSTRATION_PATHS.ev_parliament_crisis;
  }
  if (
    id.includes('rail') ||
    id.includes('bridge') ||
    id.includes('armor') ||
    id.includes('dreva') ||
    id.includes('sofiavia') ||
    id.includes('nongpa') ||
    id.includes('oil') ||
    id.includes('push') ||
    id.includes('siege') ||
    id.includes('winter') ||
    /鐵路|橋|裝甲|戰線|援軍|反撲|油罐|圍城|突擊|決戰|艦隊|海/.test(text)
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
