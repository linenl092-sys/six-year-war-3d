import {
  SETTING_STATUS,
  WORLD_BASE,
  RACE_RULES,
  ETHNIC_SUBTYPES,
  DEMON_TRIBES,
} from '../../data/worldSettings.js';
import { MAGIC_TECH_DATA } from '../../data/magicTech.js';
import { NATIONS_DATA } from '../../data/nations.js';
import { BATTLES_DATA, MINOR_BATTLES } from '../../data/battles.js';
import { WAR_GLOBAL_OVERVIEW, TIMELINE_DATA } from '../../data/timeline.js';
import { DEMOGRAPHICS_DATA } from '../../data/demographics.js';
import { initZhController } from '../../src/zhDom.js';
import { matchesZhSearch } from '../../src/zhConvert.js';
import { getNationFlagMeta, renderFlagHtml } from '../../src/nationFlags.js';

const THEME_KEY = 'syw_codex_theme_v1';
const VALID_TABS = ['races', 'magitech', 'nations', 'battles', 'timeline', 'economy'];

const TAB_LABELS = {
  races: '種族與鐵則',
  magitech: '魔法與軍工',
  nations: '十六國檔案',
  battles: '戰役檔案',
  timeline: '六年年表',
  economy: '人口與經濟',
};

const state = {
  tab: 'races',
  battlePhase: 'all',
  timelineYear: 'all',
  query: '',
};

const els = {
  btnTheme: document.getElementById('btn-theme'),
  searchInput: document.getElementById('codex-search'),
  btnClear: document.getElementById('btn-search-clear'),
  tabsWrap: document.getElementById('codex-tabs'),
  searchResults: document.getElementById('search-results'),
  tabContent: document.getElementById('tab-content'),
};

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(n) {
  if (typeof n !== 'number' || Number.isNaN(n)) return esc(n);
  return n.toLocaleString('en-US');
}

function statusBadge(key) {
  const s = SETTING_STATUS[key] || SETTING_STATUS.CANON;
  return `<span class="badge ${esc(s.badgeClass)}">${esc(s.label)}</span>`;
}

function phaseBadge(phase, label) {
  const cls = phase === 'green' ? 'phase-green' : phase === 'yellow' ? 'phase-yellow' : 'phase-blue';
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

function applyTheme(theme) {
  const t = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', t);
  els.btnTheme.textContent = t === 'light' ? '☾' : '☀';
  try { localStorage.setItem(THEME_KEY, t); } catch {}
}

function loadTheme() {
  try {
    return localStorage.getItem(THEME_KEY) || 'dark';
  } catch {
    return 'dark';
  }
}

/* ================= 各分頁渲染 ================= */

function renderRaces() {
  const phasesHtml = WORLD_BASE.phases
    .map(
      (p) => `
      <div class="card card-gold">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
          ${phaseBadge(p.id, p.name)}
          <span class="card-muted num">${esc(p.years)}</span>
        </div>
        <p class="card-text">${esc(p.desc)}</p>
      </div>`
    )
    .join('');

  const rulesHtml = RACE_RULES.map(
    (r) => `
    <div class="card card-gold">
      <div class="card-kicker">${esc(r.subtitle)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
        <div class="card-title">${esc(r.title)}</div>
        ${statusBadge(r.status)}
      </div>
      <p class="card-text">${esc(r.summary)}</p>
    </div>`
  ).join('');

  const humansHtml = ETHNIC_SUBTYPES.map(
    (e) => `
    <div class="card race-card">
      <div class="race-top">
        <div class="seal-char">${esc(e.code)}</div>
        <div>
          <div class="race-name">${esc(e.name)}</div>
          <div class="race-nation">${esc(e.nation)}</div>
        </div>
      </div>
      <div class="race-desc">${esc(e.feature)}</div>
    </div>`
  ).join('');

  const demonsHtml = DEMON_TRIBES.map(
    (d) => `
    <div class="card race-card">
      <div class="race-top">
        <div class="seal-char seal-demon">${esc(d.name.slice(0, 1))}</div>
        <div>
          <div class="race-name">${esc(d.name)}</div>
          <div class="race-nation">${esc(d.region)}</div>
        </div>
      </div>
      <div class="race-desc">${esc(d.feature)}</div>
      <div class="race-note"><strong>排異壓制：</strong>${esc(d.countermeasure)}</div>
    </div>`
  ).join('');

  return `
    <div class="sec-heading"><h2>世界基準與三階段戰局</h2><span class="sec-count">${esc(WORLD_BASE.totalWarDuration)} · 死難 6,000 萬</span></div>
    <div class="card card-gold" style="margin-bottom:14px">
      <div class="card-kicker">WORLD PARADIGM</div>
      <p class="card-text"><strong>時代科技基準：</strong>${esc(WORLD_BASE.era)}</p>
    </div>
    <div class="grid-3">${phasesHtml}</div>

    <div class="sec-heading"><h2>三大種族核心鐵則</h2><span class="sec-count">${RACE_RULES.length} 條鐵則</span></div>
    <div class="grid-3">${rulesHtml}</div>

    <div class="sec-heading"><h2>二十三人族支系</h2><span class="sec-count">${ETHNIC_SUBTYPES.length} 支系（母系單線遺傳）</span></div>
    <div class="grid-3">${humansHtml}</div>

    <div class="sec-heading"><h2>八大魔族亞種</h2><span class="sec-count">${DEMON_TRIBES.length} 亞種</span></div>
    <div class="grid-2">${demonsHtml}</div>
  `;
}

function renderMagitech() {
  const gensHtml = MAGIC_TECH_DATA.generations
    .map((g) => {
      const apps = Array.isArray(g.warApplication)
        ? `<ul class="list-clean">${g.warApplication.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>`
        : '';
      return `
      <div class="card card-gold">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
          <div class="card-title">${esc(g.gen)}</div>
          ${statusBadge(g.status)}
        </div>
        <p class="card-text"><strong>核心技術：</strong>${esc(g.core)}</p>
        ${g.breakthrough ? `<p class="card-text" style="margin-top:6px"><strong>關鍵突破：</strong>${esc(g.breakthrough)}</p>` : ''}
        ${g.promise ? `<p class="card-text" style="margin-top:6px"><strong>理論潛力：</strong>${esc(g.promise)}</p>` : ''}
        ${g.flaw ? `<p class="card-text" style="margin-top:6px"><strong>限制缺陷：</strong>${esc(g.flaw)}</p>` : ''}
        ${g.historicalRole ? `<p class="card-muted" style="margin-top:6px"><strong>歷史定位：</strong>${esc(g.historicalRole)}</p>` : ''}
        ${apps}
        ${g.productionBottleneck ? `<p class="card-muted" style="margin-top:8px"><strong>量產瓶頸：</strong>${esc(g.productionBottleneck)}</p>` : ''}
        ${g.warLimitation ? `<p class="card-muted" style="margin-top:8px"><strong>戰時侷限：</strong>${esc(g.warLimitation)}</p>` : ''}
      </div>`;
    })
    .join('');

  const branchesHtml = MAGIC_TECH_DATA.thirdGenBranches
    .map(
      (b) => `
      <div class="card">
        <div class="card-kicker">${esc(b.code)} · ${esc(b.en)}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
          <div class="card-title">${esc(b.name)}</div>
          ${statusBadge(b.status)}
        </div>
        <p class="card-text">${esc(b.definition)}</p>
        <p class="card-muted" style="margin-top:8px"><strong>軍事應用：</strong>${esc(b.militaryApp)}</p>
      </div>`
    )
    .join('');

  const dm = MAGIC_TECH_DATA.darkMagicCoupling;
  const tacticsHtml = MAGIC_TECH_DATA.tacticalCountermeasures
    .map(
      (t) => `
      <tr>
        <td class="num"><strong>${esc(t.period)}</strong></td>
        <td>${esc(t.offensiveTech)}</td>
        <td>${esc(t.defensiveResponse)}</td>
      </tr>`
    )
    .join('');

  return `
    <div class="sec-heading"><h2>魔法世代演化樹</h2><span class="sec-count">${esc(MAGIC_TECH_DATA.paradigm)}</span></div>
    <div class="grid-2">${gensHtml}</div>

    <div class="sec-heading"><h2>第三代魔法五大通用分支</h2><span class="sec-count">全大陸十六國共通</span></div>
    <div class="card card-gold" style="margin-bottom:14px">
      <p class="card-text">${esc(MAGIC_TECH_DATA.thirdGenBranchesOverview)}</p>
    </div>
    <div class="grid-3">${branchesHtml}</div>

    <div class="sec-heading"><h2>暗魔法與生物科學耦合原理</h2>${statusBadge(dm.status)}</div>
    <div class="card card-gold">
      <p class="card-text"><strong>科學定義：</strong>${esc(dm.scientificDefinition)}</p>
      <p class="card-text" style="margin-top:8px"><strong>生理機制：</strong>${esc(dm.mechanism)}</p>
      <p class="card-text" style="margin-top:8px"><strong>戰時影響與血檢限制：</strong>${esc(dm.militaryRelevance)}</p>
    </div>

    <div class="sec-heading"><h2>各階段戰術與反制演化</h2><span class="sec-count">第 1～6 年</span></div>
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>時期</th><th>進攻技術與戰術</th><th>防禦與反制手段</th></tr></thead>
        <tbody>${tacticsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderNations() {
  const cards = NATIONS_DATA.map((n) => {
    const ov = n.overview || {};
    const cs = n.casualtyStats || {};
    const flag = getNationFlagMeta(n.id);
    const flagHtml = renderFlagHtml(n.id, { size: 'lg', decorative: false, className: 'codex-nation-flag' });
    const flagLineHtml = flag
      ? `<p class="codex-flag-note"><strong>旗幟紋章：</strong>${esc(flag.title)}${flag.canon ? ' <span class="badge flag-canon-badge">原著正史</span>' : ''} — ${esc(flag.description)}</p>`
      : '';
    const decisions = Array.isArray(ov.vitalDecisions)
      ? `<ul class="list-clean">${ov.vitalDecisions.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>`
      : '';
    return `
    <article class="card nation-card">
      <div class="nation-stripe" style="background:${esc(n.color)}"></div>
      <div class="nation-head">
        <div class="nation-head-main">
          ${flagHtml}
          <div>
            <div class="card-title" style="font-family:var(--font-serif);font-size:18px">${esc(n.name)} <span class="card-muted" style="font-size:12px">（${esc(n.shortName)}）</span></div>
            <div class="card-muted">${esc(n.regimeType)}</div>
          </div>
        </div>
        ${statusBadge(n.status)}
      </div>
      ${flagLineHtml}
      <p class="card-text">${esc(n.summary)}</p>
      <div class="nation-meta-grid">
        <div><span class="meta-lbl">首都</span><span class="meta-val">${esc(n.capital)}</span></div>
        <div><span class="meta-lbl">重要城市</span><span class="meta-val">${esc(n.primaryCity)}</span></div>
        <div><span class="meta-lbl">戰前人口</span><span class="meta-val">${esc(n.populationPreWar)}</span></div>
        <div><span class="meta-lbl">主體族群</span><span class="meta-val">${esc(n.dominantEthnic)}</span></div>
      </div>
      <div class="kpi-strip">
        <span class="kpi-chip">軍死 <strong>${fmtNum(cs.militaryDead)}</strong></span>
        <span class="kpi-chip">民死 <strong>${fmtNum(cs.civilianDead)}</strong></span>
        <span class="kpi-chip">合計 <strong>${fmtNum(cs.totalDead)}</strong></span>
      </div>
      <p class="card-muted"><strong>戰爭結局：</strong>${esc(n.warFate)}</p>
      <details class="dossier">
        <summary>展開完整國家檔案</summary>
        <div class="dossier-body">
          ${ov.preWar ? `<div class="dossier-block"><strong>戰前背景：</strong>${esc(ov.preWar)}</div>` : ''}
          ${ov.strategicGoal ? `<div class="dossier-block"><strong>戰略目標：</strong>${esc(ov.strategicGoal)}</div>` : ''}
          ${ov.militaryIndustry ? `<div class="dossier-block"><strong>軍工與優勢：</strong>${esc(ov.militaryIndustry)}</div>` : ''}
          ${decisions ? `<div class="dossier-block"><strong>關鍵決策：</strong>${decisions}</div>` : ''}
          ${ov.territoryShift ? `<div class="dossier-block"><strong>疆域變遷：</strong>${esc(ov.territoryShift)}</div>` : ''}
          ${ov.postWarStatus ? `<div class="dossier-block"><strong>戰後局勢：</strong>${esc(ov.postWarStatus)}</div>` : ''}
        </div>
      </details>
    </article>`;
  }).join('');

  return `
    <div class="sec-heading"><h2>十六國完整戰爭檔案</h2><span class="sec-count">${NATIONS_DATA.length} 國</span></div>
    <div class="grid-2">${cards}</div>
  `;
}

function renderBattles() {
  const filters = [
    ['all', '全部階段'],
    ['blue', '藍線（第 1～2 年）'],
    ['green', '綠線（第 3～4 年）'],
    ['yellow', '黃線（第 5～6 年）'],
  ]
    .map(
      ([k, lbl]) =>
        `<button type="button" class="filter-pill ${state.battlePhase === k ? 'active' : ''}" data-bphase="${k}">${lbl}</button>`
    )
    .join('');

  const majors = BATTLES_DATA.filter((b) => state.battlePhase === 'all' || b.phase === state.battlePhase);
  const minors = MINOR_BATTLES.filter((b) => state.battlePhase === 'all' || b.phase === state.battlePhase);

  const majorsHtml = majors
    .map(
      (b) => `
    <article class="card card-gold" style="margin-bottom:14px">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:6px">
        <div class="card-title" style="font-family:var(--font-serif);font-size:18px">${esc(b.name)}</div>
        <div style="display:flex;gap:6px">${phaseBadge(b.phase, b.phaseName)}${statusBadge(b.status)}</div>
      </div>
      <div class="card-muted" style="margin-bottom:8px"><strong>時間：</strong>${esc(b.timeframe)}　｜　<strong>地點：</strong>${esc(b.location)}</div>
      <p class="card-text"><strong>戰果：</strong>${esc(b.outcome)}</p>
      <details class="dossier">
        <summary>展開會戰詳情與戰略影響</summary>
        <div class="dossier-body">
          <div class="dossier-block"><strong>參戰雙方：</strong>攻方（${esc((b.belligerents?.attackers || []).join('、'))}） vs 守方（${esc((b.belligerents?.defenders || []).join('、'))}）</div>
          <div class="dossier-block"><strong>戰前態勢：</strong>${esc(b.preWarContext)}</div>
          <div class="dossier-block"><strong>兵力與裝備：</strong>${esc(b.forcesAndEquipment)}</div>
          <div class="dossier-block"><strong>作戰經過：</strong>${esc(b.courseOfBattle)}</div>
          <div class="dossier-block"><strong>傷亡紀錄：</strong>${esc(Object.entries(b.casualties || {}).map(([k, v]) => `${k}: ${v}`).join('；'))}</div>
          <div class="dossier-block"><strong>戰略影響：</strong>${esc(b.strategicImpact)}</div>
          ${b.politicalDiplomaticAftermath ? `<div class="dossier-block"><strong>政治外交後續：</strong>${esc(b.politicalDiplomaticAftermath)}</div>` : ''}
          ${b.nextPhaseInfluence ? `<div class="dossier-block"><strong>對下一階段影響：</strong>${esc(b.nextPhaseInfluence)}</div>` : ''}
        </div>
      </details>
    </article>`
    )
    .join('');

  const minorsHtml = minors
    .map(
      (m) => `
    <div class="card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">
        <div class="card-title" style="font-size:14.5px">${esc(m.name)}</div>
        ${phaseBadge(m.phase, `第 ${m.year} 年`)}
      </div>
      <div class="card-muted" style="margin-bottom:5px">${esc(m.location)}</div>
      <p class="card-text">${esc(m.summary)}</p>
      <p class="card-muted" style="margin-top:6px"><strong>結果：</strong>${esc(m.result)}<br><strong>估算傷亡：</strong>${esc(m.casualties)}</p>
    </div>`
    )
    .join('');

  return `
    <div class="filter-bar">${filters}</div>
    <div class="sec-heading"><h2>決定性主要會戰</h2><span class="sec-count">${majors.length} 場</span></div>
    ${majorsHtml || '<p class="card-muted">此篩選下無主要會戰。</p>'}
    <div class="sec-heading"><h2>前線次級交鋒索引</h2><span class="sec-count">${minors.length} 場</span></div>
    <div class="grid-3">${minorsHtml}</div>
  `;
}

function renderTimeline() {
  const filters = [['all', '全部六年'], ...TIMELINE_DATA.map((y) => [String(y.year), `第 ${y.year} 年`])]
    .map(
      ([k, lbl]) =>
        `<button type="button" class="filter-pill ${state.timelineYear === k ? 'active' : ''}" data-tyear="${k}">${lbl}</button>`
    )
    .join('');

  const years = TIMELINE_DATA.filter((y) => state.timelineYear === 'all' || String(y.year) === state.timelineYear);

  const overviewHtml = `
    <div class="card card-gold" style="margin-bottom:16px">
      <div class="card-title" style="font-family:var(--font-serif);font-size:19px">${esc(WAR_GLOBAL_OVERVIEW.title)}</div>
      <div class="card-muted" style="margin-bottom:6px">${esc(WAR_GLOBAL_OVERVIEW.duration)}　｜　總死難：${esc(WAR_GLOBAL_OVERVIEW.totalDead)}</div>
      <p class="card-text">${esc(WAR_GLOBAL_OVERVIEW.coreTheme)}</p>
    </div>`;

  const yearsHtml = years
    .map((y) => {
      const monthsHtml = (y.months || [])
        .map(
          (m) => `
        <div class="month-item">
          <div class="month-head">
            <span class="month-tag">Y${y.year} · ${String(m.month).padStart(2, '0')} 月</span>
            <strong style="color:var(--text-strong);font-size:14px">${esc(m.title)}</strong>
            ${statusBadge(m.status)}
            <span class="card-muted">${esc(m.location)}</span>
          </div>
          <p class="card-text">${esc(m.summary)}</p>
          ${Array.isArray(m.nations) && m.nations.length ? `<div class="nation-tags">${m.nations.map((n) => `<span class="mini-tag">${esc(n)}</span>`).join('')}</div>` : ''}
          <details class="dossier">
            <summary>展開成因與詳細經過</summary>
            <div class="dossier-body">
              ${m.cause ? `<div class="dossier-block"><strong>成因：</strong>${esc(m.cause)}</div>` : ''}
              ${m.details ? `<div class="dossier-block"><strong>詳細經過：</strong>${esc(m.details)}</div>` : ''}
              ${m.consequence ? `<div class="dossier-block"><strong>後果：</strong>${esc(m.consequence)}</div>` : ''}
            </div>
          </details>
        </div>`
        )
        .join('');

      return `
      <section class="card card-gold year-card">
        <div class="year-head">
          <h3 class="card-title" style="font-family:var(--font-serif);font-size:18px;margin:0">${esc(y.yearTitle)}</h3>
          <div style="display:flex;gap:6px">${phaseBadge(y.phase, y.phaseName)}${statusBadge(y.status)}</div>
        </div>
        <p class="card-muted" style="margin-bottom:8px">${esc(y.summary)}</p>
        ${monthsHtml}
      </section>`;
    })
    .join('');

  return `
    ${overviewHtml}
    <div class="filter-bar">${filters}</div>
    ${yearsHtml}
  `;
}

function renderEconomy() {
  const d = DEMOGRAPHICS_DATA;
  const kpis = [
    ['十六國戰前總人口', '2.278 億'],
    ['戰爭總死難估算', '6,000 萬'],
    ['軍人陣亡（戰損比）', `1,250 萬（${d.militaryExchangeRatio}）`],
    ['平民死難估算', '4,750 萬'],
    ['流離失所難民', '4,500 萬'],
  ]
    .map(
      ([lbl, val]) => `
    <div class="card card-gold stat-card">
      <div class="stat-lbl">${esc(lbl)}</div>
      <div class="stat-val">${esc(val)}</div>
    </div>`
    )
    .join('');

  const phaseCards = d.phaseCasualties
    .map((p) => {
      const col = p.phase === 'green' ? 'var(--green)' : p.phase === 'yellow' ? 'var(--yellow)' : 'var(--blue)';
      return `
      <div class="card card-gold">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
          ${phaseBadge(p.phase, p.name)}
          <span class="num" style="font-weight:700;color:var(--gold-bright)">${esc(p.pct)}</span>
        </div>
        <div style="font-family:var(--font-mono);font-size:18px;font-weight:700;color:var(--text-strong);margin-bottom:6px">${fmtNum(p.dead)} 人</div>
        <div class="bar-track" style="width:100%;margin-bottom:8px"><div class="bar-fill" style="width:${esc(p.pct)};background:${col}"></div></div>
        <p class="card-text">${esc(p.desc)}</p>
      </div>`;
    })
    .join('');

  const nationRows = d.nationCasualties
    .map((r) => {
      const pctNum = Math.min(100, parseFloat(r.popLossPct) || 0);
      return `
      <tr>
        <td class="num">${r.rank}</td>
        <td><strong>${esc(r.nation)}</strong></td>
        <td class="num">${fmtNum(r.preWar)}</td>
        <td class="num">${fmtNum(r.military)}</td>
        <td class="num">${fmtNum(r.civilian)}</td>
        <td class="num"><strong>${fmtNum(r.total)}</strong></td>
        <td class="num"><span class="bar-track"><span class="bar-fill" style="width:${pctNum}%;background:var(--red)"></span></span>${esc(r.popLossPct)}</td>
        <td style="min-width:220px">${esc(r.cause)}</td>
      </tr>`;
    })
    .join('');

  const resRows = d.resourceIndexTimeline
    .map(
      (r) => `
      <tr>
        <td><strong>${esc(r.year)}</strong></td>
        <td class="num"><span class="bar-track"><span class="bar-fill" style="width:${r.oil}%;background:#f97316"></span></span>${r.oil}</td>
        <td class="num"><span class="bar-track"><span class="bar-fill" style="width:${r.grain}%;background:var(--green)"></span></span>${r.grain}</td>
        <td class="num"><span class="bar-track"><span class="bar-fill" style="width:${r.coal}%;background:#94a3b8"></span></span>${r.coal}</td>
        <td class="num"><span class="bar-track"><span class="bar-fill" style="width:${r.magicMetal}%;background:var(--blue)"></span></span>${r.magicMetal}</td>
        <td class="num">${fmtNum(r.inflation)}</td>
      </tr>`
    )
    .join('');

  const mobCards = d.mobilizationEvolution
    .map(
      (m) => `
    <div class="card">
      <div class="card-title">${esc(m.stage)}</div>
      <p class="card-text"><strong>動員制度：</strong>${esc(m.rule)}</p>
      <p class="card-muted" style="margin-top:6px"><strong>社會衝擊：</strong>${esc(m.impact)}</p>
    </div>`
    )
    .join('');

  return `
    <div class="sec-heading"><h2>戰爭總傷亡與人口指標</h2><span class="sec-count">不含境內魔族人口</span></div>
    <div class="grid-4" style="grid-template-columns:repeat(auto-fit,minmax(175px,1fr))">${kpis}</div>

    <div class="sec-heading"><h2>三階段傷亡遞增模型</h2><span class="sec-count">合計 60,000,000 人</span></div>
    <div class="grid-3">${phaseCards}</div>

    <div class="sec-heading"><h2>十六國傷亡排行總表</h2><span class="sec-count">軍死 1,250 萬・民死 4,750 萬</span></div>
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>#</th><th>國家</th><th>戰前人口</th><th>軍死</th><th>民死</th><th>總死難</th><th>損失率</th><th>主要成因</th></tr></thead>
        <tbody>${nationRows}</tbody>
      </table>
    </div>

    <div class="sec-heading"><h2>戰略資源耗竭與物價指數</h2><span class="sec-count">第 0 年基準 = 100</span></div>
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>年份</th><th>石油儲備</th><th>糧食指數</th><th>煤炭產能</th><th>魔金晶芯</th><th>通膨指數</th></tr></thead>
        <tbody>${resRows}</tbody>
      </table>
    </div>

    <div class="sec-heading"><h2>戰時動員體制演變</h2><span class="sec-count">${d.mobilizationEvolution.length} 階段</span></div>
    <div class="grid-2">${mobCards}</div>
  `;
}

/* ================= 全域搜尋 ================= */

function runSearch(rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    els.searchResults.classList.add('hidden');
    els.tabContent.classList.remove('hidden');
    els.btnClear.classList.add('hidden');
    return;
  }

  els.btnClear.classList.remove('hidden');
  els.tabContent.classList.add('hidden');
  els.searchResults.classList.remove('hidden');

  const hits = [];
  const push = (tab, cat, title, snippet, hay) => {
    if (matchesZhSearch(q, hay)) {
      hits.push({ tab, cat, title, snippet });
    }
  };

  for (const r of RACE_RULES) push('races', '種族鐵則', r.title, r.summary, `${r.title} ${r.summary}`);
  for (const e of ETHNIC_SUBTYPES) push('races', '人族支系', `${e.name}（${e.nation}）`, e.feature, `${e.name} ${e.nation} ${e.feature}`);
  for (const d of DEMON_TRIBES) push('races', '魔族亞種', `${d.name}（${d.region}）`, `${d.feature} / ${d.countermeasure}`, `${d.name} ${d.region} ${d.feature} ${d.countermeasure}`);

  for (const g of MAGIC_TECH_DATA.generations) push('magitech', '魔法世代', g.gen, g.core, `${g.gen} ${g.core} ${g.breakthrough || ''} ${(g.warApplication || []).join(' ')}`);
  for (const b of MAGIC_TECH_DATA.thirdGenBranches) push('magitech', '三代分支', b.name, b.definition, `${b.name} ${b.en} ${b.definition} ${b.militaryApp}`);
  push('magitech', '暗魔法原理', '暗魔法與生物科學耦合原理', MAGIC_TECH_DATA.darkMagicCoupling.scientificDefinition, JSON.stringify(MAGIC_TECH_DATA.darkMagicCoupling));

  for (const n of NATIONS_DATA) {
    const flag = getNationFlagMeta(n.id);
    push('nations', '十六國檔案', n.name, n.summary, `${n.name} ${n.capital} ${n.primaryCity} ${n.dominantEthnic} ${n.summary} ${n.warFate} ${flag ? `${flag.title} ${flag.description}` : ''} ${JSON.stringify(n.overview || {})}`);
  }
  for (const b of BATTLES_DATA) push('battles', '主要會戰', b.name, b.outcome, `${b.name} ${b.location} ${b.timeframe} ${b.courseOfBattle} ${b.outcome}`);
  for (const m of MINOR_BATTLES) push('battles', '次級交鋒', `${m.name}（第 ${m.year} 年）`, m.summary, `${m.name} ${m.location} ${m.summary} ${m.result}`);
  for (const y of TIMELINE_DATA) {
    for (const m of y.months || []) {
      push('timeline', `Y${y.year} 年表`, `第 ${y.year} 年 ${m.month} 月：${m.title}`, m.summary, `${m.title} ${m.location} ${m.summary} ${m.details || ''} ${(m.nations || []).join(' ')}`);
    }
  }

  if (hits.length === 0) {
    els.searchResults.innerHTML = `
      <div class="search-banner"><span>搜尋「<strong>${esc(rawQuery)}</strong>」：找不到相關條目。</span></div>`;
    return;
  }

  const grouped = new Map();
  for (const h of hits) {
    if (!grouped.has(h.cat)) grouped.set(h.cat, []);
    grouped.get(h.cat).push(h);
  }

  let html = `<div class="search-banner"><span>搜尋「<strong>${esc(rawQuery)}</strong>」：共找到 <strong>${hits.length}</strong> 筆結果</span></div>`;
  for (const [cat, items] of grouped.entries()) {
    html += `<div class="search-group"><div class="sec-heading"><h2>${esc(cat)}</h2><span class="sec-count">${items.length} 筆</span></div>`;
    for (const it of items.slice(0, 25)) {
      const sn = String(it.snippet || '').slice(0, 140) + (String(it.snippet || '').length > 140 ? '…' : '');
      html += `
        <div class="card search-item">
          <div>
            <div class="card-title" style="font-size:15px">${esc(it.title)}</div>
            <p class="card-muted">${esc(sn)}</p>
          </div>
          <button type="button" class="jump-btn" data-jump="${esc(it.tab)}">前往「${esc(TAB_LABELS[it.tab])}」</button>
        </div>`;
    }
    html += `</div>`;
  }
  els.searchResults.innerHTML = html;
  els.searchResults.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.searchInput.value = '';
      state.query = '';
      runSearch('');
      setTab(btn.getAttribute('data-jump'));
    });
  });
}

/* ================= 路由與事件 ================= */

function renderActiveTab() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.getAttribute('data-tab') === state.tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  if (state.tab === 'races') els.tabContent.innerHTML = renderRaces();
  else if (state.tab === 'magitech') els.tabContent.innerHTML = renderMagitech();
  else if (state.tab === 'nations') els.tabContent.innerHTML = renderNations();
  else if (state.tab === 'battles') {
    els.tabContent.innerHTML = renderBattles();
    els.tabContent.querySelectorAll('[data-bphase]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.battlePhase = btn.getAttribute('data-bphase');
        renderActiveTab();
      });
    });
  } else if (state.tab === 'timeline') {
    els.tabContent.innerHTML = renderTimeline();
    els.tabContent.querySelectorAll('[data-tyear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.timelineYear = btn.getAttribute('data-tyear');
        renderActiveTab();
      });
    });
  } else if (state.tab === 'economy') {
    els.tabContent.innerHTML = renderEconomy();
  }
}

function setTab(tab) {
  const next = VALID_TABS.includes(tab) ? tab : 'races';
  state.tab = next;
  if (location.hash !== `#${next}`) {
    history.replaceState(null, '', `#${next}`);
  }
  renderActiveTab();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function bindEvents() {
  els.btnTheme.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    applyTheme(cur === 'light' ? 'dark' : 'light');
  });

  els.tabsWrap.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.query) {
        els.searchInput.value = '';
        state.query = '';
        runSearch('');
      }
      setTab(btn.getAttribute('data-tab'));
    });
  });

  let searchTimer = null;
  els.searchInput.addEventListener('input', () => {
    state.query = els.searchInput.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => runSearch(state.query), 120);
  });

  els.btnClear.addEventListener('click', () => {
    els.searchInput.value = '';
    state.query = '';
    runSearch('');
    els.searchInput.focus();
  });

  window.addEventListener('hashchange', () => {
    const raw = (location.hash || '').replace(/^#/, '').trim();
    if (VALID_TABS.includes(raw) && raw !== state.tab) {
      state.tab = raw;
      renderActiveTab();
    }
  });
}

applyTheme(loadTheme());
initZhController();
bindEvents();
const initialHash = (location.hash || '').replace(/^#/, '').trim();
state.tab = VALID_TABS.includes(initialHash) ? initialHash : 'races';
renderActiveTab();
