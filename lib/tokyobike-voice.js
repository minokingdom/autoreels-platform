'use strict';
const { createHash } = require('node:crypto');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { synthesizeGoogleLine, chirpNarrationText } = require('./google-tts');
const { consumeTokyoBikeVoice } = require('./server/usage');

const ORIGIN = 'https://tokyobike-maintenance-ops.web.app';
const PROJECT = 'tokyobike-lease-ops';
const OWNER_HASH = '0c6e5f08fd9be568caf61c59114f7f262e0fbff258b9105e94cbcae88ab1c4dc';
const VOICES = new Set(['Aoede', 'Kore', 'Charon', 'Puck']);
const prompts = Object.freeze({
  plateNumber: '번호판을 말씀하시거나 사진을 찍어주세요.',
  releaseDate: '출고일은 언제인가요?',
  technician: '담당자는요?',
  modelYear: '몇 년식인가요?',
  modelName: '차종은 뭔가요?',
  mileage: '주행거리는 몇 킬로미터인가요?',
  phoneNumber: '전화번호를 말씀해주세요.',
  paymentMethod: '어떤 방식으로 결제했나요? 카드, 이체, 현금 중 하나를 말씀해주세요.',
  editDescription: '정비 내용을 다시 말씀해주세요.',
  editPrice: '정비 가격을 다시 말씀해주세요.',
  editCancelled: '수정을 취소했어요.',
  price: '그 정비 항목의 비용은 얼마인가요?',
  items: '정비 내용과 가격을 말씀해주세요. 다 입력했으면 미리보기라고 말씀하세요.',
  retry: '말소리를 듣지 못했어요. 다시 말씀해주세요.',
  checkItems: '정비 항목과 금액을 확인해주세요.',
  stop: '대화를 마쳤어요.',
});

function speechText(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
      || !Object.keys(body).every((key) => ['prompt', 'confirmed', 'total', 'voice'].includes(key))
      || (body.voice !== undefined && !VOICES.has(body.voice))
      || (body.confirmed !== undefined && typeof body.confirmed !== 'boolean')) return;
  if (body.prompt === 'preview') {
    if (!Number.isSafeInteger(body.total) || body.total < 0 || body.total > 1000000000) return;
    return `합계 ${body.total.toLocaleString('ko-KR')}원입니다. 미리보기를 열었어요.`;
  }
  if (body.total !== undefined || typeof body.prompt !== 'string' || !Object.hasOwn(prompts, body.prompt)) return;
  return (body.confirmed === true ? '반영했어요. ' : '') + prompts[body.prompt];
}

async function verifiedEditor(token) {
  const app = getApps().find((candidate) => candidate.name === PROJECT) || initializeApp({ projectId: PROJECT }, PROJECT);
  let identity;
  try { identity = await getAuth(app).verifyIdToken(token); } catch (_) { return false; }
  const email = String(identity.email || '').trim().toLowerCase();
  if (!email || identity.email_verified !== true || identity.firebase?.sign_in_provider !== 'google.com') return false;
  if (createHash('sha256').update(email).digest('hex') === OWNER_HASH) return true;
  const response = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/maintenanceUsers/${encodeURIComponent(email)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(2000),
  });
  if (response.status === 403 || response.status === 404) return false;
  if (!response.ok) throw new Error('role_lookup_unavailable');
  return (await response.json()).fields?.active?.booleanValue === true;
}

function createTokyoBikeVoice({ verify = verifiedEditor, reserve = consumeTokyoBikeVoice, synthesize = synthesizeGoogleLine } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Origin');
    const fail = (status, error) => res.status(status).json({ ok: false, error });
    if (req.headers.origin !== ORIGIN) return fail(403, 'tokyobike_origin_required');
    res.setHeader('Access-Control-Allow-Origin', ORIGIN);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return fail(405, 'method_not_allowed');
    const match = /^Bearer ([a-zA-Z0-9_.-]{50,7000})$/.exec(req.headers.authorization || '');
    if (!match) return fail(401, 'tokyobike_login_required');
    const text = speechText(req.body);
    if (!text) return fail(400, 'tokyobike_invalid_prompt');
    let gate;
    try {
      if (!await verify(match[1])) return fail(403, 'tokyobike_editor_required');
      gate = await reserve(chirpNarrationText(text).length);
    } catch (_) { return fail(503, 'tokyobike_usage_unavailable'); }
    if (!gate.ok) return fail(gate.status, 'tokyobike_quota_unavailable');
    try {
      // 응답이 불명확한 요청도 사용량을 유지해 테스트 예산이 새지 않도록 합니다.
      const audio = await synthesize(text, `ko-KR-Chirp3-HD-${req.body.voice ?? 'Kore'}`, 1.03, Date.now() + 3500);
      res.setHeader('Content-Type', 'audio/mpeg');
      return res.status(200).send(audio);
    } catch (_) { return fail(502, 'tokyobike_speech_unavailable'); }
  };
}
module.exports = { createTokyoBikeVoice, speechText };
