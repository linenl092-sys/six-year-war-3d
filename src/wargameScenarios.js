// 《東大陸輕戰棋》v7.5 戰役關卡線（1 關 5 回合互動教學 + 6 關正史局部戰役 + 1 關 35 節點全面戰役）
import {
  WG_SUPPLY_SOURCES,
  WG_REPUBLIC_CORE,
  WG_REPUBLIC_OBJECTIVES,
  WG_INITIAL_IP,
  WG_INITIAL_CP,
  WG_INITIAL_UNITS
} from './wargameData.js';

export const WG_TUTORIAL_STEPS = [
  {
    id: 'step_move_atk',
    stepNum: 1,
    title: '行軍與攻防預估',
    objective: '選取任一部隊，滑鼠懸停敵城檢視右側攻防預估面板，並完成首次移動或攻擊。',
    tip: '推薦選取「白水界河先遣師」或「殷東裝甲突擊列車」向前推進。',
    hintCityId: 'op_heiquan',
    check: (engine) => Boolean(engine.state.tutorial?.movedOnce || (engine.state.stats?.battles || 0) >= 1)
  },
  {
    id: 'step_entrench',
    stepNum: 2,
    title: '掘壕固守與地形',
    objective: '選取步兵師點擊底部「🛡 掘壕固守」（防禦 +25%），或直接攻下黑泉盆地油田。',
    tip: '黑泉油田控制者每回合額外獲得 +2 CP，是極具價值的戰略據點。',
    hintCityId: 'op_whitewater',
    check: (engine) => Boolean(
      engine.state.tutorial?.entrenchedOnce ||
      engine.state.cityOwners?.op_heiquan === 'republic'
    )
  },
  {
    id: 'step_sabotage',
    stepNum: 3,
    title: '空降破襲切斷補給',
    objective: '選取「二納空運魔導旅」，切換「💣 空降破襲斷橋」炸斷奧斯萊文鐵路樞紐。',
    tip: '炸斷樞紐 2 回合可切斷敵軍 BFS 補給網，令斷補敵軍攻防 -40% 並持續損耗！',
    hintCityId: 'oslaiwen',
    check: (engine) => (engine.state.stats?.sabotageCount || 0) >= 1
  },
  {
    id: 'step_cmd_power',
    stepNum: 4,
    title: '名將配屬或戰術大招',
    objective: '在底部切換分頁，派駐 1 位兩姑寺名將，或施放 1 次 CP 戰術大招（快捷 1–4）。',
    tip: '推薦使用「☄ 重砲覆蓋」轟擊奧斯萊文守軍，或將「盧卡斯上校」派駐裝甲團。',
    hintCityId: 'oslaiwen',
    check: (engine) => (engine.state.stats?.commandersAssigned || 0) >= 1 ||
      (engine.state.stats?.powersUsed?.republic || 0) >= 1
  },
  {
    id: 'step_capture',
    stepNum: 5,
    title: '協同總攻奪取雙目標',
    objective: '於第 5 回合內同時奪取「黑泉盆地油田」與「奧斯萊文」贏得教學戰役！',
    tip: '可用裝甲列車與先遣步兵多路夾擊（每多一路 +10% 攻擊），輕鬆拿下雙目標。',
    hintCityId: 'oslaiwen',
    check: (engine) => engine.state.cityOwners?.op_heiquan === 'republic' &&
      engine.state.cityOwners?.oslaiwen === 'republic'
  }
];

export const WG_SCENARIOS = [
  {
    id: 'tut_whitewater',
    order: 1,
    badge: '🎓 新手互動教學',
    tag: '5 回合實戰引導',
    title: '教學：白水橋頭的初陣',
    subtitle: '掌握移動・預估・掘壕・斷補・大招',
    difficulty: 1,
    turnLimit: 5,
    isTutorial: true,
    allowedModes: ['republic_vs_ai'],
    defaultMode: 'republic_vs_ai',
    cameraFocus: { x: 590, y: 295 },
    desc: '專為前 15 分鐘上手設計的 5 回合局部戰役。逐步演練行軍與右側攻防預估面板、步兵掘壕、空降破襲斷補、名將／大招協同與合圍奪城。',
    objectiveText: '5 回合內奪取「黑泉盆地油田」與「奧斯萊文」',
    activeCityIds: ['erna', 'yindong', 'op_whitewater', 'op_heiquan', 'oslaiwen', 'op_rilef_granary'],
    initialOwners: {
      erna: 'republic',
      yindong: 'republic',
      op_whitewater: 'republic',
      op_heiquan: 'coalition',
      oslaiwen: 'coalition',
      op_rilef_granary: 'coalition'
    },
    supplySources: {
      republic: { permanent: ['erna', 'yindong'], capturable: [] },
      coalition: { permanent: ['op_rilef_granary'], capturable: [] }
    },
    republicCore: ['erna', 'yindong'],
    coalitionCore: ['op_rilef_granary'],
    republicObjectives: ['op_heiquan', 'oslaiwen'],
    initialIp: { republic: 65, coalition: 20 },
    initialCp: { republic: 45, coalition: 15 },
    initialUnits: [
      { faction: 'republic', type: 'train', cityId: 'yindong', strength: 100, name: '殷東裝甲突擊列車' },
      { faction: 'republic', type: 'airborne', cityId: 'erna', strength: 100, name: '二納空運魔導旅' },
      { faction: 'republic', type: 'infantry', cityId: 'op_whitewater', strength: 85, entrenched: false, name: '白水界河先遣師' },
      { faction: 'coalition', type: 'infantry', cityId: 'op_heiquan', strength: 45, name: '黑泉守備營' },
      { faction: 'coalition', type: 'infantry', cityId: 'oslaiwen', strength: 65, name: '奧斯萊文守軍' },
      { faction: 'coalition', type: 'infantry', cityId: 'op_rilef_granary', strength: 55, name: '黎東後衛營' }
    ],
    initialCommanders: {}
  },
  {
    id: 'scen_whitewater',
    order: 2,
    badge: '第 1 戰役',
    tag: '東線閃擊',
    title: '白水界河搶渡戰',
    subtitle: '開戰首季・東線突破與搶佔糧油',
    difficulty: 2,
    turnLimit: 8,
    isTutorial: false,
    allowedModes: ['republic_vs_ai', 'coalition_vs_ai', 'hotseat_pvp'],
    defaultMode: 'republic_vs_ai',
    cameraFocus: { x: 615, y: 300 },
    desc: '兩姑寺自雙子星跨越白水界河，搶攻黎萊弗黑土糧倉與黑泉盆地油田。妥善利用空降破襲切斷西俄煤田補給，奠定東線優勢。',
    objectiveText: '8 回合內控制「奧斯萊文」、「黑泉油田」與「黎萊弗黑土糧倉」',
    activeCityIds: ['erna', 'yindong', 'op_whitewater', 'op_heiquan', 'oslaiwen', 'op_rilef_granary', 'op_west_russ', 'alvia', 'sofiavia'],
    initialOwners: {
      erna: 'republic',
      yindong: 'republic',
      op_whitewater: 'republic',
      op_heiquan: 'coalition',
      oslaiwen: 'coalition',
      op_rilef_granary: 'coalition',
      op_west_russ: 'coalition',
      alvia: 'coalition',
      sofiavia: 'coalition'
    },
    supplySources: {
      republic: { permanent: ['erna', 'yindong'], capturable: ['oslaiwen'] },
      coalition: { permanent: ['sofiavia', 'op_west_russ'], capturable: [] }
    },
    republicCore: ['erna', 'yindong'],
    coalitionCore: ['sofiavia'],
    republicObjectives: ['oslaiwen', 'op_heiquan', 'op_rilef_granary'],
    initialIp: { republic: 65, coalition: 35 },
    initialCp: { republic: 30, coalition: 20 },
    initialUnits: [
      { faction: 'republic', type: 'train', cityId: 'yindong', strength: 100, name: '殷東裝甲突擊列車' },
      { faction: 'republic', type: 'airborne', cityId: 'erna', strength: 100, name: '二納空運魔導旅' },
      { faction: 'republic', type: 'infantry', cityId: 'op_whitewater', strength: 80, entrenched: true, name: '白水界河先遣師' },
      { faction: 'coalition', type: 'infantry', cityId: 'oslaiwen', strength: 58, name: '黎萊弗守備師' },
      { faction: 'coalition', type: 'infantry', cityId: 'op_heiquan', strength: 55, name: '黑泉油田駐營' },
      { faction: 'coalition', type: 'infantry', cityId: 'op_rilef_granary', strength: 62, name: '黑土糧倉護衛團' },
      { faction: 'coalition', type: 'infantry', cityId: 'alvia', strength: 65, name: '阿爾維亞翼族師' },
      { faction: 'coalition', type: 'infantry', cityId: 'sofiavia', strength: 80, name: '索菲維亞近衛師' }
    ],
    initialCommanders: {
      cmd_hawke: 'oslaiwen'
    }
  },
  {
    id: 'scen_dreva',
    order: 3,
    badge: '第 2 戰役',
    tag: '鐵路攻堅',
    title: '德雷瓦西線鐵路會戰',
    subtitle: '黑石彎道・裝甲列車與鐵路防線網',
    difficulty: 2,
    turnLimit: 10,
    isTutorial: false,
    allowedModes: ['republic_vs_ai', 'coalition_vs_ai', 'hotseat_pvp'],
    defaultMode: 'republic_vs_ai',
    cameraFocus: { x: 455, y: 395 },
    desc: '西線鐵路動脈之爭！盧卡斯率領黑石裝甲團直撲黑石彎道，迎戰洛倫茲坐鎮的德雷瓦鐵路防線網與卡爾莫重甲列車。善用「掘進破堡」或斷橋瓦解防線網。',
    objectiveText: '10 回合內攻克「德雷瓦」與西線門戶「卡爾莫」',
    activeCityIds: ['erna', 'yindong', 'op_west_isthmus', 'op_blackstone_bend', 'dreva', 'kalmo', 'lorili', 'sefir', 'op_wind_pass'],
    initialOwners: {
      erna: 'republic',
      yindong: 'republic',
      op_west_isthmus: 'republic',
      op_blackstone_bend: 'coalition',
      dreva: 'coalition',
      kalmo: 'coalition',
      lorili: 'coalition',
      sefir: 'coalition',
      op_wind_pass: 'coalition'
    },
    supplySources: {
      republic: { permanent: ['erna', 'yindong'], capturable: [] },
      coalition: { permanent: ['kalmo', 'lorili'], capturable: [] }
    },
    republicCore: ['erna', 'yindong'],
    coalitionCore: ['kalmo'],
    republicObjectives: ['dreva', 'kalmo'],
    initialIp: { republic: 75, coalition: 40 },
    initialCp: { republic: 40, coalition: 25 },
    initialUnits: [
      { faction: 'republic', type: 'train', cityId: 'yindong', strength: 100, name: '黑石裝甲突擊團' },
      { faction: 'republic', type: 'infantry', cityId: 'op_west_isthmus', strength: 88, entrenched: true, name: '西線地峽守備師' },
      { faction: 'republic', type: 'airborne', cityId: 'erna', strength: 90, name: '二納空運魔導旅' },
      { faction: 'coalition', type: 'infantry', cityId: 'op_blackstone_bend', strength: 58, entrenched: true, name: '黑石彎道伏擊營' },
      { faction: 'coalition', type: 'infantry', cityId: 'dreva', strength: 82, entrenched: true, name: '德雷瓦朋族鐵路師' },
      { faction: 'coalition', type: 'train', cityId: 'kalmo', strength: 90, name: '皇冠裁決號重甲列車' },
      { faction: 'coalition', type: 'infantry', cityId: 'sefir', strength: 60, name: '塞菲爾側翼旅' }
    ],
    initialCommanders: {
      cmd_lucas: 'yindong',
      cmd_lorenz: 'dreva'
    }
  },
  {
    id: 'scen_zephyr',
    order: 4,
    badge: '第 3 戰役',
    tag: '空地決戰',
    title: '風息天塹空地決戰',
    subtitle: '維克多 vs 琳恩・高原險隘奪權',
    difficulty: 3,
    turnLimit: 10,
    isTutorial: false,
    allowedModes: ['republic_vs_ai', 'coalition_vs_ai', 'hotseat_pvp'],
    defaultMode: 'republic_vs_ai',
    cameraFocus: { x: 525, y: 395 },
    desc: '高海拔風息天塹與斷鷹台之間爆發慘烈空地立體決戰。維克多率領空運魔導旅垂降突擊，對抗希國皇家翼衛的嚴密空防與琳恩的空間震盪威懾。',
    objectiveText: '10 回合內奪取「阿爾維亞」、「斷鷹台」與「塞菲爾」',
    activeCityIds: ['yindong', 'op_west_isthmus', 'op_heiquan', 'alvia', 'op_wind_pass', 'sefir', 'dreva', 'sofiavia', 'lorili', 'sewan'],
    initialOwners: {
      yindong: 'republic',
      op_west_isthmus: 'republic',
      op_heiquan: 'republic',
      alvia: 'coalition',
      op_wind_pass: 'coalition',
      sefir: 'coalition',
      dreva: 'coalition',
      sofiavia: 'coalition',
      lorili: 'coalition',
      sewan: 'coalition'
    },
    supplySources: {
      republic: { permanent: ['yindong'], capturable: ['alvia'] },
      coalition: { permanent: ['sofiavia', 'dreva'], capturable: [] }
    },
    republicCore: ['yindong'],
    coalitionCore: ['sofiavia', 'dreva'],
    republicObjectives: ['alvia', 'op_wind_pass', 'sefir'],
    initialIp: { republic: 75, coalition: 45 },
    initialCp: { republic: 40, coalition: 35 },
    initialUnits: [
      { faction: 'republic', type: 'airborne', cityId: 'yindong', strength: 100, name: '維克多空運魔導旅' },
      { faction: 'republic', type: 'train', cityId: 'op_west_isthmus', strength: 92, name: '西線裝甲突破團' },
      { faction: 'republic', type: 'infantry', cityId: 'op_heiquan', strength: 88, name: '黑泉突擊步兵師' },
      { faction: 'coalition', type: 'airborne', cityId: 'alvia', strength: 80, name: '希國皇家翼衛旅' },
      { faction: 'coalition', type: 'infantry', cityId: 'op_wind_pass', strength: 75, entrenched: true, name: '斷鷹台守備營' },
      { faction: 'coalition', type: 'infantry', cityId: 'sefir', strength: 75, name: '塞菲爾空防旅' },
      { faction: 'coalition', type: 'infantry', cityId: 'sofiavia', strength: 75, name: '索菲維亞預備師' },
      { faction: 'coalition', type: 'infantry', cityId: 'dreva', strength: 70, name: '德雷瓦協防師' }
    ],
    initialCommanders: {
      cmd_victor: 'yindong',
      cmd_lynn: 'alvia'
    }
  },
  {
    id: 'scen_sofiavia',
    order: 5,
    badge: '第 4 戰役',
    tag: '要塞圍殲',
    title: '黑泉—索菲維亞攻堅戰',
    subtitle: '絲族地下感應網與切斷高原援軍',
    difficulty: 3,
    turnLimit: 12,
    isTutorial: false,
    allowedModes: ['republic_vs_ai', 'coalition_vs_ai', 'hotseat_pvp'],
    defaultMode: 'republic_vs_ai',
    cameraFocus: { x: 600, y: 375 },
    desc: '逼近四代魔法搖籃索菲維亞！該城擁有絲族地下感應網反傷，強攻代價慘重。派遣阿諾德反滲透攻堅或發動「掘進破堡」，同時阻斷阿爾卡高原鐵路援軍。',
    objectiveText: '12 回合內攻下「索菲維亞」、「阿爾維亞」與「奧斯萊文」',
    activeCityIds: ['erna', 'yindong', 'op_whitewater', 'op_heiquan', 'oslaiwen', 'op_rilef_granary', 'alvia', 'op_wind_pass', 'sefir', 'sofiavia', 'alka', 'sewan'],
    initialOwners: {
      erna: 'republic',
      yindong: 'republic',
      op_whitewater: 'republic',
      op_heiquan: 'republic',
      oslaiwen: 'coalition',
      op_rilef_granary: 'coalition',
      alvia: 'coalition',
      op_wind_pass: 'coalition',
      sefir: 'coalition',
      sofiavia: 'coalition',
      alka: 'coalition',
      sewan: 'coalition'
    },
    supplySources: {
      republic: { permanent: ['erna', 'yindong'], capturable: ['oslaiwen', 'sofiavia'] },
      coalition: { permanent: ['alka', 'sewan'], capturable: [] }
    },
    republicCore: ['erna', 'yindong'],
    coalitionCore: ['alka'],
    republicObjectives: ['sofiavia', 'alvia', 'oslaiwen'],
    initialIp: { republic: 85, coalition: 55 },
    initialCp: { republic: 45, coalition: 30 },
    initialUnits: [
      { faction: 'republic', type: 'train', cityId: 'yindong', strength: 100, name: '黑石裝甲突擊團' },
      { faction: 'republic', type: 'airborne', cityId: 'erna', strength: 95, name: '二納空運魔導旅' },
      { faction: 'republic', type: 'infantry', cityId: 'op_whitewater', strength: 88, name: '白水主力步兵師' },
      { faction: 'republic', type: 'infantry', cityId: 'op_heiquan', strength: 85, name: '阿諾德突擊營' },
      { faction: 'coalition', type: 'infantry', cityId: 'sofiavia', strength: 95, entrenched: true, name: '索菲維亞近衛師' },
      { faction: 'coalition', type: 'infantry', cityId: 'alvia', strength: 75, name: '阿爾維亞翼族師' },
      { faction: 'coalition', type: 'infantry', cityId: 'oslaiwen', strength: 68, name: '黎萊弗守備師' },
      { faction: 'coalition', type: 'infantry', cityId: 'sefir', strength: 65, name: '塞菲爾空防旅' },
      { faction: 'coalition', type: 'train', cityId: 'alka', strength: 90, name: '高原機動裝甲團' }
    ],
    initialCommanders: {
      cmd_lucas: 'yindong',
      cmd_arnold: 'op_heiquan',
      cmd_lorenz: 'sofiavia',
      cmd_soren: 'alka'
    }
  },
  {
    id: 'scen_plateau',
    order: 6,
    badge: '第 5 戰役',
    tag: '高原反攻',
    title: '農帕—烏利克地高原反攻',
    subtitle: '跨越凍土與高原東隘口直指薩拉托',
    difficulty: 4,
    turnLimit: 14,
    isTutorial: false,
    allowedModes: ['republic_vs_ai', 'coalition_vs_ai', 'hotseat_pvp'],
    defaultMode: 'republic_vs_ai',
    cameraFocus: { x: 755, y: 320 },
    desc: '索菲維亞光復後，共和國大軍沿高原鐵路東進衝擊農帕本土；但索倫率領疾族裝甲團自薩拉托反撲，北境霜族也在嚴冬構成極大威脅。',
    objectiveText: '14 回合內連續攻破「阿爾卡」、「克萊佩」與白石宮「薩拉托」',
    activeCityIds: ['sofiavia', 'oslaiwen', 'op_rilef_granary', 'op_west_russ', 'vyat', 'holg', 'alka', 'kals', 'op_plateau_pass', 'klaiped', 'talinga', 'sarato', 'sewan', 'kolen'],
    initialOwners: {
      sofiavia: 'republic',
      oslaiwen: 'republic',
      op_rilef_granary: 'republic',
      sewan: 'republic',
      op_west_russ: 'coalition',
      vyat: 'coalition',
      holg: 'coalition',
      alka: 'coalition',
      kals: 'coalition',
      op_plateau_pass: 'coalition',
      klaiped: 'coalition',
      talinga: 'coalition',
      sarato: 'coalition',
      kolen: 'coalition'
    },
    supplySources: {
      republic: { permanent: ['sofiavia', 'oslaiwen'], capturable: ['alka'] },
      coalition: { permanent: ['sarato', 'talinga'], capturable: [] }
    },
    republicCore: ['sofiavia', 'oslaiwen'],
    coalitionCore: ['sarato'],
    republicObjectives: ['alka', 'klaiped', 'sarato'],
    initialIp: { republic: 95, coalition: 70 },
    initialCp: { republic: 45, coalition: 40 },
    initialUnits: [
      { faction: 'republic', type: 'train', cityId: 'sofiavia', strength: 100, name: '黑石東進裝甲團' },
      { faction: 'republic', type: 'airborne', cityId: 'oslaiwen', strength: 95, name: '遠征空運魔導旅' },
      { faction: 'republic', type: 'infantry', cityId: 'op_rilef_granary', strength: 90, name: '北翼推進步兵師' },
      { faction: 'republic', type: 'infantry', cityId: 'sewan', strength: 85, name: '南翼海港步兵師' },
      { faction: 'coalition', type: 'infantry', cityId: 'alka', strength: 88, entrenched: true, name: '阿爾卡高原重裝師' },
      { faction: 'coalition', type: 'train', cityId: 'sarato', strength: 100, name: '薩拉托高原裝甲團' },
      { faction: 'coalition', type: 'infantry', cityId: 'op_plateau_pass', strength: 75, entrenched: true, name: '東隘口防禦旅' },
      { faction: 'coalition', type: 'infantry', cityId: 'vyat', strength: 75, name: '西俄霜族守備師' },
      { faction: 'coalition', type: 'infantry', cityId: 'klaiped', strength: 75, name: '克萊佩機動師' },
      { faction: 'coalition', type: 'infantry', cityId: 'talinga', strength: 70, name: '塔林加工業衛隊' }
    ],
    initialCommanders: {
      cmd_lucas: 'sofiavia',
      cmd_victor: 'oslaiwen',
      cmd_soren: 'sarato',
      cmd_lorenz: 'alka'
    }
  },
  {
    id: 'scen_strait',
    order: 7,
    badge: '第 6 戰役',
    tag: '渡海決戰',
    title: '帝都灣渡海登陸戰',
    subtitle: '破雷掃海・無畏艦隊強襲奧斯維倫',
    difficulty: 4,
    turnLimit: 14,
    isTutorial: false,
    allowedModes: ['republic_vs_ai', 'coalition_vs_ai', 'hotseat_pvp'],
    defaultMode: 'republic_vs_ai',
    cameraFocus: { x: 320, y: 380 },
    desc: '西線全面打通後，最後一道天塹便是布滿水雷與皇家鐵甲艦隊的帝都灣。以無畏艦隊跨海砲擊掃雷，掩護空運與裝甲登陸奪取帝都奧斯維倫與赫蘭德！',
    objectiveText: '14 回合內渡海攻克帝都「奧斯維倫」與「赫蘭德」',
    activeCityIds: ['erna', 'yindong', 'op_west_isthmus', 'op_blackstone_bend', 'dreva', 'kalmo', 'lorili', 'osviren', 'heland', 'molga', 'op_shajidar'],
    initialOwners: {
      erna: 'republic',
      yindong: 'republic',
      op_west_isthmus: 'republic',
      op_blackstone_bend: 'republic',
      dreva: 'republic',
      kalmo: 'republic',
      lorili: 'coalition',
      osviren: 'coalition',
      heland: 'coalition',
      molga: 'coalition',
      op_shajidar: 'coalition'
    },
    supplySources: {
      republic: { permanent: ['erna', 'yindong'], capturable: ['kalmo'] },
      coalition: { permanent: ['osviren', 'heland'], capturable: [] }
    },
    republicCore: ['erna', 'yindong'],
    coalitionCore: ['osviren'],
    republicObjectives: ['osviren', 'heland'],
    initialIp: { republic: 100, coalition: 75 },
    initialCp: { republic: 45, coalition: 40 },
    initialUnits: [
      { faction: 'republic', type: 'fleet', cityId: 'kalmo', strength: 100, name: '共和國遠洋無畏艦隊' },
      { faction: 'republic', type: 'airborne', cityId: 'dreva', strength: 95, name: '空運渡海先鋒旅' },
      { faction: 'republic', type: 'train', cityId: 'op_blackstone_bend', strength: 95, name: '西線重裝支援團' },
      { faction: 'republic', type: 'infantry', cityId: 'yindong', strength: 85, name: '殷東登陸預備師' },
      { faction: 'coalition', type: 'fleet', cityId: 'osviren', strength: 100, name: '皇家近衛鐵甲艦隊' },
      { faction: 'coalition', type: 'infantry', cityId: 'heland', strength: 85, entrenched: true, name: '赫蘭德海防師' },
      { faction: 'coalition', type: 'infantry', cityId: 'lorili', strength: 75, name: '洛厘里側翼衛隊' },
      { faction: 'coalition', type: 'infantry', cityId: 'molga', strength: 75, name: '莫爾加礦運守備師' }
    ],
    initialCommanders: {
      cmd_victor: 'dreva',
      cmd_admiral: 'osviren',
      cmd_lorenz: 'heland'
    }
  },
  {
    id: 'grand_campaign',
    order: 8,
    badge: '★ 全面戰役',
    tag: '41 城完全體',
    title: '六年戰爭：東大陸全面戰役',
    subtitle: '41 節點 × 四代魔法威脅 × 持久戰反制工程',
    difficulty: 5,
    turnLimit: null,
    isTutorial: false,
    allowedModes: ['republic_vs_ai', 'coalition_vs_ai', 'hotseat_pvp', 'ai_spectator'],
    defaultMode: 'republic_vs_ai',
    cameraFocus: { x: 540, y: 340 },
    desc: '完整呈現東大陸與帝國西陸 41 戰略節點（含紫點密集區新增之 6 座聯軍陣地）！聯軍坐擁高 IP 爆兵與逐回合逼近的四代魔法威脅；兩姑寺除了精銳閃擊奪重鎮外，更可建造「📡 反空間抑制塔」與「⚙ 佔領區合成兵工廠」正面打持久戰！',
    objectiveText: '奪取 5 大核心樞紐稱霸東大陸（或築塔抗衡四代威脅）',
    activeCityIds: null,
    initialOwners: null,
    supplySources: WG_SUPPLY_SOURCES,
    republicCore: WG_REPUBLIC_CORE,
    coalitionCore: ['osviren', 'sarato'],
    republicObjectives: WG_REPUBLIC_OBJECTIVES,
    initialIp: WG_INITIAL_IP,
    initialCp: { republic: WG_INITIAL_CP, coalition: WG_INITIAL_CP },
    initialUnits: WG_INITIAL_UNITS,
    initialCommanders: null
  }
];

export const WG_SCENARIO_BY_ID = Object.fromEntries(WG_SCENARIOS.map((s) => [s.id, s]));

export function getScenarioActiveCitySet(scenarioId) {
  const sc = WG_SCENARIO_BY_ID[scenarioId];
  if (!sc || !Array.isArray(sc.activeCityIds)) return null;
  return new Set(sc.activeCityIds);
}
