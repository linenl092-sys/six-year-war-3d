// v5.4 三模式統一新手指引與快速戰術手冊（純資料模組，零 DOM / Three.js 依賴）
export const GUIDE_SEEN_STORAGE_KEY = 'sixYearWar_guideSeen_v54';

const VALID_MODE_KEYS = ['historical', 'director', 'wargame'];

function createDefaultSeen() {
  return {
    historical: false,
    director: false,
    wargame: false
  };
}

export function loadGuideSeen() {
  const result = createDefaultSeen();
  try {
    const raw = globalThis.localStorage?.getItem(GUIDE_SEEN_STORAGE_KEY);
    if (!raw) return result;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const key of VALID_MODE_KEYS) {
        result[key] = Boolean(parsed[key]);
      }
    }
  } catch {
    // 兼容無 localStorage、隱私模式或損毀 JSON 環境
    return createDefaultSeen();
  }
  return result;
}

export function markGuideSeen(modeKey) {
  const seen = loadGuideSeen();
  if (VALID_MODE_KEYS.includes(modeKey)) {
    seen[modeKey] = true;
  }
  try {
    globalThis.localStorage?.setItem(GUIDE_SEEN_STORAGE_KEY, JSON.stringify(seen));
  } catch {
    // 忽略無 localStorage 或寫入受限環境
  }
  return seen;
}

export const MODE_GUIDES = {
  historical: {
    modeKey: 'historical',
    kicker: 'HISTORICAL SANDTABLE · QUICK GUIDE',
    title: '🗺 史實動態沙盤｜操作速覽',
    subtitle: '六年戰爭 72 個月動態戰線、3D 紫點人口與參謀測距儀快速指南',
    ctaLabel: '知道了',
    tabs: [
      {
        id: 'overview',
        label: '操作速覽',
        cols: 3,
        cards: [
          {
            icon: '🗓',
            title: '72 個月動態戰史',
            tone: 'cyan',
            body: '拖曳底部時間軸或按 Space 自動推演六年藍／綠／黃線戰線，點擊 3D 城市、戰役爆點與資源菱形檢視完整戰史檔案。'
          },
          {
            icon: '🟣',
            title: '四大濾鏡與 3D 紫點',
            tone: 'purple',
            body: '按 1-4 切換政區／陣營／民族／傷亡熱圖；右側可開啟 3D 紫點人口（1 點 = 10 萬人，隨六年死難實時熄滅）與傷亡柱狀圖。'
          },
          {
            icon: '📏',
            title: '參謀測距與雙遊戲入口',
            tone: 'amber',
            body: '按 M 開啟戰術測距儀實測二納→薩拉托 2,100 km 比例尺與行軍天數；點右上角（或按 G / W）隨時切入兩套可玩兵棋！'
          }
        ]
      }
    ],
    shortcuts: [
      { key: 'Space', label: '播放/暫停' },
      { key: '←/→', label: '逐月微調' },
      { key: '1-4', label: '地圖模式' },
      { key: 'M', label: '測距' },
      { key: 'C', label: '劇院導覽' },
      { key: 'V', label: '縮時錄影' },
      { key: 'R/T', label: '重置/正俯視' },
      { key: 'G', label: '總署長模式' },
      { key: 'W', label: '東大陸戰棋' },
      { key: 'H', label: '指引' }
    ]
  },

  director: {
    modeKey: 'director',
    kicker: 'DIRECTOR OF SIX YEARS · FIELD MANUAL',
    title: '🏛 《總署長的六年》新手指引',
    subtitle: '24 季國家總動員兵棋｜6 支軍團 × 160 席議會 × 7 大結局／14 勳章',
    ctaLabel: '了解，開始就職 ▸',
    tabs: [
      {
        id: 'quickstart',
        label: '30 秒上手（必看）',
        cols: 2,
        cards: [
          {
            icon: '⚙',
            title: '每季作戰 3 步驟',
            tone: 'amber',
            body: '① 裁示議會公文／160 席投票 → ② 底部指派 6 支軍團（點擊軍團再點目標選強攻／閃擊／圍城／破襲／駐防／整補）＋消耗 LP 蓋工程／發調撥 → ③ 按「執行本季指令」結算。'
          },
          {
            icon: '⚠',
            title: '五大物理死線',
            tone: 'red',
            body: '原油、存糧（<10 飢荒禁整補）、彈藥、穩定（<25 罷工、歸零兩季內爆）、四代進度（100% 降維毀滅）。'
          }
        ],
        tipsTitle: '防翻車黃金三招',
        tips: [
          '第 1 季優先搶「黑泉油田」（+12 油/季）與「奧斯萊文」（+8 糧/季）；',
          '第 2 年 Q4（第 8 季）前務必蓋滿 2 階「特一號固氮」，躲過天然硝石歸零死線；',
          '用「破襲炸橋」或「駐防攔截」化解紅色敵軍反撲，並在四代失控前攻陷「索菲維亞」（先斷阿爾卡可砍其 -24 防禦）！'
        ]
      },
      {
        id: 'politics',
        label: '內政、議會與七大結局',
        cols: 2,
        cards: [
          {
            icon: '🏭',
            title: '流派與殷東產能',
            tone: 'cyan',
            body: '第 1 年 Q3 前須自 4 派系擇一定調；「總署內政」頁可調產能——裝具 ≥ 40% 工程油彈省 25%、維修 ≥ 35% 壓低通膨與穩定器炸膛率。'
          },
          {
            icon: '⚖',
            title: '160 席議會博弈',
            tone: 'amber',
            body: '核心法案須過半 81 席，票數不足可花糧／彈／油做至多 2 次「密室交易」拉票。'
          },
          {
            icon: '🏆',
            title: '七大結局路線（含 14 項勳章）',
            tone: 'purple',
            wide: true,
            body: '安西藍線停戰、正史／超限完勝、帝都陷落（須 2 階無畏艦，或選「遠洋破霧艦隊」＋1 階艦隊由維克多與副手康拉德·萊曼少校跨海空降）、白石宮傾覆（攻陷薩拉托）、雙都征服（同局雙陷奧斯維倫＋薩拉托），以及四代毀滅／體系內爆。另設極限難度「煉獄 1v15」（開局 15 國宣戰、禁藍線停戰），限時 24 季雙都通關解鎖專屬勳章「孤星焚世」。'
          }
        ],
        tipsTitle: '觀戰與接管',
        tips: [
          '頂欄點「👁 AI 觀戰」可觀看各派系自動推演並隨時接管（隔離推演不覆蓋原存檔、不計入檔案館）。'
        ]
      }
    ],
    shortcuts: [
      { key: 'H', label: '開關指引' },
      { key: 'Space', label: '跳過演播/觀戰暫停' },
      { key: 'R/T', label: '視角' },
      { key: 'Esc', label: '關閉彈窗' }
    ]
  },

  wargame: {
    modeKey: 'wargame',
    kicker: 'EAST CONTINENT WARGAME · FIELD MANUAL',
    title: '⚔ 《東大陸輕戰棋》新手指引',
    subtitle: '35 戰略節點鐵路大戰｜8 位名將 × 補給斷橋 × 四季氣候',
    ctaLabel: '了解，開始指揮 ▸',
    tabs: [
      {
        id: 'quickstart',
        label: '30 秒上手（勝負與補給）',
        cols: 3,
        cards: [
          {
            icon: '★',
            title: '勝負目標',
            tone: 'amber',
            body: '兩姑寺奪取 5 座金星目標城（奧斯萊文、阿爾維亞、塞菲爾、索菲維亞、卡爾莫）即稱霸（可續打延長賽直取奧斯維倫＋薩拉托）；反白族聯軍攻陷二納／殷東或全殲敵軍即勝。'
          },
          {
            icon: '🎯',
            title: '回合 3 步驟',
            tone: 'cyan',
            body: '① 點選己方棋子（Tab 快速切換）→ ② 點亮藍圈移動、橘圈攻擊（游標懸停敵城即顯示勝率與修正預估）→ ③ 下方切換 4 分頁用 CP 放大招 [1-4]、花 IP 徵兵／建機場、派駐名將，最後按 Enter 結束回合。'
          },
          {
            icon: '🚂',
            title: '補給線是命脈',
            tone: 'red',
            body: '部隊須沿己方未斷橋鐵路／海峽連回補給源；遭空降破襲斷橋或切斷會立刻陷入斷補（攻防 -40%、每回合損血 -10／嚴冬 -15、無法補員）！'
          }
        ]
      },
      {
        id: 'tactics',
        label: '兵種、地標與快捷鍵',
        cols: 2,
        cards: [
          {
            icon: '🪖',
            title: '四大兵種',
            tone: 'cyan',
            body: '步兵（山地／要塞防 +20%、可掘壕 +25%）、裝甲（己方鐵路連衝 2 格；兩姑寺殲敵奪城觸發「閃擊再動」）、空運（維克多與副手康拉德·萊曼少校精銳，600 km／嚴冬 420 km 無視地形空降＋破襲炸橋）、艦隊（海運 2 格、砲擊掃除帝都灣水雷）。'
          },
          {
            icon: '🗺',
            title: '關鍵正史地標（35 節點）',
            tone: 'amber',
            body: '德雷瓦鐵路防線網（聯軍防 +20% 且免裝甲克制）只要施放「⛏ 掘進破堡」或「💣 空降斷橋」即可當場瓦解；黑泉油田額外提供每回合 +2 CP；卡爾莫受海峽存活帝國艦隊 305mm 艦砲援護 +15%。'
          }
        ],
        tipsTitle: 'AI 雙邊對戰觀戰',
        tips: [
          '開局可選「AI 雙邊對戰觀戰」並支援 1×/2×/4× 速覽與隨時接管兩姑寺或反白族聯軍。'
        ]
      }
    ],
    shortcuts: [
      { key: 'Tab', label: '切待命軍團' },
      { key: '1-4', label: '戰術大招' },
      { key: 'Enter', label: '結束回合' },
      { key: 'Space', label: '觀戰暫停' },
      { key: 'H', label: '開關指引' },
      { key: 'R/T', label: '視角' },
      { key: 'Esc', label: '取消' }
    ]
  }
};
