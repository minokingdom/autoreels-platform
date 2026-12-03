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

function renderSpecialtyRun(run) {
  const status = byId('specialtyRunStatus');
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

function renderCollectedStyles(styles) {
  const dateRank = style => Date.parse(style.addedAt || '') || 0;
  const sorted = styles.slice().sort((a, b) => dateRank(b) - dateRank(a));
  const now = Date.now();
  const newCount = sorted.filter(style => dateRank(style) <= now && now - dateRank(style) < 7 * 86400000).length;
  byId('styleCollectionStatus').textContent = '참조 스타일 ' + sorted.length + '개 등록 · 신규 ' + newCount + '개'
    + (sorted.length && dateRank(sorted[0]) ? ' · 최근 등록 ' + dateTime(sorted[0].addedAt) : '');
  const list = byId('collectedStyleRows');
  list.replaceChildren();
  for (const style of sorted) {
    const row = document.createElement('li');
    row.textContent = style.name + ' · ' + style.category + ' · ' + dateTime(style.addedAt);
    list.append(row);
  }
}

async function readPublishedFile(path) {
  const response = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error('파일을 읽지 못했습니다.');
  return response.json();
}

async function loadCollections() {
  const [trends, styles] = await Promise.allSettled([
    readPublishedFile('/trends-today.json').then(renderSharedTrends),
    readPublishedFile('/assets/reference-styles.json').then(renderCollectedStyles)
  ]);
  if (trends.status === 'rejected') {
    byId('sharedTrendStatus').textContent = '공통 키워드 파일을 불러오지 못했습니다.';
    byId('sharedTrendRows').replaceChildren();
  }
  if (styles.status === 'rejected') {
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
  for (const id of ['accountsCount', 'proCount', 'standardCount', 'trialCount', 'configuredCount']) {
    const el = byId(id);
    if (el) el.textContent = '–';
  }
  const spCnt = byId('specialtiesCount');
  if (spCnt) spCnt.textContent = '';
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
  if (spCnt) spCnt.textContent = `(${data.summary.specialties.toLocaleString('ko-KR')})`;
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
  byId('proCount').textContent = stats.pro.toLocaleString('ko-KR');
  byId('standardCount').textContent = stats.standard.toLocaleString('ko-KR');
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

  const mainInfo = document.createElement('div');
  mainInfo.className = 'member-main-info';

  const lineTop = document.createElement('div');
  lineTop.className = 'member-line-top';
  const nameEl = document.createElement('strong');
  nameEl.textContent = member.name || '이름 미입력';
  if (!member.name) nameEl.className = 'is-empty';
  const idTag = document.createElement('span');
  idTag.className = 'member-id-tag';
  // 휴대폰 로그인 회원은 아이디가 핸드폰번호와 같아 아래 줄과 겹치므로 번호만 표시
  idTag.textContent = member.loginId && member.loginId !== member.phone ? `#${member.id} · ${member.loginId}` : `#${member.id}`;
  lineTop.append(nameEl, idTag);

  const lineSub = document.createElement('div');
  lineSub.className = 'member-line-sub';
  const phoneSpan = document.createElement('span');
  phoneSpan.className = 'member-phone-inline';
  phoneSpan.textContent = member.phone || '번호 미등록';
  lineSub.append(phoneSpan);
  const indLabel = allIndustryOptions[member.industry]?.name || member.industry;
  const metaTail = [member.branch, indLabel, member.specialty].filter(Boolean).join(' · ');
  if (metaTail) lineSub.append(document.createTextNode(' · ' + metaTail));
  if (member.adminNote) {
    const notePill = document.createElement('span');
    notePill.className = 'member-note-pill';
    notePill.textContent = member.adminNote.slice(0, 18);
    lineSub.append(notePill);
  }

  mainInfo.append(lineTop, lineSub);

  const grade = document.createElement('span');
  grade.className = 'member-grade';
  grade.dataset.tier = tierBadgeKey(member);
  grade.textContent = member.grade;

  head.append(mainInfo, grade);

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
  memberField(fields, '아이디 (로그인)', `#${member.id} · ${member.email || (member.hasKakao ? '카카오 로그인' : '휴대폰 로그인')}`);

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

  const sub = member.subscription;
  const states = { active: '이용 중', past_due: '결제 연체', canceling: '해지 예정', canceled: '해지됨', expired: '만료', incomplete: '등록 미완료' };
  if (sub) {
    const state = sub.status === 'active' && !sub.active ? '기간 만료' : states[sub.status] || sub.status;
    const statusLabel = sub.complimentary
      ? (member.compProByEnv ? '무상 PRO (서버 고정)' : '무상 PRO')
      : (sub.cancelAtEnd && sub.active && state !== '해지 예정' ? `${sub.plan} · ${state}(해지 예정)` : `${sub.plan} · ${state}`);
    memberField(fields, '현재 등급 · 상태', statusLabel);
    memberField(fields, '이용 만료일', sub.endsAt ? dateTime(sub.endsAt) : sub.complimentary ? '기한 없음' : '미정');
  } else {
    memberField(fields, '현재 등급 · 상태', member.trial?.active ? '무료 체험 중' : '무료');
  }
  if (member.trial?.endsAt) {
    memberField(fields, '무료 AI 체험', (member.trial.active ? '이용 중 · ~ ' : '종료 · ') + dateTime(member.trial.endsAt));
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
  const inEmail = makeInput('email', '아이디 / 이메일', member.email, { type: 'text', maxlength: '120', placeholder: '이메일 또는 아이디' }, 'is-wide');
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
  if (!membersLoaded || reloadCollections) await loadMembers();
  if (!dashboard.hidden && (!loadedCollections || reloadCollections)) await loadCollections();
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
byId('prevMembers').addEventListener('click', () => void run(() => loadMembers(membersPage - 1, membersQuery, membersFilter)));
byId('nextMembers').addEventListener('click', () => void run(() => loadMembers(membersPage + 1, membersQuery, membersFilter)));
void run(loadDashboard);
