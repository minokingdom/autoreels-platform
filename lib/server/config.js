'use strict';
// 서버 설정: 환경변수만 읽습니다. 키 값은 절대 응답으로 내보내지 않습니다.
// 무엇이 준비됐는지(true/false)만 화면에 알려 줍니다.

function clean(v) {
  return String(v == null ? '' : v).trim();
}

function siteUrl(env = process.env) {
  return clean(env.SITE_URL) || 'https://autoreelsmaker.kr';
}

function veyonConfig(env = process.env) {
  const environment = clean(env.VEYON_ENV).toLowerCase() === 'production' ? 'production' : 'test';
  return {
    environment,
    mid: clean(env.VEYON_MID),
    tid: clean(env.VEYON_TID),
    payKey: clean(env.VEYON_PAY_KEY),
    secretKey: clean(env.VEYON_SECRET_KEY),
    baseUrl: environment === 'production' ? 'https://api.veyon.co.kr' : 'https://tapi.veyon.co.kr',
    officeUrl: environment === 'production' ? 'https://office.veyon.co.kr' : 'https://toffice.veyon.co.kr',
    scriptUrl: environment === 'production'
      ? 'https://api.veyon.co.kr/static/v1/public/veyon.v1.js'
      : 'https://tapi.veyon.co.kr/static/v1/public/veyon.v1.js',
    // 결제를 실제로 열지 말지 운영자가 직접 켜는 스위치 (키를 넣어도 이 값이 true여야 결제가 열림)
    enabled: clean(env.VEYON_PAYMENTS_ENABLED).toLowerCase() === 'true'
  };
}

function portoneConfig(env = process.env) {
  const channels = {
    card: clean(env.PORTONE_CHANNEL_CARD),
    kakaopay: clean(env.PORTONE_CHANNEL_KAKAOPAY),
    tosspay: clean(env.PORTONE_CHANNEL_TOSSPAY),
    naverpay: clean(env.PORTONE_CHANNEL_NAVERPAY)
  };
  return {
    storeId: clean(env.PORTONE_STORE_ID),
    apiSecret: clean(env.PORTONE_API_SECRET),
    channels,
    apiUrl: clean(env.PORTONE_API_URL) || 'https://api.portone.io',
    sdkUrl: 'https://cdn.portone.io/v2/browser-sdk.js',
    // 포트원 실결제/간편결제 스위치 (키와 채널이 있어도 이 값이 true여야 결제창이 열림)
    enabled: clean(env.PORTONE_PAYMENTS_ENABLED).toLowerCase() === 'true',
    // PG 심사 기간 중 지정된 테스트 계정(휴대폰번호 쉼표 구분)에만 포트원 테스트 결제창을 노출
    reviewOnlyPhones: clean(env.PORTONE_REVIEW_ONLY_PHONES)
      .split(',')
      .map((s) => s.replace(/\D/g, ''))
      .filter(Boolean)
  };
}

function isPortOneAllowedForUser(user, env = process.env) {
  const phones = portoneConfig(env).reviewOnlyPhones;
  if (!phones.length) return true;
  if (!user) return false;
  const userPhone = String(user.phone || user.contact_phone || '').replace(/\D/g, '');
  return Boolean(userPhone && phones.includes(userPhone));
}

function bankTransferConfig(env = process.env) {
  const bank = clean(env.BANK_TRANSFER_BANK);
  const account = clean(env.BANK_TRANSFER_ACCOUNT);
  const holder = clean(env.BANK_TRANSFER_HOLDER) || '슬기로운건강생활';
  return {
    enabled: Boolean(bank && account),
    bank,
    account,
    holder
  };
}

// Meta가 발급한 공개 로그인 구성 ID입니다. 암호와 토큰은 서버 환경에서만 읽습니다.
function instagramConfigId(env = process.env) {
  return clean(env.META_INSTAGRAM_CONFIG_ID) || (clean(env.META_APP_ID) === '1178956741137263' ? '2143241676381041' : '');
}

function readiness(env = process.env) {
  const v = veyonConfig(env);
  const p = portoneConfig(env);
  const b = bankTransferConfig(env);
  const db = Boolean(clean(env.DATABASE_URL) || clean(env.POSTGRES_URL));
  const auth = Buffer.byteLength(clean(env.AUTH_SECRET), 'utf8') >= 32;
  const veyonKeys = Boolean(v.mid && v.payKey && Buffer.byteLength(v.secretKey, 'utf8') === 32);
  const veyonReady = db && auth && veyonKeys && v.enabled;
  const portoneChannels = {
    card: Boolean(p.channels.card),
    kakaopay: Boolean(p.channels.kakaopay),
    tosspay: Boolean(p.channels.tosspay),
    naverpay: Boolean(p.channels.naverpay)
  };
  const portoneKeys = Boolean(p.storeId && p.apiSecret && Object.values(portoneChannels).some(Boolean));
  const portoneReady = db && auth && portoneKeys && p.enabled;
  return {
    db,
    auth,
    // 회원·구독 서버가 동작하는 조건: DB + 세션 비밀키
    serverMode: db && auth,
    billing: veyonReady || portoneReady,
    veyonReady,
    veyonKeys,
    veyonEnv: v.environment,
    portoneReady,
    portoneKeys,
    portoneChannels,
    portoneReviewOnly: p.reviewOnlyPhones.length > 0,
    bankTransfer: b.enabled,
    sns: {
      instagram: Boolean(clean(env.META_APP_ID) && clean(env.META_APP_SECRET)),
      facebook: Boolean(clean(env.META_APP_ID) && clean(env.META_APP_SECRET)),
      youtube: Boolean(clean(env.GOOGLE_CLIENT_ID) && clean(env.GOOGLE_CLIENT_SECRET)),
      tiktok: Boolean(clean(env.TIKTOK_CLIENT_KEY) && clean(env.TIKTOK_CLIENT_SECRET)),
      threads: Boolean(clean(env.THREADS_APP_ID) && clean(env.THREADS_APP_SECRET))
    },
    snsTokenKey: Buffer.byteLength(clean(env.TOKEN_ENC_KEY), 'utf8') >= 32,
    videoStorage: Boolean(clean(env.BLOB_READ_WRITE_TOKEN))
  };
}

module.exports = { clean, siteUrl, veyonConfig, portoneConfig, isPortOneAllowedForUser, bankTransferConfig, readiness, instagramConfigId };
