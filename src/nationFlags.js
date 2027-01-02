// 十六國離線向量 SVG 國旗與紋章庫（3:2 比例，零外部資源、零重複 SVG ID）
// 4 國原著正史旗（canon: true）＋ 12 國依主體族群、政體與地圖色票原創設計（canon: false）

export const NATION_FLAGS = Object.freeze({
  lianggusi: {
    id: 'lianggusi',
    name: '兩姑寺共和國',
    title: '藍白雙星旗',
    canon: true,
    description: '原著正史旗：上下普魯士藍帶與寬幅白帶，中央並列兩枚深藍五角星，象徵二納與殷東雙子星工業核心與白族「新生之地」。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#f8fafc"/><rect width="60" height="10" fill="#1d4ed8"/><rect y="30" width="60" height="10" fill="#1d4ed8"/><rect y="10" width="60" height="1.2" fill="#93c5fd"/><rect y="28.8" width="60" height="1.2" fill="#93c5fd"/><polygon points="21.5,14 23.0,18.4 27.6,18.4 23.9,21.1 25.3,25.5 21.5,22.8 17.7,25.5 19.1,21.1 15.4,18.4 20.0,18.4" fill="#1e3a8a"/><polygon points="38.5,14 40.0,18.4 44.6,18.4 40.9,21.1 42.3,25.5 38.5,22.8 34.7,25.5 36.1,21.1 32.4,18.4 37.0,18.4" fill="#1e3a8a"/></svg>',
  },
  empire: {
    id: 'empire',
    name: '染柒帝國',
    title: '青銅雙頭鷹旗',
    canon: true,
    description: '原著正史旗：深帝王紫旗面配青銅金上下邊條，中央為對稱展翼之青銅雙頭鷹與胸盾，象徵百年中央皇權與東西大陸宗主威儀。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#2e1065"/><rect width="60" height="3.2" fill="#d97706"/><rect y="36.8" width="60" height="3.2" fill="#d97706"/><rect y="3.2" width="60" height="0.8" fill="#fef08a"/><rect y="36" width="60" height="0.8" fill="#fef08a"/><path d="M30 13.5 L26 11.5 L23 13 L25 14.5 L23.5 15.5 L27 16 L24 17.5 L15 13 L12.5 16.5 L19 19 L14 20.5 L16 23 L21.5 22 L18.5 25 L21.5 26.5 L26 24 L24.5 29.5 L27.5 31 L30 28.5 L32.5 31 L35.5 29.5 L34 24 L38.5 26.5 L41.5 25 L38.5 22 L44 23 L46 20.5 L41 19 L47.5 16.5 L45 13 L36 17.5 L33 16 L36.5 15.5 L35 14.5 L37 13 L34 11.5 Z" fill="#d97706" stroke="#fde68a" stroke-width="0.6" stroke-linejoin="round"/><path d="M26.5 17.8 h7 v5.2 c0 2.6-3.5 4.4-3.5 4.4 s-3.5-1.8-3.5-4.4 z" fill="#4c1d95" stroke="#fde68a" stroke-width="0.8"/><path d="M30 19.2 l1.4 2.4 -1.4 2.4 -1.4-2.4 z" fill="#f59e0b"/><path d="M25.5 11.2 L26.5 9.2 L27.5 10.6 L28.5 9 L29 11.2 Z M31 11.2 L31.5 9 L32.5 10.6 L33.5 9.2 L34.5 11.2 Z" fill="#fde047"/></svg>',
  },
  rilef: {
    id: 'rilef',
    name: '黎萊弗',
    title: '綠底金穗旗',
    canon: true,
    description: '原著正史旗：翡翠深綠旗面配金邊內框，中央交叉金黃雙麥穗束，象徵禾族世居之東大陸平原糧倉與大公國豐饒傳統。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#065f46"/><rect x="3" y="3" width="54" height="34" fill="none" stroke="#eab308" stroke-width="1.2"/><path d="M22 30 Q26 22 34 10" fill="none" stroke="#facc15" stroke-width="1.6" stroke-linecap="round"/><path d="M38 30 Q34 22 26 10" fill="none" stroke="#facc15" stroke-width="1.6" stroke-linecap="round"/><g fill="#fde047"><ellipse cx="29.5" cy="14" rx="2.1" ry="1.1" transform="rotate(-35 29.5 14)"/><ellipse cx="26.5" cy="17.5" rx="2.2" ry="1.1" transform="rotate(-35 26.5 17.5)"/><ellipse cx="24.2" cy="21.5" rx="2.2" ry="1.1" transform="rotate(-35 24.2 21.5)"/><ellipse cx="22.8" cy="25.5" rx="2.1" ry="1.1" transform="rotate(-35 22.8 25.5)"/><ellipse cx="30.5" cy="14" rx="2.1" ry="1.1" transform="rotate(35 30.5 14)"/><ellipse cx="33.5" cy="17.5" rx="2.2" ry="1.1" transform="rotate(35 33.5 17.5)"/><ellipse cx="35.8" cy="21.5" rx="2.2" ry="1.1" transform="rotate(35 35.8 21.5)"/><ellipse cx="37.2" cy="25.5" rx="2.1" ry="1.1" transform="rotate(35 37.2 25.5)"/></g><circle cx="30" cy="24.5" r="2.2" fill="#eab308" stroke="#064e3b" stroke-width="0.7"/></svg>',
  },
  nongpa: {
    id: 'nongpa',
    name: '農帕',
    title: '雙劍日輪紅徽旗',
    canon: true,
    description: '原著正史旗：深青碧中央旗面配左右赤紅直邊，中置金邊赤紅日輪與斜交銀金雙劍，對應薩拉托兵站軍徽與紅旗正規軍威望。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#115e59"/><rect width="9" height="40" fill="#991b1b"/><rect x="51" width="9" height="40" fill="#991b1b"/><rect x="9" width="1.2" height="40" fill="#facc15"/><rect x="49.8" width="1.2" height="40" fill="#facc15"/><circle cx="30" cy="20" r="8.8" fill="#dc2626" stroke="#facc15" stroke-width="1.3"/><path d="M18.5 30.5 L40.5 9.5 L42 11 L20 32 Z" fill="#f8fafc" stroke="#451a03" stroke-width="0.4"/><path d="M41.5 30.5 L19.5 9.5 L18 11 L40 32 Z" fill="#f8fafc" stroke="#451a03" stroke-width="0.4"/><path d="M19 25.5 L24.5 31 M41 25.5 L35.5 31" stroke="#facc15" stroke-width="2" stroke-linecap="round"/><circle cx="30" cy="20" r="2.8" fill="#fef08a"/></svg>',
  },
  vitifania: {
    id: 'vitifania',
    name: '維提方亞',
    title: '銀絲菱紋旗',
    canon: false,
    description: '原創設計：深桑葚紫紅底色配粉銀雙線菱格，中央織入銀白絲結紋，致意絲族城邦貴族與索菲維亞紡織文化。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#831843"/><rect width="60" height="4" fill="#be185d"/><rect y="36" width="60" height="4" fill="#be185d"/><polygon points="30,6 49,20 30,34 11,20" fill="none" stroke="#f9a8d4" stroke-width="1.4"/><polygon points="30,11 41,20 30,29 19,20" fill="#500724" stroke="#fdf2f8" stroke-width="1"/><path d="M23 20 Q30 13 37 20 Q30 27 23 20 Z" fill="none" stroke="#f9a8d4" stroke-width="1.2"/><circle cx="30" cy="20" r="2.4" fill="#fce7f3"/></svg>',
  },
  hilotina: {
    id: 'hilotina',
    name: '希洛蒂納',
    title: '青空展翼峰旗',
    canon: false,
    description: '原創設計：青藍高空與深青鋸齒雪嶺相映，中央為銀白展開羽翼，象徵翼族聯邦山地城邦與風息天塹制空傳統。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#0891b2"/><polygon points="0,40 0,29 12,22 22,28 30,19 38,28 48,22 60,29 60,40" fill="#164e63"/><polyline points="0,29 12,22 22,28 30,19 38,28 48,22 60,29" fill="none" stroke="#cffafe" stroke-width="1"/><path d="M30 16 C25 9 16 9 12 12 C16 14 21 15 26 19 C22 18 18 18.5 16 20 C21 20.5 26 21 30 24 C34 21 39 20.5 44 20 C42 18.5 38 18 34 19 C39 15 44 14 48 12 C44 9 35 9 30 16 Z" fill="#f0f9ff" stroke="#0e7490" stroke-width="0.6"/></svg>',
  },
  federation: {
    id: 'federation',
    name: '艾達旦聯邦',
    title: '北洋星環合眾旗',
    canon: false,
    description: '原創設計：深北洋板岩藍配銀灰雙線水平帶，六枚銀星環繞中央北極羅盤星，象徵多元人族與北部魔族和平共存的合眾議會。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#1e293b"/><rect y="5" width="60" height="2" fill="#94a3b8"/><rect y="33" width="60" height="2" fill="#94a3b8"/><circle cx="30" cy="20" r="10.2" fill="none" stroke="#cbd5e1" stroke-width="0.9" stroke-dasharray="2.4 2"/><polygon points="30,12.5 31.8,18.2 37.5,20 31.8,21.8 30,27.5 28.2,21.8 22.5,20 28.2,18.2" fill="#e2e8f0"/><circle cx="30" cy="9.8" r="1.4" fill="#f8fafc"/><circle cx="38.8" cy="14.9" r="1.4" fill="#f8fafc"/><circle cx="38.8" cy="25.1" r="1.4" fill="#f8fafc"/><circle cx="30" cy="30.2" r="1.4" fill="#f8fafc"/><circle cx="21.2" cy="25.1" r="1.4" fill="#f8fafc"/><circle cx="21.2" cy="14.9" r="1.4" fill="#f8fafc"/></svg>',
  },
  nanbanshi: {
    id: 'nanbanshi',
    name: '南班時',
    title: '琥珀磐冠旗',
    canon: false,
    description: '原創設計：琥珀赭與玄武岩灰上下雙色分割，中央為金色三峰石冠垛口，象徵磐族山地王國穩固如磐的高原主權。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="22" fill="#b45309"/><rect y="22" width="60" height="18" fill="#292524"/><rect y="21.2" width="60" height="1.6" fill="#fbbf24"/><path d="M18 28 L18 18 L22 18 L22 14 L26 14 L26 17 L28 17 L28 11 L32 11 L32 17 L34 17 L34 14 L38 14 L38 18 L42 18 L42 28 Z" fill="#f59e0b" stroke="#fef3c7" stroke-width="0.7" stroke-linejoin="round"/><rect x="27" y="21" width="6" height="7" fill="#292524"/></svg>',
  },
  ansas: {
    id: 'ansas',
    name: '安薩思',
    title: '鐵壁棱堡盾旗',
    canon: false,
    description: '原創設計：深高原森綠配翠綠 V 形臂章，中央鑲嵌鋼銀星形棱堡要塞盾，呼應磐族堅守不失的要塞公國地位。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#14532d"/><polygon points="0,0 13,0 30,20 13,40 0,40" fill="#166534"/><polyline points="12,0 30,20 12,40" fill="none" stroke="#22c55e" stroke-width="2.2"/><polygon points="36,10 39,14.5 44.5,14 42,19 46,22.5 41,25 40,30.5 36,27.5 32,30.5 31,25 26,22.5 30,19 27.5,14 33,14.5" fill="#cbd5e1" stroke="#052e16" stroke-width="0.9"/><polygon points="36,14 39.5,20 36,25 32.5,20" fill="#22c55e"/></svg>',
  },
  ulikedi: {
    id: 'ulikedi',
    name: '烏利克地',
    title: '銘印雙環旗',
    canon: false,
    description: '原創設計：深橄欖與淺苔白三直條，中央為銘族幾何方印與同心雙環，象徵過目不忘之銘族內陸共和邦聯與契約紀錄傳統。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#365314"/><rect x="18" width="24" height="40" fill="#ecfccb"/><rect x="18" width="1.2" height="40" fill="#a3e635"/><rect x="40.8" width="1.2" height="40" fill="#a3e635"/><rect x="22.5" y="12.5" width="15" height="15" rx="1.5" fill="none" stroke="#365314" stroke-width="1.6"/><circle cx="30" cy="20" r="4.8" fill="none" stroke="#65a30d" stroke-width="1.5"/><circle cx="30" cy="20" r="1.8" fill="#365314"/></svg>',
  },
  shangwangtuo: {
    id: 'shangwangtuo',
    name: '尚旺脫',
    title: '金帆羅盤旗',
    canon: false,
    description: '原創設計：深海湛藍底色配白金雙波浪底紋，中央揚起金帆與察族瞳目羅盤，代表南方通商城邦同盟的遠見與航運網絡。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#1e3a8a"/><path d="M0 30 Q7.5 26 15 30 T30 30 T45 30 T60 30 V40 H0 Z" fill="#1d4ed8"/><path d="M0 30 Q7.5 26 15 30 T30 30 T45 30 T60 30" fill="none" stroke="#dbeafe" stroke-width="1.2"/><path d="M0 34.5 Q7.5 31 15 34.5 T30 34.5 T45 34.5 T60 34.5" fill="none" stroke="#93c5fd" stroke-width="0.9"/><path d="M30 7 L30 26 L42 26 Q38 15 30 7 Z" fill="#facc15"/><path d="M28 11 L28 26 L19 26 Q21 17 28 11 Z" fill="#fef08a"/><path d="M24 20 Q30 16.5 36 20 Q30 23.5 24 20 Z" fill="none" stroke="#1e3a8a" stroke-width="1"/><circle cx="30" cy="20" r="1.4" fill="#1e3a8a"/></svg>',
  },
  huajia: {
    id: 'huajia',
    name: '花加',
    title: '八瓣芳華旗',
    canon: false,
    description: '原創設計：深藥草紫配淡薰衣草上下邊飾，中央盛開金蕊八瓣芳草花，呼應香族擅辨百草與藥理之南方城市政權。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#581c87"/><rect width="60" height="3.5" fill="#d8b4fe"/><rect y="36.5" width="60" height="3.5" fill="#d8b4fe"/><g transform="translate(30 20)" fill="#f3e8ff" stroke="#7e22ce" stroke-width="0.5"><ellipse rx="2.4" ry="7.8" cy="-4.2"/><ellipse rx="2.4" ry="7.8" cy="-4.2" transform="rotate(45)"/><ellipse rx="2.4" ry="7.8" cy="-4.2" transform="rotate(90)"/><ellipse rx="2.4" ry="7.8" cy="-4.2" transform="rotate(135)"/><ellipse rx="2.4" ry="7.8" cy="-4.2" transform="rotate(180)"/><ellipse rx="2.4" ry="7.8" cy="-4.2" transform="rotate(225)"/><ellipse rx="2.4" ry="7.8" cy="-4.2" transform="rotate(270)"/><ellipse rx="2.4" ry="7.8" cy="-4.2" transform="rotate(315)"/></g><circle cx="30" cy="20" r="3.4" fill="#facc15" stroke="#581c87" stroke-width="0.8"/></svg>',
  },
  hupeng: {
    id: 'hupeng',
    name: '胡澎',
    title: '赤橙金弦徽旗',
    canon: false,
    description: '原創設計：玄鐵棕上下邊帶與暖陶赤橙主旗面，配細金雙線與深銅菱形紋章盾，盾內刻繪對稱三弦聲徽，體現維羅特南方商市與聲族情報傳訊網絡。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#c2410c"/><rect width="60" height="5.5" fill="#1c1917"/><rect y="34.5" width="60" height="5.5" fill="#1c1917"/><rect y="5.5" width="60" height="1.2" fill="#fbbf24"/><rect y="33.3" width="60" height="1.2" fill="#fbbf24"/><polygon points="30,8.5 42.5,20 30,31.5 17.5,20" fill="#292524" stroke="#f59e0b" stroke-width="1.3"/><polygon points="30,11.2 39.2,20 30,28.8 20.8,20" fill="none" stroke="#fde68a" stroke-width="0.6" opacity="0.7"/><g stroke="#fbbf24" stroke-linecap="round"><line x1="30" y1="14" x2="30" y2="26" stroke-width="1.8"/><line x1="26.2" y1="16.2" x2="26.2" y2="23.8" stroke-width="1.4"/><line x1="33.8" y1="16.2" x2="33.8" y2="23.8" stroke-width="1.4"/></g><polygon points="30,24.6 32.4,26.6 30,28.2 27.6,26.6" fill="#fde047"/></svg>',
  },
  russ: {
    id: 'russ',
    name: '俄尼西亞',
    title: '霜鐵十字旗',
    canon: false,
    description: '原創設計：極地深藍底色與白邊冰藍北歐軍事十字，十字交心嵌六角霜晶星，展現霜族北境軍事督軍體制的嚴寒紀律。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#0c4a6e"/><rect x="16" width="10" height="40" fill="#f0f9ff"/><rect y="15" width="60" height="10" fill="#f0f9ff"/><rect x="18" width="6" height="40" fill="#38bdf8"/><rect y="17" width="60" height="6" fill="#38bdf8"/><g transform="translate(21 20)" stroke="#0c4a6e" stroke-width="1.1" stroke-linecap="round"><line y1="-4.8" y2="4.8"/><line x1="-4.2" y1="-2.4" x2="4.2" y2="2.4"/><line x1="4.2" y1="-2.4" x2="-4.2" y2="2.4"/><circle r="1.4" fill="#f0f9ff" stroke="none"/></g></svg>',
  },
  gesh: {
    id: 'gesh',
    name: '格什',
    title: '金頂山口堡旗',
    canon: false,
    description: '原創設計：極北金黃天際與板岩灰峭壁山形分區，中央矗立石造關隘烽塔，象徵霜族北方山口堡壘領的咽喉守望。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#eab308"/><polygon points="0,40 0,25 18,13 30,22 42,13 60,25 60,40" fill="#1e293b"/><polyline points="0,25 18,13 30,22 42,13 60,25" fill="none" stroke="#f8fafc" stroke-width="1.1"/><rect x="25.5" y="13" width="9" height="19" fill="#334155" stroke="#fde047" stroke-width="0.9"/><path d="M24 13 h12 v-3.2 h-2.4 v1.5 h-2.2 v-1.5 h-2.8 v1.5 h-2.2 v-1.5 h-2.4 z" fill="#fde047"/><rect x="28.3" y="17.5" width="3.4" height="5" fill="#facc15"/></svg>',
  },
  ranan: {
    id: 'ranan',
    name: '然安',
    title: '瀾濤群島旗',
    canon: false,
    description: '原創設計：深海靛藍與珊瑚粉紅海平線相接，下綴雪白雙濤，上方懸浮三顆金星，象徵瀾族東南港市與群島自由邦。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#1e1b4b"/><rect y="22" width="60" height="5.5" fill="#ec4899"/><path d="M0 29.5 Q7.5 26 15 29.5 T30 29.5 T45 29.5 T60 29.5 V40 H0 Z" fill="#0e7490"/><path d="M0 29.5 Q7.5 26 15 29.5 T30 29.5 T45 29.5 T60 29.5" fill="none" stroke="#f8fafc" stroke-width="1.2"/><path d="M0 34.5 Q7.5 31.5 15 34.5 T30 34.5 T45 34.5 T60 34.5" fill="none" stroke="#fbcfe8" stroke-width="1"/><polygon points="20,9.5 20.9,12.1 23.6,12.1 21.4,13.7 22.2,16.3 20,14.7 17.8,16.3 18.6,13.7 16.4,12.1 19.1,12.1" fill="#fde047"/><polygon points="30,6.5 31.1,9.6 34.4,9.6 31.7,11.5 32.7,14.6 30,12.7 27.3,14.6 28.3,11.5 25.6,9.6 28.9,9.6" fill="#fde047"/><polygon points="40,9.5 40.9,12.1 43.6,12.1 41.4,13.7 42.2,16.3 40,14.7 37.8,16.3 38.6,13.7 36.4,12.1 39.1,12.1" fill="#fde047"/></svg>',
  },
});

// 戰棋專屬陣營聯合軍旗（不混入 16 國 NATION_FLAGS，供反白族聯軍獨立識別）
export const FACTION_FLAGS = Object.freeze({
  coalition: {
    id: 'coalition',
    name: '反白族聯軍',
    title: '星盾十字旗',
    canon: false,
    description: '戰棋聯軍原創軍旗：深靛藍底色融合左右暗紫（染柒帝國）與深青碧（農帕／東方諸邦）分區，疊加銀邊金黃斜交軍事十字與鐵藍星盾雙劍，象徵跨大陸反兩姑寺軍事同盟。',
    svg: '<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="40" fill="#1e1b4b"/><polygon points="0,0 30,20 0,40" fill="#3b0764"/><polygon points="60,0 30,20 60,40" fill="#115e59"/><line x1="0" y1="0" x2="60" y2="40" stroke="#e2e8f0" stroke-width="7.2"/><line x1="60" y1="0" x2="0" y2="40" stroke="#e2e8f0" stroke-width="7.2"/><line x1="0" y1="0" x2="60" y2="40" stroke="#eab308" stroke-width="4.2"/><line x1="60" y1="0" x2="0" y2="40" stroke="#eab308" stroke-width="4.2"/><path d="M22.5 11.5 h15 v10.5 c0 5.5-7.5 9-7.5 9 s-7.5-3.5-7.5-9 z" fill="#0f172a" stroke="#facc15" stroke-width="1.4" stroke-linejoin="round"/><line x1="25.5" y1="25.2" x2="34.5" y2="16.2" stroke="#f8fafc" stroke-width="1.5" stroke-linecap="round"/><line x1="34.5" y1="25.2" x2="25.5" y2="16.2" stroke="#f8fafc" stroke-width="1.5" stroke-linecap="round"/><circle cx="25.2" cy="14.5" r="0.95" fill="#fde047"/><circle cx="27.5" cy="13.2" r="0.95" fill="#fde047"/><circle cx="30" cy="12.7" r="1.1" fill="#fde047"/><circle cx="32.5" cy="13.2" r="0.95" fill="#fde047"/><circle cx="34.8" cy="14.5" r="0.95" fill="#fde047"/></svg>',
  },
});

const FLAG_SIZE_CLASS = {
  xs: 'flag-xs',
  sm: 'flag-sm',
  md: 'flag-md',
  lg: 'flag-lg',
};

export function getNationFlagMeta(nationId) {
  return NATION_FLAGS[nationId] || FACTION_FLAGS[nationId] || null;
}

/**
 * 產出帶布紋光澤包裝之離線 SVG 國旗／聯軍軍旗 HTML
 * @param {string} nationId 國家 id 或陣營 id（如 'coalition'）
 * @param {object} [opts]
 * @param {'xs'|'sm'|'md'|'lg'} [opts.size='sm']
 * @param {string} [opts.occupiedBy] 若傳入佔領國 id，改渲染佔領國旗幟（例：'lianggusi'）
 * @param {string} [opts.className] 額外 CSS class
 * @param {boolean} [opts.decorative=true]
 */
export function renderFlagHtml(nationId, opts = {}) {
  const effectiveId = opts.occupiedBy && getNationFlagMeta(opts.occupiedBy) ? opts.occupiedBy : nationId;
  const meta = getNationFlagMeta(effectiveId);
  if (!meta) return '';
  const sizeCls = FLAG_SIZE_CLASS[opts.size] || FLAG_SIZE_CLASS.sm;
  const extraCls = opts.className ? ` ${opts.className}` : '';
  const isOccupiedOverlay = Boolean(opts.occupiedBy && opts.occupiedBy !== nationId);
  const titleText = isOccupiedOverlay
    ? `${meta.title}（佔領控制）`
    : `${meta.title}${meta.canon ? '・原著正史' : ''}`;
  const aria = opts.decorative === false
    ? ` role="img" aria-label="${titleText}"`
    : ' aria-hidden="true"';
  return `<span class="nation-flag-wrap ${sizeCls}${isOccupiedOverlay ? ' is-occupied-flag' : ''}${extraCls}" title="${titleText}"${aria}>${meta.svg}</span>`;
}
