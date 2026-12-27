// 世界觀設定清單與基準資料庫
export const SETTING_STATUS = {
  CANON: { id: 'CANON', label: '既定設定', color: '#eab308', badgeClass: 'badge-canon' },
  DEDUCTION: { id: 'DEDUCTION', label: '推演補完', color: '#38bdf8', badgeClass: 'badge-deduction' },
  TENTATIVE: { id: 'TENTATIVE', label: '暫定推演', color: '#c084fc', badgeClass: 'badge-tentative' },
  TODO: { id: 'TODO', label: '待補資料', color: '#94a3b8', badgeClass: 'badge-todo' }
};


export const WORLD_BASE = {
  era: '一戰前夕科技水準 ＋ 三代魔法革命工業化體系',
  totalWarDuration: '6年',
  totalCasualties: 60000000, // 6,000萬人
  phases: [
    { id: 'blue', name: '第一階段：藍線推進', years: '第1～2年', color: '#3b82f6', desc: '初期閃擊、抵擋帝國先頭反撲，東線攻佔黎萊弗首都奧斯萊文與西部平原，並奪取希洛蒂納北部首都阿爾維亞。' },
    { id: 'green', name: '第二階段：綠線擴張', years: '第3～4年', color: '#22c55e', desc: '東方邦聯主防線崩潰，塞菲爾與南部失守致希洛蒂納覆滅，推進黎萊弗中東部，維提方亞首都陷入圍城。' },
    { id: 'yellow', name: '第三階段：黃線終局', years: '第5～6年', color: '#eab308', desc: '維提方亞覆滅，西俄地區割讓、尚旺脫首都（塞萬）周邊失陷，兩姑寺一小規模飛行旅突擊攻佔花加與胡澎首都（瓦萊恩、維羅特）後因佔領成本過大隨即撤軍，帝國被逐出東大陸；遠征帝都海軍覆滅，大戰停戰。' }
  ]
};


export const RACE_RULES = [
  {
    id: 'naming-appearance',
    title: '命名與外觀鐵則',
    subtitle: 'NAMING & CONCEALMENT',
    summary: '人族亞種統一命名為單字加「族」（共二十三個支系）；所有種族（含人族支系與魔族亞種）在施展能力前，外表皆與常人無異，無法以肉眼辨別，需依戶籍、檢測或能力施展時的表徵辨識。各支系先天生理特質嚴格遵循母系遺傳，跨族通婚子女僅繼承生母特質，不產生混合或疊加能力。',
    status: 'CANON'
  },
  {
    id: 'magic-aptitude',
    title: '魔法適應性無關論',
    subtitle: 'APTITUDE PARITY',
    summary: '三代與四代魔法的駕馭門檻取決於個人算力、學術理論與工業資源；種族特質僅為微弱的先天生理或感官差異，對魔法適應性影響不大。',
    status: 'CANON'
  },
  {
    id: 'demon-rejection',
    title: '魔族生理與排異規則',
    subtitle: 'BIOLOGICAL REJECTION',
    summary: '200 年前（同盟歷元年）人類藉三代魔法革命擊潰魔族霸權，但魔族仍保有六大割據政權；直到同盟歷 101～106 年的百年變局及此後百年間，隨著帝國西擴、艾達旦合組與農帕帝國東征，魔族政權才徹底退場並收斂為戰前三處聚居地（艾達旦聯邦北部、染柒帝國西部沙吉達爾高原、農帕帝國東部隔離區）及少數流散各地；魔族先天迴路與人類三代術式存在嚴重排異反應，施展高階魔法須仰賴特定生理或礦物介質壓制反噬；戰前魔族總人口少於人類，不計入十六國常規人口。',
    status: 'CANON'
  }
];


export const ETHNIC_SUBTYPES = [
  { name: '白族', code: '白', nation: '兩姑寺共和國主體（約 90%）', feature: '無任何先天特質，完全基準的常人體質。', status: 'CANON' },
  { name: '朋族', code: '朋', nation: '染柒帝國主體（約 70%）', feature: '心肺與肌耐力極強，擅長長途行軍負重。', status: 'CANON' },
  { name: '靈族', code: '靈', nation: '染柒帝國北部（前薩拉帝國故地）', feature: '屏息靜止時可折射光線，達成短暫隱身。', status: 'CANON' },
  { name: '血族', code: '血', nation: '散佈各地的無國種族（人族類、不吸血）', feature: '凝血與傷口癒合極快，能感知周遭心跳。', status: 'CANON' },
  { name: '安族', code: '安', nation: '散佈各地的無國種族（人數極少）', feature: '極端情緒誘發失控爆裂與無意識意念奪命。', status: 'CANON' },
  { name: '翼族', code: '翼', nation: '希洛蒂納（約 85%）', feature: '可藉氣流短暫滑翔，耐受高空稀薄氧氣。', status: 'CANON' },
  { name: '絲族', code: '絲', nation: '維提方亞（約 85%）', feature: '指尖可釋放微細感應絲，觸覺回饋極敏銳。', status: 'CANON' },
  { name: '禾族', code: '禾', nation: '黎萊弗（平原農耕大公國）', feature: '對土壤酸鹼與植物生長狀態有敏銳直覺。', status: 'CANON' },
  { name: '磐族', code: '磐', nation: '安薩思、南班時（高原／山地）', feature: '關節鎖定力極強，在陡峭地形重心極穩。', status: 'CANON' },
  { name: '霜族', code: '霜', nation: '俄尼西亞、格什（北境寒帶）', feature: '體溫調節極佳，能耐受極端嚴寒與低溫。', status: 'CANON' },
  { name: '瀾族', code: '瀾', nation: '然安（東南港市與群島）', feature: '水下閉氣時間極長，能敏銳察覺海流風向。', status: 'CANON' },
  { name: '香族', code: '香', nation: '花加（南方城市）', feature: '嗅覺極其敏銳，能分辨微量藥草與毒素。', status: 'CANON' },
  { name: '聲族', code: '聲', nation: '胡澎（南方城市）', feature: '聲帶構造特殊，能精準模仿任何聽過的聲音。', status: 'CANON' },
  { name: '銘族', code: '銘', nation: '烏利克地（內陸共和邦聯）', feature: '瞬間記憶力極強，過目不忘圖像與數據。', status: 'CANON' },
  { name: '察族', code: '察', nation: '尚旺脫（通商城邦同盟）', feature: '能敏銳察覺他人微表情、瞳孔與呼吸變化。', status: 'CANON' },
  { name: '豐族', code: '豐', nation: '農帕（東部平原主體多數）', feature: '消化與能量轉化極強，粗食即可維持體能。', status: 'CANON' },
  { name: '疾族', code: '疾', nation: '農帕（邊境守軍與機動兵源）', feature: '肌肉爆發力極強，短程衝刺與反應極快。', status: 'CANON' },
  { name: '鐵族', code: '鐵', nation: '農帕（內陸重工業與軍械區）', feature: '表皮角質層極為堅韌，能抵禦輕微割傷。', status: 'CANON' },
  { name: '暑族', code: '暑', nation: '農帕（南部炎熱種植區）', feature: '汗腺調節極佳，能耐受極端酷暑與乾燥。', status: 'CANON' },
  { name: '聆族', code: '聆', nation: '艾達旦聯邦（聯邦政治核心，對接魔族）', feature: '聽覺頻寬極廣，能聽見次聲波與超聲波。', status: 'CANON' },
  { name: '夜族', code: '夜', nation: '艾達旦聯邦（北方針葉林帶邦）', feature: '具備極強暗視能力，微光環境下視物如晝。', status: 'CANON' },
  { name: '向族', code: '向', nation: '艾達旦聯邦（北方風雪邊境邦）', feature: '內建微弱地磁感應，在迷霧風雪中絕不迷向。', status: 'CANON' },
  { name: '抗族', code: '抗', nation: '艾達旦聯邦（毗鄰北部魔族聚居區）', feature: '免疫系統極強，對天然毒素與瘴氣有高抗性。', status: 'CANON' }
];


export const DEMON_TRIBES = [
  { name: '雪魈族', region: '艾達旦聯邦北部（極北冰原大型部落）', feature: '體溫極低可凝結寒霜，能以低頻聲波溝通。', countermeasure: '需定期攝取極地高寒礦鹽穩定迴路。', status: 'CANON' },
  { name: '影淵族', region: '艾達旦聯邦北部（北方針葉林遊牧部落）', feature: '可融入環境陰影消除氣息，夜間感官極敏銳。', countermeasure: '仰賴暗光苔蘚萃取液壓制排異反應。', status: 'CANON' },
  { name: '石膚族', region: '染柒帝國西部沙吉達爾高原（高原礦鎮定居部落）', feature: '皮膚可短暫角質化如岩石，物理抗擊力極強。', countermeasure: '需吞服含鐵硫的火山礦粉維持穩定。', status: 'CANON' },
  { name: '嵐鴉族', region: '染柒帝國西部沙吉達爾高原（斷崖絕壁游擊部落）', feature: '可釋放靜電脈衝干擾感官，擅長絕壁攀躍。', countermeasure: '仰賴雷擊木灰燼抑止體內魔力逆流。', status: 'CANON' },
  { name: '瘴鱗族', region: '農帕（東部濕地沼澤隔離部落）', feature: '體液帶微弱麻痺毒素，能適應高濕瘴氣環境。', countermeasure: '需定期服用草本毒腺中和劑防反噬。', status: 'CANON' },
  { name: '迷霧族', region: '農帕（東南深山峽谷隔離部落）', feature: '能散發微量致幻氣息，擾亂周遭目標方向感。', countermeasure: '仰賴特定樹膠薰香平息迴路躁動。', status: 'CANON' },
  { name: '吸血鬼族', region: '大陸流散隱匿亞種', feature: '夜視與體魄極強，具血脈威壓與個體異能。', countermeasure: '施法須仰賴血性介質壓制排異反應。', status: 'CANON' },
  { name: '暗蝕族', region: '大陸都市暗巷流散亞種', feature: '能短暫吸收周遭光線，製造局部絕對黑暗。', countermeasure: '需在無光密室靜滯以自然代謝排異。', status: 'CANON' }
];
