'use strict';
// 카카오 계정 식별자는 전화번호나 이메일과 자동으로 합치지 않습니다.
const crypto = require('node:crypto');
const db = require('./db');
const adminSession = require('./admin-session');
const { parseCookies, hashPassword, setSession } = require('./session');
const COOKIE = 'ar_kakao_state';
const IND_COOKIE = 'ar_kakao_ind';
const ALLOWED_INDS = new Set(['auto', 'restaurant', 'cafe', 'beauty', 'realestate', 'academy', 'clinic', 'fitness', 'shop', 'interior', 'personal']);
const CALLBACK = 'https://autoreelsmaker.kr/api/account?action=kakao-callback';
const sha = (v) => crypto.createHash('sha256').update(v).digest('hex');
const random = () => crypto.randomBytes(32).toString('base64url');
function safeInd(v) { const k = String(v || '').trim().toLowerCase(); return ALLOWED_INDS.has(k) ? k : 'auto'; }

function normalizeKakaoPhone(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  s = s.replace(/^\+?82[\s-]?/, '0').replace(/\D/g, '');
  if (!/^01[016789]\d{7,8}$/.test(s)) return null;
  return s;
}

function extractKakaoProfile(profile) {
  const acc = profile && typeof profile.kakao_account === 'object' ? profile.kakao_account : {};
  const prof = acc && typeof acc.profile === 'object' ? acc.profile : {};
  const props = profile && typeof profile.properties === 'object' ? profile.properties : {};
  const rawName = String(acc.name || prof.nickname || props.nickname || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const phone = normalizeKakaoPhone(acc.phone_number);
  const rawEmail = String(acc.email || '').trim().toLowerCase();
  const email = (acc.is_email_valid !== false && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) ? rawEmail : '';
  return { name: rawName, phone, email, verifiedEmail: acc.is_email_valid === true && acc.is_email_verified === true && email.length <= 254 ? email : '' };
}

function configured() {
  return Boolean(process.env.KAKAO_REST_API_KEY && process.env.KAKAO_CLIENT_SECRET && process.env.KAKAO_ADMIN_KEY && process.env.KAKAO_APP_ID && process.env.KAKAO_LOGIN_ENABLED === 'true');
}
function redirect(res, path) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', path);
  res.statusCode = 302;
  return res.end();
}
function cookie(req, name, value) {
  const secure = process.env.VERCEL === '1' || req.headers['x-forwarded-proto'] === 'https';
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure ? '; Secure' : ''}`;
}
async function begin(req, res, user) {
  const admin = !user && req.query?.from === 'admin';
  if (!configured()) return redirect(res, admin ? '/admin?kakao=unavailable' : '/studio?kakao=unavailable');
  const adminSupport = admin && req.query?.entry === 'support';
  const chosenInd = safeInd(req.query && req.query.ind);
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  if (process.env.VERCEL === '1' && host !== 'autoreelsmaker.kr') {
    if (user) return redirect(res, 'https://autoreelsmaker.kr/studio?kakao=canonical');
    return redirect(res, 'https://autoreelsmaker.kr/api/account?action=kakao-start&' + (admin ? (adminSupport ? 'from=admin&entry=support' : 'from=admin') : 'ind=' + encodeURIComponent(chosenInd)));
  }
  const state = random();
  const browser = random();
  const entry = req.query?.entry;
  let entryPath = adminSupport ? '/admin#support' : null;
  if (!admin && !user && entry) {
    if (entry === '/support-operator.html' || /^\/assets\/(shorts|remix)\/(?:index\.html)?$/.test(entry)) entryPath = entry;
    else {
      const params = new URLSearchParams({kakao:'success'});
      if (ALLOWED_INDS.has(req.query.ind)) params.set('ind', chosenInd);
      if (['standard_29900','pro_59000'].includes(req.query.plan)) params.set('plan',req.query.plan);
      entryPath = '/studio?' + params.toString();
    }
  }
  await db.query('DELETE FROM ar_login_states WHERE expires_at < now()');
  await db.query('INSERT INTO ar_login_states (state_digest,browser_digest,user_id,expires_at,admin_login,entry_path) VALUES ($1,$2,$3,now()+interval \'10 minutes\',$4,$5)', [sha(state), sha(browser), user ? user.id : null,admin,entryPath]);
  res.setHeader('Set-Cookie', [cookie(req, COOKIE, browser), cookie(req, IND_COOKIE, chosenInd)]);
  const url = new URL('https://kauth.kakao.com/oauth/authorize');
  url.search = new URLSearchParams({ client_id: process.env.KAKAO_REST_API_KEY, redirect_uri: CALLBACK, response_type: 'code', state }).toString();
  return redirect(res, url.toString());
}
async function complete(req, res, currentUser) {
  if (!configured()) return redirect(res, '/studio?kakao=unavailable');
  const state = String(req.query.state || '');
  const browser = parseCookies(req)[COOKIE] || '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(state) || !/^[A-Za-z0-9_-]{43}$/.test(browser)) return redirect(res, '/studio?kakao=invalid');
  const saved = await db.query('DELETE FROM ar_login_states WHERE state_digest=$1 AND browser_digest=$2 AND expires_at>now() RETURNING user_id,admin_login,entry_path', [sha(state), sha(browser)]);
  if (!saved.rows.length || (saved.rows[0].user_id && String(saved.rows[0].user_id) !== String(currentUser?.id || ''))) return redirect(res, '/studio?kakao=invalid');
  const admin = saved.rows[0].admin_login;
  const target = admin ? '/admin' : '/studio';
  if (req.query.error || !req.query.code) return redirect(res, target+'?kakao=cancel');
  const body = new URLSearchParams({ grant_type: 'authorization_code', client_id: process.env.KAKAO_REST_API_KEY, client_secret: process.env.KAKAO_CLIENT_SECRET, redirect_uri: CALLBACK, code: String(req.query.code) });
  const tokenResponse = await fetch('https://kauth.kakao.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' }, body, signal: AbortSignal.timeout(10000) });
  const tokens = await tokenResponse.json();
  if (!tokenResponse.ok || !tokens.access_token) return redirect(res, target+'?kakao=failed');
  const profileResponse = await fetch('https://kapi.kakao.com/v2/user/me', { headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(10000) });
  const profile = await profileResponse.json();
  const id = String(profile.id || '');
  if (!profileResponse.ok || !/^\d{1,24}$/.test(id) || (typeof profile.id === 'number' && !Number.isSafeInteger(profile.id))) return redirect(res, target+'?kakao=failed');
  if (admin) {
    const {rows} = await db.query("SELECT u.id,u.session_version FROM ar_login_identities i JOIN ar_users u ON u.id=i.user_id WHERE i.provider='kakao' AND i.provider_user_id=$1 AND i.connected", [id]);
    const operator = rows[0];
    if (!operator || !adminSession.allowed(operator.id)) {
      adminSession.closeSession(req,res);
      return redirect(res,'/admin?kakao=denied');
    }
    adminSession.openSession(req,res,operator);
    return redirect(res, saved.rows[0].entry_path === '/admin#support' ? '/admin#support' : '/admin');
  }
  const kp = extractKakaoProfile(profile);
  let result;
  try {
    result = await db.tx(async (c) => {
      const existing = await c.query("SELECT u.* FROM ar_login_identities i JOIN ar_users u ON u.id=i.user_id WHERE i.provider='kakao' AND i.provider_user_id=$1", [id]);
      if (existing.rows.length) {
        if (saved.rows[0].user_id && String(existing.rows[0].id) !== String(saved.rows[0].user_id)) return null;
        await c.query("UPDATE ar_login_identities SET connected=true WHERE provider='kakao' AND provider_user_id=$1", [id]);
        const cur = existing.rows[0];
        const nextName = (!cur.name || cur.name === '사용자') && kp.name ? kp.name : cur.name;
        const nextEmail = !cur.email && kp.email ? kp.email : cur.email;
        let nextPhone = cur.phone;
        let phoneFilled = false;
        if (!cur.phone && kp.phone) {
          const dup = await c.query('SELECT 1 FROM ar_users WHERE phone = $1 AND id <> $2', [kp.phone, cur.id]);
          if (!dup.rows.length) { nextPhone = kp.phone; phoneFilled = true; }
        }
        if (nextName !== cur.name || nextEmail !== cur.email || phoneFilled || (!cur.verified_contact_email && kp.verifiedEmail)) {
          const updated = await c.query(
            `UPDATE ar_users
                SET name = $2, email = $3, phone = $4,
                    verified_contact_email = COALESCE(verified_contact_email, NULLIF($6,'')),
                    phone_verified_at = CASE WHEN $5 THEN COALESCE(phone_verified_at, now()) ELSE phone_verified_at END,
                    updated_at = now()
              WHERE id = $1 RETURNING *`,
            [cur.id, nextName, nextEmail, nextPhone, phoneFilled, kp.verifiedEmail]
          );
          return updated.rows[0];
        }
        return cur;
      }
      if (saved.rows[0].user_id) {
        await c.query("INSERT INTO ar_login_identities(provider,provider_user_id,user_id) VALUES ('kakao',$1,$2)", [id, saved.rows[0].user_id]);
        if (!currentUser.verified_contact_email && kp.verifiedEmail) {
          const updated = await c.query('UPDATE ar_users SET verified_contact_email=COALESCE(verified_contact_email,$2) WHERE id=$1 RETURNING *',[currentUser.id,kp.verifiedEmail]);
          return updated.rows[0];
        }
        return currentUser;
      }
      const chosenInd = safeInd(parseCookies(req)[IND_COOKIE]);
      let newPhone = null;
      if (kp.phone) {
        const dup = await c.query('SELECT 1 FROM ar_users WHERE phone = $1', [kp.phone]);
        if (!dup.rows.length) newPhone = kp.phone;
      }
      const inserted = await c.query(
        `INSERT INTO ar_users(phone,password_hash,name,email,industry,registration_pending,phone_verified_at,verified_contact_email)
         VALUES ($1::text,$2,$3,$4,$5,true,CASE WHEN $1::text IS NOT NULL THEN now() ELSE NULL END,NULLIF($6,'')) RETURNING *`,
        [newPhone, hashPassword(random()), kp.name || '사용자', kp.email || '', chosenInd, kp.verifiedEmail]
      );
      await c.query("INSERT INTO ar_login_identities(provider,provider_user_id,user_id) VALUES ('kakao',$1,$2)", [id, inserted.rows[0].id]);
      return inserted.rows[0];
    });
  } catch (e) {
    if (e.code !== '23505') throw e;
    return redirect(res, '/studio?kakao=conflict');
  }
  if (!result) return redirect(res, '/studio?kakao=conflict');
  setSession(req, res, result);
  return redirect(res, saved.rows[0].entry_path || '/studio?kakao=success');
}
async function unlink(req, res, payload) {
  const expected = String(process.env.KAKAO_ADMIN_KEY || '');
  const authorization = String(req.headers.authorization || '');
  const given = authorization.startsWith('KakaoAK ') ? authorization.slice(8) : '';
  const a = Buffer.from(given), b = Buffer.from(expected);
  if (!expected || a.length !== b.length || !crypto.timingSafeEqual(a, b)) { res.statusCode = 401; return res.end(); }
  const id = String(payload.user_id || '');
  if (String(payload.app_id || '') !== String(process.env.KAKAO_APP_ID || '') || !/^\d{1,24}$/.test(id)) { res.statusCode = 400; return res.end(); }
  await db.tx(async c => {
    const r = await c.query("UPDATE ar_login_identities SET connected=false WHERE provider='kakao' AND provider_user_id=$1 AND connected=true RETURNING user_id", [id]);
    if (r.rows.length) await c.query('UPDATE ar_users SET session_version=session_version+1,updated_at=now() WHERE id=$1', [r.rows[0].user_id]);
  });
  res.statusCode = 200;
  return res.end();
}
module.exports = { configured, begin, complete, unlink, CALLBACK };
