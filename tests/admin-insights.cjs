// 관리자 대시보드 집계: Rust(WebAssembly) 결과가 비상용 JS 집계와 같은지 무작위·경계 데이터로 대조합니다.
// 실행: node tests/admin-insights.cjs  (DB·외부 패키지 불필요)
'use strict';
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

const file = path.join(__dirname, '..', 'lib', 'server', 'admin-members.js');
const stubs = {
  './db': {},
  './comp-pro': { effectiveSubscription() {}, isEnvCompPro() {}, normalizePhone: v => String(v || '').replace(/\D/g, '') },
  './usage': { isActive() {}, trialFor() {} },
  './plans': { PLANS: {} }
};
const originalLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (parent && parent.filename === file && Object.hasOwn(stubs, request)) return stubs[request];
  return originalLoad.call(this, request, parent, ...rest);
};
const { buildInsights, buildInsightsJs } = require(file);
Module._load = originalLoad;

const DAY = 86400000;
const KST = 9 * 3600000;
let seed = 20261203;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = list => list[Math.floor(rand() * list.length)];
const kstMidnight = ms => Math.floor((ms + KST) / DAY) * DAY - KST;

function randomTime(now) {
  const mode = rand();
  if (mode < 0.06) return null;
  if (mode < 0.12) return kstMidnight(now) - Math.floor(rand() * 40) * DAY + pick([-1, 0, 1]);
  const ms = now - rand() * 45 * DAY + (rand() < 0.05 ? DAY : 0);
  return rand() < 0.5 ? new Date(ms).toISOString() : new Date(ms);
}

function randomEnd(now, horizon) {
  const mode = rand();
  if (mode < 0.08) return null;
  if (mode < 0.16) return new Date(now + horizon * DAY).toISOString();
  if (mode < 0.2) return new Date(now + horizon * DAY + 1).toISOString();
  if (mode < 0.24) return new Date(now).toISOString();
  if (mode < 0.3) return new Date(now + Math.floor(rand() * 3) * DAY).toISOString();
  return new Date(now + (rand() * 14 - 3) * DAY).toISOString();
}

function randomMember(i, now) {
  const paid = rand() < 0.35;
  const trial = rand() < 0.5;
  return {
    id: String(i + 1),
    name: rand() < 0.1 ? '' : 'member' + i,
    branch: rand() < 0.3 ? '' : 'branch' + (i % 5),
    industry: pick(['auto', 'cafe', 'cafe', 'beauty', 'restaurant', 'academy', '', 'personal', 'unknown-kind']),
    grade: paid ? '프로' : '무료',
    joinedAt: randomTime(now),
    subscription: rand() < 0.15 ? null : { active: paid, complimentary: paid && rand() < 0.15, endsAt: randomEnd(now, 7) },
    trial: rand() < 0.2 ? null : { active: trial, endsAt: randomEnd(now, 3) }
  };
}

const strip = result => {
  const { engine, ...rest } = result;
  return rest;
};

const base = Date.UTC(2026, 11, 3, 3, 0, 0);
const nows = [base, kstMidnight(base), kstMidnight(base) - 1, kstMidnight(base) + 1, base + 12345678];
let checks = 0;
for (const nowMs of nows) {
  for (let round = 0; round < 60; round++) {
    const size = round === 0 ? 0 : Math.floor(rand() * 220);
    const members = Array.from({ length: size }, (_, i) => randomMember(i, nowMs));
    // 같은 시각에 끝나는 회원을 일부 섞어 정렬 안정성 확인
    if (size > 4) members[1].subscription = members[3].subscription = { active: true, complimentary: false, endsAt: new Date(nowMs + 2 * DAY).toISOString() };
    const now = new Date(nowMs);
    const rust = buildInsights(members, now);
    assert.equal(rust.engine, 'rust', 'Rust WebAssembly 집계가 쓰이지 않았습니다');
    assert.deepEqual(strip(rust), strip(buildInsightsJs(members, now)));
    checks++;
  }
}

// 업종 종류가 너무 많으면(33개 이상) JS로 넘어가도 결과는 같아야 함
const many = Array.from({ length: 40 }, (_, i) => ({ ...randomMember(i, base), industry: 'kind-' + i }));
assert.equal(buildInsights(many, new Date(base)).engine, 'js');

// 참고용 속도 (회원 5만 명)
const big = Array.from({ length: 50000 }, (_, i) => randomMember(i, base));
const time = fn => { const start = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - start) / 1e6; };
time(() => buildInsights(big, new Date(base)));
const rustMs = time(() => buildInsights(big, new Date(base)));
const jsMs = time(() => buildInsightsJs(big, new Date(base)));
console.log(`admin insights ok: ${checks} datasets match (Rust == JS) · 50,000 members Rust ${rustMs.toFixed(1)}ms / JS ${jsMs.toFixed(1)}ms`);
