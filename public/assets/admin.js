'use strict';

const byId = id => document.getElementById(id);
const login = byId('adminLogin');
const logout = byId('adminLogout');
const dashboard = byId('adminDashboard');
const filter = byId('industryFilter');
const refresh = byId('refreshAdmin');
const previous = byId('previousPage');
const next = byId('nextPage');
const output = byId('specialtyRows');
const industries = Object.fromEntries(Object.entries(window.AR_LP_INDUSTRIES || {}).filter(([code]) => code !== 'personal'));
const allIndustryOptions = { ...industries, personal: { name: '개인' } };
const results = {
  started: '시도 기록됨',
  collected: '수집 완료',
  empty: '관련 결과 없음',
  failed: '수집 실패'
};
const params = new URLSearchParams(location.search);
let page = Math.min(10000, Math.max(1, Number.parseInt(params.get('page'), 10) || 1));
let pending = false;
let hasNext = false;
const kstDateTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short'
});
const kstDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' });
let loadedCollections = false;
let membersPage = 1;
let membersQuery = '';
let membersFilter = 'all';
let membersNext = false;
let membersLoaded = false;
let apiCostsLoaded = false;
let toastTimer = null;

function showToast(text, isError = false) {
  const el = byId('adminToast');
  if (!el) return;
  el.textContent = text;
  el.toggleAttribute('data-error', isError);
  el.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

function dateTime(value) {
  const timestamp = Date.parse(value || '');
  return Number.isFinite(timestamp) ? kstDateTime.format(timestamp) : '시각 미기록';
}

// ===== 대시보드 차트 (HTML 막대, 색은 admin.css 클래스로만 지정) =====
const fmt = n => Number(n || 0).toLocaleString('ko-KR');
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const kstLong = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' });
const kstTime = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' });
const kstMonthDay = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' });
const TIERS = [
  { key: 'pro', label: '프로', stat: 'pro' },
  { key: 'standard', label: '베이직', stat: 'standard' },
  { key: 'trial', label: '체험 중', stat: 'inTrial' },
  { key: 'free', label: '무료', stat: 'free' }
];

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function dayParts(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return { m, d, wd: '일월화수목금토'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] };
}

// 차트 위 말풍선: 막대에 마우스를 올리거나 탭하면 값 표시
function attachTip(box, target, lines) {
  let tip = box.querySelector(':scope > .chart-tip');
  if (!tip) {
    tip = el('div', 'chart-tip');
    tip.hidden = true;
    box.append(tip);
  }
  const show = () => {
    tip.replaceChildren(el('strong', '', lines[0]), ...lines.slice(1).map(line => el('span', '', line)));
    tip.hidden = false;
    const boxRect = box.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const left = rect.left - boxRect.left + rect.width / 2 - tip.offsetWidth / 2;
    tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, left)) + 'px';
    tip.style.top = Math.max(-8, rect.top - boxRect.top - tip.offsetHeight - 8) + 'px';
    target.classList.add('is-hover');
  };
  const hide = () => {
    tip.hidden = true;
    target.classList.remove('is-hover');
  };
  target.addEventListener('pointerenter', show);
  target.addEventListener('pointerleave', hide);
  target.addEventListener('focus', show);
  target.addEventListener('blur', hide);
}

function renderSignupChart(signups = []) {
  const box = byId('signupChart');
  box.replaceChildren();
  const total = signups.reduce((sum, row) => sum + row.count, 0);
  byId('signupTotal').textContent = fmt(total);
  if (!signups.length) return;
  const max = Math.max(1, ...signups.map(row => row.count));
  const tickStep = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000].find(step => Math.ceil(max / step) <= 4) || Math.ceil(max / 4);
  const top = Math.ceil(max / tickStep) * tickStep;

  const plot = el('div', 'bars-plot');
  const axis = el('div', 'bars-axis');
  const area = el('div', 'bars-area');
  for (let value = 0; value <= top; value += tickStep) {
    const line = el('div', value === 0 ? 'bars-grid is-base' : 'bars-grid');
    line.style.bottom = (value / top) * 100 + '%';
    area.append(line);
    const label = el('span', 'axis-label', fmt(value));
    label.style.bottom = (value / top) * 100 + '%';
    axis.append(label);
  }
  const cols = el('div', 'bars-cols');
  const xRow = el('div', 'bars-x');
  signups.forEach((row, index) => {
    const { m, d, wd } = dayParts(row.date);
    const col = el('div', 'bar-col');
    col.tabIndex = 0;
    col.setAttribute('aria-label', `${m}월 ${d}일 가입 ${row.count}명`);
    const bar = el('div', 'bar');
    bar.style.height = (row.count / top) * 100 + '%';
    col.append(bar);
    cols.append(col);
    attachTip(box, col, [`${m}월 ${d}일 (${wd})`, `가입 ${fmt(row.count)}명`]);
    // 날짜는 7일 간격만 표시, 막대 가운데 기준으로 배치하고 마지막 '오늘'은 오른쪽 끝에 맞춤 (카드 밖으로 넘치지 않게)
    const fromEnd = signups.length - 1 - index;
    if (fromEnd % 7 === 0) {
      const label = el('span', fromEnd === 0 ? 'x-label is-end' : 'x-label', fromEnd === 0 ? '오늘' : `${m}.${d}`);
      if (fromEnd) label.style.left = ((index + 0.5) / signups.length) * 100 + '%';
      xRow.append(label);
    }
  });
  area.append(cols);
  plot.append(axis, area);
  box.append(plot, xRow);
}

function renderTierChart(stats) {
  const box = byId('tierChart');
  const legend = byId('tierLegend');
  box.replaceChildren();
  legend.replaceChildren();
  const total = stats?.total || 0;
  if (!total) {
    box.append(el('p', 'muted', '아직 회원이 없습니다.'));
    return;
  }
  const track = el('div', 'stack-track');
  for (const tier of TIERS) {
    const count = stats[tier.stat] || 0;
    if (count) {
      const seg = el('div', 'stack-seg');
      seg.dataset.tier = tier.key;
      seg.style.flexGrow = String(count);
      seg.tabIndex = 0;
      seg.setAttribute('aria-label', `${tier.label} ${count}명`);
      track.append(seg);
      attachTip(box, seg, [tier.label, `${fmt(count)}명 · ${pct(count, total)}%`]);
    }
    const item = el('li');
    const dot = el('span', 'legend-dot');
    dot.dataset.tier = tier.key;
    item.append(dot, el('span', 'legend-label', tier.label), el('strong', '', fmt(count) + '명'), el('span', 'legend-pct', pct(count, total) + '%'));
    legend.append(item);
  }
  box.append(track);
}

function renderIndustryChart(rows = []) {
  const box = byId('industryChart');
  box.replaceChildren();
  if (!rows.length) {
    box.append(el('p', 'muted', '아직 회원이 없습니다.'));
    return;
  }
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const shown = rows.slice(0, 6);
  const rest = rows.slice(6).reduce((sum, row) => sum + row.count, 0);
  if (rest) shown.push({ industry: '', count: rest });
  const max = Math.max(...shown.map(row => row.count));
  for (const row of shown) {
    const name = row.industry ? (allIndustryOptions[row.industry]?.name || row.industry) : '기타';
    const line = el('div', 'hbar-row');
    line.tabIndex = 0;
    const track = el('div', 'hbar-track');
    const fill = el('div', 'hbar-fill');
    fill.style.width = Math.max(2, (row.count / max) * 100) + '%';
    track.append(fill);
    line.append(el('span', 'hbar-label', name), track, el('span', 'hbar-value', fmt(row.count)));
    box.append(line);
    attachTip(box, line, [name, `${fmt(row.count)}명 · ${pct(row.count, total)}%`]);
  }
}

function daysLeft(value) {
  const end = new Date(value || '').getTime();
  return Number.isFinite(end) ? Math.max(0, Math.ceil((end - Date.now()) / 86400000)) : null;
}

function renderActionList(listId, countId, rows = [], count = 0, emptyText) {
  const list = byId(listId);
  list.replaceChildren();
  byId(countId).textContent = fmt(count);
  byId(countId).toggleAttribute('data-zero', !count);
  if (!rows.length) {
    list.append(el('li', 'action-empty', emptyText));
    return;
  }
  for (const row of rows) {
    const item = el('li');
    const button = el('button', 'action-item');
    button.type = 'button';
    button.dataset.memberId = row.id;
    const who = el('span', 'action-who');
    who.append(el('strong', row.name ? '' : 'is-empty', row.name || '이름 미입력'), el('span', 'muted', [row.branch, allIndustryOptions[row.industry]?.name].filter(Boolean).join(' · ') || `#${row.id}`));
    const left = daysLeft(row.endsAt);
    const when = el('span', 'action-when');
    when.append(el('strong', '', left === 0 ? '오늘' : `D-${left}`), el('span', 'muted', kstMonthDay.format(new Date(row.endsAt))));
    button.append(who, when);
    item.append(button);
    list.append(item);
  }
}

function renderInsights(insights, stats) {
  if (!insights || !stats) return;
  const paid = stats.pro + stats.standard;
  byId('accountsSub').textContent = `최근 7일 +${fmt(insights.newWeek)}명 · 지난주 +${fmt(insights.newPrevWeek)}명`;
  byId('paidCount').textContent = fmt(paid);
  byId('paidSub').textContent = `프로 ${fmt(stats.pro)} · 베이직 ${fmt(stats.standard)}`;
  byId('paidRate').textContent = pct(paid, stats.total);
  byId('trialSub').textContent = `3일 안에 종료 ${fmt(insights.trialsEndingCount)}명 · 체험 누적 완성본 ${fmt(stats.trialVideos || 0)}편 · SNS 발행 접수 ${fmt(stats.trialPosts || 0)}회`;
  byId('todayCount').textContent = fmt(insights.newToday);
  byId('todaySub').textContent = `어제 ${fmt(insights.newYesterday)}명`;
  renderSignupChart(insights.signups);
  renderTierChart(stats);
  renderIndustryChart(insights.industries);
  renderActionList('expiringList', 'expiringCount', insights.expiring, insights.expiringCount, '7일 안에 만료되는 유료 회원이 없습니다.');
  renderActionList('trialsEndingList', 'trialsEndingCount', insights.trialsEnding, insights.trialsEndingCount, '3일 안에 끝나는 체험이 없습니다.');
}

function renderRunBar(run) {
  const bar = byId('specialtyRunBar');
  bar.replaceChildren();
  if (!run || run.status === 'running' || run.status === 'failed' || !run.attempted) return;
  const empty = Math.max(0, run.attempted - run.collected - run.failed);
  const parts = [['collected', '수집', run.collected], ['empty', '결과 없음', empty], ['failed', '실패', run.failed]];
  const track = el('div', 'stack-track is-thin');
  for (const [key, label, count] of parts) {
    if (!count) continue;
    const seg = el('div', 'stack-seg');
    seg.dataset.status = key;
    seg.style.flexGrow = String(count);
    seg.tabIndex = 0;
    track.append(seg);
    attachTip(bar, seg, [label, `${count}개 · ${pct(count, run.attempted)}%`]);
  }
  bar.append(track);
}

function renderSpecialtyRun(run) {
  const status = byId('specialtyRunStatus');
  renderRunBar(run);
  if (!run) {
    status.textContent = '아직 실행 기록이 없습니다.';
    return;
  }
  if (run.status === 'running') {
    const expired = Date.now() - Date.parse(run.started_at) > 120000;
    status.textContent = dateTime(run.started_at) + (expired ? ' 시작 · 완료 기록 없음' : ' 시작 · 수집 중');
    return;
  }
  if (run.status === 'failed') {
    status.textContent = dateTime(run.finished_at) + ' · 배치 오류';
    return;
  }
  if (!run.attempted) {
    status.textContent = dateTime(run.finished_at) + ' · 이 회차에 수집할 업종 없음';
    return;
  }
  const empty = Math.max(0, run.attempted - run.collected - run.failed);
  status.textContent = dateTime(run.finished_at) + ' · ' + run.attempted + '개 시도, '
    + run.collected + '개 수집, ' + empty + '개 결과 없음, ' + run.failed + '개 실패';
}

function renderSharedTrends(snapshot) {
  const entries = Object.entries(snapshot.industries || {});
  const active = entries.filter(([, row]) => !row.stale && row.keywords?.length).length;
  const dateLabel = snapshot.date === kstDate.format(new Date()) ? '오늘 결과' : '이전 날짜 결과';
  byId('sharedTrendStatus').textContent = snapshot.date
    ? snapshot.date + ' 기준 · ' + active + '/' + Object.keys(industries).length + '개 업종 갱신 · ' + dateLabel
      + (snapshot.updatedAt ? ' · 파일 갱신 ' + dateTime(snapshot.updatedAt) : '')
    : '배포된 공통 키워드 기록이 없습니다.';
  const list = byId('sharedTrendRows');
  list.replaceChildren();
  for (const [code, industry] of Object.entries(industries)) {
    const row = snapshot.industries?.[code];
    const item = document.createElement('div');
    const name = document.createElement('dt');
    const words = document.createElement('dd');
    name.textContent = industry.name + (row?.stale ? ' · 이전 결과 유지' : '');
    words.textContent = row?.keywords?.length ? row.keywords.join(' · ') : '키워드 기록 없음';
    item.append(name, words);
    list.append(item);
  }
}

const STYLE_SAMPLE_POOLS = {
  '브이로그': ['/assets/scenes/cafe/1.jpg', '/assets/scenes/interior/2.jpg', '/assets/scenes/restaurant/3.jpg', '/assets/scenes/cafe/4.jpg', '/assets/scenes/beauty/5.jpg', '/assets/scenes/shop/6.jpg'],
  '감성': ['/assets/scenes/interior/1.jpg', '/assets/scenes/cafe/2.jpg', '/assets/scenes/beauty/3.jpg', '/assets/scenes/interior/4.jpg', '/assets/scenes/cafe/5.jpg', '/assets/scenes/beauty/6.jpg'],
  '고급': ['/assets/scenes/beauty/1.jpg', '/assets/scenes/auto/2.jpg', '/assets/scenes/interior/3.jpg', '/assets/scenes/beauty/4.jpg', '/assets/scenes/shop/5.jpg', '/assets/scenes/auto/6.jpg'],
  '타이포': ['/assets/scenes/shop/1.jpg', '/assets/scenes/cafe/3.jpg', '/assets/scenes/auto/4.jpg', '/assets/scenes/shop/2.jpg', '/assets/scenes/interior/5.jpg', '/assets/scenes/restaurant/6.jpg'],
  '테크': ['/assets/scenes/auto/1.jpg', '/assets/scenes/auto/3.jpg', '/assets/scenes/auto/5.jpg', '/assets/scenes/auto/7.jpg', '/assets/scenes/auto/9.jpg'],
  '카드뉴스': ['/assets/scenes/restaurant/1.jpg', '/assets/scenes/restaurant/2.jpg', '/assets/scenes/cafe/3.jpg', '/assets/scenes/restaurant/4.jpg', '/assets/scenes/shop/2.jpg'],
  '스포츠': ['/assets/scenes/fitness/1.jpg', '/assets/scenes/fitness/2.jpg', '/assets/scenes/fitness/3.jpg', '/assets/scenes/fitness/4.jpg', '/assets/scenes/fitness/5.jpg']
};
const STYLE_POS_LABEL = { top: '상단', middle: '중앙', center: '중앙', bottom: '하단' };
const STYLE_CAMERA_LABEL = { 'zoom-in': '천천히 확대', 'zoom-out': '천천히 축소', 'pan-left': '왼쪽 패닝', 'pan-right': '오른쪽 패닝', still: '고정' };
const STYLE_TRANS_LABEL = { cut: '바로 전환', fade: '부드럽게 전환' };
const STYLE_MOTION_LABEL = { fade: '페이드', rise: '아래서 올라옴', mask: '마스크 드러남', focus: '포커스 강조' };

let allCollectedStyles = [];
let hiddenStyleIds = new Set();
let activeStyleFilter = 'all';
let activeStylePreviewCleanup = null;

function styleSamplePhotoFor(style, idx = 0) {
  const pool = STYLE_SAMPLE_POOLS[style.category] || STYLE_SAMPLE_POOLS['브이로그'];
  return pool[Math.abs(idx) % pool.length];
}

function buildStyleStageElement(style, isNew, isHidden, idx = 0) {
  const stage = el('div', 'style-stage');
  stage.dataset.layout = style.layout || 'full';
  stage.style.background = style.background || '#14171d';

  const photo = document.createElement('img');
  photo.className = 'style-stage-photo';
  photo.loading = 'lazy';
  photo.alt = '';
  photo.src = styleSamplePhotoFor(style, idx);
  stage.append(photo);

  const shade = el('div', 'style-stage-shade');
  const alpha = Math.max(0.18, Math.min(0.75, Number(style.shade || 0.28) + 0.14));
  shade.style.background = style.captionPosition === 'top'
    ? `linear-gradient(180deg, rgba(0,0,0,${alpha}) 0%, rgba(0,0,0,0.08) 55%, rgba(0,0,0,0.22) 100%)`
    : `linear-gradient(180deg, rgba(0,0,0,0.10) 0%, rgba(0,0,0,0.18) 45%, rgba(0,0,0,${alpha + 0.16}) 100%)`;
  stage.append(shade);

  if (/echo|repeat|type-|chevron|floating/i.test(style.layout || '')) {
    const echo = el('div', 'style-stage-echo');
    echo.style.color = style.accent || '#ffffff';
    echo.append(el('span', '', style.name), el('span', '', style.name), el('span', '', style.name));
    stage.append(echo);
  }

  const cap = el('div', 'style-stage-caption');
  cap.dataset.pos = style.captionPosition || 'bottom';
  const bar = el('span', 'style-stage-bar');
  bar.style.background = style.accent || '#fde047';
  const headline = el('span', 'style-stage-headline', style.name);
  headline.style.color = style.foreground || '#ffffff';
  if (/news-marker|highlight/i.test(style.layout || '')) {
    headline.style.background = style.accent || '#fde047';
    headline.style.color = '#111113';
    headline.style.padding = '2px 7px';
    headline.style.borderRadius = '4px';
    headline.style.textShadow = 'none';
  }
  cap.append(bar, headline);
  stage.append(cap);

  if (isHidden) stage.append(el('span', 'style-stage-hidden', '제외됨'));
  else if (isNew) stage.append(el('span', 'style-stage-new', 'NEW'));
  if (style.category) stage.append(el('span', 'style-stage-cat', style.category));
  stage.append(el('span', 'style-stage-play', '▶ 실시간 미리보기'));
  return stage;
}

function cleanupStylePreviewModal() {
  if (typeof activeStylePreviewCleanup === 'function') {
    activeStylePreviewCleanup();
    activeStylePreviewCleanup = null;
  }
}

async function toggleCollectedStyleHidden(style, hide) {
  const result = await request('admin-style-action', {
    op: hide ? 'hide' : 'restore',
    styleId: style.id,
    styleName: style.name || style.id
  });
  if (result.status === 401 || result.status === 403) {
    showLogin();
    message('관리자 계정으로 다시 로그인해 주세요.', true);
    return false;
  }
  if (!result.body?.ok) {
    showToast(result.body?.message || '스타일 상태를 변경하지 못했습니다.', true);
    return false;
  }
  hiddenStyleIds = new Set(Array.isArray(result.body.hiddenIds) ? result.body.hiddenIds : []);
  renderStyleFilterAndGrid();
  showToast(result.body.message || (hide ? '스튜디오에서 제외했습니다.' : '스튜디오에 다시 복구했습니다.'));
  return true;
}

function openStylePreviewModal(style) {
  const modal = byId('stylePreviewModal');
  const title = byId('styleModalTitle');
  const body = byId('styleModalBody');
  if (!modal || !body) return;
  cleanupStylePreviewModal();

  const isHidden = hiddenStyleIds.has(style.id);
  if (title) title.textContent = style.name || '스타일 상세';
  body.replaceChildren();

  // 좌측: 실제 /studio?previewStyle=<id> 실시간 9:16 캔버스 모션 플레이어
  const liveCol = el('div', 'style-live-col');
  const liveFrame = el('div', 'style-live-frame');
  const loading = el('div', 'style-live-loading');
  loading.append(el('span', 'style-live-spinner'), el('span', '', '실시간 모션 미리보기\n불러오는 중…'));

  const iframe = document.createElement('iframe');
  iframe.className = 'style-live-iframe';
  iframe.title = `${style.name || style.id} 실시간 미리보기`;
  iframe.src = `/studio?previewStyle=${encodeURIComponent(style.id)}`;
  liveFrame.append(iframe, loading);

  let isPlayingPreview = true;
  const controls = el('div', 'style-live-controls');
  const restartBtn = el('button', '', '↻ 처음부터');
  restartBtn.type = 'button';
  restartBtn.addEventListener('click', () => {
    try { iframe.contentWindow?.postMessage({ type: 'ar-preview-cmd', cmd: 'restart' }, location.origin); } catch {}
  });
  const toggleBtn = el('button', '', '⏸ 일시정지');
  toggleBtn.type = 'button';
  toggleBtn.addEventListener('click', () => {
    try { iframe.contentWindow?.postMessage({ type: 'ar-preview-cmd', cmd: 'toggle' }, location.origin); } catch {}
  });
  controls.append(restartBtn, toggleBtn);
  liveCol.append(liveFrame, controls);

  let readyTimer = setTimeout(() => loading.classList.add('is-ready'), 3500);
  iframe.addEventListener('load', () => {
    clearTimeout(readyTimer);
    readyTimer = setTimeout(() => loading.classList.add('is-ready'), 900);
  });
  const onMsg = (ev) => {
    if (ev.origin !== location.origin || ev.source !== iframe.contentWindow) return;
    const msg = ev.data;
    if (!msg) return;
    if (msg.type === 'ar-preview-ready') {
      clearTimeout(readyTimer);
      loading.classList.add('is-ready');
    } else if (msg.type === 'ar-preview-state') {
      isPlayingPreview = !!msg.playing;
      toggleBtn.textContent = isPlayingPreview ? '⏸ 일시정지' : '▶ 재생';
    }
  };
  window.addEventListener('message', onMsg);
  activeStylePreviewCleanup = () => {
    clearTimeout(readyTimer);
    window.removeEventListener('message', onMsg);
    try { iframe.src = 'about:blank'; } catch {}
  };

  // 우측: 상태 + 깔끔한 스펙 + 제외/복구 액션
  const specs = el('div', 'style-modal-specs');
  const statusPill = el('span', 'style-status-pill');
  statusPill.dataset.state = isHidden ? 'hidden' : 'active';
  statusPill.append(document.createElement('i'), document.createTextNode(isHidden ? '스튜디오에서 제외됨' : '스튜디오 노출 중'));
  specs.append(statusPill, el('p', 'style-modal-summary', style.summary || '참조 스타일 설명이 없습니다.'));

  const dl = el('dl', 'style-modal-dl');
  const addRow = (k, vNodeOrText) => {
    const dt = el('dt', '', k);
    const dd = document.createElement('dd');
    if (vNodeOrText instanceof Node) dd.append(vNodeOrText);
    else dd.textContent = vNodeOrText;
    dl.append(dt, dd);
  };
  addRow('카테고리', style.category || '–');
  addRow('레이아웃', style.layout || 'full');
  addRow('자막 · 모션', `${STYLE_POS_LABEL[style.captionPosition] || style.captionPosition || '하단'} · ${STYLE_MOTION_LABEL[style.textMotion] || style.textMotion || '페이드'}`);
  addRow('카메라 · 전환', `${STYLE_CAMERA_LABEL[style.camera] || style.camera || '고정'} · ${STYLE_TRANS_LABEL[style.transition] || style.transition || '바로 전환'}`);
  addRow('폰트', style.font || '–');

  const colorWrap = document.createDocumentFragment();
  for (const [label, hex] of [['배경', style.background], ['글자', style.foreground], ['강조', style.accent]]) {
    if (!hex) continue;
    const chip = el('span', 'style-color-chip');
    const dot = document.createElement('i');
    dot.style.background = hex;
    chip.append(dot, document.createTextNode(`${label} ${hex}`));
    colorWrap.append(chip);
  }
  addRow('색상', colorWrap);
  addRow('등록일', dateTime(style.addedAt));
  specs.append(dl);

  const actions = el('div', 'style-modal-actions');
  const curateBtn = document.createElement('button');
  curateBtn.type = 'button';
  curateBtn.className = isHidden ? 'style-btn-restore' : 'style-btn-danger';
  curateBtn.textContent = isHidden ? '↺ 스튜디오에 다시 복구' : '🗑️ 스튜디오에서 제외 (삭제)';
  curateBtn.addEventListener('click', async () => {
    curateBtn.disabled = true;
    curateBtn.textContent = isHidden ? '복구 중…' : '제외하는 중…';
    const ok = await toggleCollectedStyleHidden(style, !isHidden);
    if (ok) {
      modal.close();
    } else {
      curateBtn.disabled = false;
      curateBtn.textContent = isHidden ? '↺ 스튜디오에 다시 복구' : '🗑️ 스튜디오에서 제외 (삭제)';
    }
  });

  const openBtn = el('a', 'primary style-btn-studio', '스튜디오에서 이 스타일 쓰기 ↗');
  openBtn.href = `/studio?style=${encodeURIComponent(style.id)}`;
  openBtn.target = '_blank';
  openBtn.rel = 'noopener noreferrer';

  actions.append(curateBtn, openBtn);
  specs.append(actions);

  body.append(liveCol, specs);
  modal.showModal();
}

function renderStyleCardsGrid() {
  const list = byId('collectedStyleRows');
  if (!list) return;
  const now = Date.now();
  const isNewStyle = s => {
    const t = Date.parse(s.addedAt || '') || 0;
    return t > 0 && t <= now && now - t < 7 * 86400000;
  };
  const filtered = allCollectedStyles.filter(s => {
    const isHidden = hiddenStyleIds.has(s.id);
    if (activeStyleFilter === 'hidden') return isHidden;
    if (isHidden) return false;
    if (activeStyleFilter === 'all') return true;
    if (activeStyleFilter === 'new') return isNewStyle(s);
    return s.category === activeStyleFilter;
  });
  list.replaceChildren();
  if (!filtered.length) {
    list.append(el('p', 'muted', activeStyleFilter === 'hidden'
      ? '제외된 스타일이 없습니다. 카드를 눌러 미리보기 후 마음에 들지 않는 스타일을 제외할 수 있습니다.'
      : '이 카테고리에 표시할 스타일이 없습니다.'));
    return;
  }
  filtered.forEach((style, idx) => {
    const isNew = isNewStyle(style);
    const isHidden = hiddenStyleIds.has(style.id);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'style-card' + (isHidden ? ' is-hidden-style' : '');
    card.append(buildStyleStageElement(style, isNew, isHidden, idx));

    const info = el('div', 'style-card-info');
    info.append(el('div', 'style-card-title', style.name || style.id));
    const meta = el('div', 'style-card-meta');
    const swatches = el('span', 'style-swatches');
    for (const hex of [style.background, style.foreground, style.accent]) {
      const dot = document.createElement('i');
      dot.style.background = hex || '#333';
      dot.title = hex || '';
      swatches.append(dot);
    }
    const addedMs = Date.parse(style.addedAt || '');
    const addedShort = Number.isFinite(addedMs) ? kstMonthDay.format(new Date(addedMs)) : '';
    meta.append(swatches, el('span', '', addedShort));
    const tags = el('div', 'style-card-tags');
    tags.append(
      el('span', '', style.layout || 'full'),
      el('span', '', STYLE_POS_LABEL[style.captionPosition] || style.captionPosition || '하단'),
      el('span', '', STYLE_MOTION_LABEL[style.textMotion] || style.textMotion || '페이드')
    );
    info.append(meta, tags);
    card.append(info);
    card.addEventListener('click', () => openStylePreviewModal(style));
    list.append(card);
  });
}

function renderStyleFilterAndGrid() {
  const dateRank = style => Date.parse(style.addedAt || '') || 0;
  const now = Date.now();
  const activeStyles = allCollectedStyles.filter(s => !hiddenStyleIds.has(s.id));
  const hiddenCount = allCollectedStyles.length - activeStyles.length;
  const newCount = activeStyles.filter(style => dateRank(style) <= now && now - dateRank(style) < 7 * 86400000).length;

  byId('styleCollectionStatus').textContent =
    `기본 내장 165종+ · 사용 중 ${activeStyles.length}개 · 제외됨 ${hiddenCount}개 · 신규 ${newCount}개`
    + (allCollectedStyles.length && dateRank(allCollectedStyles[0]) ? ' · 최근 등록 ' + dateTime(allCollectedStyles[0].addedAt) : '');

  const tabs = byId('styleFilterTabs');
  if (tabs) {
    const cats = [...new Set(activeStyles.map(s => s.category).filter(Boolean))];
    const chips = [
      { key: 'all', label: `사용 중 (${activeStyles.length})` },
      { key: 'new', label: `신규 (${newCount})` },
      ...cats.map(c => ({ key: c, label: `${c} (${activeStyles.filter(s => s.category === c).length})` })),
      { key: 'hidden', label: `제외됨 (${hiddenCount})` }
    ];
    if (!chips.some(c => c.key === activeStyleFilter)) activeStyleFilter = 'all';
    tabs.replaceChildren();
    for (const c of chips) {
      const b = el('button', 'filter-chip' + (activeStyleFilter === c.key ? ' is-active' : ''), c.label);
      b.type = 'button';
      b.addEventListener('click', () => {
        activeStyleFilter = c.key;
        tabs.querySelectorAll('.filter-chip').forEach(x => x.classList.remove('is-active'));
        b.classList.add('is-active');
        renderStyleCardsGrid();
      });
      tabs.append(b);
    }
  }
  renderStyleCardsGrid();
}

function renderCollectedStyles(styles, hiddenIds) {
  const dateRank = style => Date.parse(style.addedAt || '') || 0;
  allCollectedStyles = styles.slice().sort((a, b) => dateRank(b) - dateRank(a));
  if (Array.isArray(hiddenIds)) hiddenStyleIds = new Set(hiddenIds);
  renderStyleFilterAndGrid();
}

byId('styleModalClose')?.addEventListener('click', () => byId('stylePreviewModal')?.close());
byId('stylePreviewModal')?.addEventListener('close', cleanupStylePreviewModal);
byId('stylePreviewModal')?.addEventListener('click', e => {
  if (e.target === byId('stylePreviewModal')) byId('stylePreviewModal')?.close();
});

async function readPublishedFile(path) {
  const response = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error('파일을 읽지 못했습니다.');
  return response.json();
}

async function loadCollections() {
  const [trends, styles, hidden] = await Promise.allSettled([
    readPublishedFile('/trends-today.json').then(renderSharedTrends),
    readPublishedFile('/assets/reference-styles.json'),
    request('hidden-styles').then(r => (r.body?.ok && Array.isArray(r.body.hiddenIds) ? r.body.hiddenIds : [])).catch(() => [])
  ]);
  if (trends.status === 'rejected') {
    byId('sharedTrendStatus').textContent = '공통 키워드 파일을 불러오지 못했습니다.';
    byId('sharedTrendRows').replaceChildren();
  }
  if (styles.status === 'fulfilled') {
    renderCollectedStyles(styles.value, hidden.status === 'fulfilled' ? hidden.value : []);
  } else {
    byId('styleCollectionStatus').textContent = '스타일 목록을 불러오지 못했습니다.';
    byId('collectedStyleRows').replaceChildren();
  }
  loadedCollections = trends.status === 'fulfilled' && styles.status === 'fulfilled';
}

for (const [code, item] of Object.entries(industries)) filter.add(new Option(item.name, code));
filter.value = Object.hasOwn(industries, params.get('industry')) ? params.get('industry') : '';

function message(text, error = false) {
  const node = byId('adminMessage');
  node.textContent = text;
  node.toggleAttribute('data-error', error);
}

function showLogin() {
  login.hidden = false;
  dashboard.hidden = true;
  byId('supportTickets').replaceChildren();
  byId('supportIssued').textContent='';
  byId('supportAgents').replaceChildren();
  logout.hidden = true;
  refresh.hidden = true;
  loadedCollections = false;
  output.replaceChildren();
  byId('memberRows').replaceChildren();
  byId('memberSearch').value = '';
  byId('memberSearchReset').hidden = true;
  byId('memberStatus').textContent = '';
  membersPage = 1;
  membersQuery = '';
  membersFilter = 'all';
  membersNext = membersLoaded = false;
  for (const id of ['accountsCount', 'paidCount', 'trialCount', 'todayCount', 'configuredCount', 'paidRate', 'signupTotal']) {
    const el = byId(id);
    if (el) el.textContent = '–';
  }
  const spCnt = byId('specialtiesCount');
  if (spCnt) spCnt.textContent = '';
  for (const id of ['accountsSub', 'paidSub', 'trialSub', 'todaySub']) byId(id).textContent = '';
  for (const id of ['signupChart', 'tierChart', 'tierLegend', 'industryChart', 'expiringList', 'trialsEndingList', 'specialtyRunBar']) byId(id).replaceChildren();
  hasNext = false;
}

function setPending(value) {
  pending = value;
  const controls = [logout, filter, refresh];
  for (const control of controls) control.disabled = value;
  previous.disabled = value || page <= 1;
  next.disabled = value || !hasNext;
  byId('prevMembers').disabled = value || membersPage <= 1;
  byId('nextMembers').disabled = value || !membersNext;
  byId('memberSearchForm').querySelector('button[type="submit"]').disabled = value;
}

function updateUrl() {
  const url = new URL(location.href);
  if (filter.value) url.searchParams.set('industry', filter.value);
  else url.searchParams.delete('industry');
  if (page > 1) url.searchParams.set('page', String(page));
  else url.searchParams.delete('page');
  history.replaceState(null, '', url);
}

async function request(action, body, query) {
  const url = new URL('/api/account', location.origin);
  url.searchParams.set('action', action);
  for (const [key, value] of Object.entries(query || {})) url.searchParams.set(key, value);
  const options = { cache: 'no-store' };
  if (body !== undefined) {
    options.method = 'POST';
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  const response = await fetch(url, options);
  return { status: response.status, body: await response.json() };
}

function renderRows(data) {
  byId('accountsCount').textContent = data.summary.accounts.toLocaleString('ko-KR');
  byId('configuredCount').textContent = data.summary.configured.toLocaleString('ko-KR');
  const spCnt = byId('specialtiesCount');
  if (spCnt) spCnt.textContent = data.summary.specialties.toLocaleString('ko-KR');
  output.replaceChildren();
  for (const row of data.rows) {
    const tr = output.insertRow();
    const status = Object.hasOwn(results, row.last_result) ? results[row.last_result]
      : row.attempted_day ? '이전 수집 기록' : '수집 대기';
    const values = [industries[row.industry]?.name || row.industry, row.specialty, row.accounts,
      row.attempted_day || '–', status, row.fresh ? (row.keywords || []).join(' · ') : '–'];
    for (const value of values) tr.insertCell().textContent = value;
    tr.cells[4].dataset.result = row.last_result || '';
  }
  if (data.rows.length === 0) {
    const cell = output.insertRow().insertCell();
    cell.colSpan = 6;
    cell.textContent = '이 페이지에 표시할 세부 업종이 없습니다.';
  }
  byId('pageLabel').textContent = page + '페이지';
  hasNext = data.hasNext;
  login.hidden = true;
  dashboard.hidden = false;
  if (activeAdminView === 'support') void refreshSupport();
  logout.hidden = false;
  refresh.hidden = false;
  renderSpecialtyRun(data.lastRun);
}

function memberField(list, label, value) {
  const item = document.createElement('div');
  const dt = document.createElement('dt');
  const dd = document.createElement('dd');
  dt.textContent = label;
  if (value instanceof Node) dd.append(value);
  else dd.textContent = value || '미입력';
  item.append(dt, dd);
  list.append(item);
}

function updateMemberStats(stats) {
  if (!stats) return;
  byId('accountsCount').textContent = stats.total.toLocaleString('ko-KR');
  byId('paidCount').textContent = (stats.pro + stats.standard).toLocaleString('ko-KR');
  byId('trialCount').textContent = stats.inTrial.toLocaleString('ko-KR');
  const labels = {
    all: `전체 (${stats.total})`,
    pro: `프로 (${stats.pro})`,
    standard: `베이직 (${stats.standard})`,
    trial: `체험 중 (${stats.inTrial})`,
    free: `무료 (${stats.free})`
  };
  document.querySelectorAll('#memberFilterTabs .filter-chip').forEach(btn => {
    const k = btn.dataset.filter;
    if (labels[k]) btn.textContent = labels[k];
    const on = k === membersFilter;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

function tierBadgeKey(member) {
  if (member.subscription?.active) return member.tier === 'pro' ? 'pro' : 'standard';
  if (member.trial?.active) return 'trial';
  return 'free';
}

function memberRow(member, openByDefault = false) {
  const row = document.createElement('details');
  row.className = 'member-card';
  row.dataset.memberId = member.id;
  if (openByDefault) row.open = true;

  const head = document.createElement('summary');
  head.className = 'member-summary';

  // 목록 한 줄: PC는 표처럼 6칸, 휴대폰은 카드처럼 접힘 (admin.css .mc-*)
  const cell = (cls, ...kids) => {
    const node = document.createElement('span');
    node.className = 'mc ' + cls;
    node.append(...kids);
    return node;
  };
  const nameEl = document.createElement('strong');
  nameEl.textContent = member.name || '이름 미입력';
  if (!member.name) nameEl.className = 'is-empty';
  const idTag = document.createElement('span');
  idTag.className = 'member-id-tag';
  // 휴대폰 로그인 회원은 아이디가 핸드폰번호와 같아 연락처 칸과 겹치므로 번호만 표시
  idTag.textContent = member.loginId && member.loginId !== member.phone ? `#${member.id} · ${member.loginId}` : `#${member.id}`;
  const who = cell('mc-who', nameEl, idTag);

  const phoneCell = cell('mc-phone', member.phone || '번호 미등록');
  if (!member.phone) phoneCell.classList.add('is-empty');

  const indLabel = allIndustryOptions[member.industry]?.name || member.industry;
  const store = cell('mc-store', [member.branch, indLabel, member.specialty].filter(Boolean).join(' · ') || '매장 미입력');
  if (member.adminNote) {
    const notePill = document.createElement('span');
    notePill.className = 'member-note-pill';
    notePill.textContent = member.adminNote.slice(0, 18);
    store.append(notePill);
  }

  const grade = document.createElement('span');
  grade.className = 'member-grade';
  grade.dataset.tier = tierBadgeKey(member);
  grade.textContent = member.grade;
  // 목록의 등급 뱃지를 누르면 펼치고 등급 선택 상자를 바로 엶
  grade.classList.add('is-clickable');
  grade.title = '눌러서 등급 변경';
  grade.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    row.open = true;
    planSelect.focus({ preventScroll: true });
    planSelect.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try { planSelect.showPicker?.(); } catch { /* 지원하지 않는 브라우저는 포커스만 */ }
  });

  // 이용 기한: '날짜까지'와 'D-n'을 각각 한 덩어리로 (D-와 숫자가 갈라지지 않게)
  const plan = member.subscription;
  let untilParts = ['–'];
  let untilSoon = false;
  if (plan?.active) {
    const left = daysLeft(plan.endsAt);
    untilParts = plan.complimentary || left === null ? ['기한 없음'] : [`${kstMonthDay.format(new Date(plan.endsAt))}까지`, `D-${left}`];
    untilSoon = !plan.complimentary && left !== null && left <= 7;
  } else if (member.trial?.active) {
    const left = daysLeft(member.trial.endsAt);
    untilParts = left === null ? ['체험 중'] : [`체험 ${kstMonthDay.format(new Date(member.trial.endsAt))}까지`, `D-${left}`];
    untilSoon = left !== null && left <= 3;
  }
  const until = cell('mc-until');
  untilParts.forEach((part, index) => {
    if (index) until.append(' · ');
    until.append(el('span', 'nowrap', part));
  });
  if (untilSoon) until.classList.add('is-soon');
  const joinedMs = new Date(member.joinedAt || '').getTime();
  const joined = cell('mc-joined', Number.isFinite(joinedMs) ? kstDate.format(joinedMs).replaceAll('-', '.') : '–');

  // [수정] 버튼: 줄을 펼치고 바로 '회원 정보 · 메모 수정' 칸으로 이동 (줄 펼침과 별개로 눈에 띄는 편집 입구)
  const editButton = document.createElement('button');
  editButton.type = 'button';
  editButton.className = 'mc-edit';
  editButton.textContent = '수정';
  editButton.setAttribute('aria-label', `${member.name || '회원'} #${member.id} 정보 수정`);
  editButton.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    row.open = true;
    requestAnimationFrame(() => {
      editForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
      inName.focus({ preventScroll: true });
    });
  });

  head.append(who, phoneCell, store, cell('mc-grade', grade), until, joined, editButton);

  const body = document.createElement('div');
  body.className = 'member-body';

  // 1) 상세 정보 요약 (이름은 카드 제목과 수정 폼에 있으므로 생략)
  const blockTitle = text => {
    const title = document.createElement('div');
    title.className = 'member-ops-title';
    title.textContent = text;
    return title;
  };
  const fields = document.createElement('dl');
  fields.className = 'member-fields';
  memberField(fields, '아이디 (로그인)', member.loginId);
  memberField(fields, '인증된 이메일', member.verifiedEmail || '미인증');

  if (member.phone) {
    const phoneBox = document.createElement('span');
    phoneBox.className = 'phone-actions';
    const numTxt = document.createElement('span');
    numTxt.textContent = member.phone;
    const telLink = document.createElement('a');
    telLink.className = 'mini-btn';
    telLink.href = 'tel:' + member.phoneDigits;
    telLink.textContent = '전화';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mini-btn';
    copyBtn.textContent = '복사';
    copyBtn.addEventListener('click', () => {
      navigator.clipboard?.writeText(member.phone).then(() => showToast('핸드폰번호를 복사했습니다.')).catch(() => showToast(member.phone));
    });
    phoneBox.append(numTxt, telLink, copyBtn);
    memberField(fields, '핸드폰번호', phoneBox);
  } else {
    memberField(fields, '핸드폰번호', '미등록');
  }

  // 현재 등급 선택: 무료 / 베이직 / 프로 (바꾸면 확인 후 즉시 반영, 베이직·프로는 오늘부터 30일)
  const currentTier = member.subscription?.active
    ? (member.subscription.complimentary || member.tier === 'pro' ? 'pro' : 'standard')
    : 'free';
  const planSelect = document.createElement('select');
  planSelect.id = `m_${member.id}_plan`;
  planSelect.className = 'plan-select';
  planSelect.setAttribute('aria-label', '구독 등급 변경');
  const tierNames = { free: '무료', standard: '베이직', pro: '프로' };
  planSelect.add(new Option(member.trial?.active && currentTier === 'free' ? '무료 (체험 중)' : '무료', 'free'));
  planSelect.add(new Option('베이직', 'standard'));
  planSelect.add(new Option(member.subscription?.complimentary ? '프로 (무상)' : '프로', 'pro'));
  planSelect.value = currentTier;
  planSelect.addEventListener('change', () => {
    const next = planSelect.value;
    planSelect.value = currentTier; // 확인 전에는 원래 값 유지, 반영되면 목록을 다시 그림
    if (next === currentTier) return;
    const who = `${member.name || '회원'}님`;
    if (next === 'free') {
      void runMemberOp({ op: 'cancel_plan' }, `${who}을 무료로 바꿀까요?\n이용권을 해지하고 무상 PRO도 해제합니다.`);
    } else {
      void runMemberOp({ op: 'grant_plan', plan: next, days: 30, fresh: true }, `${who}을 ${tierNames[next]}로 바꿀까요?\n오늘부터 30일 ${tierNames[next]} 이용권을 부여합니다.`);
    }
  });
  const planPicker = statusText => {
    const box = document.createElement('span');
    box.className = 'plan-picker';
    const wrap = document.createElement('span');
    wrap.className = 'plan-select-wrap';
    wrap.dataset.tier = tierBadgeKey(member);
    wrap.append(planSelect);
    box.append(wrap, el('span', 'plan-status muted', statusText));
    return box;
  };

  const sub = member.subscription;
  const states = { active: '이용 중', past_due: '결제 연체', canceling: '해지 예정', canceled: '해지됨', expired: '만료', incomplete: '등록 미완료' };
  if (sub) {
    const state = sub.status === 'active' && !sub.active ? '기간 만료' : states[sub.status] || sub.status;
    const statusLabel = sub.complimentary
      ? (member.compProByEnv ? '무상 PRO (서버 고정)' : '무상 PRO')
      : (sub.cancelAtEnd && sub.active && state !== '해지 예정' ? `${sub.plan} · ${state}(해지 예정)` : `${sub.plan} · ${state}`);
    memberField(fields, '현재 등급 · 상태', planPicker(statusLabel));
    memberField(fields, '이용 만료일', sub.endsAt ? dateTime(sub.endsAt) : sub.complimentary ? '기한 없음' : '미정');
  } else {
    memberField(fields, '현재 등급 · 상태', planPicker(member.trial?.active ? '프로 체험 중' : '무료'));
  }
  if (member.trial?.endsAt) {
    memberField(fields, '프로 체험 기간', (member.trial.active ? '이용 중 · ~ ' : '종료 · ') + dateTime(member.trial.endsAt));
  }
  const usage = member.trialUsage;
  if (usage) {
    memberField(fields, '체험 중 생성', `AI 생성 ${fmt(usage.ai)}회 · 성우 ${fmt(usage.tts)}자`);
    memberField(fields, '체험 중 내보내기', `완성본 ${fmt(usage.videos)}편 · SNS 발행 접수 ${fmt(usage.posts)}회`);
  }
  memberField(fields, '가입일', dateTime(member.joinedAt));

  // 2) 빠른 등급 · 이용권 조치 (모바일 엄지 터치 최적화)
  const ops = document.createElement('div');
  ops.className = 'member-ops member-block';
  const opsTitle = document.createElement('div');
  opsTitle.className = 'member-ops-title';
  opsTitle.textContent = '등급 · 이용권 즉시 변경';
  const opsGrid = document.createElement('div');
  opsGrid.className = 'member-ops-grid';

  const cardMsg = document.createElement('div');
  cardMsg.className = 'member-card-msg';
  cardMsg.setAttribute('role', 'status');

  async function runMemberOp(payload, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    const buttons = body.querySelectorAll('button');
    buttons.forEach(b => { b.disabled = true; });
    cardMsg.textContent = '처리 중…';
    cardMsg.removeAttribute('data-error');
    try {
      const res = await request('admin-member-action', { userId: Number(member.id), ...payload });
      if (res.status === 401 || res.status === 403) {
        showLogin();
        message('관리자 인증이 만료되었습니다. 다시 로그인해 주세요.', true);
        return;
      }
      if (!res.body.ok) {
        cardMsg.textContent = res.body.message || '처리에 실패했습니다.';
        cardMsg.setAttribute('data-error', '');
        showToast(cardMsg.textContent, true);
        return;
      }
      showToast(res.body.message || '반영되었습니다.');
      await loadMembers(membersPage, membersQuery, membersFilter, member.id);
    } catch {
      cardMsg.textContent = '네트워크 오류가 발생했습니다.';
      cardMsg.setAttribute('data-error', '');
      showToast('네트워크 오류가 발생했습니다.', true);
    } finally {
      buttons.forEach(b => { b.disabled = false; });
    }
  }

  const addOpBtn = (label, cls, payload, confirmText) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'op-btn ' + cls;
    b.textContent = label;
    b.addEventListener('click', () => void runMemberOp(payload, confirmText));
    opsGrid.append(b);
  };

  addOpBtn('베이직 +30일', 'is-basic', { op: 'grant_plan', plan: 'standard', days: 30 });
  addOpBtn('프로 +30일', 'is-pro', { op: 'grant_plan', plan: 'pro', days: 30 });
  if (member.compPro) {
    addOpBtn('무상 PRO 해제', 'is-danger', { op: 'revoke_comp_pro' }, `${member.name || '회원'}님의 무상 PRO를 해제할까요?`);
  } else {
    addOpBtn('무상 PRO 부여', 'is-pro', { op: 'grant_comp_pro' });
  }
  addOpBtn('체험 +14일 연장', 'is-trial', { op: 'extend_trial', days: 14 });
  addOpBtn('무료로 전환', 'is-danger', { op: 'cancel_plan' }, `${member.name || '회원'}님의 이용권을 해지하고 무료 등급으로 전환할까요?`);
  addOpBtn('강제 로그아웃', '', { op: 'force_logout' }, `${member.name || '회원'}님을 모든 기기에서 로그아웃시킬까요?`);

  ops.append(opsTitle, opsGrid);

  // 3) 회원 정보 · 메모 수정 폼
  const editForm = document.createElement('form');
  editForm.className = 'member-edit-form member-block';
  const editGrid = document.createElement('div');
  editGrid.className = 'member-edit-grid';

  // extra: 'is-wide'(휴대폰에서 한 줄 전체) 또는 'is-full'(메모 칸)
  const makeInput = (idSuffix, label, value, attrs = {}, extra = '') => {
    const wrap = document.createElement('div');
    wrap.className = 'member-edit-field' + (extra ? ' ' + extra : '');
    const lbl = document.createElement('label');
    const fid = `m_${member.id}_${idSuffix}`;
    lbl.htmlFor = fid;
    lbl.textContent = label;
    const inp = document.createElement('input');
    inp.id = fid;
    inp.value = value || '';
    for (const [k, v] of Object.entries(attrs)) inp.setAttribute(k, v);
    wrap.append(lbl, inp);
    editGrid.append(wrap);
    return inp;
  };

  const inName = makeInput('name', '이름', member.name, { maxlength: '40', placeholder: '회원 이름' });
  const inPhone = makeInput('phone', '핸드폰번호', member.phone, { type: 'tel', maxlength: '20', placeholder: '010-0000-0000' });
  const inEmail = makeInput('email', '영수증 이메일', member.email, { type: 'email', maxlength: '254', placeholder: '영수증 받을 이메일' }, 'is-wide');
  const inBranch = makeInput('branch', '매장·지점명', member.branch, { maxlength: '80', placeholder: '매장 또는 지점명' });
  const inTitle = makeInput('title', '직함', member.title, { maxlength: '40', placeholder: '대표 / 원장 / 실장' });

  const indWrap = document.createElement('div');
  indWrap.className = 'member-edit-field';
  const indLbl = document.createElement('label');
  const indId = `m_${member.id}_ind`;
  indLbl.htmlFor = indId;
  indLbl.textContent = '업종';
  const inIndustry = document.createElement('select');
  inIndustry.id = indId;
  for (const [code, item] of Object.entries(allIndustryOptions)) {
    inIndustry.add(new Option(item.name, code));
  }
  inIndustry.value = allIndustryOptions[member.industry] ? member.industry : 'auto';
  indWrap.append(indLbl, inIndustry);
  editGrid.append(indWrap);

  const inSpec = makeInput('spec', '세부 업종', member.specialty, { maxlength: '36', placeholder: '예: 네일샵, 필라테스, 중고차' });
  const inNote = makeInput('note', '관리자 메모 (운영자만 보임)', member.adminNote, { maxlength: '240', placeholder: '예: 지인 추천, 전화 상담 완료, 무상 지원 사유 등' }, 'is-full');

  const editFooter = document.createElement('div');
  editFooter.className = 'member-edit-footer';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'primary';
  saveBtn.textContent = '회원 정보 · 메모 저장';
  editFooter.append(cardMsg, saveBtn);

  editForm.append(blockTitle('회원 정보 · 메모 수정'), editGrid, editFooter);
  editForm.addEventListener('submit', event => {
    event.preventDefault();
    void runMemberOp({
      op: 'update_profile',
      name: inName.value,
      phone: inPhone.value,
      email: inEmail.value,
      branch: inBranch.value,
      title: inTitle.value,
      industry: inIndustry.value,
      specialty: inSpec.value,
      adminNote: inNote.value
    });
  });

  const info = document.createElement('div');
  info.className = 'member-block';
  info.append(blockTitle('이용 정보'), fields);
  body.append(info, ops, editForm);
  row.append(head, body);
  return row;
}

async function loadMembers(targetPage = membersPage, search = membersQuery, tierFilter = membersFilter, keepOpenId = null) {
  const status = byId('memberStatus');
  try {
    const response = await request('admin-members', undefined, { page: targetPage, search, filter: tierFilter });
    if (response.status === 401 || response.status === 403) {
      showLogin();
      message('관리자 계정으로 다시 로그인해 주세요.', true);
      return;
    }
    if (!response.body.ok || !Array.isArray(response.body.members)) throw new Error();
    membersPage = targetPage;
    membersQuery = search;
    membersFilter = tierFilter;
    membersNext = response.body.hasNext;
    byId('memberSearchReset').hidden = !search && tierFilter === 'all';
    updateMemberStats(response.body.stats);
    renderInsights(response.body.insights, response.body.stats);
    byId('memberRows').replaceChildren(...response.body.members.map(m => memberRow(m, keepOpenId && m.id === String(keepOpenId))));
    byId('memberPage').textContent = `${membersPage}페이지 · ${response.body.totalFiltered ?? response.body.members.length}명`;
    status.textContent = response.body.members.length ? '' : search ? '검색 결과가 없습니다.' : '해당 조건의 회원이 없습니다.';
    membersLoaded = true;
  } catch {
    status.textContent = '회원 목록을 불러오지 못했습니다. 새로고침을 눌러 주세요.';
    membersLoaded = false;
  }
}

async function loadDashboard(reloadCollections = false) {
  const result = await request('admin-specialties', undefined, { industry: filter.value, page });
  if (result.status === 401) {
    showLogin();
    const reason = params.get('kakao');
    const notices = new Map([
      ['denied', '운영 권한이 등록된 카카오 계정으로 로그인해 주세요.'],
      ['cancel', '카카오 로그인을 취소했습니다.'],
      ['failed', '카카오 인증에 실패했습니다. 다시 시도해 주세요.'],
      ['unavailable', '카카오 로그인을 사용할 수 없습니다.']
    ]);
    message(notices.get(reason) || '', notices.has(reason) && reason !== 'cancel');
    return;
  }
  if (!result.body.ok) throw new Error(result.body.message || '운영 현황을 불러오지 못했습니다.');
  renderRows(result.body);
  updateUrl();
  message('');
  const now = new Date();
  byId('dashUpdated').textContent = kstLong.format(now) + ' · ' + kstTime.format(now) + ' 기준';
  if (!membersLoaded || reloadCollections) await loadMembers();
  if (!apiCostsLoaded || reloadCollections) void loadApiCosts();
  if (!dashboard.hidden && (!loadedCollections || reloadCollections)) await loadCollections();
}

function renderApiCosts(data) {
  const u = data?.usage || {};
  const setTxt = (id, v) => { const n = byId(id); if (n) n.textContent = v; };
  setTxt('apiMonthAi', `${fmt(u.monthAiCalls)}회`);
  setTxt('apiMonthTts', `${fmt(u.monthTtsChars)}자`);
  setTxt('apiMonthExports', `${fmt(u.monthExports)}편`);
  setTxt('apiDayCalls', `AI ${fmt(u.dayAiCalls)} · TTS ${fmt(u.dayTtsCalls)}`);
  const sub = byId('apiCostsSub');
  if (sub) {
    sub.textContent = `${u.month || '이번 달'} 사용량 · 실시간 잔액 (${data?.checkedAt ? dateTime(data.checkedAt) : '방금'} · 환율 1$=${fmt(data?.usdToKrw || 1400)}원)`;
  }
  const grid = byId('apiCostsGrid');
  if (!grid) return;
  const list = Array.isArray(data?.providers) ? data.providers : [];
  grid.replaceChildren();
  if (!list.length) {
    grid.append(el('p', 'muted', '표시할 API 항목이 없습니다.'));
    return;
  }
  for (const p of list) {
    const card = el('article', 'api-cost-card');
    card.dataset.status = p.status || 'unconfigured';
    const head = el('div', 'api-cost-head');
    const title = el('div', 'api-cost-title');
    title.append(el('span', 'api-dot'), el('span', '', p.name || p.id));
    head.append(title);
    if (p.consoleUrl) {
      const a = el('a', 'api-cost-link', '콘솔 ↗');
      a.href = p.consoleUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      head.append(a);
    }
    card.append(
      head,
      el('div', 'api-cost-role', p.role || ''),
      el('div', 'api-cost-balance', p.balanceText || '–'),
      el('div', 'api-cost-meta', p.detail || ''),
      el('div', 'api-cost-unit', `${p.billingType || ''} · ${p.unitGuide || ''}`)
    );
    grid.append(card);
  }
}

async function loadApiCosts(showNotice = false) {
  const btn = byId('refreshApiCosts');
  if (btn) { btn.disabled = true; btn.textContent = '조회 중…'; }
  try {
    const response = await fetch('/api/account?action=admin-api-costs', {
      cache: 'no-store',
      credentials: 'same-origin'
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.ok) {
      apiCostsLoaded = true;
      renderApiCosts(body);
      if (showNotice) showToast('API 잔액과 사용량을 새로고침했습니다.');
    } else if (showNotice) {
      showToast(body.message || 'API 잔액을 불러오지 못했습니다.', true);
    }
  } catch {
    if (showNotice) showToast('API 잔액 조회 중 오류가 발생했습니다.', true);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '↻ 잔액 새로고침'; }
  }
}

async function run(task) {
  if (pending) return;
  setPending(true);
  try {
    await task();
  } catch (error) {
    if (login.hidden && dashboard.hidden) showLogin();
    message(error instanceof TypeError || error instanceof SyntaxError ? '서버에 연결하지 못했습니다. 다시 시도해 주세요.' : error.message, true);
  } finally {
    setPending(false);
  }
}

logout.addEventListener('click', () => void run(async () => {
  const result = await request('admin-console-logout', {});
  if (!result.body.ok) throw new Error('로그아웃하지 못했습니다. 다시 시도해 주세요.');
  showLogin();
  message('로그아웃했습니다.');
}));

filter.addEventListener('change', () => void run(async () => {
  page = 1;
  await loadDashboard();
}));
refresh.addEventListener('click', () => void run(() => loadDashboard(true)));
previous.addEventListener('click', () => void run(async () => {
  page--;
  await loadDashboard();
}));
next.addEventListener('click', () => void run(async () => {
  page++;
  await loadDashboard();
}));
byId('memberSearchForm').addEventListener('submit', event => {
  event.preventDefault();
  void run(() => loadMembers(1, byId('memberSearch').value.trim(), membersFilter));
});
byId('memberSearchReset').addEventListener('click', () => {
  byId('memberSearch').value = '';
  void run(() => loadMembers(1, '', 'all'));
});
document.querySelectorAll('#memberFilterTabs .filter-chip').forEach(btn => {
  btn.addEventListener('click', () => {
    const nextFilter = btn.dataset.filter || 'all';
    void run(() => loadMembers(1, byId('memberSearch').value.trim(), nextFilter));
  });
});
// '챙겨야 할 회원'을 누르면 회원 관리 화면으로 전환해 그 회원만 찾아 펼침
dashboard.addEventListener('click', event => {
  const target = event.target.closest('.action-item[data-member-id]');
  if (!target) return;
  const id = target.dataset.memberId;
  byId('memberSearch').value = '#' + id;
  switchAdminView('members');
  void run(async () => {
    await loadMembers(1, '#' + id, 'all', id);
  });
});

// 대기열은 관리자 인증 후에만 가져오며 종료된 항목은 서버와 화면에서 제거합니다.
let supportLoading = false;
async function refreshSupport() {
  if (supportLoading || dashboard.hidden || activeAdminView !== 'support') return;
  supportLoading = true;
  const list = byId('supportTickets'), status = byId('supportQueueStatus');
  try {
    const response = await request('admin-support');
    if (dashboard.hidden || activeAdminView !== 'support') return;
    if (response.status === 401) {showLogin(); return;}
    if (response.status !== 200) throw Error('대기 목록을 불러오지 못했습니다.');
    list.replaceChildren();
    const issued=byId('supportIssued');
    if(issued.dataset.ticket && !response.body.tickets.some(t=>t.id===issued.dataset.ticket && !t.redeemed_at)) {
      issued.textContent='';delete issued.dataset.ticket;
    }
    status.textContent = response.body.tickets.length ? '진행 중인 원격지원입니다.' : '진행 중인 원격지원이 없습니다.';
    for (const t of response.body.tickets) {
      const row = el('li',''), details = el('div',''), who = [t.branch,t.customer].filter(Boolean).join(' · ');
      details.append(el('strong','',who || '전화 상담'),el('p','muted',[t.stage,t.project,dateTime(t.created_at)].filter(Boolean).join(' · ')));
      details.append(el('small','',t.phone_call && !t.redeemed_at ? '고객이 번호 입력 전' : t.state === 'waiting' ? '배정 대기' : t.operator_name+' · '+(t.state === 'approved' ? '고객 승인 완료' : '고객 승인 대기')));
      if (t.mine && t.peer_id && response.body.server) {
        const server=response.body.server;
        const connect=el('a','mini-btn','고객에게 연결 요청');
        connect.href='rustdesk://connection/new/'+t.peer_id+'@'+server.host+'?'+new URLSearchParams({key:server.key,'request-approval':'true'});
        details.append(connect);
      } else if (t.mine && t.peer_id) {
        details.append(el('p','','RustDesk 기기 ID · '+t.peer_id));
      }
      row.append(details);
      if (t.state === 'waiting' || t.mine) {
        const op = t.state === 'waiting' ? 'claim' : 'end';
        const btn = el('button','mini-btn',op === 'claim' ? '요청 맡기' : '접수 종료'); btn.type='button';
        btn.onclick = async () => {
          btn.disabled=true;
          try {
            const result=await request('admin-support',{op,id:t.id});
            if (result.status !== 200) throw Error(result.body.message || '다시 로그인해 주세요.');
            if (op === 'end') row.remove();
          } catch(e) { showToast(e.message,true); }
          finally {btn.disabled=false; void refreshSupport();}
        };
        row.append(btn);
      }
      list.append(row);
    }
  } catch(e) {status.textContent=e.message;}
  finally {supportLoading=false;}
}
byId('supportIssue').addEventListener('click',async e=>{
  const btn=e.currentTarget, out=byId('supportIssued'); btn.disabled=true;
  try {
    const r=await request('admin-support',{op:'issue-code'});
    if(r.status!==200) throw Error(r.body.message || '발급하지 못했습니다.');
    out.dataset.ticket=r.body.id;
    out.textContent='접속번호 '+r.body.code.slice(0,4)+' '+r.body.code.slice(4)+' · '+new Date(r.body.code_until).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})+'까지';
    await refreshSupport();
  } catch(e){out.textContent=e.message;} finally {btn.disabled=false;}
});
async function loadSupportAgents() {
  const list=byId('supportAgents'), status=byId('supportAccessStatus');
  try {
    const r=await request('admin-support-access',{op:'search',query:byId('supportAgentQuery').value});
    if(r.status!==200) throw Error(r.body.message || '회원을 확인하지 못했습니다.');
    list.replaceChildren(); status.textContent=r.body.members.length ? '' : '조회된 회원이 없습니다.';
    for(const m of r.body.members) {
      const row=el('li',''), label=el('span','',[m.name || '회원',m.branch,'#'+m.id].filter(Boolean).join(' · '));
      const btn=el('button','mini-btn',m.enabled?'상담 권한 해제':'상담 권한 부여');
      btn.type='button';btn.addEventListener('click',async()=>{
        btn.disabled=true;
        try {const res=await request('admin-support-access',{op:m.enabled?'revoke':'grant',userId:m.id});if(res.status!==200)throw Error(res.body.message || '권한을 변경하지 못했습니다.');await loadSupportAgents();}
        catch(e){status.textContent=e.message;btn.disabled=false;}
      });
      row.append(label,btn);list.append(row);
    }
  } catch(e){status.textContent=e.message;}
}
byId('supportAccess').addEventListener('toggle',e=>{if(e.target.open)void loadSupportAgents();});
byId('supportAgentSearch').addEventListener('submit',e=>{e.preventDefault();void loadSupportAgents();});
byId('supportRefresh').addEventListener('click',refreshSupport);
setInterval(()=>{if (!document.hidden) void refreshSupport();},5000);

// 왼쪽(모바일 상단) 메뉴: 원페이지 스크롤 대신 메뉴별 화면 전환
const ADMIN_VIEWS = {
  support: '전화 원격지원',
  overview: '대시보드',
  apiCosts: 'API 요금',
  members: '회원 관리',
  nightlyKeywords: '새벽 키워드',
  styleCollection: '스타일 수집',
  specialtyMembers: '세부 업종'
};
let activeAdminView = 'overview';

function switchAdminView(viewId, updateHash = true) {
  const nextView = Object.hasOwn(ADMIN_VIEWS, viewId) ? viewId : 'overview';
  activeAdminView = nextView;
  const signIn = login.querySelector('.admin-kakao');
  if (signIn) signIn.href = '/api/account?action=kakao-start&from=admin' + (nextView === 'support' ? '&entry=support' : '');
  const titleEl = byId('dashTitle');
  if (titleEl) titleEl.textContent = ADMIN_VIEWS[nextView];
  dashboard.querySelectorAll('[data-view]').forEach(node => {
    node.hidden = node.dataset.view !== nextView;
  });
  document.querySelectorAll('.side-nav a[data-nav]').forEach(link => {
    const on = link.dataset.nav === nextView;
    link.classList.toggle('is-current', on);
    if (on) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (updateHash && location.hash !== '#' + nextView) {
    history.replaceState(null, '', '#' + nextView);
  }
  if (nextView === 'support') void refreshSupport();
  if (nextView === 'apiCosts' && !apiCostsLoaded && !dashboard.hidden) {
    void loadApiCosts();
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

document.querySelectorAll('.side-nav a[data-nav]').forEach(link => {
  link.addEventListener('click', event => {
    event.preventDefault();
    switchAdminView(link.dataset.nav);
  });
});
window.addEventListener('hashchange', () => {
  const h = location.hash.replace(/^#/, '');
  if (Object.hasOwn(ADMIN_VIEWS, h) && h !== activeAdminView) {
    switchAdminView(h, false);
  }
});
switchAdminView(location.hash.replace(/^#/, '') || 'overview', false);

byId('prevMembers').addEventListener('click', () => void run(() => loadMembers(membersPage - 1, membersQuery, membersFilter)));
byId('nextMembers').addEventListener('click', () => void run(() => loadMembers(membersPage + 1, membersQuery, membersFilter)));
byId('refreshApiCosts')?.addEventListener('click', () => void loadApiCosts(true));

let lastPgTestAccount = null;
byId('pgTestAccountCreateBtn')?.addEventListener('click', async () => {
  const res = await request('admin-pg-test-account', { op: 'create' });
  if (res.status === 401 || res.status === 403) {
    showLogin();
    message('관리자 계정으로 다시 로그인해 주세요.', true);
    return;
  }
  if (!res.body?.ok) {
    showToast(res.body?.message || '심사용 계정을 발급하지 못했습니다.', true);
    return;
  }
  lastPgTestAccount = { phone: res.body.phone, password: res.body.password };
  const out = byId('pgTestAccountResult');
  if (out) out.textContent = `아이디(휴대폰번호): ${res.body.phone}  |  비밀번호: ${res.body.password}`;
  const copyBtn = byId('pgTestAccountCopyBtn');
  if (copyBtn) copyBtn.hidden = false;
  showToast('PG 심사용 계정이 발급되었습니다.');
  void loadMembers(1, membersQuery, membersFilter);
});
byId('pgTestAccountCopyBtn')?.addEventListener('click', async () => {
  if (!lastPgTestAccount) return;
  try {
    await navigator.clipboard.writeText(`아이디: ${lastPgTestAccount.phone} / 비밀번호: ${lastPgTestAccount.password}`);
    showToast('아이디와 비밀번호를 복사했습니다.');
  } catch {}
});
byId('pgTestAccountDeleteBtn')?.addEventListener('click', async () => {
  if (!confirm('PG 심사용 테스트 계정(010-0000-7179)을 삭제할까요?')) return;
  const res = await request('admin-pg-test-account', { op: 'delete' });
  if (!res.body?.ok) {
    showToast(res.body?.message || '삭제하지 못했습니다.', true);
    return;
  }
  lastPgTestAccount = null;
  const out = byId('pgTestAccountResult');
  if (out) out.textContent = res.body.message || '삭제되었습니다.';
  const copyBtn = byId('pgTestAccountCopyBtn');
  if (copyBtn) copyBtn.hidden = true;
  showToast(res.body.message || '삭제했습니다.');
  void loadMembers(1, membersQuery, membersFilter);
});

void run(loadDashboard);
