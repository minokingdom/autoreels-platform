'use strict';

const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const { parseCookies } = require('./session');

const COOKIE = 'ar_admin_session';
const TTL = 3600;

// 카카오 식별자와 별개인 오토릴스 회원 ID로 운영 권한을 지정합니다.
function allowed(id) {
  return /^\d+$/.test(String(id)) && String(process.env.ADMIN_CONSOLE_USER_IDS || '').split(/[\s,]+/).includes(String(id));
}

function equalSecret(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

function sign(value) {
  return createHmac('sha256', process.env.AUTH_SECRET).update('admin-console:' + value).digest('base64url');
}

function writeCookie(req, res, value, maxAge) {
  const secure = process.env.VERCEL === '1' || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', COOKIE + '=' + value + '; Path=/api/account; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (secure ? '; Secure' : ''));
}

function openSession(req, res, user) {
  const value = [user.id, user.session_version, Math.floor(Date.now() / 1000 + TTL), randomBytes(16).toString('base64url')].join('.');
  writeCookie(req, res, value + '.' + sign(value), TTL);
}

function readAdmin(req) {
  try {
    const token = parseCookies(req)[COOKIE] || '';
    if (!/^\d{1,19}\.\d{1,10}\.\d{10}\.[\w-]{22}\.[\w-]{43}$/u.test(token)) return null;
    const [id, version, expires, nonce, signature] = token.split('.');
    if (Number(expires) <= Date.now() / 1000 || !equalSecret(signature, sign([id, version, expires, nonce].join('.')))) return null;
    return {id, version:Number(version)};
  } catch (_) {
    return null;
  }
}

function closeSession(req, res) {
  writeCookie(req, res, '', 0);
}

module.exports = { allowed, openSession, readAdmin, closeSession };
