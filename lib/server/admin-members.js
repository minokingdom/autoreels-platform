'use strict';

const db = require('./db');
const { effectiveSubscription, isEnvCompPro, normalizePhone } = require('./comp-pro');
const { isActive, trialFor } = require('./usage');
const { PLANS } = require('./plans');

const VALID_INDUSTRIES = new Set([
  'auto', 'restaurant', 'cafe', 'beauty', 'realestate',
  'academy', 'clinic', 'fitness', 'shop', 'interior', 'personal'
]);

function cut(v, max) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
}

function formatPhone(raw) {
  const d = normalizePhone(raw);
  if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return String(raw || '').trim();
}

function mapMember(user) {
  const sub = effectiveSubscription(user, user.plan ? user : null);
  const active = Boolean(isActive(sub));
  const tier = active ? sub.plan : 'free';
  const trial = active ? null : trialFor(user.created_at, new Date(), user.trial_until);
  const envComp = isEnvCompPro(user);
  const phoneFormatted = formatPhone(user.contact_phone || user.phone);
  const email = String(user.email || '').trim();
  const hasKakao = Boolean(user.has_kakao);
  const verifiedEmail = user.login_email || user.verified_contact_email || '';
  const loginId = user.login_email || (hasKakao ? `카카오 #${user.id}` : formatPhone(user.phone)) || `#${user.id}`;

  let grade = '무료';
  if (sub?.comp) grade = '무상 PRO';
  else if (active && tier === 'pro') grade = '프로';
  else if (active && tier === 'standard') grade = '베이직';
  else if (active) grade = PLANS[tier]?.name || tier;
  else if (trial?.active) grade = '프로 체험';

  return {
    id: String(user.id),
    loginId,
    verifiedEmail,
    name: user.name || '',
    email,
    phone: phoneFormatted,
    phoneDigits: normalizePhone(phoneFormatted),
    hasKakao,
    title: user.title || '',
    branch: user.branch || '',
    industry: user.industry || 'auto',
    specialty: user.specialty || '',
    adminNote: user.admin_note || '',
    joinedAt: user.created_at,
    trialUsage: {
      ai: Number(user.trial_ai ?? (trial?.active ? user.legacy_ai : 0)) || 0,
      tts: Number(user.trial_tts ?? (trial?.active ? user.legacy_tts : 0)) || 0,
      videos: Math.max(0, Number(user.trial_exports || 0) - Number(user.trial_posts || 0)),
      posts: Number(user.trial_posts || 0)
    },
    tier,
    grade,
    compPro: Boolean(user.comp_pro),
    compProByEnv: envComp,
    trialUntil: user.trial_until || null,
    trial,
    subscription: sub && {
      plan: sub.comp ? '무상 PRO' : (sub.plan === 'standard' ? '베이직 (스탠다드)' : sub.plan === 'pro' ? '프로' : (PLANS[sub.plan]?.name || sub.plan)),
      planKey: sub.plan,
      status: sub.status,
      active,
      complimentary: Boolean(sub.comp),
      endsAt: sub.current_period_end,
      cancelAtEnd: Boolean(sub.cancel_at_period_end)
    }
  };
}

const MEMBER_SELECT = `
  SELECT u.id, u.name, u.phone, u.contact_phone, u.email, u.title, u.branch, u.industry, u.specialty,
         u.login_email, u.verified_contact_email,
         t.ai_scripts AS trial_ai, t.tts_chars AS trial_tts, t.exports AS trial_exports,
         legacy.ai AS legacy_ai, legacy.tts AS legacy_tts, posts.n AS trial_posts,
         u.comp_pro, u.trial_until, u.admin_note, u.created_at,
         s.plan, s.status, s.current_period_end, s.cancel_at_period_end,
         EXISTS(
           SELECT 1 FROM ar_login_identities i
            WHERE i.user_id = u.id AND i.provider = 'kakao' AND i.connected
         ) AS has_kakao
    FROM ar_users u LEFT JOIN ar_subscriptions s ON s.user_id = u.id
    LEFT JOIN ar_usage t ON t.subject = 'u:' || u.id AND t.period = 'trial'
    LEFT JOIN LATERAL (
      SELECT SUM(ai_scripts) AS ai, SUM(tts_chars) AS tts FROM ar_usage
       WHERE t.subject IS NULL AND subject = 'u:' || u.id
         AND period IN (to_char(u.created_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM'),
                        to_char(now() AT TIME ZONE 'Asia/Seoul', 'YYYY-MM'))
    ) legacy ON true
    LEFT JOIN LATERAL (
      SELECT COUNT(*) AS n FROM ar_usage_requests
       WHERE t.exports > 0 AND subject = 'u:' || u.id AND kind = 'export'
         AND result #>> '{accounting,period}' = 'trial' AND result->>'signature' LIKE 'sns:%'
         AND result->>'refunded' IS DISTINCT FROM 'true'
    ) posts ON true`;

async function readMemberById(userId) {
  const { rows } = await db.query(`${MEMBER_SELECT} WHERE u.id = $1`, [userId]);
  return rows[0] ? mapMember(rows[0]) : null;
}

// 관리자 대시보드용 집계 (이미 읽은 전체 회원 목록에서 계산, 추가 DB 조회 없음)
const DAY_MS = 86400000;
const KST_MS = 9 * 3600000;
const kstDay = ms => new Date(ms + KST_MS).toISOString().slice(0, 10);
const timeOf = value => (value ? new Date(value).getTime() : NaN);

// 비상용 JS 집계: Rust WebAssembly(admin-insights.wasm)를 불러오지 못할 때만 씀. 결과는 Rust와 같아야 함 (tests/admin-insights.cjs)
function buildInsightsJs(all, now = new Date()) {
  const nowMs = now.getTime();
  const days = [];
  for (let i = 29; i >= 0; i--) days.push(kstDay(nowMs - i * DAY_MS));
  const counts = Object.fromEntries(days.map(day => [day, 0]));
  for (const m of all) {
    const joined = timeOf(m.joinedAt);
    if (!Number.isFinite(joined)) continue;
    const key = kstDay(joined);
    if (key in counts) counts[key]++;
  }
  const signups = days.map(date => ({ date, count: counts[date] }));
  const sum = list => list.reduce((total, row) => total + row.count, 0);

  const industries = {};
  for (const m of all) industries[m.industry || 'auto'] = (industries[m.industry || 'auto'] || 0) + 1;

  const brief = (m, endsAt) => ({ id: m.id, name: m.name, branch: m.branch, industry: m.industry, grade: m.grade, endsAt });
  const within = (value, days) => {
    const end = timeOf(value);
    return Number.isFinite(end) && end > nowMs && end - nowMs <= days * DAY_MS;
  };
  const byEnd = (a, b) => timeOf(a.endsAt) - timeOf(b.endsAt);
  const expiring = all
    .filter(m => m.subscription?.active && !m.subscription.complimentary && within(m.subscription.endsAt, 7))
    .map(m => brief(m, m.subscription.endsAt)).sort(byEnd);
  const trialsEnding = all
    .filter(m => !m.subscription?.active && m.trial?.active && within(m.trial.endsAt, 3))
    .map(m => brief(m, m.trial.endsAt)).sort(byEnd);

  return {
    signups,
    newToday: signups[29].count,
    newYesterday: signups[28].count,
    newWeek: sum(signups.slice(23)),
    newPrevWeek: sum(signups.slice(16, 23)),
    industries: Object.entries(industries).map(([industry, count]) => ({ industry, count })).sort((a, b) => b.count - a.count),
    expiringCount: expiring.length,
    expiring: expiring.slice(0, 6),
    trialsEndingCount: trialsEnding.length,
    trialsEnding: trialsEnding.slice(0, 6),
    engine: 'js'
  };
}

// Rust 집계 (rust-admin-insights → lib/server/admin-insights.wasm, 빌드: npm run build:admin-wasm)
// 입력: 회원마다 [가입 ms, 상태 비트, 이용권 종료 ms, 체험 종료 ms, 업종 번호, 0]. 출력 배치는 rust-admin-insights/src/lib.rs 참고.
const RUST_FIELDS = 6;
const RUST_OUT = { today: 30, industry: 34, expiring: 66, trials: 73, top: 6 };
let rustCore;

function loadRustCore() {
  if (rustCore !== undefined) return rustCore;
  try {
    const fs = require('node:fs');
    const path = require('node:path');
    const bytes = fs.readFileSync(path.join(__dirname, 'admin-insights.wasm'));
    const core = new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports;
    rustCore = core.out_len() === RUST_OUT.trials + 1 + RUST_OUT.top ? core : null;
  } catch {
    rustCore = null;
  }
  return rustCore;
}

function buildInsights(all, now = new Date()) {
  const core = loadRustCore();
  if (!core) return buildInsightsJs(all, now);
  // 업종은 처음 나온 순서대로 번호를 매김 (JS 집계와 같은 정렬 결과를 내기 위해)
  const industryOrder = [];
  const industryIndex = new Map();
  for (const m of all) {
    const key = m.industry || 'auto';
    if (!industryIndex.has(key)) {
      industryIndex.set(key, industryOrder.length);
      industryOrder.push(key);
    }
  }
  if (industryOrder.length > core.max_industries()) return buildInsightsJs(all, now);

  const nowMs = now.getTime();
  const ptr = core.input_ptr(all.length);
  const input = new Float64Array(core.memory.buffer, ptr, all.length * RUST_FIELDS);
  all.forEach((m, i) => {
    const at = i * RUST_FIELDS;
    input[at] = timeOf(m.joinedAt);
    input[at + 1] = (m.subscription?.active ? 1 : 0) | (m.subscription?.complimentary ? 2 : 0) | (m.trial?.active ? 4 : 0);
    input[at + 2] = timeOf(m.subscription?.endsAt);
    input[at + 3] = timeOf(m.trial?.endsAt);
    input[at + 4] = industryIndex.get(m.industry || 'auto');
    input[at + 5] = 0;
  });
  const out = new Float64Array(core.memory.buffer, core.compute(all.length, nowMs), core.out_len());

  const signups = [];
  for (let i = 0; i < 30; i++) signups.push({ date: kstDay(nowMs - (29 - i) * DAY_MS), count: out[i] });
  const brief = (m, endsAt) => ({ id: m.id, name: m.name, branch: m.branch, industry: m.industry, grade: m.grade, endsAt });
  const pickMembers = (base, endOf) => {
    const rows = [];
    for (let slot = 0; slot < RUST_OUT.top; slot++) {
      const index = out[base + 1 + slot];
      if (index >= 0) rows.push(brief(all[index], endOf(all[index])));
    }
    return rows;
  };

  return {
    signups,
    newToday: out[RUST_OUT.today],
    newYesterday: out[RUST_OUT.today + 1],
    newWeek: out[RUST_OUT.today + 2],
    newPrevWeek: out[RUST_OUT.today + 3],
    industries: industryOrder.map((industry, i) => ({ industry, count: out[RUST_OUT.industry + i] })).sort((a, b) => b.count - a.count),
    expiringCount: out[RUST_OUT.expiring],
    expiring: pickMembers(RUST_OUT.expiring, m => m.subscription.endsAt),
    trialsEndingCount: out[RUST_OUT.trials],
    trialsEnding: pickMembers(RUST_OUT.trials, m => m.trial.endsAt),
    engine: 'rust'
  };
}

async function readMembers(search, page, filter = 'all') {
  const size = 25;
  const q = String(search || '').trim();
  const qDigits = normalizePhone(q);
  const cleanFilter = ['all', 'pro', 'standard', 'trial', 'free'].includes(filter) ? filter : 'all';

  const { rows } = await db.query(`${MEMBER_SELECT} ORDER BY u.id DESC`);

  const allMapped = rows.map(mapMember);
  const stats = {
    total: allMapped.length,
    trialVideos: allMapped.reduce((sum, m) => sum + m.trialUsage.videos, 0),
    trialPosts: allMapped.reduce((sum, m) => sum + m.trialUsage.posts, 0),
    pro: allMapped.filter(m => m.subscription?.active && m.tier === 'pro').length,
    standard: allMapped.filter(m => m.subscription?.active && m.tier === 'standard').length,
    inTrial: allMapped.filter(m => !m.subscription?.active && m.trial?.active).length,
    free: allMapped.filter(m => !m.subscription?.active && !m.trial?.active).length
  };

  const ql = q.toLowerCase();
  const filtered = allMapped.filter(m => {
    if (cleanFilter === 'pro' && !(m.subscription?.active && m.tier === 'pro')) return false;
    if (cleanFilter === 'standard' && !(m.subscription?.active && m.tier === 'standard')) return false;
    if (cleanFilter === 'trial' && !(!m.subscription?.active && m.trial?.active)) return false;
    if (cleanFilter === 'free' && (m.subscription?.active || m.trial?.active)) return false;
    if (!q) return true;
    return (
      m.id === q ||
      `#${m.id}` === ql ||
      m.name.toLowerCase().includes(ql) ||
      m.email.toLowerCase().includes(ql) ||
      m.verifiedEmail.toLowerCase().includes(ql) ||
      m.loginId.toLowerCase().includes(ql) ||
      m.branch.toLowerCase().includes(ql) ||
      m.specialty.toLowerCase().includes(ql) ||
      m.adminNote.toLowerCase().includes(ql) ||
      (qDigits && m.phoneDigits.includes(qDigits))
    );
  });

  const start = (page - 1) * size;
  return {
    members: filtered.slice(start, start + size),
    totalFiltered: filtered.length,
    hasNext: start + size < filtered.length,
    stats,
    insights: buildInsights(allMapped)
  };
}

async function applyMemberAction(body) {
  const userId = Number.parseInt(body?.userId, 10);
  const op = String(body?.op || '').trim();
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return { status: 400, body: { ok: false, message: '올바른 회원번호가 아닙니다.' } };
  }
  const existing = await readMemberById(userId);
  if (!existing) {
    return { status: 404, body: { ok: false, message: '회원을 찾을 수 없습니다.' } };
  }

  let message = '반영되었습니다.';
  if (op === 'grant_comp_pro') {
    await db.query('UPDATE ar_users SET comp_pro = true, updated_at = now() WHERE id = $1', [userId]);
    message = `${existing.name || '회원'}님께 무상 PRO를 부여했습니다.`;
  } else if (op === 'revoke_comp_pro') {
    await db.query('UPDATE ar_users SET comp_pro = false, updated_at = now() WHERE id = $1', [userId]);
    message = existing.compProByEnv
      ? 'DB 무상 PRO는 해제됐지만 서버 환경변수(COMP_PRO)에 고정된 계정입니다.'
      : `${existing.name || '회원'}님의 무상 PRO를 해제했습니다.`;
  } else if (op === 'extend_trial') {
    const days = Math.min(90, Math.max(1, Number.parseInt(body?.days, 10) || 14));
    await db.query(
      `UPDATE ar_users
          SET trial_until = GREATEST(COALESCE(trial_until, created_at + interval '14 days'), now()) + ($2 || ' days')::interval,
              updated_at = now()
        WHERE id = $1`,
      [userId, String(days)]
    );
    message = `무료 체험 기간을 ${days}일 연장했습니다.`;
  } else if (op === 'grant_plan') {
    if (existing.compProByEnv) {
      return {
        status: 409,
        body: { ok: false, message: '이 계정은 서버 환경변수(COMP_PRO_USER_IDS / COMP_PRO_PHONES)에 영구 무상 PRO로 고정돼 있어 등급이 덮어쓰입니다.' }
      };
    }
    const plan = body?.plan === 'pro' ? 'pro' : 'standard';
    const days = Math.min(365, Math.max(1, Number.parseInt(body?.days, 10) || 30));
    // fresh: 등급 선택으로 바꿀 때는 남은 기간에 더하지 않고 오늘부터 새로 시작 (+30일 버튼은 기존처럼 연장)
    const fresh = body?.fresh === true;
    await db.query('UPDATE ar_users SET comp_pro = false, updated_at = now() WHERE id = $1', [userId]);
    await db.query(
      `INSERT INTO ar_subscriptions (user_id, plan, status, current_period_start, current_period_end, cancel_at_period_end, retry_count, updated_at)
       VALUES ($1, $2, 'active', now(), now() + ($3 || ' days')::interval, true, 0, now())
       ON CONFLICT (user_id) DO UPDATE SET
         plan = EXCLUDED.plan,
         status = 'active',
         current_period_start = CASE WHEN $4 THEN now() ELSE COALESCE(ar_subscriptions.current_period_start, now()) END,
         current_period_end = CASE WHEN $4 THEN now() ELSE GREATEST(COALESCE(ar_subscriptions.current_period_end, now()), now()) END + ($3 || ' days')::interval,
         cancel_at_period_end = CASE WHEN ar_subscriptions.recurring_id IS NULL THEN true ELSE false END,
         retry_count = 0,
         updated_at = now()`,
      [userId, plan, String(days), fresh]
    );
    const planName = plan === 'pro' ? '프로' : '베이직(스탠다드)';
    message = fresh
      ? `${existing.name || '회원'}님을 ${planName}로 변경했습니다. 오늘부터 ${days}일 이용할 수 있습니다.`
      : `${planName} 이용권을 ${days}일 부여했습니다.`;
  } else if (op === 'cancel_plan') {
    if (existing.compProByEnv) {
      return {
        status: 409,
        body: { ok: false, message: '이 계정은 서버 환경변수(COMP_PRO_USER_IDS / COMP_PRO_PHONES)에 영구 무상 PRO로 고정돼 있어 무료로 전환되지 않습니다. 서버 환경변수에서 제거하거나 다른 계정으로 테스트해 주세요.' }
      };
    }
    await db.query("UPDATE ar_users SET comp_pro = false, trial_until = now() - interval '1 second', updated_at = now() WHERE id = $1", [userId]);
    await db.query(
      `UPDATE ar_subscriptions
          SET status = 'canceled', current_period_end = LEAST(COALESCE(current_period_end, now()), now()),
              cancel_at_period_end = true, updated_at = now()
        WHERE user_id = $1`,
      [userId]
    );
    message = `${existing.name || '회원'}님을 무료 등급으로 전환했습니다. (체험·구독 모두 종료)`;
  } else if (op === 'force_logout') {
    await db.query('UPDATE ar_users SET session_version = session_version + 1, updated_at = now() WHERE id = $1', [userId]);
    message = `${existing.name || '회원'}님을 모든 기기에서 강제 로그아웃했습니다.`;
  } else if (op === 'update_profile') {
    const name = cut(body?.name, 40) || existing.name || '대표';
    const email = cut(body?.email, 254);
    const rawPhone = body?.phone !== undefined ? normalizePhone(body.phone) : existing.phoneDigits;
    const phoneVal = rawPhone ? (rawPhone.length >= 9 && rawPhone.length <= 12 ? rawPhone : null) : null;
    if (body?.phone && !phoneVal) {
      return { status: 400, body: { ok: false, message: '휴대폰 번호는 숫자 10~11자리로 입력해 주세요.' } };
    }
    const title = cut(body?.title, 40);
    const branch = cut(body?.branch, 80);
    const industry = VALID_INDUSTRIES.has(body?.industry) ? body.industry : existing.industry;
    const specialty = cut(body?.specialty, 36);
    const adminNote = cut(body?.adminNote, 240);
    try {
      await db.query(
        `UPDATE ar_users
            SET name = $2, contact_phone = $3, email = $4, title = $5, branch = $6,
                industry = $7, specialty = $8, admin_note = $9, updated_at = now()
          WHERE id = $1`,
        [userId, name, phoneVal, email, title, branch, industry, specialty, adminNote]
      );
    } catch (e) {
      if (e && e.code === '23505') {
        return { status: 409, body: { ok: false, message: '이미 다른 회원이 사용 중인 휴대폰 번호입니다.' } };
      }
      throw e;
    }
    message = `${name}님 회원 정보를 저장했습니다.`;
  } else {
    return { status: 400, body: { ok: false, message: '지원하지 않는 관리 작업입니다.' } };
  }

  const updated = await readMemberById(userId);
  return { status: 200, body: { ok: true, message, member: updated } };
}

module.exports = { readMembers, applyMemberAction, buildInsights, buildInsightsJs };
