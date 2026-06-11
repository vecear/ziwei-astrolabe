/* ============================================================
 * 紫微斗數互動命盤：渲染與互動邏輯
 * 依賴：js/data.js (CHART_DATA)、js/text.js (各解說字典)
 * ============================================================ */

const BASE = CHART_DATA.base;
const YEARS = CHART_DATA.years;
const YEAR_MIN = 1996;
const YEAR_MAX = 2055;

/** 宮名順序（自命宮起，依地支順行排列） */
const NAMES_SEQ = ['命宮', '父母', '福德', '田宅', '官祿', '僕役', '遷移', '疾厄', '財帛', '子女', '夫妻', '兄弟'];
const HUA_TYPES = ['祿', '權', '科', '忌'];

/** 十干四化表（與 iztro 同一套口訣） */
const MUTAGEN_TABLE = {
  甲: ['廉貞', '破軍', '武曲', '太陽'], 乙: ['天機', '天梁', '紫微', '太陰'],
  丙: ['天同', '天機', '文昌', '廉貞'], 丁: ['太陰', '天同', '天機', '巨門'],
  戊: ['貪狼', '太陰', '右弼', '天機'], 己: ['武曲', '貪狼', '天梁', '文曲'],
  庚: ['太陽', '武曲', '太陰', '天同'], 辛: ['巨門', '太陽', '文曲', '文昌'],
  壬: ['天梁', '紫微', '左輔', '武曲'], 癸: ['破軍', '巨門', '太陰', '貪狼'],
};

/** 大限範圍（相容 iztro 不同版本欄位名） */
function decadeRange(palace) {
  return (palace.decadal && palace.decadal.range) || (palace.stage && palace.stage.range) || [0, 0];
}

/** 找出某星曜所在的本命宮位 */
function findStarPalace(starName) {
  for (const p of BASE.palaces) {
    if (p.majorStars.some(s => s.name === starName)) return p;
    if (p.minorStars.some(s => s.name === starName)) return p;
  }
  return null;
}

/** 借對宮主星（本宮無主星時） */
function borrowedStars(palaceIndex) {
  const opposite = BASE.palaces[(palaceIndex + 6) % 12];
  return opposite.majorStars;
}

/** 目前狀態 */
const state = {
  mode: 'origin',            // origin | decadal | yearly
  selectedPalace: null,      // 0-11 或 null（null = 顯示總論）
  year: Math.min(YEAR_MAX, Math.max(YEAR_MIN, new Date().getFullYear())),
  decadeIndex: null,         // 大限的宮位 index
};

/* ------------------------------------------------------------
 * 命盤渲染
 * ------------------------------------------------------------ */

function huaBadge(type, scopeClass) {
  return `<span class="s-hua hua-${type}${scopeClass ? ' ' + scopeClass : ''}">${scopeClass === 'lim' ? '限' : scopeClass === 'flow' ? '年' : ''}${type}</span>`;
}

function starHtml(s, cls, overlay) {
  let hua = '';
  if (s.mutagen) hua += huaBadge(s.mutagen, '');
  if (overlay) {
    const lim = overlay.decadalMutagen ? overlay.decadalMutagen.indexOf(s.name) : -1;
    if (lim >= 0) hua += huaBadge(HUA_TYPES[lim], 'lim');
    const flow = overlay.yearlyMutagen ? overlay.yearlyMutagen.indexOf(s.name) : -1;
    if (flow >= 0) hua += huaBadge(HUA_TYPES[flow], 'flow');
  }
  const bright = s.brightness ? `<span class="s-bright">${s.brightness}</span>` : '';
  return `<span class="star ${cls}"><span class="s-name">${s.name}</span>${bright}${hua}</span>`;
}

function renderChart() {
  const chart = document.getElementById('chart');
  const overlay = currentOverlay();
  let html = '';

  BASE.palaces.forEach((p, i) => {
    const range = decadeRange(p);
    const majors = p.majorStars.map(s => starHtml(s, 'major', overlay)).join('');
    const minors = p.minorStars.map(s => starHtml(s, 'minor', overlay)).join('');
    const adjs = p.adjectiveStars.map(s => starHtml(s, 'adj', overlay)).join('');
    const borrowed = p.majorStars.length === 0
      ? `<span class="star adj"><span class="s-name" style="opacity:.55">借${borrowedStars(i).map(s => s.name).join('')}</span></span>`
      : '';

    let overlayName = '';
    let flowChips = '';
    let extraCls = '';
    if (overlay) {
      if (overlay.kind === 'decadal') {
        overlayName = `<span class="p-overlay-name lim">限${overlay.palaceNames[i]}</span>`;
        if (i === overlay.soulIndex) extraCls = ' flow-soul';
      } else if (overlay.kind === 'yearly') {
        overlayName = `<span class="p-overlay-name flow">年${overlay.palaceNames[i]}</span>`;
        if (i === overlay.soulIndex) extraCls = ' flow-soul';
        const fs = overlay.flowStars[i] || [];
        if (fs.length) flowChips = `<div class="flow-stars">${fs.map(n => `<span class="fs">${n}</span>`).join('')}</div>`;
      }
    }

    const selected = state.selectedPalace === i ? ' selected' : '';
    html += `
      <div class="palace${selected}${extraCls}" style="--area:p${i};--i:${i}" data-index="${i}">
        <div class="p-head">
          <span class="p-name">${p.name}</span>
          ${p.isBodyPalace ? '<span class="p-body-tag">身宮</span>' : ''}
          <span class="p-branch">${p.heavenlyStem}${p.earthlyBranch}</span>
        </div>
        <div class="stars-row">${majors}${borrowed}${minors}${adjs}</div>
        ${flowChips}
        ${overlayName}
        <div class="p-foot">
          <span class="p-decade">${range[0]}–${range[1]}</span>
          <span class="p-cs">${p.changsheng12}</span>
        </div>
      </div>`;
  });

  html += renderCenter(overlay);
  chart.innerHTML = html;

  chart.querySelectorAll('.palace').forEach(el => {
    const idx = Number(el.dataset.index);
    el.addEventListener('click', () => selectPalace(idx));
    el.addEventListener('mouseenter', () => highlightTri(idx, true));
    el.addEventListener('mouseleave', () => highlightTri(idx, false));
  });
}

function renderCenter(overlay) {
  const pillars = BASE.chineseDate.split(' ').map(s => `<span>${s}</span>`).join('');
  let modeInfo = '';
  if (overlay && overlay.kind === 'decadal') {
    modeInfo = `大限：${overlay.label}（${overlay.stem}干四化：${overlay.decadalMutagen.map((s, k) => s + '化' + HUA_TYPES[k]).join('、')}）`;
  } else if (overlay && overlay.kind === 'yearly') {
    modeInfo = `${state.year} ${overlay.stem}${overlay.branch}年・虛歲 ${overlay.nominalAge}｜流年四化：${overlay.yearlyMutagen.map((s, k) => s + '化' + HUA_TYPES[k]).join('、')}`;
  }
  return `
    <div class="center" style="grid-area:cc">
      <h2>${BASE.gender === '女' ? '坤造' : '乾造'}・陳品儒</h2>
      <div class="c-pillars">${pillars}</div>
      <div class="c-row">農曆 <b>${BASE.lunarDate}</b>（${BASE.time}）</div>
      <div class="c-row">國曆 <b>${BASE.solarDate} 07:20</b></div>
      <div class="c-row">五行局 <b>${BASE.fiveElementsClass}</b>｜命主 <b>${BASE.soul}</b>｜身主 <b>${BASE.body}</b></div>
      <div class="c-row">生肖 <b>${BASE.zodiac}</b>｜星座 <b>${BASE.sign}</b></div>
      <div class="c-mode-info">${modeInfo}</div>
    </div>`;
}

/** 三方四正 hover 強調 */
function highlightTri(idx, on) {
  const set = [idx, (idx + 4) % 12, (idx + 8) % 12, (idx + 6) % 12];
  document.querySelectorAll('.palace').forEach(el => {
    const i = Number(el.dataset.index);
    el.classList.toggle('tri', on && set.includes(i));
  });
}

/* ------------------------------------------------------------
 * 大限／流年覆蓋層資料
 * ------------------------------------------------------------ */

function currentOverlay() {
  if (state.mode === 'decadal' && state.decadeIndex !== null) {
    const d = state.decadeIndex;
    const palace = BASE.palaces[d];
    const range = decadeRange(palace);
    const names = BASE.palaces.map((_, i) => NAMES_SEQ[((i - d) % 12 + 12) % 12]);
    return {
      kind: 'decadal', soulIndex: d,
      palaceNames: names,
      stem: palace.heavenlyStem,
      label: `${range[0]}–${range[1]} 歲・${palace.heavenlyStem}${palace.earthlyBranch}`,
      decadalMutagen: MUTAGEN_TABLE[palace.heavenlyStem],
    };
  }
  if (state.mode === 'yearly') {
    const y = YEARS[state.year];
    if (!y) return null;
    return {
      kind: 'yearly', soulIndex: y.yearly.index,
      palaceNames: y.yearly.palaceNames,
      stem: y.yearly.heavenlyStem, branch: y.yearly.earthlyBranch,
      nominalAge: y.age ? y.age.nominalAge : '—',
      yearlyMutagen: y.yearly.mutagen,
      decadalMutagen: null,
      flowStars: y.yearly.stars,
    };
  }
  return null;
}

/* ------------------------------------------------------------
 * 解說面板
 * ------------------------------------------------------------ */

function panelEl() { return document.getElementById('panel'); }

function showOverall() {
  state.selectedPalace = null;
  const o = OVERALL_READING;
  panelEl().innerHTML = `
    <h3>${o.title}</h3>
    <div class="meta">${UI_TEXT.birthInfo}</div>
    ${o.paragraphs.map(p => `<p>${p}</p>`).join('')}
    <hr class="divider" />
    <p class="meta">點選命盤任一宮位，可閱讀該宮的詳細解說；上方可切換「大限」與「流年」模式。</p>
    <div class="disclaimer">${o.disclaimer}</div>`;
  renderChart();
  panelEl().scrollTop = 0;
}

function selectPalace(idx) {
  state.selectedPalace = idx;
  const p = BASE.palaces[idx];
  const reading = NATAL_PALACE_READING[p.name] || '';
  const meaning = PALACE_MEANING[p.name] || '';
  const range = decadeRange(p);

  const majorCards = p.majorStars.map(s => {
    const info = STAR_INFO[s.name];
    if (!info) return '';
    return `
      <div class="star-card">
        <div class="sc-head">
          <span class="sc-name">${s.name}</span>
          <span class="sc-type">${info.type}</span>
          ${s.brightness ? `<span class="sc-type">亮度：${s.brightness}</span>` : ''}
          ${s.mutagen ? huaBadge(s.mutagen, '') : ''}
          <span class="sc-kw">${info.keywords.join('・')}</span>
        </div>
        <p>${info.desc}</p>
      </div>`;
  }).join('');

  const borrowNote = p.majorStars.length === 0
    ? `<p class="meta">本宮無主星，借對宮（${BASE.palaces[(idx + 6) % 12].name}宮）${borrowedStars(idx).map(s => s.name).join('、')}相照論之。</p>`
    : '';

  const minorItems = [...p.minorStars, ...p.adjectiveStars]
    .map(s => {
      const d = MINOR_STAR_INFO[s.name.trim()];
      return d ? `<li><b>${s.name.trim()}</b>${s.mutagen ? `（化${s.mutagen}）` : ''}：${d}</li>` : '';
    }).join('');

  panelEl().innerHTML = `
    <h3>${p.name}宮 <span style="font-size:14px;color:var(--paper-dim)">${p.heavenlyStem}${p.earthlyBranch}・大限 ${range[0]}–${range[1]} 歲${p.isBodyPalace ? '・身宮' : ''}</span></h3>
    <div class="meta">${meaning}</div>
    <h4>本宮解說</h4>
    <p>${reading}</p>
    ${borrowNote}
    ${majorCards ? '<h4>主星</h4>' + majorCards : ''}
    ${minorItems ? '<h4>輔星・雜曜</h4><ul class="minor-list">' + minorItems + '</ul>' : ''}
    <button class="hint-btn" onclick="showOverall()">← 回命格總論</button>
    <div class="disclaimer">${OVERALL_READING.disclaimer}</div>`;
  renderChart();
  panelEl().scrollTop = 0;
}

function showDecade(idx) {
  state.decadeIndex = idx;
  state.selectedPalace = null;
  const p = BASE.palaces[idx];
  const range = decadeRange(p);
  const reading = DECADE_READING[range[0]];
  const mut = MUTAGEN_TABLE[p.heavenlyStem];

  const huaLines = mut.map((star, k) => {
    const home = findStarPalace(star);
    const key = `${star}-${HUA_TYPES[k]}`;
    const text = MUTAGEN_BY_STAR[key] || `${star}化${HUA_TYPES[k]}。`;
    return `
      <div class="hua-line">
        <span class="tag hua-${HUA_TYPES[k]}">限${HUA_TYPES[k]}</span>
        <p>${text}${home ? `（${star}坐本命${home.name}宮）` : ''}</p>
      </div>`;
  }).join('');

  panelEl().innerHTML = `
    <h3>${reading ? reading.title : `大限 ${range[0]}–${range[1]} 歲`}</h3>
    <div class="meta">大限命宮入本命${p.name}宮（${p.heavenlyStem}${p.earthlyBranch}）・${p.heavenlyStem}干四化</div>
    <h4>大限解說</h4>
    <p>${reading ? reading.text : ''}</p>
    <h4>大限四化（${p.heavenlyStem}干）</h4>
    ${huaLines}
    <p class="meta">命盤上以「限」字標示大限四化所在星曜；綠框宮位為大限命宮。</p>
    <button class="hint-btn" onclick="showOverall()">← 回命格總論</button>
    <div class="disclaimer">${OVERALL_READING.disclaimer}</div>`;

  document.querySelectorAll('.decade-control button').forEach(b => {
    b.classList.toggle('active', Number(b.dataset.index) === idx);
  });
  renderChart();
  panelEl().scrollTop = 0;
}

function showYear(year) {
  state.year = year;
  state.selectedPalace = null;
  const y = YEARS[year];
  if (!y) return;

  const soulPalace = BASE.palaces[y.yearly.index];
  const hint = YEARLY_PALACE_HINT[soulPalace.name] || '';
  const soulStars = soulPalace.majorStars.length
    ? soulPalace.majorStars.map(s => s.name + (s.brightness ? `（${s.brightness}）` : '')).join('、')
    : `無主星，借${borrowedStars(y.yearly.index).map(s => s.name).join('、')}`;

  const huaLines = y.yearly.mutagen.map((star, k) => {
    const home = findStarPalace(star);
    const key = `${star}-${HUA_TYPES[k]}`;
    const text = MUTAGEN_BY_STAR[key] || `${star}化${HUA_TYPES[k]}。`;
    return `
      <div class="hua-line">
        <span class="tag hua-${HUA_TYPES[k]}">年${HUA_TYPES[k]}</span>
        <p>${text}${home ? `（${star}坐本命${home.name}宮）` : ''}</p>
      </div>`;
  }).join('');

  // 該年所屬大限
  const age = y.age ? y.age.nominalAge : null;
  const decPalace = BASE.palaces[y.decadal.index];
  const decRange = decadeRange(decPalace);
  const decReading = DECADE_READING[decRange[0]];

  panelEl().innerHTML = `
    <h3>${year} 流年運勢 <span style="font-size:14px;color:var(--paper-dim)">${y.yearly.heavenlyStem}${y.yearly.earthlyBranch}年・虛歲 ${age ?? '—'}</span></h3>
    <div class="meta">流年命宮入本命${soulPalace.name}宮（${soulPalace.heavenlyStem}${soulPalace.earthlyBranch}）｜宮中星曜：${soulStars}</div>
    <h4>流年總評</h4>
    <p>${hint}</p>
    <p>${NATAL_PALACE_READING[soulPalace.name] ? '此宮本命底蘊：' + NATAL_PALACE_READING[soulPalace.name].split('。')[0] + '。流年行經此地，上述特質將在今年被放大檢視。' : ''}</p>
    <h4>流年四化（${y.yearly.heavenlyStem}干）</h4>
    ${huaLines}
    <h4>所屬大限</h4>
    <p>本年行${decReading ? '「' + decReading.title + '」' : `大限 ${decRange[0]}–${decRange[1]} 歲`}${decReading ? '：' + decReading.text : ''}</p>
    <p class="meta">命盤上以「年」字標示流年四化、綠色小字為流年飛星（流魁、流昌、流祿⋯），綠框宮位為流年命宮。</p>
    <button class="hint-btn" onclick="showOverall()">← 回命格總論</button>
    <div class="disclaimer">${OVERALL_READING.disclaimer}</div>`;

  document.getElementById('yearLabel').textContent = `${year}（${y.yearly.heavenlyStem}${y.yearly.earthlyBranch}・虛歲 ${age ?? '—'}）`;
  document.getElementById('yearRange').value = year;
  renderChart();
  panelEl().scrollTop = 0;
}

/* ------------------------------------------------------------
 * 模式切換與控制列
 * ------------------------------------------------------------ */

function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.mode-tabs button').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  document.getElementById('yearControl').classList.toggle('show', mode === 'yearly');
  document.getElementById('decadeControl').classList.toggle('show', mode === 'decadal');

  if (mode === 'origin') {
    state.decadeIndex = null;
    showOverall();
  } else if (mode === 'decadal') {
    // 預設選目前年齡所在大限
    const nowYear = Math.min(YEAR_MAX, new Date().getFullYear());
    const cur = YEARS[nowYear];
    showDecade(cur ? cur.decadal.index : sortedDecades()[0].index);
  } else {
    showYear(state.year);
  }
}

function sortedDecades() {
  return BASE.palaces
    .map((p, i) => ({ index: i, range: decadeRange(p), name: p.name, stem: p.heavenlyStem, branch: p.earthlyBranch }))
    .sort((a, b) => a.range[0] - b.range[0]);
}

function buildControls() {
  // 大限時間軸
  const dc = document.getElementById('decadeControl');
  dc.innerHTML = sortedDecades().map(d =>
    `<button data-index="${d.index}">${d.name}<span class="rng">${d.range[0]}–${d.range[1]} 歲</span></button>`
  ).join('');
  dc.querySelectorAll('button').forEach(b => b.addEventListener('click', () => showDecade(Number(b.dataset.index))));

  // 流年滑桿
  const range = document.getElementById('yearRange');
  range.min = YEAR_MIN; range.max = YEAR_MAX; range.value = state.year;
  range.addEventListener('input', () => showYear(Number(range.value)));
  document.getElementById('yearPrev').addEventListener('click', () => showYear(Math.max(YEAR_MIN, state.year - 1)));
  document.getElementById('yearNext').addEventListener('click', () => showYear(Math.min(YEAR_MAX, state.year + 1)));

  document.querySelectorAll('.mode-tabs button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
}

/* ------------------------------------------------------------
 * 星空背景
 * ------------------------------------------------------------ */

function starfield() {
  const c = document.getElementById('starfield');
  const ctx = c.getContext('2d');
  let stars = [];
  function resize() {
    c.width = innerWidth; c.height = innerHeight;
    stars = Array.from({ length: Math.floor((innerWidth * innerHeight) / 6500) }, () => ({
      x: Math.random() * c.width, y: Math.random() * c.height,
      r: Math.random() * 1.3 + 0.2, p: Math.random() * Math.PI * 2,
      s: Math.random() * 0.015 + 0.004,
    }));
  }
  function draw(t) {
    ctx.clearRect(0, 0, c.width, c.height);
    for (const st of stars) {
      const a = 0.25 + 0.55 * Math.abs(Math.sin(st.p + t * st.s * 0.06));
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(232, 221, 192, ${a})`;
      ctx.fill();
    }
    requestAnimationFrame(draw);
  }
  resize();
  addEventListener('resize', resize);
  requestAnimationFrame(draw);
}

/* ------------------------------------------------------------
 * 啟動
 * ------------------------------------------------------------ */
document.addEventListener('DOMContentLoaded', () => {
  starfield();
  buildControls();
  showOverall();
});
