// 《總署長的六年》v7.5 擴充條件分支事件鏈（48 張全新事件卡，強化 8 大關鍵人物線與戰局動態連鎖）
// 與 gameData.js 原有 24 張合併為總計 72 張事件卡；全數採純資料與安全夾值 helper，完整相容 JSON 序列化與 AI 觀戰。

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function clampAdd(s, key, delta) {
  s[key] = clamp(Math.round((Number(s[key]) || 0) + delta), 0, 100);
}

function addDead(s, totalDelta, repDelta = 0) {
  s.totalDead = Math.max(0, Math.round((Number(s.totalDead) || 0) + totalDelta));
  s.republicDead = Math.max(0, Math.round((Number(s.republicDead) || 0) + repDelta));
}

function softenTheater(s, theaterId, amount) {
  const th = s.theaters?.[theaterId];
  if (th && th.status !== 'controlled') {
    th.softened = clamp((th.softened || 0) + amount, 0, 60);
  }
}

export const DIRECTOR_EXTRA_EVENTS = [
  // ==================== 1. 安西技術官僚線（6 張） ====================
  {
    id: 'ev_arc_anxi_01',
    code: '人物線・安西 I',
    title: '《安西的夜審帳冊：隱形虧空與虛報糧車》',
    category: '人物線',
    dynamic: true,
    priority: 44,
    characterId: 'doc_technocrat',
    characterName: '安西',
    characterRole: '總署財政與技術官僚領袖',
    characterColor: '#38bdf8',
    arcName: '安西線',
    arcStep: 1,
    condition: (s) => s.turn >= 2 && s.turn <= 6 && !s.flags.anxiAuditStarted,
    body: '財政副署長安西深夜敲開總署大門，攤開一疊紅筆標註的鐵路貨單：前線轉運站有超過一成糧車「中途耗損」，實則流進了地方軍需處的私帳。',
    choices: [
      {
        id: 'grant_audit',
        label: '授權安西成立鐵路糧帳特別稽查組',
        tag: '鐵腕查帳',
        effectsHint: '存糧 +8、穩定 +3、軍方信任下降',
        factionTrust: { technocrat: 8, chamber: 2, military: -5, youth: -2 },
        apply: (s) => {
          s.flags.anxiAuditStarted = true;
          s.flags.anxiAuditBacked = true;
          clampAdd(s, 'grain', 8);
          clampAdd(s, 'stability', 3);
        }
      },
      {
        id: 'shelve_audit',
        label: '壓下帳冊，以「戰時特例」維護前線士氣',
        tag: '妥協維穩',
        effectsHint: '兵力 +5 萬、存糧 -4、穩定 -2',
        factionTrust: { military: 5, youth: 3, technocrat: -7 },
        apply: (s) => {
          s.flags.anxiAuditStarted = true;
          s.flags.anxiAuditBacked = false;
          s.troops += 5;
          clampAdd(s, 'grain', -4);
          clampAdd(s, 'stability', -2);
        }
      }
    ]
  },
  {
    id: 'ev_arc_anxi_02',
    code: '人物線・安西 II',
    title: '《安西的調車表：民用煤運與軍列優先權》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'doc_technocrat',
    characterName: '安西',
    characterRole: '總署財政與技術官僚領袖',
    characterColor: '#38bdf8',
    arcName: '安西線',
    arcStep: 2,
    condition: (s) => Boolean(s.flags.anxiAuditStarted) && s.turn >= 5 && s.turn <= 10,
    body: '寒潮提早南下，二納北郊供暖煤庫僅剩十二天存量。安西在議會提出精算表：若每天撥出三列軍火車次改運民煤，能避免冬夜停電與大規模罷工，但彈藥運能勢必下修。',
    choices: [
      {
        id: 'approve_coal_trains',
        label: '批准改配民煤專列，守住工業工人體溫',
        tag: '保障後方',
        effectsHint: '穩定 +8、彈藥 -5、通膨 -5%',
        factionTrust: { technocrat: 6, chamber: 5, military: -4 },
        apply: (s) => {
          s.flags.anxiRailCompromise = true;
          clampAdd(s, 'stability', 8);
          clampAdd(s, 'ammo', -5);
          s.inflation = Math.max(100, Math.round(s.inflation * 0.95));
        }
      },
      {
        id: 'keep_ammo_trains',
        label: '拒絕減班，前線砲彈一發也不能少',
        tag: '軍事優先',
        effectsHint: '彈藥 +7、穩定 -6、死難 +10 萬',
        factionTrust: { military: 6, youth: 4, technocrat: -6 },
        apply: (s) => {
          s.flags.anxiRailCompromise = false;
          clampAdd(s, 'ammo', 7);
          clampAdd(s, 'stability', -6);
          addDead(s, 10, 1);
        }
      }
    ]
  },
  {
    id: 'ev_arc_anxi_03',
    code: '人物線・安西 III',
    title: '《白水密使電報：安西的藍線停戰草案》',
    category: '人物線',
    dynamic: true,
    priority: 54,
    characterId: 'doc_technocrat',
    characterName: '安西',
    characterRole: '總署財政與技術官僚領袖',
    characterColor: '#38bdf8',
    arcName: '安西線',
    arcStep: 3,
    condition: (s) => Boolean(s.flags.anxiAuditBacked) && s.turn >= 8 && s.turn <= 14,
    body: '透過艾達旦中立銀行的轉電，安西私下草擬了一份「以油田與糧倉為藍線」的停火框架，請求總署長至少保留這條外交逃生通道，以免兩姑寺陷入無底洞消耗。',
    choices: [
      {
        id: 'keep_backchannel',
        label: '秘密批准維持密電管道，保留停火籌碼',
        tag: '理性留門',
        effectsHint: '穩定 +4、原油 +4、四代威脅 -2%',
        factionTrust: { technocrat: 7, chamber: 4, youth: -5 },
        apply: (s) => {
          s.flags.anxiBackchannel = true;
          clampAdd(s, 'stability', 4);
          clampAdd(s, 'oil', 4);
          clampAdd(s, 'magicThreat', -2);
        }
      },
      {
        id: 'burn_draft',
        label: '當場焚毀草案，嚴禁任何對外私議停戰',
        tag: '寸步不讓',
        effectsHint: '兵力 +6 萬、彈藥 +4、穩定 -4',
        factionTrust: { youth: 7, military: 5, technocrat: -8 },
        seatShift: { youth: 2, technocrat: -2 },
        apply: (s) => {
          s.flags.anxiBackchannel = false;
          s.flags.anxiAlienated = true;
          s.troops += 6;
          clampAdd(s, 'ammo', 4);
          clampAdd(s, 'stability', -4);
        }
      }
    ]
  },
  {
    id: 'ev_arc_anxi_04',
    code: '人物線・安西 IV',
    title: '《貨幣改革爭執：配給券還是金本位公債》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'doc_technocrat',
    characterName: '安西',
    characterRole: '總署財政與技術官僚領袖',
    characterColor: '#38bdf8',
    arcName: '安西線',
    arcStep: 4,
    condition: (s) => s.turn >= 10 && s.inflation >= 260 && !s.flags.anxiCurrencyDone,
    body: '隨著戰時印刷廠晝夜狂轉，二納市麵粉價格已翻了數倍。安西警告若不以新式「配給定價券」凍結黑市，財政信用將於半年內徹底雪崩。',
    choices: [
      {
        id: 'ration_scrip_reform',
        label: '推行定價配給券並重罰囤積商',
        tag: '控價穩市',
        effectsHint: '通膨 -20%、存糧 +5、穩定 +3',
        factionTrust: { technocrat: 6, youth: 2, chamber: -5 },
        apply: (s) => {
          s.flags.anxiCurrencyDone = true;
          s.inflation = Math.max(100, Math.round(s.inflation * 0.8));
          clampAdd(s, 'grain', 5);
          clampAdd(s, 'stability', 3);
        }
      },
      {
        id: 'print_war_notes',
        label: '繼續增發戰時紙幣，緊急換購外洋物資',
        tag: '飲鴆止渴',
        effectsHint: '原油 +8、彈藥 +6、通膨 +30%',
        factionTrust: { military: 4, chamber: 3, technocrat: -7 },
        apply: (s) => {
          s.flags.anxiCurrencyDone = true;
          clampAdd(s, 'oil', 8);
          clampAdd(s, 'ammo', 6);
          s.inflation = Math.round(s.inflation * 1.3);
        }
      }
    ]
  },
  {
    id: 'ev_arc_anxi_05',
    code: '人物線・安西 V',
    title: '《安西遞交辭呈：誰來替死難者簽字》',
    category: '人物線',
    dynamic: true,
    priority: 56,
    characterId: 'doc_technocrat',
    characterName: '安西',
    characterRole: '總署財政與技術官僚領袖',
    characterColor: '#38bdf8',
    arcName: '安西線',
    arcStep: 5,
    condition: (s) => s.turn >= 13 && (Boolean(s.flags.anxiAlienated) || s.totalDead >= 1200) && !s.flags.anxiResignResolved,
    body: '戰報累積的死難數字突破千萬大關。安西將公章整齊放在總署長桌上，平靜地說：「如果帳本只剩下一條不斷膨脹的屍體欄位，我不願再當那隻握筆的手。」',
    choices: [
      {
        id: 'plead_anxi_stay',
        label: '許諾戰後重建由技術派主導，懇請留任',
        tag: '挽留樑柱',
        effectsHint: '穩定 +9、存糧 +4、彈藥 -3',
        factionTrust: { technocrat: 10, chamber: 3, youth: -4 },
        apply: (s) => {
          s.flags.anxiResignResolved = true;
          s.flags.anxiStayed = true;
          clampAdd(s, 'stability', 9);
          clampAdd(s, 'grain', 4);
          clampAdd(s, 'ammo', -3);
        }
      },
      {
        id: 'accept_resignation',
        label: '批準辭職，改由戰時動員官接管財政署',
        tag: '全面激進',
        effectsHint: '彈藥 +8、穩定 -7、青年黨 +2 席',
        factionTrust: { youth: 6, military: 5, technocrat: -10 },
        seatShift: { youth: 2, technocrat: -2 },
        apply: (s) => {
          s.flags.anxiResignResolved = true;
          s.flags.anxiStayed = false;
          clampAdd(s, 'ammo', 8);
          clampAdd(s, 'stability', -7);
        }
      }
    ]
  },
  {
    id: 'ev_arc_anxi_06',
    code: '人物線・安西 VI',
    title: '《雙子星地下糧庫解密：安西的最後底牌》',
    category: '人物線',
    dynamic: true,
    priority: 58,
    characterId: 'doc_technocrat',
    characterName: '安西',
    characterRole: '總署財政與技術官僚領袖',
    characterColor: '#38bdf8',
    arcName: '安西線',
    arcStep: 6,
    condition: (s) => Boolean(s.flags.anxiStayed) && s.turn >= 17 && !s.flags.anxiReserveOpened,
    body: '就在全國糧情最危急的關頭，安西解封了他早在開戰第一年便秘密儲備的「二納廢礦戰略麥倉」鑰匙，足以替雙子星撐過最嚴酷的決戰冬季。',
    choices: [
      {
        id: 'distribute_to_cities',
        label: '全部發放給雙子星市民與工礦家庭',
        tag: '拯救民生',
        effectsHint: '存糧 +14、穩定 +10、通膨 -10%',
        factionTrust: { technocrat: 8, chamber: 5 },
        apply: (s) => {
          s.flags.anxiReserveOpened = true;
          clampAdd(s, 'grain', 14);
          clampAdd(s, 'stability', 10);
          s.inflation = Math.max(100, Math.round(s.inflation * 0.9));
        }
      },
      {
        id: 'reserve_for_army',
        label: '優先補充遠征軍口糧與後勤轉運',
        tag: '支援決戰',
        effectsHint: '存糧 +10、兵力 +8 萬、穩定 +4',
        factionTrust: { military: 7, technocrat: 2 },
        apply: (s) => {
          s.flags.anxiReserveOpened = true;
          clampAdd(s, 'grain', 10);
          s.troops += 8;
          clampAdd(s, 'stability', 4);
        }
      }
    ]
  },

  // ==================== 2. 格雷青年黨激進線（6 張） ====================
  {
    id: 'ev_arc_grey_01',
    code: '人物線・格雷 I',
    title: '《格雷的廣場演說：學生志願軍請纓》',
    category: '人物線',
    dynamic: true,
    priority: 43,
    characterId: 'doc_youth',
    characterName: '格雷',
    characterRole: '青年黨主席',
    characterColor: '#fb923c',
    arcName: '格雷線',
    arcStep: 1,
    condition: (s) => s.turn >= 2 && s.turn <= 6 && !s.flags.greySpeechDone,
    body: '青年黨主席格雷在二納鋼鐵廣場召集五萬名年輕工人與大學生，高舉紅旗要求立刻組編「鐵血青年突擊營」開赴前線，並呼籲罷免猶豫不決的溫和派議員。',
    choices: [
      {
        id: 'commission_youth_corps',
        label: '授予軍旗組建志願營，導向正規軍紀',
        tag: '吸收動員',
        effectsHint: '兵力 +10 萬、穩定 +3、青年黨 +2 席',
        factionTrust: { youth: 8, military: 3, technocrat: -5 },
        seatShift: { youth: 2, technocrat: -2 },
        apply: (s) => {
          s.flags.greySpeechDone = true;
          s.flags.greyEmpowered = true;
          s.troops += 10;
          clampAdd(s, 'stability', 3);
        }
      },
      {
        id: 'send_students_to_factories',
        label: '勸返校園與兵工廠，禁止未受訓青年上戰場',
        tag: '保護人才',
        effectsHint: '彈藥 +6、原油 +3、青年黨不滿',
        factionTrust: { technocrat: 6, chamber: 4, youth: -7 },
        apply: (s) => {
          s.flags.greySpeechDone = true;
          s.flags.greyEmpowered = false;
          clampAdd(s, 'ammo', 6);
          clampAdd(s, 'oil', 3);
        }
      }
    ]
  },
  {
    id: 'ev_arc_grey_02',
    code: '人物線・格雷 II',
    title: '《街頭清洗名單：異議學者的深夜逮捕》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'doc_youth',
    characterName: '格雷',
    characterRole: '青年黨主席',
    characterColor: '#fb923c',
    arcName: '格雷線',
    arcStep: 2,
    condition: (s) => s.turn >= 5 && s.turn <= 11 && !s.flags.greyListDone,
    body: '格雷向警察廳遞交一份涵蓋七十名大學教授與反戰編輯的「潛在叛國名單」，聲稱唯有徹底肅清後方雜音才能讓兵工廠滿載運轉。',
    choices: [
      {
        id: 'endorse_arrests',
        label: '默許青年黨執法，換取全面宣傳動員',
        tag: '高壓整肅',
        effectsHint: '彈藥 +6、穩定 -4、四代威脅 -1%',
        factionTrust: { youth: 8, military: 2, technocrat: -8, chamber: -4 },
        apply: (s) => {
          s.flags.greyListDone = true;
          s.flags.greyTerror = true;
          clampAdd(s, 'ammo', 6);
          clampAdd(s, 'stability', -4);
          clampAdd(s, 'magicThreat', -1);
          addDead(s, 5, 0);
        }
      },
      {
        id: 'block_arrests',
        label: '下令釋放學者，嚴禁黨衛隊私自抓人',
        tag: '守住法治',
        effectsHint: '穩定 +6、技術與商會信任大增',
        factionTrust: { technocrat: 7, chamber: 6, youth: -8 },
        apply: (s) => {
          s.flags.greyListDone = true;
          s.flags.greyTerror = false;
          clampAdd(s, 'stability', 6);
        }
      }
    ]
  },
  {
    id: 'ev_arc_grey_03',
    code: '人物線・格雷 III',
    title: '《報館戒嚴令：戰報傷亡是否公開？》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'doc_youth',
    characterName: '格雷',
    characterRole: '青年黨主席',
    characterColor: '#fb923c',
    arcName: '格雷線',
    arcStep: 3,
    condition: (s) => s.turn >= 8 && s.totalDead >= 200 && !s.flags.greyPressDone,
    body: '前線傷亡名單愈來愈長，幾家獨立報社開始刊登陣亡撫卹延期調查。格雷要求總署頒布永久戰時新聞戒嚴令，所有數據一律經青年黨審稿。',
    choices: [
      {
        id: 'impose_censorship',
        label: '實施全面新聞管制，只發布捷報與榮譽榜',
        tag: '掩蓋真相',
        effectsHint: '穩定 +7、青年黨 +2 席、通膨 +10%',
        factionTrust: { youth: 7, military: 3, technocrat: -6 },
        seatShift: { youth: 2, chamber: -2 },
        apply: (s) => {
          s.flags.greyPressDone = true;
          clampAdd(s, 'stability', 7);
          s.inflation = Math.round(s.inflation * 1.1);
        }
      },
      {
        id: 'partial_transparency',
        label: '保留陣亡公佈與撫卹對帳，贏得民間信任',
        tag: '有限公開',
        effectsHint: '穩定 +2、存糧 -3、通膨 -5%',
        factionTrust: { technocrat: 5, chamber: 4, youth: -5 },
        apply: (s) => {
          s.flags.greyPressDone = true;
          clampAdd(s, 'stability', 2);
          clampAdd(s, 'grain', -3);
          s.inflation = Math.max(100, Math.round(s.inflation * 0.95));
        }
      }
    ]
  },
  {
    id: 'ev_arc_grey_04',
    code: '人物線・格雷 IV',
    title: '《占領區勞工編組：格雷的激進強制方案》',
    category: '人物線',
    dynamic: true,
    priority: 54,
    characterId: 'doc_youth',
    characterName: '格雷',
    characterRole: '青年黨主席',
    characterColor: '#fb923c',
    arcName: '格雷線',
    arcStep: 4,
    condition: (s) => s.turn >= 10 && Boolean(s.flags.greyEmpowered) && !s.flags.greyLaborDone,
    body: '格雷提案將新佔領城鎮的所有青壯年強制編入「戰時築路隊」，無償修復鐵路與挖掘戰壕，以節省共和國本土兵力與糧食。',
    choices: [
      {
        id: 'forced_corps',
        label: '強行編組，加速前線工事與鐵路搶通',
        tag: '鐵血榨取',
        effectsHint: '原油 +5、彈藥 +5、索菲維亞防禦削弱、穩定 -6',
        factionTrust: { youth: 8, military: 3, technocrat: -9 },
        apply: (s) => {
          s.flags.greyLaborDone = true;
          clampAdd(s, 'oil', 5);
          clampAdd(s, 'ammo', 5);
          clampAdd(s, 'stability', -6);
          softenTheater(s, 'sofiavia', 6);
          addDead(s, 30, 0);
        }
      },
      {
        id: 'paid_conscription',
        label: '改採供餐付薪徵工，減少佔領區反抗',
        tag: '懷柔築路',
        effectsHint: '存糧 -4、穩定 +5、德雷瓦防禦削弱',
        factionTrust: { technocrat: 6, chamber: 5, youth: -5 },
        apply: (s) => {
          s.flags.greyLaborDone = true;
          clampAdd(s, 'grain', -4);
          clampAdd(s, 'stability', 5);
          softenTheater(s, 'dreva', 5);
        }
      }
    ]
  },
  {
    id: 'ev_arc_grey_05',
    code: '人物線・格雷 V',
    title: '《青年黨暗殺密報：總署大門的深夜槍聲》',
    category: '人物線',
    dynamic: true,
    priority: 56,
    characterId: 'doc_youth',
    characterName: '格雷',
    characterRole: '青年黨主席',
    characterColor: '#fb923c',
    arcName: '格雷線',
    arcStep: 5,
    condition: (s) => s.turn >= 14 && (Boolean(s.flags.greyTerror) || s.stability < 55) && !s.flags.greyPlotDone,
    body: '憲兵情報處破獲一樁針對議會溫和派幹部的襲擊圖謀，線索直指格雷親信。若不徹底處置，雙子星內部恐爆發流血黨爭。',
    choices: [
      {
        id: 'purge_grey_radicals',
        label: '逮捕激進親信，限縮青年黨武裝權力',
        tag: '整頓紀律',
        effectsHint: '穩定 +8、青年黨 -4 席、兵力 -3 萬',
        factionTrust: { technocrat: 8, chamber: 6, military: 4, youth: -12 },
        seatShift: { youth: -4, technocrat: 2, military: 2 },
        apply: (s) => {
          s.flags.greyPlotDone = true;
          s.flags.greyCoupCrushed = true;
          clampAdd(s, 'stability', 8);
          s.troops = Math.max(10, s.troops - 3);
        }
      },
      {
        id: 'cover_up_plot',
        label: '秘密調走主謀，保留格雷的群眾動員號召',
        tag: '投鼠忌器',
        effectsHint: '兵力 +8 萬、穩定 -7、青年黨 +3 席',
        factionTrust: { youth: 8, technocrat: -8, chamber: -6 },
        seatShift: { youth: 3, chamber: -3 },
        apply: (s) => {
          s.flags.greyPlotDone = true;
          s.troops += 8;
          clampAdd(s, 'stability', -7);
        }
      }
    ]
  },
  {
    id: 'ev_arc_grey_06',
    code: '人物線・格雷 VI',
    title: '《決戰之年的狂熱火炬：總動員最後衝刺》',
    category: '人物線',
    dynamic: true,
    priority: 55,
    characterId: 'doc_youth',
    characterName: '格雷',
    characterRole: '青年黨主席',
    characterColor: '#fb923c',
    arcName: '格雷線',
    arcStep: 6,
    condition: (s) => s.turn >= 18 && !s.flags.greyFinaleDone,
    body: '戰爭進入第六年，格雷親自走上殷東高爐旁的演講台，揮舞燃燒的火炬發起「最後一百天全城獻鋼運動」，誓言即使燒光最後一塊煤也要換取勝利。',
    choices: [
      {
        id: 'ignite_campaign',
        label: '全力響應獻鋼運動，催出最後一批砲彈',
        tag: '孤注一擲',
        effectsHint: '彈藥 +12、兵力 +6 萬、穩定 -6、通膨 +15%',
        factionTrust: { youth: 8, military: 5, technocrat: -5 },
        apply: (s) => {
          s.flags.greyFinaleDone = true;
          clampAdd(s, 'ammo', 12);
          s.troops += 6;
          clampAdd(s, 'stability', -6);
          s.inflation = Math.round(s.inflation * 1.15);
        }
      },
      {
        id: 'cool_down_crowd',
        label: '節制狂熱，保留鋼材維修民生管線',
        tag: '保留火種',
        effectsHint: '穩定 +8、存糧 +4、原油 +3',
        factionTrust: { technocrat: 7, chamber: 6, youth: -6 },
        apply: (s) => {
          s.flags.greyFinaleDone = true;
          clampAdd(s, 'stability', 8);
          clampAdd(s, 'grain', 4);
          clampAdd(s, 'oil', 3);
        }
      }
    ]
  },

  // ==================== 3. 哈根上將軍方線（6 張） ====================
  {
    id: 'ev_arc_hagen_01',
    code: '人物線・哈根 I',
    title: '《哈根上將的作戰桌：雙線並進還是重錘突破》',
    category: '人物線',
    dynamic: true,
    priority: 44,
    characterId: 'doc_military',
    characterName: '哈根上將',
    characterRole: '共和國統帥部總參謀長',
    characterColor: '#f87171',
    arcName: '哈根線',
    arcStep: 1,
    condition: (s) => s.turn >= 2 && s.turn <= 6 && !s.flags.hagenPlanDone,
    body: '總參謀長哈根上將把紅藍鉛筆重重插在沙盤上：「兵力不能像塗奶油一樣抹平全線！請總署長拍板，下一季彈藥究竟集中砸向西線鐵路還是東線油田？」',
    choices: [
      {
        id: 'focus_west_rail',
        label: '集中火力突破德雷瓦西線鐵路',
        tag: '西線重錘',
        effectsHint: '德雷瓦防禦 -10、彈藥 -4、軍方信任 +6',
        factionTrust: { military: 6, chamber: 2 },
        apply: (s) => {
          s.flags.hagenPlanDone = true;
          s.flags.hagenFocus = 'west';
          softenTheater(s, 'dreva', 10);
          clampAdd(s, 'ammo', -4);
        }
      },
      {
        id: 'focus_east_oil',
        label: '集中火力搶攻黑泉油田與阿爾維亞',
        tag: '東線攫油',
        effectsHint: '阿爾維亞防禦 -10、原油 +4、軍方信任 +6',
        factionTrust: { military: 6, technocrat: 2 },
        apply: (s) => {
          s.flags.hagenPlanDone = true;
          s.flags.hagenFocus = 'east';
          softenTheater(s, 'alvia', 10);
          clampAdd(s, 'oil', 4);
        }
      }
    ]
  },
  {
    id: 'ev_arc_hagen_02',
    code: '人物線・哈根 II',
    title: '《前線將領抗命：拒絕無砲火掩護的強攻》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'doc_military',
    characterName: '哈根上將',
    characterRole: '共和國統帥部總參謀長',
    characterColor: '#f87171',
    arcName: '哈根線',
    arcStep: 2,
    condition: (s) => s.turn >= 6 && s.ammo < 45 && !s.flags.hagenMutinyDone,
    body: '由於彈藥配額不足，一位師長當眾違抗衝鋒令並要求撤回整備。哈根上將震怒，主張立即交付軍法審判以儆效尤。',
    choices: [
      {
        id: 'court_martial',
        label: '支持軍法嚴懲，維持鐵血命令鏈',
        tag: '嚴酷軍紀',
        effectsHint: '兵力 -4 萬、彈藥 +6、穩定 -3',
        factionTrust: { military: 7, youth: 5, technocrat: -5 },
        apply: (s) => {
          s.flags.hagenMutinyDone = true;
          s.flags.hagenHardline = true;
          s.troops = Math.max(10, s.troops - 4);
          clampAdd(s, 'ammo', 6);
          clampAdd(s, 'stability', -3);
        }
      },
      {
        id: 'spare_commander',
        label: '改調後備訓練營，順勢檢討前線補彈',
        tag: '保全老兵',
        effectsHint: '穩定 +5、兵力 +3 萬、軍方略感不快',
        factionTrust: { technocrat: 5, chamber: 3, military: -4 },
        apply: (s) => {
          s.flags.hagenMutinyDone = true;
          clampAdd(s, 'stability', 5);
          s.troops += 3;
        }
      }
    ]
  },
  {
    id: 'ev_arc_hagen_03',
    code: '人物線・哈根 III',
    title: '《軍工優先權爭奪：哈根拍桌議會大廳》',
    category: '人物線',
    dynamic: true,
    priority: 53,
    characterId: 'doc_military',
    characterName: '哈根上將',
    characterRole: '共和國統帥部總參謀長',
    characterColor: '#f87171',
    arcName: '哈根線',
    arcStep: 3,
    condition: (s) => s.turn >= 9 && s.turn <= 15 && !s.flags.hagenBudgetDone,
    body: '哈根上將率領十二名參謀走進議會旁聽席，直言民間汽車與家電廠佔用太多熟練技工，要求總署強制徵收三成民用產能改造砲彈車床。',
    choices: [
      {
        id: 'grant_factory_draft',
        label: '批准強制轉產，全力充實砲彈儲備',
        tag: '全面軍工',
        effectsHint: '彈藥 +11、穩定 -5、通膨 +15%、軍方 +2 席',
        factionTrust: { military: 9, youth: 3, chamber: -7 },
        seatShift: { military: 2, chamber: -2 },
        apply: (s) => {
          s.flags.hagenBudgetDone = true;
          clampAdd(s, 'ammo', 11);
          clampAdd(s, 'stability', -5);
          s.inflation = Math.round(s.inflation * 1.15);
        }
      },
      {
        id: 'balanced_conversion',
        label: '僅徵用閒置車床，保留基礎民生物資',
        tag: '溫和折衷',
        effectsHint: '彈藥 +5、穩定 +3',
        factionTrust: { chamber: 5, technocrat: 4, military: -3 },
        apply: (s) => {
          s.flags.hagenBudgetDone = true;
          clampAdd(s, 'ammo', 5);
          clampAdd(s, 'stability', 3);
        }
      }
    ]
  },
  {
    id: 'ev_arc_hagen_04',
    code: '人物線・哈根 IV',
    title: '《戰損隱瞞風波：被改寫的三倍傷亡電報》',
    category: '人物線',
    dynamic: true,
    priority: 54,
    characterId: 'doc_military',
    characterName: '哈根上將',
    characterRole: '共和國統帥部總參謀長',
    characterColor: '#f87171',
    arcName: '哈根線',
    arcStep: 4,
    condition: (s) => s.turn >= 11 && s.republicDead >= 40 && !s.flags.hagenCoverupDone,
    body: '衛生部比對火車運屍單後赫然發現，哈根轄下參謀處將上一季東線陣亡人數硬是刪減了三分之二，以免議會否決夏季反攻預算。',
    choices: [
      {
        id: 'force_correction',
        label: '強制公開真實戰損並撤換造假參謀',
        tag: '直面傷亡',
        effectsHint: '穩定 +4、兵力 -3 萬、四代威脅 -1%',
        factionTrust: { technocrat: 7, chamber: 4, military: -6 },
        apply: (s) => {
          s.flags.hagenCoverupDone = true;
          clampAdd(s, 'stability', 4);
          s.troops = Math.max(10, s.troops - 3);
          clampAdd(s, 'magicThreat', -1);
        }
      },
      {
        id: 'quiet_adjustment',
        label: '密令內部補帳，對外暫不揭穿以免動搖軍心',
        tag: '暗渡陳倉',
        effectsHint: '兵力 +5 萬、穩定 -4',
        factionTrust: { military: 6, youth: 2, technocrat: -6 },
        apply: (s) => {
          s.flags.hagenCoverupDone = true;
          s.troops += 5;
          clampAdd(s, 'stability', -4);
        }
      }
    ]
  },
  {
    id: 'ev_arc_hagen_05',
    code: '人物線・哈根 V',
    title: '《哈根的鐵血軍管提案：凍結議會質詢》',
    category: '人物線',
    dynamic: true,
    priority: 56,
    characterId: 'doc_military',
    characterName: '哈根上將',
    characterRole: '共和國統帥部總參謀長',
    characterColor: '#f87171',
    arcName: '哈根線',
    arcStep: 5,
    condition: (s) => s.turn >= 14 && Boolean(s.flags.hagenHardline) && !s.flags.hagenMartialDone,
    body: '戰局陷入拉鋸，哈根上將私下拜訪總署長，提議以「總司令部緊急令」暫停議會三個月質詢權，由軍官團直接調度全國油庫、糧倉與鐵路。',
    choices: [
      {
        id: 'reject_martial',
        label: '嚴詞拒絕，強調文官總署掌握最終軍政權',
        tag: '守住文官',
        effectsHint: '穩定 +8、軍方 -3 席、技術派大悅',
        factionTrust: { technocrat: 9, chamber: 6, military: -9 },
        seatShift: { military: -3, technocrat: 3 },
        apply: (s) => {
          s.flags.hagenMartialDone = true;
          clampAdd(s, 'stability', 8);
        }
      },
      {
        id: 'temporary_junta',
        label: '批准臨時軍管特權，換取高效率前線補給',
        tag: '軍政合一',
        effectsHint: '原油 +7、彈藥 +7、穩定 -8、軍方 +3 席',
        factionTrust: { military: 10, youth: 4, technocrat: -10, chamber: -7 },
        seatShift: { military: 3, technocrat: -3 },
        apply: (s) => {
          s.flags.hagenMartialDone = true;
          clampAdd(s, 'oil', 7);
          clampAdd(s, 'ammo', 7);
          clampAdd(s, 'stability', -8);
        }
      }
    ]
  },
  {
    id: 'ev_arc_hagen_06',
    code: '人物線・哈根 VI',
    title: '《老帥的最後地圖：全線破釜沉舟的總攻》',
    category: '人物線',
    dynamic: true,
    priority: 55,
    characterId: 'doc_military',
    characterName: '哈根上將',
    characterRole: '共和國統帥部總參謀長',
    characterColor: '#f87171',
    arcName: '哈根線',
    arcStep: 6,
    condition: (s) => s.turn >= 18 && !s.flags.hagenLastPlanDone,
    body: '白髮蒼蒼的哈根上將在油燈下繪出最後一張進攻箭頭圖，請求總署長將壓箱底的預備砲彈與油罐車一次投出，替下一代提前結束這場絞肉戰。',
    choices: [
      {
        id: 'authorize_all_out',
        label: '批准全線總攻配額，狠挫敵軍要塞防線',
        tag: '破釜沉舟',
        effectsHint: '彈藥 -6、原油 -5、阿爾卡／索菲維亞防禦大幅削弱',
        factionTrust: { military: 9, youth: 5 },
        apply: (s) => {
          s.flags.hagenLastPlanDone = true;
          clampAdd(s, 'ammo', -6);
          clampAdd(s, 'oil', -5);
          softenTheater(s, 'sofiavia', 12);
          softenTheater(s, 'alka', 12);
          softenTheater(s, 'osviren', 8);
        }
      },
      {
        id: 'defensive_endgame',
        label: '維持防禦消耗戰，保住國力底線',
        tag: '穩守收官',
        effectsHint: '穩定 +7、存糧 +5、彈藥 +4',
        factionTrust: { technocrat: 7, chamber: 6, military: -4 },
        apply: (s) => {
          s.flags.hagenLastPlanDone = true;
          clampAdd(s, 'stability', 7);
          clampAdd(s, 'grain', 5);
          clampAdd(s, 'ammo', 4);
        }
      }
    ]
  },

  // ==================== 4. 貝克商會與黑市線（6 張） ====================
  {
    id: 'ev_arc_becker_01',
    code: '人物線・貝克 I',
    title: '《貝克會長的戰時公債：富豪們的條件》',
    category: '人物線',
    dynamic: true,
    priority: 42,
    characterId: 'doc_chamber',
    characterName: '貝克',
    characterRole: '雙子星商會聯合會會長',
    characterColor: '#a78bfa',
    arcName: '貝克線',
    arcStep: 1,
    condition: (s) => s.turn >= 2 && s.turn <= 7 && !s.flags.beckerBondDone,
    body: '商會會長貝克主動上門，表示銀行團願意認購第一期「雙子星勝利公債」幫總署緊急搶購外洋原油，條件是免除商會工廠三成超額利潤稅。',
    choices: [
      {
        id: 'accept_bond_deal',
        label: '簽署免稅條款，立即換取戰略油彈進口',
        tag: '銀彈救急',
        effectsHint: '原油 +8、彈藥 +5、穩定 -2、通膨 +8%',
        factionTrust: { chamber: 8, youth: -4, technocrat: -3 },
        apply: (s) => {
          s.flags.beckerBondDone = true;
          s.flags.beckerIndebted = true;
          clampAdd(s, 'oil', 8);
          clampAdd(s, 'ammo', 5);
          clampAdd(s, 'stability', -2);
          s.inflation = Math.round(s.inflation * 1.08);
        }
      },
      {
        id: 'tax_the_rich',
        label: '拒絕免稅，改徵富豪戰時特別捐',
        tag: '公平稅負',
        effectsHint: '穩定 +6、存糧 +4、商會信任大減',
        factionTrust: { technocrat: 5, youth: 4, chamber: -8 },
        apply: (s) => {
          s.flags.beckerBondDone = true;
          s.flags.beckerIndebted = false;
          clampAdd(s, 'stability', 6);
          clampAdd(s, 'grain', 4);
        }
      }
    ]
  },
  {
    id: 'ev_arc_becker_02',
    code: '人物線・貝克 II',
    title: '《黑市麵粉走私案：碼頭貨輪的假報關》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'doc_chamber',
    characterName: '貝克',
    characterRole: '雙子星商會聯合會會長',
    characterColor: '#a78bfa',
    arcName: '貝克線',
    arcStep: 2,
    condition: (s) => s.turn >= 5 && s.turn <= 12 && !s.flags.beckerSmuggleDone,
    body: '海關巡邏隊在二納南港查獲三艘滿載高價白麵粉的走私商船，背後出資人竟是貝克商會旗下子公司。貝克緊急致電求情，稱這批貨其實是靠走私才繞過敵軍封鎖運回來的。',
    choices: [
      {
        id: 'confiscate_all',
        label: '全數沒收充入國家糧倉並處以鉅額罰鍰',
        tag: '嚴打囤積',
        effectsHint: '存糧 +9、穩定 +4、商會 -2 席',
        factionTrust: { technocrat: 7, youth: 5, chamber: -9 },
        seatShift: { chamber: -2, technocrat: 2 },
        apply: (s) => {
          s.flags.beckerSmuggleDone = true;
          clampAdd(s, 'grain', 9);
          clampAdd(s, 'stability', 4);
        }
      },
      {
        id: 'split_cargo',
        label: '低價收購七成入倉，留三成維持走私航線',
        tag: '灰線合作',
        effectsHint: '存糧 +5、原油 +5、通膨 +10%',
        factionTrust: { chamber: 7, technocrat: -4, youth: -4 },
        apply: (s) => {
          s.flags.beckerSmuggleDone = true;
          s.flags.beckerSmuggleRoute = true;
          clampAdd(s, 'grain', 5);
          clampAdd(s, 'oil', 5);
          s.inflation = Math.round(s.inflation * 1.1);
        }
      }
    ]
  },
  {
    id: 'ev_arc_becker_03',
    code: '人物線・貝克 III',
    title: '《私營兵工廠罷工：工資縮水與貝克強硬鎖廠》',
    category: '人物線',
    dynamic: true,
    priority: 53,
    characterId: 'doc_chamber',
    characterName: '貝克',
    characterRole: '雙子星商會聯合會會長',
    characterColor: '#a78bfa',
    arcName: '貝克線',
    arcStep: 3,
    condition: (s) => s.turn >= 8 && s.inflation >= 220 && !s.flags.beckerStrikeDone,
    body: '通膨吞噬實質薪資，兩家私營彈殼廠爆發全面罷工。貝克揚言若總署不補助工資差額，他就直接鎖廠停工並將資本撤向中立國。',
    choices: [
      {
        id: 'subsidize_wages',
        label: '由國庫補貼口糧與工資，迅速復工',
        tag: '花錢消災',
        effectsHint: '穩定 +6、彈藥 +6、存糧 -5',
        factionTrust: { chamber: 5, technocrat: 4 },
        apply: (s) => {
          s.flags.beckerStrikeDone = true;
          clampAdd(s, 'stability', 6);
          clampAdd(s, 'ammo', 6);
          clampAdd(s, 'grain', -5);
        }
      },
      {
        id: 'nationalize_plants',
        label: '援引戰時條例直接收歸國營兵工廠',
        tag: '強硬國有',
        effectsHint: '彈藥 +10、穩定 -4、商會大怒',
        factionTrust: { youth: 6, military: 5, chamber: -10 },
        seatShift: { chamber: -2, military: 2 },
        apply: (s) => {
          s.flags.beckerStrikeDone = true;
          clampAdd(s, 'ammo', 10);
          clampAdd(s, 'stability', -4);
        }
      }
    ]
  },
  {
    id: 'ev_arc_becker_04',
    code: '人物線・貝克 IV',
    title: '《中立國銅礦密約：貝克的遠洋走私網》',
    category: '人物線',
    dynamic: true,
    priority: 54,
    characterId: 'doc_chamber',
    characterName: '貝克',
    characterRole: '雙子星商會聯合會會長',
    characterColor: '#a78bfa',
    arcName: '貝克線',
    arcStep: 4,
    condition: (s) => Boolean(s.flags.beckerSmuggleRoute || s.flags.beckerIndebted) && s.turn >= 10 && !s.flags.beckerCopperDone,
    body: '貝克透過艾達旦聯邦的空殼商社打通了一條隱密銅礦與精密軸承採購線，保證能大幅舒緩二納兵工廠的耗損瓶頸。',
    choices: [
      {
        id: 'fund_copper_deal',
        label: '撥出外匯與糧食交換精密軸承',
        tag: '暢通產線',
        effectsHint: '彈藥 +9、原油 +4、存糧 -5',
        factionTrust: { chamber: 7, military: 4 },
        apply: (s) => {
          s.flags.beckerCopperDone = true;
          clampAdd(s, 'ammo', 9);
          clampAdd(s, 'oil', 4);
          clampAdd(s, 'grain', -5);
        }
      },
      {
        id: 'refuse_shady_deal',
        label: '拒絕依賴黑市寡頭，改靠國內回收冶煉',
        tag: '自力更生',
        effectsHint: '穩定 +4、彈藥 +3、通膨 -8%',
        factionTrust: { technocrat: 6, youth: 3, chamber: -5 },
        apply: (s) => {
          s.flags.beckerCopperDone = true;
          clampAdd(s, 'stability', 4);
          clampAdd(s, 'ammo', 3);
          s.inflation = Math.max(100, Math.round(s.inflation * 0.92));
        }
      }
    ]
  },
  {
    id: 'ev_arc_becker_05',
    code: '人物線・貝克 V',
    title: '《黃金擠兌潮：雙子星銀行街的恐慌長龍》',
    category: '人物線',
    dynamic: true,
    priority: 55,
    characterId: 'doc_chamber',
    characterName: '貝克',
    characterRole: '雙子星商會聯合會會長',
    characterColor: '#a78bfa',
    arcName: '貝克線',
    arcStep: 5,
    condition: (s) => s.turn >= 13 && s.inflation >= 420 && !s.flags.beckerRunDone,
    body: '戰時物價失控引發擠兌風暴，數千名市民包圍中央銀行要求兌換實體金幣。貝克提出由商會私庫緊急墊金三成，換取戰後港口關稅特許權。',
    choices: [
      {
        id: 'becker_bailout',
        label: '簽署戰後關稅特許，藉商會黃金平息恐慌',
        tag: '保住金融',
        effectsHint: '穩定 +10、通膨 -20%、商會 +2 席',
        factionTrust: { chamber: 9, technocrat: 2, youth: -6 },
        seatShift: { chamber: 2, youth: -2 },
        apply: (s) => {
          s.flags.beckerRunDone = true;
          clampAdd(s, 'stability', 10);
          s.inflation = Math.max(100, Math.round(s.inflation * 0.8));
        }
      },
      {
        id: 'freeze_accounts',
        label: '宣布銀行暫停兌金三天，以憲兵維持秩序',
        tag: '強制凍結',
        effectsHint: '穩定 -6、通膨 -10%、原油 +4',
        factionTrust: { military: 4, youth: 3, chamber: -8 },
        apply: (s) => {
          s.flags.beckerRunDone = true;
          clampAdd(s, 'stability', -6);
          clampAdd(s, 'oil', 4);
          s.inflation = Math.max(100, Math.round(s.inflation * 0.9));
        }
      }
    ]
  },
  {
    id: 'ev_arc_becker_06',
    code: '人物線・貝克 VI',
    title: '《商會的戰後算盤：重建信託基金》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'doc_chamber',
    characterName: '貝克',
    characterRole: '雙子星商會聯合會會長',
    characterColor: '#a78bfa',
    arcName: '貝克線',
    arcStep: 6,
    condition: (s) => s.turn >= 18 && !s.flags.beckerEndgameDone,
    body: '隨著終戰陰影愈發清晰，貝克召集六大銀行董事會，要求與總署共同簽署「東大陸重建信託」，實則打算趁戰後低價收購所有國營鐵路資產。',
    choices: [
      {
        id: 'accept_trust_funds',
        label: '同意合作並立即獲得戰末物資融資',
        tag: '資本協作',
        effectsHint: '原油 +7、存糧 +7、穩定 +4',
        factionTrust: { chamber: 8, technocrat: 2, youth: -5 },
        apply: (s) => {
          s.flags.beckerEndgameDone = true;
          clampAdd(s, 'oil', 7);
          clampAdd(s, 'grain', 7);
          clampAdd(s, 'stability', 4);
        }
      },
      {
        id: 'keep_rail_public',
        label: '拒絕鐵路私有化，守住國家動脈主權',
        tag: '國有底線',
        effectsHint: '穩定 +8、通膨 -10%、商會信任下降',
        factionTrust: { technocrat: 7, youth: 5, chamber: -8 },
        apply: (s) => {
          s.flags.beckerEndgameDone = true;
          clampAdd(s, 'stability', 8);
          s.inflation = Math.max(100, Math.round(s.inflation * 0.9));
        }
      }
    ]
  },

  // ==================== 5. 盧卡斯裝甲團前線線（5 張） ====================
  {
    id: 'ev_arc_lucas_01',
    code: '人物線・盧卡斯 I',
    title: '《黑石彎道夜襲請戰：盧卡斯的鐵軌豪賭》',
    category: '人物線',
    dynamic: true,
    priority: 44,
    characterId: 'cmd_lucas',
    characterName: '盧卡斯上校',
    characterRole: '黑石裝甲突擊團指揮官',
    characterColor: '#f59e0b',
    arcName: '盧卡斯線',
    arcStep: 1,
    condition: (s) => s.turn >= 3 && s.turn <= 9 && s.theaters.dreva?.status !== 'controlled' && !s.flags.lucasAmbushDone,
    body: '盧卡斯上校從西線前哨發來急電：偵察確認敵軍夜間換防時黑石彎道有十五分鐘空窗，請求多給他三罐燃油，率裝甲列車摸黑奇襲德雷瓦外圍！',
    choices: [
      {
        id: 'approve_night_raid',
        label: '批准奇襲方案，撥付突擊燃油',
        tag: '奇襲得手',
        effectsHint: '原油 -5、德雷瓦防禦 -12、軍方大振',
        factionTrust: { military: 7, youth: 4 },
        apply: (s) => {
          s.flags.lucasAmbushDone = true;
          s.flags.lucasBold = true;
          clampAdd(s, 'oil', -5);
          softenTheater(s, 'dreva', 12);
          addDead(s, 15, 2);
        }
      },
      {
        id: 'order_caution',
        label: '駁回冒進，命其原地鞏固防線節省油料',
        tag: '穩健節油',
        effectsHint: '原油 +4、穩定 +2',
        factionTrust: { technocrat: 4, military: -4 },
        apply: (s) => {
          s.flags.lucasAmbushDone = true;
          clampAdd(s, 'oil', 4);
          clampAdd(s, 'stability', 2);
        }
      }
    ]
  },
  {
    id: 'ev_arc_lucas_02',
    code: '人物線・盧卡斯 II',
    title: '《裝甲團油罐配額爭執：後勤官告狀》',
    category: '人物線',
    dynamic: true,
    priority: 51,
    characterId: 'cmd_lucas',
    characterName: '盧卡斯上校',
    characterRole: '黑石裝甲突擊團指揮官',
    characterColor: '#f59e0b',
    arcName: '盧卡斯線',
    arcStep: 2,
    condition: (s) => s.turn >= 6 && s.turn <= 14 && !s.flags.lucasFuelDone,
    body: '盧卡斯的裝甲突擊團私自截留了一批原訂送往東線的輕油，後勤處憤怒告狀。盧卡斯回電卻理直氣壯：「裝甲沒油就是一排鐵棺材，總署長自己選！」',
    choices: [
      {
        id: 'back_lucas_fuel',
        label: '追認截油處置，優先保持突擊矛頭銳利',
        tag: '偏袒尖刀',
        effectsHint: '原油 -3、卡爾莫／德雷瓦防禦 -8',
        factionTrust: { military: 5, technocrat: -4 },
        apply: (s) => {
          s.flags.lucasFuelDone = true;
          clampAdd(s, 'oil', -3);
          softenTheater(s, 'kalmo', 8);
          softenTheater(s, 'dreva', 6);
        }
      },
      {
        id: 'return_fuel',
        label: '嚴令歸還半數油料並書面警告',
        tag: '統一調度',
        effectsHint: '原油 +5、穩定 +3',
        factionTrust: { technocrat: 6, military: -3 },
        apply: (s) => {
          s.flags.lucasFuelDone = true;
          clampAdd(s, 'oil', 5);
          clampAdd(s, 'stability', 3);
        }
      }
    ]
  },
  {
    id: 'ev_arc_lucas_03',
    code: '人物線・盧卡斯 III',
    title: '《裝甲列車改裝案：加掛雙聯魔力砲塔》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'cmd_lucas',
    characterName: '盧卡斯上校',
    characterRole: '黑石裝甲突擊團指揮官',
    characterColor: '#f59e0b',
    arcName: '盧卡斯線',
    arcStep: 3,
    condition: (s) => s.turn >= 8 && s.turn <= 16 && !s.flags.lucasUpgradeDone,
    body: '盧卡斯與殷東鐵路工匠合作設計了一款加掛雙聯穩定器重砲的裝甲車廂，能顯著壓制敵軍鐵路防線網，但須耗用相當的彈藥鋼料。',
    choices: [
      {
        id: 'build_super_train',
        label: '撥料試製改裝，強化西線破網火力',
        tag: '鋼鐵巨獸',
        effectsHint: '彈藥 -6、兵力 +5 萬、索菲維亞與德雷瓦防禦削弱',
        factionTrust: { military: 7, chamber: 2 },
        apply: (s) => {
          s.flags.lucasUpgradeDone = true;
          clampAdd(s, 'ammo', -6);
          s.troops += 5;
          softenTheater(s, 'dreva', 8);
          softenTheater(s, 'sofiavia', 6);
        }
      },
      {
        id: 'keep_standard_rail',
        label: '維持標準車廂量產，優先保障砲彈庫存',
        tag: '標準量產',
        effectsHint: '彈藥 +5、穩定 +2',
        factionTrust: { technocrat: 5, military: -2 },
        apply: (s) => {
          s.flags.lucasUpgradeDone = true;
          clampAdd(s, 'ammo', 5);
          clampAdd(s, 'stability', 2);
        }
      }
    ]
  },
  {
    id: 'ev_arc_lucas_04',
    code: '人物線・盧卡斯 IV',
    title: '《鋼鐵英雄的傷疤：是否召回盧卡斯巡迴演講》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'cmd_lucas',
    characterName: '盧卡斯上校',
    characterRole: '黑石裝甲突擊團指揮官',
    characterColor: '#f59e0b',
    arcName: '盧卡斯線',
    arcStep: 4,
    condition: (s) => Boolean(s.flags.lucasBold) && s.turn >= 12 && !s.flags.lucasTourDone,
    body: '盧卡斯在連續強攻中肩膀中彈負傷。宣傳部興奮地提議立刻把他調回二納舉辦全國巡迴募兵演講，但前線士兵仍盼望上校親自歸隊坐鎮。',
    choices: [
      {
        id: 'bring_lucas_home',
        label: '召回後方宣傳募兵，大幅拉升國內士氣',
        tag: '國民英雄',
        effectsHint: '穩定 +8、兵力 +9 萬',
        factionTrust: { youth: 7, chamber: 4, military: -3 },
        apply: (s) => {
          s.flags.lucasTourDone = true;
          clampAdd(s, 'stability', 8);
          s.troops += 9;
        }
      },
      {
        id: 'keep_lucas_front',
        label: '就地療傷留任前線，穩定裝甲團軍心',
        tag: '與兵共存',
        effectsHint: '阿爾卡防禦 -10、四代威脅 -2%',
        factionTrust: { military: 8, technocrat: 2 },
        apply: (s) => {
          s.flags.lucasTourDone = true;
          softenTheater(s, 'alka', 10);
          clampAdd(s, 'magicThreat', -2);
        }
      }
    ]
  },
  {
    id: 'ev_arc_lucas_05',
    code: '人物線・盧卡斯 V',
    title: '《鐵軌終點的沉默：盧卡斯的拒殺戰俘令》',
    category: '人物線',
    dynamic: true,
    priority: 54,
    characterId: 'cmd_lucas',
    characterName: '盧卡斯上校',
    characterRole: '黑石裝甲突擊團指揮官',
    characterColor: '#f59e0b',
    arcName: '盧卡斯線',
    arcStep: 5,
    condition: (s) => s.turn >= 16 && !s.flags.lucasMercyDone,
    body: '圍困敵軍裝甲團投降後，青年黨督戰官要求就地處決以節省口糧。盧卡斯上校拔出配槍擋在戰俘列車前：「他們是放下武器的軍人，要殺先踏過我！」',
    choices: [
      {
        id: 'support_lucas_mercy',
        label: '力挺盧卡斯，改編為後方鐵路修繕俘虜營',
        tag: '守住榮譽',
        effectsHint: '穩定 +6、存糧 -3、四代威脅 -2%',
        factionTrust: { technocrat: 7, military: 5, youth: -6 },
        apply: (s) => {
          s.flags.lucasMercyDone = true;
          clampAdd(s, 'stability', 6);
          clampAdd(s, 'grain', -3);
          clampAdd(s, 'magicThreat', -2);
        }
      },
      {
        id: 'back_commissar',
        label: '令督戰官接管戰俘，強硬節省配給',
        tag: '冷酷省糧',
        effectsHint: '存糧 +4、穩定 -5、死難 +25 萬',
        factionTrust: { youth: 7, military: -7, technocrat: -8 },
        apply: (s) => {
          s.flags.lucasMercyDone = true;
          clampAdd(s, 'grain', 4);
          clampAdd(s, 'stability', -5);
          addDead(s, 25, 0);
        }
      }
    ]
  },

  // ==================== 6. 維克多空運魔導旅線（5 張） ====================
  {
    id: 'ev_arc_victor_01',
    code: '人物線・維克多 I',
    title: '《魔力穩定器過載實測：維克多的紅線報告》',
    category: '人物線',
    dynamic: true,
    priority: 44,
    characterId: 'cmd_victor',
    characterName: '維克多·蘭登',
    characterRole: '空運魔導旅長',
    characterColor: '#38bdf8',
    arcName: '維克多線',
    arcStep: 1,
    condition: (s) => s.turn >= 3 && s.turn <= 9 && !s.flags.victorTestDone,
    body: '空運魔導旅長維克多呈報實測結果：高空風切下三代穩定器若強制超頻 20%，突襲航程可暴增，但每五具就會有一具在半空炸膛灼傷乘員。',
    choices: [
      {
        id: 'ban_overclock',
        label: '嚴禁超頻，以飛行員安全與穩定為主',
        tag: '精工標準',
        effectsHint: '穩定 +5、四代威脅 -2%、兵力 +2 萬',
        factionTrust: { technocrat: 7, military: 2 },
        apply: (s) => {
          s.flags.victorTestDone = true;
          s.flags.victorSafeMode = true;
          clampAdd(s, 'stability', 5);
          clampAdd(s, 'magicThreat', -2);
          s.troops += 2;
        }
      },
      {
        id: 'allow_overclock',
        label: '戰時核准有限超頻，爭取縱深突襲優勢',
        tag: '冒險突襲',
        effectsHint: '風息／索菲維亞防禦削弱、彈藥 +4、死難 +10 萬',
        factionTrust: { military: 5, youth: 5, technocrat: -5 },
        apply: (s) => {
          s.flags.victorTestDone = true;
          s.flags.victorSafeMode = false;
          softenTheater(s, 'alvia', 8);
          softenTheater(s, 'sefir', 8);
          clampAdd(s, 'ammo', 4);
          addDead(s, 10, 4);
        }
      }
    ]
  },
  {
    id: 'ev_arc_victor_02',
    code: '人物線・維克多 II',
    title: '《風息天塹低溫失速：寒流突襲空降梯隊》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'cmd_victor',
    characterName: '維克多·蘭登',
    characterRole: '空運魔導旅長',
    characterColor: '#38bdf8',
    arcName: '維克多線',
    arcStep: 2,
    condition: (s) => s.turn >= 6 && s.turn <= 14 && !s.flags.victorStormDone,
    body: '強勁高空冷鋒襲捲風息天塹，三架母機引擎結霜被迫迫降山脊。維克多請求緊急調派油料與搜救隊進山接回受困術師。',
    choices: [
      {
        id: 'launch_rescue',
        label: '不計油耗派隊搜救，保住精銳魔導骨幹',
        tag: '救援精銳',
        effectsHint: '原油 -5、穩定 +5、四代威脅 -3%',
        factionTrust: { technocrat: 6, military: 5 },
        apply: (s) => {
          s.flags.victorStormDone = true;
          clampAdd(s, 'oil', -5);
          clampAdd(s, 'stability', 5);
          clampAdd(s, 'magicThreat', -3);
        }
      },
      {
        id: 'seal_wreckage',
        label: '只派遠程轟炸銷毀殘骸，防技術落入敵手',
        tag: '保密止損',
        effectsHint: '彈藥 -4、四代威脅 -5%、穩定 -4',
        factionTrust: { youth: 4, technocrat: -4 },
        apply: (s) => {
          s.flags.victorStormDone = true;
          clampAdd(s, 'ammo', -4);
          clampAdd(s, 'magicThreat', -5);
          clampAdd(s, 'stability', -4);
          addDead(s, 8, 2);
        }
      }
    ]
  },
  {
    id: 'ev_arc_victor_03',
    code: '人物線・維克多 III',
    title: '《截獲折界實驗頻譜：來自高空的異常藍光》',
    category: '人物線',
    dynamic: true,
    priority: 55,
    characterId: 'cmd_victor',
    characterName: '維克多·蘭登',
    characterRole: '空運魔導旅長',
    characterColor: '#38bdf8',
    arcName: '維克多線',
    arcStep: 3,
    condition: (s) => s.turn >= 8 && s.theaters.sofiavia?.status !== 'controlled' && !s.flags.victorIntelDone,
    body: '維克多率隊在夜間高空偵察時，冒死拍下了索菲維亞上空藍紫色空間畸變光環的底片，證明東方四代魔法確已進入工程驗證階段！',
    choices: [
      {
        id: 'rush_counter_research',
        label: '立即送交技術署破譯，延緩敵方四代進度',
        tag: '情報破局',
        effectsHint: '公開四代進度、四代威脅 -8%、原油 -3',
        factionTrust: { technocrat: 8, military: 5 },
        apply: (s) => {
          s.flags.victorIntelDone = true;
          s.magicThreatRevealed = true;
          clampAdd(s, 'magicThreat', -8);
          clampAdd(s, 'oil', -3);
          softenTheater(s, 'sofiavia', 8);
        }
      },
      {
        id: 'bomb_test_site',
        label: '趁夜間座標清晰直接空襲實驗陣地',
        tag: '空中斬首',
        effectsHint: '彈藥 -6、四代威脅 -10%、穩定 -2',
        factionTrust: { military: 7, youth: 5 },
        apply: (s) => {
          s.flags.victorIntelDone = true;
          s.magicThreatRevealed = true;
          clampAdd(s, 'ammo', -6);
          clampAdd(s, 'magicThreat', -10);
          clampAdd(s, 'stability', -2);
        }
      }
    ]
  },
  {
    id: 'ev_arc_victor_04',
    code: '人物線・維克多 IV',
    title: '《空降旅傷亡心理危機：拒登機的年輕術師》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'cmd_victor',
    characterName: '維克多·蘭登',
    characterRole: '空運魔導旅長',
    characterColor: '#38bdf8',
    arcName: '維克多線',
    arcStep: 4,
    condition: (s) => s.turn >= 12 && !s.flags.victorMoraleDone,
    body: '連續執行敵後破襲令空運旅陣亡率居高不下，幾名年僅十九歲的學徒術師在機坪崩潰哭喊拒絕登機。維克多請求批准強制輪休制度。',
    choices: [
      {
        id: 'approve_rotation',
        label: '批准每五次出擊強制輪休兩週，重塑戰力',
        tag: '愛惜精銳',
        effectsHint: '穩定 +6、四代威脅 -2%、兵力 +3 萬',
        factionTrust: { technocrat: 6, military: 4, youth: -3 },
        apply: (s) => {
          s.flags.victorMoraleDone = true;
          clampAdd(s, 'stability', 6);
          clampAdd(s, 'magicThreat', -2);
          s.troops += 3;
        }
      },
      {
        id: 'replace_with_rookies',
        label: '抽調新兵替補強制執行任務',
        tag: '冷酷推進',
        effectsHint: '彈藥 +5、原油 +3、穩定 -4',
        factionTrust: { youth: 4, military: 2, technocrat: -6 },
        apply: (s) => {
          s.flags.victorMoraleDone = true;
          clampAdd(s, 'ammo', 5);
          clampAdd(s, 'oil', 3);
          clampAdd(s, 'stability', -4);
          addDead(s, 12, 3);
        }
      }
    ]
  },
  {
    id: 'ev_arc_victor_05',
    code: '人物線・維克多 V',
    title: '《飛越帝都灣的請戰書：零夜航突襲》',
    category: '人物線',
    dynamic: true,
    priority: 54,
    characterId: 'cmd_victor',
    characterName: '維克多·蘭登',
    characterRole: '空運魔導旅長',
    characterColor: '#38bdf8',
    arcName: '維克多線',
    arcStep: 5,
    condition: (s) => s.turn >= 16 && s.theaters.osviren?.status !== 'controlled' && !s.flags.victorBayDone,
    body: '維克多親手攤開海峽潮汐圖：只要趁大霧之夜低空掠過水雷區上方，空運魔導旅能直插帝都灣沿岸雷達與岸防砲陣地！',
    choices: [
      {
        id: 'approve_bay_recon',
        label: '核准低空破雷偵察，替艦隊開出通道',
        tag: '奇襲開道',
        effectsHint: '原油 -5、奧斯維倫防禦 -12、四代威脅 -2%',
        factionTrust: { military: 8, youth: 4 },
        apply: (s) => {
          s.flags.victorBayDone = true;
          clampAdd(s, 'oil', -5);
          softenTheater(s, 'osviren', 12);
          clampAdd(s, 'magicThreat', -2);
        }
      },
      {
        id: 'keep_air_defense',
        label: '留守雙子星領空，防止敵軍反撲轟炸',
        tag: '固守本土',
        effectsHint: '穩定 +6、原油 +4',
        factionTrust: { technocrat: 5, chamber: 5 },
        apply: (s) => {
          s.flags.victorBayDone = true;
          clampAdd(s, 'stability', 6);
          clampAdd(s, 'oil', 4);
        }
      }
    ]
  },

  // ==================== 7. 霍克與阿諾德前線線（5 張） ====================
  {
    id: 'ev_arc_hawke_01',
    code: '人物線・霍克 I',
    title: '《冬線凍傷與棉衣短缺：霍克的怒吼》',
    category: '人物線',
    dynamic: true,
    priority: 44,
    characterId: 'cmd_hawke',
    characterName: '霍克將軍',
    characterRole: '重裝步兵防禦師長',
    characterColor: '#94a3b8',
    arcName: '霍克阿諾德線',
    arcStep: 1,
    condition: (s) => s.turn >= 4 && s.turn <= 10 && !s.flags.hawkeWinterDone,
    body: '前線步兵師長霍克將軍親自搭貨車衝回總署，把一雙結冰僵硬的草鞋摔在會議桌上：「再不發給弟兄棉衣和薑湯，敵人還沒衝上來，我就先少掉半個師！」',
    choices: [
      {
        id: 'rush_winter_coats',
        label: '緊急徵調民用毛呢連夜縫製軍用冬衣',
        tag: '暖衣保軍',
        effectsHint: '存糧 -3、穩定 +6、兵力 +5 萬',
        factionTrust: { military: 6, technocrat: 4 },
        apply: (s) => {
          s.flags.hawkeWinterDone = true;
          clampAdd(s, 'grain', -3);
          clampAdd(s, 'stability', 6);
          s.troops += 5;
        }
      },
      {
        id: 'standard_quota',
        label: '維持原定配額，要求前線就地取材築壕',
        tag: '硬扛嚴冬',
        effectsHint: '兵力 -4 萬、原油 +4、穩定 -3',
        factionTrust: { chamber: 3, military: -5 },
        apply: (s) => {
          s.flags.hawkeWinterDone = true;
          s.troops = Math.max(10, s.troops - 4);
          clampAdd(s, 'oil', 4);
          clampAdd(s, 'stability', -3);
        }
      }
    ]
  },
  {
    id: 'ev_arc_arnold_01',
    code: '人物線・阿諾德 I',
    title: '《坑道工兵塌方救援：阿諾德的抉擇》',
    category: '人物線',
    dynamic: true,
    priority: 51,
    characterId: 'cmd_arnold',
    characterName: '阿諾德營長',
    characterRole: '反滲透攻堅工兵營長',
    characterColor: '#22d3ee',
    arcName: '霍克阿諾德線',
    arcStep: 2,
    condition: (s) => s.turn >= 6 && s.turn <= 14 && !s.flags.arnoldTunnelDone,
    body: '挖掘滲透坑道逼近敵方感應網時，暴雨導致主井塌方，十八名工兵被困在三十公尺地底。阿諾德急電請求調用掘進工程炸藥與泵浦全力搶救。',
    choices: [
      {
        id: 'full_rescue',
        label: '暫停進攻全力排水搜救，一個都不落下',
        tag: '生死相託',
        effectsHint: '穩定 +6、原油 -3、阿諾德忠誠大增',
        factionTrust: { technocrat: 5, military: 6 },
        apply: (s) => {
          s.flags.arnoldTunnelDone = true;
          s.flags.arnoldLoyal = true;
          clampAdd(s, 'stability', 6);
          clampAdd(s, 'oil', -3);
        }
      },
      {
        id: 'keep_digging_bypass',
        label: '改掘旁道繼續逼近敵陣，減少工期延誤',
        tag: '冷酷趕工',
        effectsHint: '索菲維亞防禦 -8、穩定 -4、死難 +5 萬',
        factionTrust: { youth: 3, military: -3, technocrat: -5 },
        apply: (s) => {
          s.flags.arnoldTunnelDone = true;
          softenTheater(s, 'sofiavia', 8);
          clampAdd(s, 'stability', -4);
          addDead(s, 5, 2);
        }
      }
    ]
  },
  {
    id: 'ev_arc_hawke_02',
    code: '人物線・霍克 II',
    title: '《退伍傷兵返鄉潮：雙子星車站的無聲行列》',
    category: '人物線',
    dynamic: true,
    priority: 52,
    characterId: 'cmd_hawke',
    characterName: '霍克將軍',
    characterRole: '重裝步兵防禦師長',
    characterColor: '#94a3b8',
    arcName: '霍克阿諾德線',
    arcStep: 3,
    condition: (s) => s.turn >= 11 && s.republicDead >= 30 && !s.flags.hawkeVeteransDone,
    body: '成排斷臂瘸腿的退伍老兵湧入二納火車站，要求發放戰時撫卹金與安家糧票。霍克將軍代全體步兵弟兄請願：「別讓活著回來的人流落街頭。」',
    choices: [
      {
        id: 'grant_pensions',
        label: '撥出撫卹糧票並安排輕工崗位',
        tag: '安撫老兵',
        effectsHint: '存糧 -5、穩定 +9',
        factionTrust: { technocrat: 5, military: 8, chamber: -2 },
        apply: (s) => {
          s.flags.hawkeVeteransDone = true;
          clampAdd(s, 'grain', -5);
          clampAdd(s, 'stability', 9);
        }
      },
      {
        id: 'defer_pensions',
        label: '暫緩兌付，改發戰後兌現榮譽證書',
        tag: '延後承諾',
        effectsHint: '穩定 -6、通膨 +10%',
        factionTrust: { chamber: 4, military: -7 },
        apply: (s) => {
          s.flags.hawkeVeteransDone = true;
          clampAdd(s, 'stability', -6);
          s.inflation = Math.round(s.inflation * 1.1);
        }
      }
    ]
  },
  {
    id: 'ev_arc_arnold_02',
    code: '人物線・阿諾德 II',
    title: '《破譯絲族地下感應網：阿諾德的電磁靜默圖》',
    category: '人物線',
    dynamic: true,
    priority: 54,
    characterId: 'cmd_arnold',
    characterName: '阿諾德營長',
    characterRole: '反滲透攻堅工兵營長',
    characterColor: '#22d3ee',
    arcName: '霍克阿諾德線',
    arcStep: 4,
    condition: (s) => Boolean(s.flags.arnoldLoyal) && s.turn >= 12 && s.theaters.sofiavia?.status !== 'controlled' && !s.flags.arnoldSilkDone,
    body: '當年獲救的老工兵們替阿諾德帶回了索菲維亞外圍的地下震動感應線路草圖！若立即實施靜默爆破，便能大幅削弱絲族地下反傷防線。',
    choices: [
      {
        id: 'silent_breach',
        label: '發動靜默剪線行動，瓦解絲族地下網',
        tag: '奇功破網',
        effectsHint: '索菲維亞防禦 -16、彈藥 -4',
        factionTrust: { military: 8, technocrat: 4 },
        apply: (s) => {
          s.flags.arnoldSilkDone = true;
          softenTheater(s, 'sofiavia', 16);
          clampAdd(s, 'ammo', -4);
        }
      },
      {
        id: 'share_with_hq',
        label: '將圖紙複製分發全軍防範伏擊',
        tag: '全線受益',
        effectsHint: '兵力 +4 萬、穩定 +4、索菲維亞防禦 -8',
        factionTrust: { technocrat: 6, military: 4 },
        apply: (s) => {
          s.flags.arnoldSilkDone = true;
          s.troops += 4;
          clampAdd(s, 'stability', 4);
          softenTheater(s, 'sofiavia', 8);
        }
      }
    ]
  },
  {
    id: 'ev_arc_front_05',
    code: '人物線・前線 V',
    title: '《白水橋頭的家書牆：六週年紀念夜》',
    category: '人物線',
    dynamic: true,
    priority: 50,
    characterId: 'cmd_hawke',
    characterName: '霍克將軍',
    characterRole: '重裝步兵防禦師長',
    characterColor: '#94a3b8',
    arcName: '霍克阿諾德線',
    arcStep: 5,
    condition: (s) => s.turn >= 19 && !s.flags.frontLettersDone,
    body: '前線士兵將寫不完的陣亡家書釘滿了白水界河橋堡的水泥牆。霍克與阿諾德聯名請求批准一夜停火送郵，讓前線與後方都能短暫喘息。',
    choices: [
      {
        id: 'night_mail_truce',
        label: '批准家書專車通行，安撫舉國人心',
        tag: '人間溫度',
        effectsHint: '穩定 +10、存糧 -2',
        factionTrust: { technocrat: 6, military: 6, chamber: 4 },
        apply: (s) => {
          s.flags.frontLettersDone = true;
          clampAdd(s, 'stability', 10);
          clampAdd(s, 'grain', -2);
        }
      },
      {
        id: 'use_train_for_shells',
        label: '改裝郵車運彈，不容一秒鬆懈',
        tag: '鐵石心腸',
        effectsHint: '彈藥 +7、穩定 -4',
        factionTrust: { youth: 5, military: -3 },
        apply: (s) => {
          s.flags.frontLettersDone = true;
          clampAdd(s, 'ammo', 7);
          clampAdd(s, 'stability', -4);
        }
      }
    ]
  },

  // ==================== 8. 戰局與國際動態連鎖事件（9 張） ====================
  {
    id: 'ev_dyn_pow_camp',
    code: '戰局連鎖・戰俘',
    title: '《戰俘營爆發傷寒：紅十字代表團要求視察》',
    category: '國際動態',
    dynamic: true,
    priority: 36,
    condition: (s) => s.turn >= 7 && s.totalDead >= 150 && !s.flags.dynPowDone,
    body: '艾達旦聯邦中立醫療團致電抗議戰俘營缺乏乾淨水源與退燒藥，警告若爆發大規模傳染恐在國際上嚴重傷害共和國聲譽。',
    choices: [
      {
        id: 'allow_med_team',
        label: '開放中立醫療團入營配藥改善衛生',
        tag: '遵守公約',
        effectsHint: '穩定 +5、存糧 -3、原油 -2',
        factionTrust: { technocrat: 6, chamber: 4, youth: -4 },
        apply: (s) => {
          s.flags.dynPowDone = true;
          clampAdd(s, 'stability', 5);
          clampAdd(s, 'grain', -3);
          clampAdd(s, 'oil', -2);
        }
      },
      {
        id: 'deny_entry',
        label: '以軍事機密為由拒訪，封鎖消息',
        tag: '拒絕干預',
        effectsHint: '穩定 -4、四代威脅 +2%、死難 +20 萬',
        factionTrust: { youth: 5, technocrat: -6 },
        apply: (s) => {
          s.flags.dynPowDone = true;
          clampAdd(s, 'stability', -4);
          clampAdd(s, 'magicThreat', 2);
          addDead(s, 20, 0);
        }
      }
    ]
  },
  {
    id: 'ev_dyn_verendan_doctors',
    code: '戰局連鎖・中立國',
    title: '《維倫丹醫護車隊請求借道》',
    category: '國際動態',
    dynamic: true,
    priority: 35,
    condition: (s) => s.turn >= 5 && s.turn <= 16 && !s.flags.dynVerendanDocDone,
    body: '武裝中立的維倫丹聯邦願提供磺胺藥與血漿支援受傷平民，代價是開放兩姑寺邊境鐵路站供其檢查，確認無夾帶軍火。',
    choices: [
      {
        id: 'welcome_doctors',
        label: '歡迎醫療車隊，提升國內與前線生存率',
        tag: '醫療協作',
        effectsHint: '穩定 +7、兵力 +4 萬',
        factionTrust: { technocrat: 6, chamber: 3 },
        apply: (s) => {
          s.flags.dynVerendanDocDone = true;
          clampAdd(s, 'stability', 7);
          s.troops += 4;
        }
      },
      {
        id: 'reject_inspection',
        label: '拒絕外邦檢查邊境站，改靠自行配製',
        tag: '嚴守機密',
        effectsHint: '彈藥 +4、穩定 -2',
        factionTrust: { military: 4, youth: 3 },
        apply: (s) => {
          s.flags.dynVerendanDocDone = true;
          clampAdd(s, 'ammo', 4);
          clampAdd(s, 'stability', -2);
        }
      }
    ]
  },
  {
    id: 'ev_dyn_coal_mine_strike',
    code: '戰局連鎖・煤礦',
    title: '《西俄露天煤田鐵軌冰封：動力燃料吃緊》',
    category: '戰局連鎖',
    dynamic: true,
    priority: 34,
    condition: (s) => s.turn >= 8 && s.oil < 55 && !s.flags.dynCoalStrikeDone,
    body: '北境寒潮導致露天煤場輸送帶結凍，發電廠被迫改燒珍貴的工業重油。總署必須決定如何緊急填補這道能源缺口。',
    choices: [
      {
        id: 'burn_backup_oil',
        label: '動用備用油罐保住電網與兵工廠供電',
        tag: '燒油穩電',
        effectsHint: '原油 -6、穩定 +5、彈藥 +3',
        factionTrust: { chamber: 3, military: 3 },
        apply: (s) => {
          s.flags.dynCoalStrikeDone = true;
          clampAdd(s, 'oil', -6);
          clampAdd(s, 'stability', 5);
          clampAdd(s, 'ammo', 3);
        }
      },
      {
        id: 'cut_civil_power',
        label: '實施夜間分區限電，保留每一滴燃油',
        tag: '省油忍凍',
        effectsHint: '原油 +4、穩定 -5',
        factionTrust: { military: 4, technocrat: -3 },
        apply: (s) => {
          s.flags.dynCoalStrikeDone = true;
          clampAdd(s, 'oil', 4);
          clampAdd(s, 'stability', -5);
        }
      }
    ]
  },
  {
    id: 'ev_dyn_empire_fleet_mutiny',
    code: '國際動態・海峽',
    title: '《帝都灣水兵厭戰嘩變情報》',
    category: '國際動態',
    dynamic: true,
    priority: 36,
    condition: (s) => s.turn >= 10 && s.theaters.osviren?.status !== 'controlled' && !s.flags.dynFleetMutinyDone,
    body: '情報局透過漁船傳回密報：染柒帝國皇家艦隊長期停泊海峽遭封鎖，兩艘巡洋艦爆發伙食抗議。這是千載難逢的心理戰與破防時機！',
    choices: [
      {
        id: 'broadcast_propaganda',
        label: '以短波電台與空投傳單放大反戰聲浪',
        tag: '瓦解士氣',
        effectsHint: '奧斯維倫防禦 -12、卡爾莫防禦 -6、穩定 +2',
        factionTrust: { technocrat: 4, youth: 4 },
        apply: (s) => {
          s.flags.dynFleetMutinyDone = true;
          softenTheater(s, 'osviren', 12);
          softenTheater(s, 'kalmo', 6);
          clampAdd(s, 'stability', 2);
        }
      },
      {
        id: 'smuggle_saboteurs',
        label: '暗中收買港口技工破壞敵艦水雷倉庫',
        tag: '秘密破襲',
        effectsHint: '原油 -4、奧斯維倫防禦 -16',
        factionTrust: { military: 6 },
        apply: (s) => {
          s.flags.dynFleetMutinyDone = true;
          clampAdd(s, 'oil', -4);
          softenTheater(s, 'osviren', 16);
        }
      }
    ]
  },
  {
    id: 'ev_dyn_nongpa_grain_rail',
    code: '戰局連鎖・東線',
    title: '《高原鐵路意外截獲：農帕軍用麵粉列車》',
    category: '戰局連鎖',
    dynamic: true,
    priority: 35,
    condition: (s) => s.turn >= 7 && (s.theaters.oslaiwen?.status === 'controlled' || s.theaters.heiquan?.status === 'controlled') && !s.flags.dynNongpaTrainDone,
    body: '東線游擊隊成功炸斷烏利克地轉轍器，截獲一整列裝滿精白麵粉與冬裝軍服的農帕補給車廂！',
    choices: [
      {
        id: 'ship_home_grain',
        label: '連夜轉運回雙子星緩解配給壓力',
        tag: '充實國庫',
        effectsHint: '存糧 +10、穩定 +4',
        factionTrust: { technocrat: 5, chamber: 4 },
        apply: (s) => {
          s.flags.dynNongpaTrainDone = true;
          clampAdd(s, 'grain', 10);
          clampAdd(s, 'stability', 4);
        }
      },
      {
        id: 'issue_to_front',
        label: '就地分發前線部隊，提振反攻士氣',
        tag: '犒賞三軍',
        effectsHint: '兵力 +6 萬、存糧 +4、阿爾卡防禦 -6',
        factionTrust: { military: 7 },
        apply: (s) => {
          s.flags.dynNongpaTrainDone = true;
          s.troops += 6;
          clampAdd(s, 'grain', 4);
          softenTheater(s, 'alka', 6);
        }
      }
    ]
  },
  {
    id: 'ev_dyn_black_market_ammo',
    code: '戰局連鎖・黑市',
    title: '《地下軍火掮客：來路不明的硝石桶》',
    category: '戰局連鎖',
    dynamic: true,
    priority: 33,
    condition: (s) => s.turn >= 6 && s.ammo < 40 && !s.flags.dynBlackAmmoDone,
    body: '一名操外陸口音的軍火商找上總署密室，聲稱手邊有一大批自商船沉骸撈起的硝酸鹽，只要總署願意付高價就能立刻交貨。',
    choices: [
      {
        id: 'buy_nitrate',
        label: '秘密買下整批硝石，應對彈藥急缺',
        tag: '黑市補彈',
        effectsHint: '彈藥 +11、通膨 +15%',
        factionTrust: { military: 4, chamber: 3, technocrat: -4 },
        apply: (s) => {
          s.flags.dynBlackAmmoDone = true;
          clampAdd(s, 'ammo', 11);
          s.inflation = Math.round(s.inflation * 1.15);
        }
      },
      {
        id: 'sting_operation',
        label: '假意交易人贓俱獲，免花錢查封倉庫',
        tag: '黑吃黑',
        effectsHint: '彈藥 +6、穩定 +2',
        factionTrust: { technocrat: 4, youth: 3 },
        apply: (s) => {
          s.flags.dynBlackAmmoDone = true;
          clampAdd(s, 'ammo', 6);
          clampAdd(s, 'stability', 2);
        }
      }
    ]
  },
  {
    id: 'ev_dyn_four_gen_omen',
    code: '戰局連鎖・異象',
    title: '《東方天際的紫色極光：四代前兆震盪》',
    category: '戰局連鎖',
    dynamic: true,
    priority: 37,
    condition: (s) => s.turn >= 9 && s.magicThreat >= 35 && s.theaters.sofiavia?.status !== 'controlled' && !s.flags.dynOmenDone,
    body: '雙子星天文台在無雲之夜同時觀測到東南方地平線閃現紫白脈衝，所有磁針在三分鐘內瘋狂旋轉——市民紛紛傳言東方已掌握足以瞬間抹平城市的終極武器。',
    choices: [
      {
        id: 'build_shelters',
        label: '連夜擴建地下防空洞與疏散演習',
        tag: '備戰安民',
        effectsHint: '穩定 +6、四代威脅 -4%、原油 -4',
        factionTrust: { technocrat: 6, chamber: 4 },
        apply: (s) => {
          s.flags.dynOmenDone = true;
          s.magicThreatRevealed = true;
          clampAdd(s, 'stability', 6);
          clampAdd(s, 'magicThreat', -4);
          clampAdd(s, 'oil', -4);
        }
      },
      {
        id: 'dismiss_as_weather',
        label: '發布官方公告稱其為極地磁暴，穩住生產',
        tag: '壓低恐慌',
        effectsHint: '彈藥 +5、穩定 -3、四代威脅 +2%',
        factionTrust: { military: 3, youth: 4, technocrat: -4 },
        apply: (s) => {
          s.flags.dynOmenDone = true;
          clampAdd(s, 'ammo', 5);
          clampAdd(s, 'stability', -3);
          clampAdd(s, 'magicThreat', 2);
        }
      }
    ]
  },
  {
    id: 'ev_dyn_inflation_run',
    code: '戰局連鎖・物價',
    title: '《二納菜市場搶購鹽與火柴暴動》',
    category: '戰局連鎖',
    dynamic: true,
    priority: 38,
    condition: (s) => s.turn >= 10 && s.inflation >= 350 && !s.flags.dynSaltRiotDone,
    body: '一則「下月再加印鈔票」的謠言引爆市民瘋狂搶購食鹽、肥皂與火柴，數處街市發生踩踏衝突，必須立即決斷安撫市場。',
    choices: [
      {
        id: 'release_salt_stocks',
        label: '平價拋售國家備用鹽庫並公開帳冊',
        tag: '平抑恐慌',
        effectsHint: '穩定 +7、通膨 -15%、存糧 -3',
        factionTrust: { technocrat: 7, chamber: 4 },
        apply: (s) => {
          s.flags.dynSaltRiotDone = true;
          clampAdd(s, 'stability', 7);
          s.inflation = Math.max(100, Math.round(s.inflation * 0.85));
          clampAdd(s, 'grain', -3);
        }
      },
      {
        id: 'patrol_markets',
        label: '增派憲兵進駐菜市場實施限購',
        tag: '鐵腕限購',
        effectsHint: '穩定 +2、存糧 +2、通膨 +5%',
        factionTrust: { youth: 3, military: 2, chamber: -4 },
        apply: (s) => {
          s.flags.dynSaltRiotDone = true;
          clampAdd(s, 'stability', 2);
          clampAdd(s, 'grain', 2);
          s.inflation = Math.round(s.inflation * 1.05);
        }
      }
    ]
  },
  {
    id: 'ev_dyn_lost_city_panic',
    code: '戰局連鎖・警報',
    title: '《前線失城謠言：後方避難潮湧入二納》',
    category: '戰局連鎖',
    dynamic: true,
    priority: 39,
    condition: (s) => s.turn >= 6 && (s.runStats?.theatersLostCount || 0) >= 1 && !s.flags.dynPanicDone,
    body: '前線傳來城鎮易手的壞消息，數萬名驚恐的難民與邊境家眷擠爆二納西站，導致鐵路調度一度癱瘓。',
    choices: [
      {
        id: 'open_shelters',
        label: '徵用體育館與倉庫開設臨時收容站',
        tag: '人道收容',
        effectsHint: '穩定 +8、存糧 -5',
        factionTrust: { technocrat: 7, chamber: 4 },
        apply: (s) => {
          s.flags.dynPanicDone = true;
          clampAdd(s, 'stability', 8);
          clampAdd(s, 'grain', -5);
        }
      },
      {
        id: 'divert_refugees',
        label: '疏導難民轉往外圍礦鎮參與後勤生產',
        tag: '勞力動員',
        effectsHint: '彈藥 +5、穩定 -3、存糧 -2',
        factionTrust: { military: 4, youth: 3, technocrat: -4 },
        apply: (s) => {
          s.flags.dynPanicDone = true;
          clampAdd(s, 'ammo', 5);
          clampAdd(s, 'stability', -3);
          clampAdd(s, 'grain', -2);
        }
      }
    ]
  }
];
