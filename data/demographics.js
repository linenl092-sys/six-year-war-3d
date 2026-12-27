// 經濟、人口與傷亡資料庫 (Demographics & War Economy) — 16 國修訂版
export const DEMOGRAPHICS_DATA = {
  totalWarDead: 60000000, // 六千萬
  militaryDead: 12500000, // 1,250 萬
  republicMilitaryDead: 2400000, // 兩姑寺共和國軍損 240 萬（含帝都灣海軍全殲 12 萬）
  alliedMilitaryDead: 10100000, // 反抗聯軍軍損 1,010 萬
  militaryExchangeRatio: '1 : 4.21',
  civilianDead: 47500000, // 4,750 萬 (含佔領區徵糧飢荒、圍城斷糧、民族清洗、凍餒與瘟疫)
  refugeeDisplaced: 45000000, // 四千五百萬流離失所難民
  totalPopulation: 227800000, // 16 國戰前總人口 2.278 億（不含各國境內魔族人口）


  // 階段傷亡遞增模型
  phaseCasualties: [
    {
      phase: 'blue',
      name: '第一階段（第 1～2 年・藍線）',
      dead: 12000000,
      pct: '20.0%',
      desc: '初期閃擊、黎萊弗平原合圍與邊境防禦戰。全大陸死難 1,200 萬人分布為四塊：① 西線與染柒帝國東陸行省冬季徵發斷糧逾 180 萬；② 東線奧斯萊文與黎萊弗西部佔領走廊大饑荒逾 340 萬；③ 南翼風息天塹與希北高山斷水凍餒逾 110 萬；④ 維國西境與東方十三國跨國糧荒極寒瘟疫、後方隔離營傷寒及共和國本國死難（含軍亡 28 萬＋本土過勞嚴冬超額民損 32 萬）合計約 570 萬。'
    },
    {
      phase: 'green',
      name: '第二階段（第 3～4 年・綠線）',
      dead: 30000000,
      pct: '50.0%',
      desc: '西線鐵路拉鋸與索菲維亞圍城及封鎖斷糧。總體戰全面爆發，霍亂與平民大飢荒達到峰值。'
    },
    {
      phase: 'yellow',
      name: '第三階段（第 5～6 年・黃線）',
      dead: 18000000,
      pct: '30.0%',
      desc: '維提方亞覆滅後之清洗、西俄地區割讓、塞萬突擊戰、花加胡澎短暫突擊、海空遠征帝都灣全殲 12 萬及戰後瘟疫餘波。'
    }
  ],


  // 各國詳細人口與傷亡清單 (軍死總和 1,250 萬、民死總和 4,750 萬、合計嚴格等於 6,000 萬)
  nationCasualties: [
    { rank: 1, nation: '染柒帝國', preWar: 60000000, military: 4150000, civilian: 8850000, total: 13000000, popLossPct: '21.7%', cause: '西線六年鐵路拉鋸會戰軍損，及東大陸領地焦土戰與飢荒' },
    { rank: 2, nation: '希洛蒂納', preWar: 25000000, military: 1550000, civilian: 10900000, total: 12450000, popLossPct: '49.8%', cause: '風息天塹決戰與第 4 年覆滅後之佔領區徵糧飢荒、凍餒與清洗' },
    { rank: 3, nation: '維提方亞', preWar: 18000000, military: 1300000, civilian: 8200000, total: 9500000, popLossPct: '52.8%', cause: '首都索菲維亞兩次圍城斷糧，及第 5 年覆滅後系統性清洗' },
    { rank: 4, nation: '黎萊弗', preWar: 16000000, military: 850000, civilian: 7900000, total: 8750000, popLossPct: '54.7%', cause: '第 1～2 年藍線首都奧斯萊文與西部失守（中東部於綠、黃線淪陷），核心產糧區承受四年掠奪徵糧' },
    { rank: 5, nation: '兩姑寺共和國', preWar: 30000000, military: 2400000, civilian: 3600000, total: 6000000, popLossPct: '20.0%', cause: '雙線進攻損耗（含帝都灣海軍全殲 12 萬），及本土糧油匱乏與清洗' },
    { rank: 6, nation: '俄尼西亞', preWar: 5000000, military: 350000, civilian: 1800000, total: 2150000, popLossPct: '43.0%', cause: '西俄雖人口稀少卻握有西俄煤田與南糧通道，第 5 年割讓後維亞特數百萬人口斷煤斷糧引發極寒大凍餒' },
    { rank: 7, nation: '安薩思', preWar: 6000000, military: 350000, civilian: 1450000, total: 1800000, popLossPct: '30.0%', cause: '高原要塞死守本土未失，長期封鎖與鄰國難民潮引發糧荒瘟疫' },
    { rank: 8, nation: '尚旺脫', preWar: 4000000, military: 260000, civilian: 1440000, total: 1700000, popLossPct: '42.5%', cause: '第 5～6 年塞萬突擊戰首都周邊失陷，貿易中斷引發城邦飢荒' },
    { rank: 9, nation: '南班時', preWar: 5000000, military: 280000, civilian: 1180000, total: 1460000, popLossPct: '29.2%', cause: '東北山地防禦戰消耗與物資封鎖，高海拔冬季營養不良與疫病' },
    { rank: 10, nation: '烏利克地', preWar: 4000000, military: 200000, civilian: 1000000, total: 1200000, popLossPct: '30.0%', cause: '內陸邦聯長期處於邊境高壓與經濟封鎖，受難民潮與物資枯竭波及' },
    { rank: 11, nation: '農帕', preWar: 28000000, military: 650000, civilian: 150000, total: 800000, popLossPct: '2.9%', cause: '農帕帝國本土未戰；薩拉托白石宮經高原鐵路西運大批援軍並派農帕皇室海軍護航艦隊遏止擴張，及邊境隔離彈壓' },
    { rank: 12, nation: '格什', preWar: 2000000, military: 70000, civilian: 430000, total: 500000, popLossPct: '25.0%', cause: '北方山口堡壘領守住本土，北境交通線切斷導致糧缺與寒冬民損' },
    { rank: 13, nation: '然安', preWar: 2000000, military: 40000, civilian: 210000, total: 250000, popLossPct: '12.5%', cause: '本土群島未陷落，傷亡集中於海上巡邏交戰與沿海封鎖物資匱乏' },
    { rank: 14, nation: '艾達旦聯邦', preWar: 22000000, military: 30000, civilian: 170000, total: 200000, popLossPct: '0.9%', cause: '開戰一年內退戰中立，民損為接納難民初期之輸入性瘟疫與嚴寒' },
    { rank: 15, nation: '花加', preWar: 500000, military: 12000, civilian: 138000, total: 150000, popLossPct: '30.0%', cause: '第 5 年遭飛行旅短暫突擊攻佔首都瓦萊恩後撤軍，戰火與貿易崩潰民損' },
    { rank: 16, nation: '胡澎', preWar: 300000, military: 8000, civilian: 82000, total: 90000, popLossPct: '30.0%', cause: '第 5 年遭飛行旅短暫突擊攻佔首都維羅特後撤軍，巷戰與斷糧民損' }
  ],


  // 戰略資源耗竭指數 (第 0 年基準 100)
  resourceIndexTimeline: [
    { year: '第0年(戰前)', oil: 40, grain: 65, coal: 90, magicMetal: 85, inflation: 100 },
    { year: '第1年', oil: 25, grain: 45, coal: 75, magicMetal: 70, inflation: 280 },
    { year: '第2年', oil: 12, grain: 70, coal: 60, magicMetal: 50, inflation: 650 }, // 奪黎萊弗短暫增糧
    { year: '第3年', oil: 8, grain: 40, coal: 45, magicMetal: 35, inflation: 1800 },
    { year: '第4年', oil: 18, grain: 30, coal: 30, magicMetal: 22, inflation: 5400 }, // 奪南境部分油井
    { year: '第5年', oil: 15, grain: 20, coal: 40, magicMetal: 15, inflation: 16000 },
    { year: '第6年(停戰)', oil: 9, grain: 14, coal: 22, magicMetal: 8, inflation: 85000 }
  ],


  // 社會制度與動員體制演變
  mobilizationEvolution: [
    {
      stage: '初期動員 (第1年)',
      rule: '白族志願青年 ＋ 20～35 歲常備軍徵集',
      impact: '民生與後方工廠尚能維持正常運轉，白族社會狂熱支持開戰。'
    },
    {
      stage: '全面戰時軍管 (第2～3年)',
      rule: '徵兵放寬至 17～48 歲、實施 14～16 小時強制工時；推行母系戶籍清洗法令、將魔族戰俘改列「黑石器械」下井，並成立「國家總動員與資源統制總署」',
      impact: '依百年教區母系譜牒清查佔領區與本土 300 萬非白族，將 2,400 名石膚族戰俘註銷人籍改列「黑石器械（094 號設備）」下入負 400 公尺深井採煤；第 2 年末建成「特一號國防固氮工程」總廠全轉軍火（零農業化肥），加速煤炭與特種鋼耗竭。'
    },
    {
      stage: '極限刮地皮 (第4～5年)',
      rule: '老人與傷殘士兵再次徵召，實行佔領區強制勞役與魔族戰俘勞工法令',
      impact: '社會道德與基層倫理全面崩潰，黑市盛行，徵兵官成為最被痛恨之角色。'
    },
    {
      stage: '體系總崩潰 (第6年)',
      rule: '軍令失效、工廠大罷工，抗命逃兵遍布後方山林',
      impact: '民眾拒絕接受戰時徵收票據，迫使政權走向停戰求和。'
    }
  ]
};


export const CITY_STRATEGIC_OVERVIEW = [
  { rank: 1, nation: '艾達旦聯邦', capital: '維倫丹', nonCapital: '—', desc: '北方聯邦政治核心，負責與北部魔族部落維持和平共存協調。' },
  { rank: 2, nation: '染柒帝國', capital: '奧斯維倫（通稱帝都）', nonCapital: '卡爾莫、德雷瓦、赫蘭德、莫爾加', desc: '奧斯維倫臨帝都灣為本土政治心臟；卡爾莫為東大陸軍事總部、德雷瓦為西線鐵路聚落樞紐、赫蘭德為帝都灣外圍軍港、莫爾加為前薩拉（靈族）首都與北方海峽重鎮（高原魔族礦鎮位於西陸沙吉達爾故地）。' },
  { rank: 3, nation: '兩姑寺共和國', capital: '二納市', nonCapital: '殷東市', desc: '殷東位於首都二納西南偏西約 20 公里，雙城連綿構成雙子星魔導軍工走廊；全國近 3,000 萬常住人口（白族九成約 2,700 萬、本土非白族近 300 萬）中，雙子星都會帶佔 60%（1,800 萬）、周邊 37 座工礦衛星鎮佔 25%（750 萬）、農村僅佔 15%（450 萬）。' },
  { rank: 4, nation: '希洛蒂納', capital: '阿爾維亞', nonCapital: '塞菲爾', desc: '北部首都阿爾維亞於第 2 年藍線陷落；西端塞菲爾空防要塞與南部國土堅守至第 4 年綠線突破後陷落。' },
  { rank: 5, nation: '維提方亞', capital: '索菲維亞', nonCapital: '—', desc: '第 2 年 10 月遭共和國推進至西郊十公里形成西半環兵臨城下（東向高原鐵路未斷）；經歷第 3～4 年綠線兩次正式圍城後，於第 5 年黃線階段覆滅。' },
  { rank: 6, nation: '黎萊弗', capital: '奧斯萊文', nonCapital: '—', desc: '藍線階段（第 1～2 年）失守西部首都奧斯萊文與西側平原，中東部於綠、黃線階段逐步淪陷。' },
  { rank: 7, nation: '南班時', capital: '卡爾斯', nonCapital: '—', desc: '東北山地王國，戰時僅邊境受壓、本土未失。' },
  { rank: 8, nation: '安薩思', capital: '阿爾卡', nonCapital: '—', desc: '中央高原要塞公國，白族戰爭中本土始終未被攻破。' },
  { rank: 9, nation: '烏利克地', capital: '克萊佩', nonCapital: '—', desc: '內陸共和邦聯，戰時僅邊境受壓、本土未失。' },
  { rank: 10, nation: '農帕', capital: '薩拉托', nonCapital: '—', desc: '最東方人口大國（農帕帝國），皇室中樞設於薩拉托白石宮；戰時派農帕皇室海軍護航並經由烏利克地與安薩思高原鐵路西運援軍支援東方聯軍，本土未受戰火。' },
  { rank: 11, nation: '尚旺脫', capital: '塞萬', nonCapital: '—', desc: '第 5～6 年黃線階段遭共和國發動「塞萬突擊戰」，首都周邊失陷。' },
  { rank: 12, nation: '花加', capital: '瓦萊恩', nonCapital: '—', desc: '因人口過少，第 5 年黃線階段遭共和國一小規模飛行旅突擊攻佔首都，但因佔領成本過大不久即撤軍，未全境被佔。' },
  { rank: 13, nation: '胡澎', capital: '維羅特', nonCapital: '—', desc: '因人口過少，第 5 年黃線階段與花加同樣遭共和國一小規模飛行旅突擊攻佔首都後隨即撤軍，未全境被佔。' },
  { rank: 14, nation: '俄尼西亞', capital: '維亞特', nonCapital: '—', desc: '第 5～6 年黃線階段西俄地區遭割讓，首都與其餘本土未失。' },
  { rank: 15, nation: '格什', capital: '霍爾格', nonCapital: '—', desc: '北方山口堡壘領，憑藉天險與寒帶氣候成功守住本土。' },
  { rank: 16, nation: '然安', capital: '馬爾維', nonCapital: '—', desc: '東南港市與群島，依托海上屏障與海軍巡邏，本土未陷落。' }
];
