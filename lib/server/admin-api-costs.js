'use strict';

/**
 * Admin API Balance & Estimated Cost Monitor
 * - Queries live balances from configured external providers (never exposing secret keys)
 * - Aggregates monthly/24h platform AI/TTS/Export usage from PostgreSQL ar_usage / ar_usage_requests
 */

const db = require('./db');
const { readiness, veyonConfig, portoneConfig, bankTransferConfig, siteUrl } = require('./config');

const USD_TO_KRW = 1400;

function krw(usd) {
  return Math.round(Number(usd || 0) * USD_TO_KRW);
}

function kstMonthKey(offsetMonths = 0) {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 3600000);
  const d = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() + offsetMonths, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function fetchJsonSafe(url, opts = {}, timeoutMs = 4500) {
  try {
    const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
    const text = await r.text().catch(() => '');
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { ok: r.ok, status: r.status, json, text };
  } catch (e) {
    return { ok: false, status: 0, json: null, error: e?.name === 'TimeoutError' ? 'timeout' : 'network' };
  }
}

async function checkKie() {
  const key = String(process.env.KIE_API_KEY || '').trim();
  const base = {
    id: 'kie',
    name: 'Kie.ai',
    role: 'AI 이미지 (z-image · Nano Banana Pro) · AI 보조',
    billingType: '선불 크레딧 (잔액 0 시 자동 정지)',
    unitGuide: 'z-image 5원/장 · Nano Banana Pro 126원/장',
    consoleUrl: 'https://kie.ai',
    configured: Boolean(key)
  };
  if (!key) return { ...base, status: 'unconfigured', balanceText: '미설정', detail: 'KIE_API_KEY 환경변수 없음' };
  const r = await fetchJsonSafe('https://api.kie.ai/api/v1/chat/credit', {
    headers: { Authorization: `Bearer ${key}` }
  });
  const credits = Number(r.json?.data);
  if (r.ok && Number.isFinite(credits)) {
    const usd = credits * 0.005;
    const won = krw(usd);
    const status = credits <= 0 ? 'critical' : credits < 200 ? 'warning' : 'good';
    return {
      ...base,
      status,
      credits,
      usd: Number(usd.toFixed(2)),
      krw: won,
      balanceText: `남은 잔액 ${Math.round(credits).toLocaleString('ko-KR')} 크레딧 (약 ${won.toLocaleString('ko-KR')}원)`,
      detail: `약 $${usd.toFixed(2)} · z-image 약 ${Math.floor(credits / 0.8).toLocaleString('ko-KR')}장 또는 Nano Banana Pro 약 ${Math.floor(credits / 18).toLocaleString('ko-KR')}장 가능`
    };
  }
  return {
    ...base,
    status: r.status === 401 || r.status === 402 ? 'critical' : 'warning',
    balanceText: r.status === 401 ? '키 인증 오류 (401)' : r.status === 402 ? '잔액 부족 (402)' : '잔액 조회 지연',
    detail: `HTTP ${r.status || 'timeout'} · Kie.ai 콘솔에서 직접 확인`
  };
}

async function checkFishAudio() {
  const key = String(process.env.FISH_API_KEY || '').trim();
  const base = {
    id: 'fish',
    name: 'Fish Audio',
    role: 'PRO 성우 · 내 목소리 복제 TTS',
    billingType: '선불 크레딧',
    unitGuide: '1분 음성 약 15~30원',
    consoleUrl: 'https://fish.audio/app/billing/',
    configured: Boolean(key)
  };
  if (!key) return { ...base, status: 'unconfigured', balanceText: '미설정', detail: 'FISH_API_KEY 환경변수 없음' };
  const r = await fetchJsonSafe('https://api.fish.audio/wallet/self/api-credit', {
    headers: { Authorization: `Bearer ${key}` }
  });
  const creditVal = Number(r.json?.credit ?? r.json?.balance ?? r.json?.amount);
  if (r.ok && Number.isFinite(creditVal)) {
    const won = krw(creditVal);
    const status = creditVal <= 0 ? 'critical' : creditVal < 2 ? 'warning' : 'good';
    return {
      ...base,
      status,
      usd: Number(creditVal.toFixed(2)),
      krw: won,
      balanceText: `남은 잔액 $${creditVal.toFixed(2)} (약 ${won.toLocaleString('ko-KR')}원)`,
      detail: '실시간 Fish Audio 선불 잔액'
    };
  }
  return {
    ...base,
    status: r.status === 401 ? 'critical' : 'good',
    balanceText: r.status === 401 ? '키 인증 오류 (401)' : '연결됨 (콘솔 확인)',
    detail: `HTTP ${r.status || 'timeout'} · Fish Audio 결제 페이지에서 확인`
  };
}

async function checkElevenLabs() {
  const key = String(process.env.ELEVENLABS_API_KEY || '').trim();
  const base = {
    id: 'elevenlabs',
    name: 'ElevenLabs',
    role: '프리미엄 성우 TTS',
    billingType: '월 구독 글자 한도',
    unitGuide: '월 구독 플랜 글자 차감',
    consoleUrl: 'https://elevenlabs.io/app/subscription',
    configured: Boolean(key)
  };
  if (!key) return { ...base, status: 'unconfigured', balanceText: '미설정', detail: 'ELEVENLABS_API_KEY 없음' };
  const r = await fetchJsonSafe('https://api.elevenlabs.io/v1/user/subscription', {
    headers: { 'xi-api-key': key }
  });
  if (r.ok && r.json && Number.isFinite(Number(r.json.character_limit))) {
    const used = Number(r.json.character_count || 0);
    const limit = Number(r.json.character_limit || 0);
    const remain = Math.max(0, limit - used);
    const ratio = limit > 0 ? used / limit : 0;
    return {
      ...base,
      status: remain <= 0 ? 'critical' : ratio >= 0.85 ? 'warning' : 'good',
      balanceText: `잔여 ${remain.toLocaleString('ko-KR')}자 / ${limit.toLocaleString('ko-KR')}자`,
      detail: `플랜: ${r.json.tier || '구독 중'} · 이번 주기 ${used.toLocaleString('ko-KR')}자 사용 (${Math.round(ratio * 100)}%)`
    };
  }
  return {
    ...base,
    status: r.status === 401 ? 'critical' : 'warning',
    balanceText: r.status === 401 ? '키 인증 오류 (401)' : '조회 지연',
    detail: `HTTP ${r.status || 'timeout'}`
  };
}

async function checkApify() {
  const token = String(process.env.APIFY_TOKEN || '').trim();
  const base = {
    id: 'apify',
    name: 'Apify',
    role: '인스타 실시간 릴스 수집',
    billingType: '월 무료 $5 + 종량제',
    unitGuide: '조회당 소액 차감',
    consoleUrl: 'https://console.apify.com/billing',
    configured: Boolean(token)
  };
  if (!token) return { ...base, status: 'unconfigured', balanceText: '미설정', detail: 'APIFY_TOKEN 없음 (카카오 공개 검색 폴백 중)' };
  const r = await fetchJsonSafe(`https://api.apify.com/v2/users/me/limits?token=${encodeURIComponent(token)}`);
  const curUsd = Number(r.json?.data?.current?.monthlyUsageUsd);
  const maxUsd = Number(r.json?.data?.limits?.maxMonthlyUsageUsd);
  if (r.ok && Number.isFinite(curUsd) && Number.isFinite(maxUsd)) {
    const remainUsd = Math.max(0, maxUsd - curUsd);
    const status = remainUsd <= 0.1 ? 'critical' : curUsd / Math.max(0.01, maxUsd) >= 0.8 ? 'warning' : 'good';
    return {
      ...base,
      status,
      usd: Number(remainUsd.toFixed(2)),
      krw: krw(remainUsd),
      balanceText: `$${curUsd.toFixed(2)} / $${maxUsd.toFixed(2)} 사용 (잔여 약 ${krw(remainUsd).toLocaleString('ko-KR')}원)`,
      detail: remainUsd <= 0.1 ? '월 한도 소진 — Apify 콘솔 확인 필요' : '정상 동작 중'
    };
  }
  return {
    ...base,
    status: r.status === 401 || r.status === 403 ? 'critical' : 'warning',
    balanceText: r.status === 403 || r.status === 401 ? `한도 소진·인증 오류 (${r.status})` : '조회 지연',
    detail: 'Apify 콘솔에서 토큰·월 크레딧 확인 필요 (현재 카카오 공개 검색 자동 폴백 중)'
  };
}

async function readMonthlyUsageStats() {
  const curMonth = kstMonthKey(0);
  const prevMonth = kstMonthKey(-1);
  const out = {
    month: curMonth,
    prevMonth,
    monthAiCalls: 0,
    monthTtsChars: 0,
    monthExports: 0,
    prevAiCalls: 0,
    prevTtsChars: 0,
    dayAiCalls: 0,
    dayTtsCalls: 0,
    dayTrendCalls: 0
  };
  try {
    const [uRes, dRes, trialRes] = await Promise.all([
      db.query(
        `SELECT period,
                COALESCE(SUM(ai_scripts), 0)::bigint AS ai_scripts,
                COALESCE(SUM(tts_chars), 0)::bigint AS tts_chars,
                COALESCE(SUM(exports), 0)::bigint AS exports
           FROM ar_usage
          WHERE period IN ($1, $2)
          GROUP BY period`,
        [curMonth, prevMonth]
      ),
      db.query(
        `SELECT kind, COUNT(*)::bigint AS cnt
           FROM ar_usage_requests
          WHERE created_at >= now() - interval '24 hours'
          GROUP BY kind`
      ),
      db.query(
        `SELECT COUNT(*) AS n FROM ar_usage_requests
          WHERE kind = 'export' AND result #>> '{accounting,period}' = 'trial'
            AND result->>'refunded' IS DISTINCT FROM 'true'
            AND created_at >= (($1 || '-01')::date::timestamp AT TIME ZONE 'Asia/Seoul')
            AND created_at < ((($1 || '-01')::date + interval '1 month') AT TIME ZONE 'Asia/Seoul')`,
        [curMonth]
      )
    ]);
    for (const row of uRes.rows || []) {
      if (row.period === curMonth) {
        out.monthAiCalls = Number(row.ai_scripts || 0);
        out.monthTtsChars = Number(row.tts_chars || 0);
        out.monthExports = Number(row.exports || 0);
      } else if (row.period === prevMonth) {
        out.prevAiCalls = Number(row.ai_scripts || 0);
        out.prevTtsChars = Number(row.tts_chars || 0);
      }
    }
    out.monthExports += Number(trialRes.rows[0]?.n || 0);
    for (const row of dRes.rows || []) {
      if (row.kind === 'ai') out.dayAiCalls = Number(row.cnt || 0);
      else if (row.kind === 'tts') out.dayTtsCalls = Number(row.cnt || 0);
      else if (row.kind === 'trends') out.dayTrendCalls = Number(row.cnt || 0);
    }
  } catch {}
  return out;
}

async function readAdminApiCosts() {
  const [kie, fish, elevenlabs, apify, usage] = await Promise.all([
    checkKie(),
    checkFishAudio(),
    checkElevenLabs(),
    checkApify(),
    readMonthlyUsageStats()
  ]);

  const hasGemini = Boolean(String(process.env.GEMINI_API_KEY || '').trim());
  const hasOpenAi = Boolean(String(process.env.OPENAI_API_KEY || '').trim());
  const hasGoogleTts = Boolean(String(process.env.GOOGLE_TTS_API_KEY || process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.GOOGLE_CLOUD_TTS_KEY || '').trim());
  const hasKakao = Boolean(String(process.env.KAKAO_REST_API_KEY || '').trim());

  // 이번 달 사용량 기반 대략 추정 원가 (Google AI/TTS는 API로 직접 잔액 조회 불가하므로 서버 사용량으로 추정)
  const estGeminiScriptKrw = Math.round(usage.monthAiCalls * 1.5); // 대본/주제 1회 약 1~2원
  const googleTtsBillableChars = Math.max(0, usage.monthTtsChars - 1000000); // 월 100만자 무료 구간(WaveNet/Neural2 기준)
  const estGoogleTtsKrw = Math.round((googleTtsBillableChars / 1000000) * 16 * USD_TO_KRW);

  const gemini = {
    id: 'gemini',
    name: 'Google Gemini API',
    role: '대본·주제·번역 (무료 티어 시 0원 · PRO 일러스트 선택 시 사용)',
    billingType: 'Google AI Studio (무료 티어 0원 / 유료 카드 연결 시 종량제)',
    unitGuide: '텍스트 대본 ~1.5원(무료 티어 0원) · Flash 55원 · 3 Pro 190원',
    consoleUrl: 'https://aistudio.google.com/spend',
    configured: hasGemini,
    status: hasGemini ? 'good' : 'unconfigured',
    balanceText: hasGemini ? `연결됨 (유료 키 기준 대본 추정 약 ${estGeminiScriptKrw.toLocaleString('ko-KR')}원)` : '미설정',
    detail: hasGemini
      ? '무료 티어 키면 텍스트 대본은 0원이며, 실제 청구 여부는 Google AI Studio 지출 콘솔에서 확인하세요. (PRO 일러스트 기본은 Kie 선불 크레딧 사용)'
      : 'GEMINI_API_KEY 환경변수 없음'
  };

  const openai = {
    id: 'openai',
    name: 'OpenAI API',
    role: '대본·이미지 보조 폴백 (gpt-4o-mini · gpt-image-1)',
    billingType: '선불 크레딧 (콘솔 확인)',
    unitGuide: '대본 ~1원 · gpt-image-1 high 265원/장',
    consoleUrl: 'https://platform.openai.com/settings/organization/billing/overview',
    configured: hasOpenAi,
    status: hasOpenAi ? 'good' : 'unconfigured',
    balanceText: hasOpenAi ? '연결됨 (폴백 대기)' : '미설정',
    detail: hasOpenAi ? 'Gemini/Kie 실패 시에만 보조 호출 · OpenAI Billing에서 잔액 확인' : 'OPENAI_API_KEY 환경변수 없음'
  };

  const googleTts = {
    id: 'google_tts',
    name: 'Google Cloud TTS',
    role: '기본 한국어·다국어 성우 음성',
    billingType: '월 100만자 무료 구간 후 종량제',
    unitGuide: '100만자 초과 시 100만자당 약 22,400원',
    consoleUrl: 'https://console.cloud.google.com/billing',
    configured: hasGoogleTts,
    status: hasGoogleTts ? 'good' : 'unconfigured',
    balanceText: hasGoogleTts
      ? (googleTtsBillableChars === 0
        ? `무료 구간 내 (${usage.monthTtsChars.toLocaleString('ko-KR')} / 1,000,000자)`
        : `초과 추정 약 ${estGoogleTtsKrw.toLocaleString('ko-KR')}원`)
      : '미설정',
    detail: `이번 달 전체 TTS ${usage.monthTtsChars.toLocaleString('ko-KR')}자 (오늘 24h ${usage.dayTtsCalls.toLocaleString('ko-KR')}건)`
  };

  const kakao = {
    id: 'kakao',
    name: '카카오·다음 검색 API',
    role: '실사진 검색 · 인스타 공개 검색 · 쇼핑몰 폴백',
    billingType: '무료 (일 30,000건)',
    unitGuide: '0원 (일 3만 건 무료)',
    consoleUrl: 'https://developers.kakao.com/console/app',
    configured: hasKakao,
    status: hasKakao ? 'good' : 'unconfigured',
    balanceText: hasKakao ? '무료 정상 (일 30,000건)' : '미설정',
    detail: `오늘 24h 트렌드·사진 조회 ${usage.dayTrendCalls.toLocaleString('ko-KR')}건`
  };

  const ready = readiness();
  const vCfg = veyonConfig();
  const veyonMissing = [];
  if (!vCfg.mid) veyonMissing.push('VEYON_MID');
  if (!vCfg.payKey) veyonMissing.push('VEYON_PAY_KEY');
  if (Buffer.byteLength(vCfg.secretKey || '', 'utf8') !== 32) veyonMissing.push('VEYON_SECRET_KEY(32바이트)');
  if (!vCfg.enabled) veyonMissing.push('VEYON_PAYMENTS_ENABLED=true');
  if (vCfg.environment !== 'production') veyonMissing.push('VEYON_ENV=production');
  const pCfg = portoneConfig();
  const bCfg = bankTransferConfig();
  const activeChannels = Object.entries(pCfg.channels)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => ({ card: '카드', kakaopay: '카카오페이', tosspay: '토스페이', naverpay: '네이버페이' }[k] || k));
  const portoneMissing = [];
  if (!pCfg.storeId) portoneMissing.push('PORTONE_STORE_ID');
  if (!pCfg.apiSecret) portoneMissing.push('PORTONE_API_SECRET');
  if (!activeChannels.length) portoneMissing.push('PORTONE_CHANNEL_KAKAOPAY 또는 CARD');
  if (!pCfg.enabled) portoneMissing.push('PORTONE_PAYMENTS_ENABLED=true');
  const portone = {
    id: 'portone',
    name: '포트원 V2 (간편결제·카드)',
    role: '카카오페이 · 토스페이 · 네이버페이 · 카드 정기구독 통합 결제',
    billingType: ready.portoneReady ? `활성 채널: ${activeChannels.join(', ')}` : '가맹 심사·채널 연결 대기',
    unitGuide: `도메인: ${siteUrl()} · 계좌이체 안내: ${bCfg.enabled ? `${bCfg.bank} 설정됨` : '고객센터 문의 모드'}`,
    consoleUrl: 'https://admin.portone.io',
    configured: ready.portoneReady,
    status: ready.portoneReady ? (ready.portoneReviewOnly ? 'warn' : 'good') : activeChannels.length ? 'warn' : 'unconfigured',
    balanceText: ready.portoneReady
      ? (ready.portoneReviewOnly
        ? `심사 계정 전용 활성 (${activeChannels.join('·')})`
        : `정상 운영 중 (${activeChannels.join('·')})`)
      : '간편결제 심사/설정 대기',
    detail: portoneMissing.length
      ? `오픈 남은 설정: ${portoneMissing.join(', ')}`
      : (ready.portoneReviewOnly
        ? 'PG 심사 전용 계정(PORTONE_REVIEW_ONLY_PHONES)에서만 테스트 결제창 노출 중 · 실승인 후 해당 환경변수 제거 시 전체 오픈'
        : '포트원 V2 빌링키 결제·자동갱신·환불 준비 완료')
  };

  const veyon = {
    id: 'veyon',
    name: '베이온 정기결제 (PG)',
    role: '스탠다드(29,900원) · 프로(59,000원) 카드 정기구독 결제',
    billingType: vCfg.environment === 'production' ? '실결제 운영 (production)' : '테스트 모드 (test)',
    unitGuide: `연결 도메인: ${siteUrl()} · SECRET_KEY는 정확히 32바이트`,
    consoleUrl: vCfg.officeUrl,
    configured: ready.veyonReady,
    status: ready.veyonReady && vCfg.environment === 'production' ? 'good' : ready.veyonReady ? 'warn' : 'unconfigured',
    balanceText: ready.veyonReady && vCfg.environment === 'production'
      ? '실결제 정상 운영 중'
      : ready.veyonReady
        ? '테스트 결제 열림 (실결제 전환 필요)'
        : '결제 비활성 (환경변수 점검 필요)',
    detail: veyonMissing.length
      ? `실결제 전환 남은 설정: ${veyonMissing.join(', ')}`
      : `운영 PG 준비 완료 (${vCfg.baseUrl} · 자동갱신·환불 활성)`
  };

  return {
    checkedAt: new Date().toISOString(),
    usdToKrw: USD_TO_KRW,
    usage,
    providers: [portone, veyon, kie, gemini, fish, elevenlabs, apify, googleTts, openai, kakao]
  };
}

module.exports = { readAdminApiCosts };
