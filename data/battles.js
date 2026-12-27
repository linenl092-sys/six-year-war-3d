// 重要戰役資料庫
export const BATTLES_DATA = [
  {
    id: 'battle-yindong',
    name: '殷東外圍阻擊戰 (Battle of Yindong Perimeter)',
    timeframe: '戰爭第 1 年 1 月',
    phase: 'blue',
    phaseName: '第一階段（藍線）',
    status: 'CANON',
    location: '兩姑寺共和國西線邊境・殷東市外圍鐵路線',
    belligerents: {
      attackers: ['染柒帝國東征第一軍團'],
      defenders: ['兩姑寺國民自衛軍・初級魔導守備旅']
    },
    strategicGoals: {
      empire: '直插兩姑寺工業核心殷東市，瓦解新興政權之生產能力。',
      republic: '守住雙子星工業樞紐殷東與二納市外圍走廊，為全軍動員爭取時間。'
    },
    preWarContext: '共和國宣布獨立不到一個月，帝國東征平叛部隊先鋒已抵達兩姑寺邊境要衝，前線工廠甚至仍在趕工首批零件。',
    forcesAndEquipment: '帝國軍出動朋族重裝步兵 12 萬人、蒸汽軌道砲 40 門；共和國軍動員 9 萬守軍，連夜改裝 18 門固定式初代魔導重砲死守正面總寬 5 公里、最窄僅 400 公尺的鐵路橋咽喉。',
    courseOfBattle: '帝國軍以密集重步兵衝鋒，共和國軍將魔力穩定器安裝於野戰重砲，維持了長達 72 小時的魔力速射壓制；隨後白族青年突擊隊夜襲炸毀帝國前線彈藥庫，迫使帝國軍退守鐵路隘口。',
    outcome: '共和國防禦性戰術勝利，帝國西征先頭部隊受挫後撤 45 公里。',
    casualties: {
      republic: '陣亡 18,200 人，死傷合計逾 50,000 人',
      empire: '陣亡 29,000 人，俘虜與受傷 45,000 人'
    },
    strategicImpact: '粉碎了帝國迅速扼殺共和國於搖籃的企圖，確立了西線長達六年的拉鋸防禦線。',
    politicalDiplomaticAftermath: '共和國議會強硬派威望登頂，隨即於次月通過對東方全面進攻之提案。',
    nextPhaseInfluence: '為東線「藍線」閃擊爭取了關鍵的集結窗口期。',
    mapCoords: { x: 530, y: 315 }
  },
  {
    id: 'battle-rilef-granary',
    name: '黎萊弗平原合圍戰 (Battle of the Rilef Granary Pocket)',
    timeframe: '戰爭第 1 年 8 月 ～ 第 2 年 1 月',
    phase: 'blue',
    phaseName: '第一階段（藍線）',
    status: 'CANON',
    location: '黎萊弗大公國中部黑土平原・奧斯萊文周邊',
    belligerents: {
      attackers: ['兩姑寺遠征東線第一軍團'],
      defenders: ['黎萊弗王國野戰軍・維提方亞援軍・南班時山岳兵團']
    },
    strategicGoals: {
      republic: '奪取東方最大的糧倉腹地，解決共和國核心城市迫在眉睫的糧荒。',
      defenders: '死守小麥產區與首都奧斯萊文，並以焦土作戰阻滯白族軍隊推進。'
    },
    preWarContext: '共和國建國半年後城市糧食庫存見底，議會下達無休止之收繳令，戰場迅速擴大至黎萊弗平原。',
    forcesAndEquipment: '共和國 32 萬東線主力配屬裝甲列車；黎萊弗 18 萬禾族守軍結合 6 萬維提方亞與南班時增援步兵。',
    courseOfBattle: '共和國軍實施步砲協同鉗形攻勢，切斷平原補給線並將黎軍圍困於奧斯萊文以東走廊與海岬。黎軍焚毀逾十三萬公頃麥田實施焦土，惟奧斯萊文北港獨立海岬保稅筒倉的 26 萬噸硬麥因卡於雙方交火死角而免於戰火，歷經五個半月合圍後隨首都投降完整落入共和國之手。',
    outcome: '共和國決定性勝利，首都奧斯萊文與黎萊弗西部平原淪陷、大公國中樞瓦解（中東部於綠、黃線階段推進）。',
    casualties: {
      republic: '陣亡 68,400 人，重傷凍殘及減員 35,200 人',
      defenders: '陣亡 140,000 人，平民饑荒與圍困死亡約 650,000 人'
    },
    strategicImpact: '共和國短暫緩解了後方二納與殷東的飢荒危機，並在此後四年從黎萊弗強行徵糧，但也承擔了巨大的佔領治安成本。',
    politicalDiplomaticAftermath: '黎萊弗退出戰場，東方邦聯糧食生命線被腰斬，各國爆發糧食配給危機。',
    nextPhaseInfluence: '戰線正式推進至藍線頂點，共和國開始直面維提方亞與希洛蒂納的山川天險。',
    mapCoords: { x: 645, y: 248 }
  },
  {
    id: 'battle-zephyr-gap',
    name: '風息天塹高空空地決戰 (Battle of Zephyr Gap)',
    timeframe: '戰爭第 2 年 5 月 ～ 第 2 年 11 月',
    phase: 'blue',
    phaseName: '第一階段（藍線）',
    status: 'CANON',
    location: '希洛蒂納公國・塞菲爾空防要塞、斷鷹台前哨與風息走廊峽谷群（阿爾維亞距西端塞菲爾約 93 公里）',
    belligerents: {
      attackers: ['兩姑寺陸空聯合作戰群（首次投入空運魔導旅）'],
      defenders: ['希洛蒂納皇家翼衛軍・塞菲爾高地守備團・安薩思要塞部隊']
    },
    strategicGoals: {
      republic: '拔除緊鄰風息天塹的塞菲爾空防要塞，打開封鎖索菲維亞的南翼通道。',
      hilotina: '利用翼族高空滑翔與塞菲爾懸崖要塞，徹底截斷共和國東進物資動脈。'
    },
    preWarContext: '希洛蒂納翼族部隊依托塞菲爾要塞頻繁夜襲共和國鐵路輸送隊，造成後勤補給嚴重延誤。',
    forcesAndEquipment: '希洛蒂納 8 萬翼族高空武裝戰士；共和國投入 18 萬地面部隊，搭配第一空運魔導突擊旅三個營（約 1,620 人、60 架改裝雙翼母機拖曳投放）。',
    courseOfBattle: '共和國首次動用重型飛機將裝有魔導飛行裝置的士兵運送至 4,000 公尺高空釋放。魔導兵以俯衝術式與燃燒彈壓制翼族巢穴要塞，地面砲兵實施延伸轟炸，歷經半年殘酷山地拉鋸撕開塞菲爾外圍防線。',
    outcome: '共和國付出沉重代價攻陷北部首都阿爾維亞，西推 90 公里抵斷鷹台前哨（距塞菲爾哨線 3 公里）並壓制風息走廊外圍，希洛蒂納退守西端塞菲爾核心與南部國土。',
    casualties: {
      republic: '陣亡 92,000 人（魔導突擊兵折損過半）',
      hilotina: '陣亡 115,000 人，懸崖部落遭毀滅性轟炸平民死傷 180,000 人'
    },
    strategicImpact: '證明了初代空運魔導作戰在山地戰中的突破能力，打破了翼族百年間的天然空中禁區神話。',
    politicalDiplomaticAftermath: '希洛蒂納喪失了與維提方亞的西側高空防禦主動權，兩國陷入被各個擊破的危局。',
    nextPhaseInfluence: '標誌著藍線第一階段正式結束，戰線向綠線（第二階段）大舉延伸。',
    mapCoords: { x: 505, y: 385 }
  },
  {
    id: 'battle-sofiavia-first',
    name: '第一次索菲維亞圍城戰 (First Siege of Sofiavia)',
    timeframe: '戰爭第 3 年 2 月 ～ 第 3 年 7 月',
    phase: 'green',
    phaseName: '第二階段（綠線）',
    status: 'CANON',
    location: '維提方亞首都・索菲維亞城鄉防線',
    belligerents: {
      attackers: ['兩姑寺東線攻堅兵團（總兵力 30 萬）'],
      defenders: ['維提方亞首都衛戍軍・絲族特種阻絕工兵・南班時與安薩思志願軍（總兵力 22 萬）']
    },
    strategicGoals: {
      republic: '一舉奪取維國首都，直接佔領該國關鍵油田，徹底解決燃料危機。',
      vitifania: '依託全城「蛛網線絲」地下隧道與水泥要塞群，迫使白族軍隊流盡鮮血。'
    },
    preWarContext: '共和國進入綠線擴張期，前線車輛與魔導工廠石油儲備見底，軍方下達「不惜代價拿下油田中心」的死命令。',
    forcesAndEquipment: '共和國投入 300 門重型榴彈砲與 30 萬大軍；維國絲族運用指尖感應絲與魔法強化纖維陷阱將街道化為絞肉機。',
    courseOfBattle: '城防軍巧妙利用感應絲陷阱瓦解共和國步兵衝鋒，地下坑道戰使共和國重砲失去目標。歷經 5 個月殘酷肉搏，共和國後勤因暴雨泥濘崩潰，彈藥不濟被迫解除首次圍城，撤退至外圍封鎖線。',
    outcome: '維提方亞防禦戰術勝利，共和國首次遭遇大戰爆發以來最重大的攻堅挫敗。',
    casualties: {
      republic: '陣亡與傷殘 110,000 人',
      vitifania: '軍民傷亡 85,000 人'
    },
    strategicImpact: '打破了共和國半年內結束東線的狂妄預期，戰爭正式轉入深度總體消耗戰。',
    politicalDiplomaticAftermath: '維提方亞士氣大振，向農帕帝國緊急請求貸款與武器援助；農帕帝國持續以貸款、裝備與經高原鐵路西運之志願軍支援，但未直接全面參戰。',
    nextPhaseInfluence: '迫使共和國議會實行全體青年動員與戰時軍管，研發更殘酷的魔導爆破鑽地技術以應對第二次終局圍城。',
    mapCoords: { x: 590, y: 352 }
  },
  {
    id: 'battle-western-rail',
    name: '西線鐵路推移大會戰 (Battle of the Western Rail Arteries)',
    timeframe: '戰爭第 3 年 9 月 ～ 第 4 年 2 月',
    phase: 'green',
    phaseName: '第二階段（綠線）',
    status: 'CANON',
    location: '東大陸西部・染柒帝國屬地德雷瓦鐵路樞紐',
    belligerents: {
      attackers: ['兩姑寺西線集團軍（40 萬人）'],
      defenders: ['染柒帝國東大陸守軍（48 萬人）']
    },
    strategicGoals: {
      republic: '攻克西線鐵路樞紐德雷瓦，將帝國主力推向沿海總部卡爾莫，解除後方殷東與二納的側翼威脅。',
      empire: '守住德雷瓦鐵路動脈，維持東大陸屬地與東方各國夾擊共和國之勢。'
    },
    preWarContext: '帝國利用德雷瓦鐵路樞紐持續增兵，西線戰壕長達 200 公里，雙方泥濘與凍土作戰長達兩年未有決定性突破。',
    forcesAndEquipment: '雙方合計近百萬軍隊對峙，投入超過 2,000 門火砲、數十列裝甲巡邏車與毒氣魔力煙霧。',
    courseOfBattle: '共和國以工廠拆解設備改裝的特種魔導掘進機夜間滲透，炸毀德雷瓦主鐵路橋；朋族步兵堅守防線浴血抗擊，但在雙重側翼被突破後秩序崩潰，撤往沿海軍事總部卡爾莫。',
    outcome: '共和國取得戰略突破，攻克德雷瓦鐵路樞紐並將帝國軍隊壓制至海峽沿岸。',
    casualties: {
      republic: '陣亡 135,000 人，傷殘 190,000 人',
      empire: '陣亡 185,000 人，被俘 90,000 人'
    },
    strategicImpact: '帝國在東大陸內陸的統治根基遭到致命瓦解，再也無法對兩姑寺本土構成實質陸上威脅。',
    politicalDiplomaticAftermath: '帝國國內承受巨大人口消耗與工潮壓力，皇家樞密院決定將戰略重點轉為守護卡爾莫最後撤離點與本土近海絕對防禦。',
    nextPhaseInfluence: '使共和國得以抽調西線精銳，全力投入對維提方亞索菲維亞的第二次終局圍城。',
    mapCoords: { x: 400, y: 450 }
  },
  {
    id: 'battle-sofiavia-final',
    name: '第二次索菲維亞終局圍城戰 (Second & Final Siege of Sofiavia)',
    timeframe: '戰爭第 4 年 8 月 ～ 第 5 年 2 月',
    phase: 'yellow',
    phaseName: '第三階段（黃線）',
    status: 'CANON',
    location: '維提方亞首都・索菲維亞',
    belligerents: {
      attackers: ['兩姑寺東線聯合總軍（55 萬人）'],
      defenders: ['維提方亞最後城防衛隊・烏利克地護路軍及武裝平民（約 35 萬人）']
    },
    strategicGoals: {
      republic: '徹底拔除維提方亞政權，取得全部油田控制權，結束長達兩年的封鎖與圍城泥潭。',
      vitifania: '孤注一擲守衛最後國土，等待東方聯軍解圍。'
    },
    preWarContext: '經歷第 3 年首次圍城挫敗及長達一年的外圍斷水封鎖後，索菲維亞外圍油田已被佔領，城內完全斷糧，居民以死馬、皮革與合成魔草充飢。',
    forcesAndEquipment: '共和國集結了東線所有重型攻城臼砲與魔導爆破隊；守軍無重裝備，但利用倒塌建築構建地下立體絕命防禦陣。',
    courseOfBattle: '共和國實行無差別日夜高爆彈覆蓋，將整座歷史古都夷為瓦礫平地。工兵部隊使用高濃度魔力燃燒劑灌注地下防禦網，城防司令部拒絕投降。最後一處地下堡壘陷落後，守軍全數陣亡。',
    outcome: '維提方亞首都陷落，守軍遭到徹底殲滅，維提方亞宣告亡國。',
    casualties: {
      republic: '陣亡 145,000 人，重傷 210,000 人',
      vitifania: '軍人陣亡 240,000 人，城內平民死亡超過 480,000 人（戰前百萬大城僅餘數萬老弱）'
    },
    strategicImpact: '東方抵抗聯盟最堅硬的支柱崩塌，東大陸中南部抵抗力量全面瓦解。',
    politicalDiplomaticAftermath: '共和國宣布成立「南境油田軍管行政廳」；東方三國（黎、希、維）至此全部滅亡。',
    nextPhaseInfluence: '共和國軍隊向東北部的西俄地區與尚旺脫塞萬推進，並派遣小規模飛行旅對花加、胡澎發動遠程突擊。',
    mapCoords: { x: 622, y: 330 }
  },
  {
    id: 'battle-shangdu-partition',
    name: '塞萬突擊戰與西俄割裂 (Assault on Sewan & Western Russ Partition)',
    timeframe: '戰爭第 5 年 4 月 ～ 第 5 年 11 月',
    phase: 'yellow',
    phaseName: '第三階段（黃線）',
    status: 'CANON',
    location: '尚旺脫首都塞萬周邊・西俄黑土煤田走廊',
    belligerents: {
      attackers: ['兩姑寺北方突進軍團・南翼遠程飛行旅'],
      defenders: ['俄尼西亞西部防禦軍・尚旺脫首都守備軍']
    },
    strategicGoals: {
      republic: '奪取塞萬鐵路樞紐與西俄煤田，同時以飛行旅震撼南方城邦花加與胡澎，迫使東線全面停火。',
      defenders: '守護通往農帕帝國的最後陸上商道，保全首都塞萬與北境首都維亞特。'
    },
    preWarContext: '東方三國覆滅後，俄尼西亞與尚旺脫在邊境構築塹壕，但軍隊疲憊、武器奇缺。',
    forcesAndEquipment: '共和國投入裝甲列車巡邏隊、快速魔導突擊兵與一小規模遠程飛行旅；守軍多為地方動員兵。',
    courseOfBattle: '共和國軍實施快速穿插，直撲塞萬平原完成合圍，尚旺脫政府撤離南遷；西俄煤田防線被撕裂，俄軍退守首都維亞特與北方凍土。同一時期，一小規模飛行旅突擊攻佔人口稀少的花加首都瓦萊恩與胡澎首都維羅特，但因維持佔領成本過大不久便撤軍，黃線最終戰線止步於此。',
    outcome: '共和國攻陷塞萬周邊並迫使俄尼西亞割讓西俄地區（維亞特與其餘本土未失）；花加、胡澎未全境被佔；安薩思、南班時本土依舊屹立。',
    casualties: {
      republic: '陣亡 42,000 人',
      defenders: '俄尚兩軍陣亡 88,000 人，平民流亡凍死 150,000 人'
    },
    strategicImpact: '共和國陸上擴張到達戰力與補給極限，黃線就此定型。',
    politicalDiplomaticAftermath: '俄尼西亞簽署局部協定割讓西俄地區，保留維亞特與其餘國土；尚旺脫退縮南部殘存。',
    nextPhaseInfluence: '狂熱氣氛促使共和國議會將視線轉向海峽對岸的帝國帝都奧斯維倫。',
    mapCoords: { x: 662, y: 438 }
  },
  {
    id: 'battle-imperial-bay',
    name: '帝都灣海空遠征慘敗戰 (Battle of the Imperial Bay)',
    timeframe: '戰爭第 6 年 4 月 ～ 第 6 年 8 月',
    phase: 'yellow',
    phaseName: '第三階段（黃線）',
    status: 'CANON',
    location: '染柒帝國本土近海・奧斯維倫帝都灣外海與赫蘭德軍港防線',
    belligerents: {
      attackers: ['兩姑寺共和國遠征艦隊（全部海軍主力）'],
      defenders: ['染柒帝國皇家近衛鐵甲艦隊・赫蘭德與帝都灣岸防巨砲要塞群']
    },
    strategicGoals: {
      republic: '跨海登陸帝國帝都奧斯維倫，迫使帝國簽署無條件投降書，一舉終結白族戰爭。',
      empire: '利用海峽水文與赫蘭德外圍要塞，徹底葬送共和國海軍，保住帝都。'
    },
    preWarContext: '第 5 年卡爾莫陷落後，帝國雖被逐出東大陸，但本土完好。共和國議會不顧海軍遠洋經驗極度匱乏之反對，強令傾全國艦船發動遠征。',
    forcesAndEquipment: '共和國集結各型改裝戰艦與登陸運兵船 180 艘、遠洋陸海官兵約 12 萬人；帝國動員本土重裝鐵甲主力艦 12 艘、赫蘭德外圍與岸防 400mm 巨砲群 16 座。',
    courseOfBattle: '共和國艦隊駛入帝都灣狹窄雷區，遭遇帝國水雷與赫蘭德岸防要塞的交叉火網伏擊；帝國皇家鐵甲巡洋艦隊切斷退路。共和國空運魔導兵因海上強烈橫風與防空爆裂彈大批墜海，登陸船隊被逐一擊沉。',
    outcome: '共和國遠洋艦隊遭到毀滅性全殲（折損約 12 萬人）；帝國本土防衛取得完全勝利。',
    casualties: {
      republic: '艦船沉沒 162 艘，海軍與遠征官兵陣亡溺斃約 120,000 人（全軍覆沒）',
      empire: '受損艦船 4 艘，陣亡 6,800 人'
    },
    strategicImpact: '徹底打破了共和國迫使帝國投降的幻想，宣告共和國軍事擴張能力的徹底枯竭。',
    politicalDiplomaticAftermath: '國內爆發空前政治海嘯與反戰暴動，工廠罷工，議會威信掃地；雙方在艾達旦聯邦與農帕帝國斡旋下迅速簽署《大戰全境停戰協定》。',
    nextPhaseInfluence: '白族戰爭正式劃上句點。大陸進入滿目瘡痍、死傷六千萬的殘酷戰後世界格局。',
    mapCoords: { x: 330, y: 500 }
  }
];


// 前線交鋒索引：八場決戰之外的中小型戰鬥與戰術行動（推演補完）
export const MINOR_BATTLES = [
  { id: 'm01', name: '界河渡河戰', year: 1, phase: 'blue', location: '黎萊弗西部邊境界河', summary: '共和國工兵以三代制式並聯魔導爆破索撕開邊境要塞群，浮橋部隊強渡界河。', result: '共和國突破，建立縱深 35 公里橋頭堡。', casualties: '雙方合計約 21,000 人' },
  { id: 'm02', name: '德雷瓦平原遭遇戰', year: 1, phase: 'blue', location: '西線德雷瓦外圍平原', summary: '帝國第二梯隊 30 萬朋族步兵反撲，遭魔力穩定器火砲速射壓制。', result: '帝國攻勢受挫，西線轉入壕溝對峙。', casualties: '帝國約 60,000 人、共和國約 48,000 人' },
  { id: 'm03', name: '黑土農耕帶掃蕩', year: 1, phase: 'blue', location: '黎萊弗西部農耕走廊', summary: '共和國快速縱隊強行徵收糧倉，黎萊弗禾族民兵與焦土隊層層阻滯。', result: '共和國取得短期糧食，平民大量逃亡。', casualties: '軍民合計約 70,000 人' },
  { id: 'm04', name: '鐵路隘口爭奪戰', year: 1, phase: 'blue', location: '殷東—邊境鐵路隘口', summary: '白族青年突擊隊夜襲帝國前線彈藥庫，追擊部隊封鎖隘口。', result: '帝國西征軍後撤 45 公里，共和國守住工業走廊。', casualties: '帝國約 33,000 人' },
  { id: 'm05', name: '塞菲爾外圍前哨戰（翼族夜襲白水界河鐵路）', year: 1, phase: 'blue', location: '白水界河鐵路橋與塞菲爾峽谷外圍', summary: '第 1 年 9 月翼族滑翔部隊自塞菲爾夜襲共和國白水界河後勤鐵路與彈藥列車，共和國緊急增派防空與護路營。', result: '東線補給短暫延誤，促使共和國加速組建空運魔導突擊旅。', casualties: '共和國約 9,000 人、翼族約 4,000 人' },
  { id: 'm06', name: '索菲維亞北郊空襲', year: 2, phase: 'blue', location: '索菲維亞北郊', summary: '共和國以重型雙翼機跨線投放空運魔導突擊兵，突襲維國北部要塞群。', result: '戰術突襲奏效，擾亂維國北翼防線調度。', casualties: '維國約 12,000 人' },
  { id: 'm07', name: '西線黑石彎道伏擊戰', year: 2, phase: 'blue', location: '西線德雷瓦外圍・黑石彎道', summary: '第 2 年 2 月染柒帝國出動三列重甲巡航列車反撲西線，遭共和國鎢芯超高速魔導穿甲彈伏擊擊毀旗艦「皇冠裁決號」。', result: '帝國裝甲列車攻勢受挫，西線再陷春融泥淖與壕溝對峙。', casualties: '雙方合計約 17,000 人' },
  { id: 'm08', name: '黑泉東緣油區與輸油管清剿戰', year: 3, phase: 'green', location: '黑泉盆地東緣油區', summary: '繼第 2 年 3 月藍線奪取黑泉西側井場後，共和國裝甲縱隊於綠線階段清剿黑泉東緣殘餘油區與輸油管幹線。', result: '鞏固南境油管輸送線，惟游擊破襲不斷。', casualties: '維國約 8,000 人' },
  { id: 'm09', name: '索菲維亞地下坑道戰', year: 3, phase: 'green', location: '索菲維亞舊城', summary: '維國感應絲陷阱與地下隧道網使共和國重砲失效，雙方逐屋爭奪。', result: '共和國首次圍城失敗，被迫撤往外圍。', casualties: '共和國約 110,000 人' },
  { id: 'm10', name: '德雷瓦鐵路破襲戰', year: 3, phase: 'green', location: '德雷瓦鐵路主橋', summary: '共和國魔導掘進機夜間滲透，炸毀德雷瓦補給主橋。', result: '帝國西線補給中斷，德雷瓦易手。', casualties: '雙方合計約 26,000 人' },
  { id: 'm11', name: '塞菲爾空防要塞拔點戰', year: 4, phase: 'green', location: '希洛蒂納・塞菲爾要塞', summary: '空運魔導兵與重砲聯手壓制塞菲爾崖頂空防陣地，拔除翼族制空支柱。', result: '塞菲爾陷落，希洛蒂納最後空防支柱瓦解。', casualties: '翼族約 16,000 人' },
  { id: 'm12', name: '希國南部山區掃蕩戰', year: 4, phase: 'green', location: '希洛蒂納南部高山防區', summary: '塞菲爾拔點後，共和國突擊營與步兵師南下合圍南部最後抵抗據點。', result: '南部國土失守，希洛蒂納宣告滅亡。', casualties: '翼族約 29,000 人' },
  { id: 'm13', name: '東部糧倉反擊戰', year: 4, phase: 'green', location: '黎萊弗東部平原', summary: '黎萊弗殘餘游擊隊焚毀糧倉並襲擊佔領軍徵糧隊。', result: '共和國清剿並加強糧食管制，加劇佔領區飢荒。', casualties: '平民約 23,000 人' },
  { id: 'm14', name: '瓦萊恩與維羅特飛行突擊', year: 5, phase: 'yellow', location: '花加首都瓦萊恩・胡澎首都維羅特', summary: '共和國派遣一小規模飛行旅長途突擊南方兩城，短暫攻佔瓦萊恩與維羅特。', result: '因維持佔領成本過大不久即撤軍，未全境佔領兩國。', casualties: '軍民合計約 18,000 人' },
  { id: 'm15', name: '西俄凍土阻擊戰', year: 5, phase: 'yellow', location: '西俄山口', summary: '俄軍霜族部隊依託凍土工事遲滯共和國縱隊，掩護主力退守首都維亞特。', result: '西俄地區遭割讓，維亞特與其餘本土未失。', casualties: '俄尼西亞約 27,000 人' },
  { id: 'm16', name: '赫蘭德外海水雷戰', year: 6, phase: 'yellow', location: '赫蘭德軍港與帝都灣入口', summary: '共和國掃雷艦隊遭赫蘭德岸防砲與隱蔽水雷交叉伏擊。', result: '遠征艦隊航路受阻，陷入帝國火網合圍。', casualties: '共和國艦船 23 艘' },
  { id: 'm17', name: '海峽反潛與魚雷夜襲', year: 6, phase: 'yellow', location: '帝都海峽', summary: '帝國潛艦與魚雷艇夜襲共和國登陸運輸船團。', result: '共和國登陸兵力損失過半。', casualties: '共和國約 21,000 人' },
  { id: 'm18', name: '阿爾卡西界防禦砲戰', year: 6, phase: 'yellow', location: '安薩思西界・阿爾卡外圍', summary: '停戰前夕共和國對安薩思要塞群進行最後砲擊試探，遭磐族守軍擊退。', result: '安薩思本土六年未被攻破，隨即全境停火。', casualties: '雙方合計約 4,500 人' },
  { id: 'm19', name: '北洋低強度海戰', year: 1, phase: 'blue', location: '北洋航道・二納外海至艾達旦聯邦近海', summary: '二納外海 12 海里磁暴濃霧、暗礁與殷東鋪設的 3,000 枚繫留水雷成功阻絕染柒帝國艦隊，唯獨具備向、聆、夜三族破霧探雷天賦的艾達旦聯邦艦隊構成實質威脅並爆發低強度交火。', result: '聯邦評估得不償失，於一年內退戰轉為武裝中立禁運。', casualties: '雙方合計約 12,000 人' }
];
