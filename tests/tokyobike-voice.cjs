'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTokyoBikeVoice, speechText } = require('../lib/tokyobike-voice');

const origin = 'https://tokyobike-maintenance-ops.web.app';
const token = 'a'.repeat(60);
const request = { method: 'POST', headers: { origin, authorization: 'Bearer ' + token }, body: { prompt: 'technician' } };
const response = () => ({
  headers: {}, setHeader(key, value) { this.headers[key] = value; },
  status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; },
  send(body) { this.body = body; return this; }, end() { return this; },
});

test('부가 안내나 문서 금액을 빼고 짧은 질문만 음성으로 보냅니다', () => {
  assert.equal(speechText({ prompt: 'plateNumber', confirmed: true }), '번호판을 말씀하세요.');
  assert.equal(speechText({ prompt: 'technician', confirmed: true }), '담당자는요?');
  assert.equal(speechText({ prompt: 'preview' }), '명세서 미리보기를 열었어요.');
  assert.equal(speechText({ prompt: 'preview', total: 75000 }), '명세서 미리보기를 열었어요.');
  assert.equal(speechText({ prompt: 'items' }), '정비 내용과 가격을 말씀해주세요.');
  assert.equal(speechText({ prompt: 'technician', text: '임의 입력' }), undefined);
  assert.equal(speechText({ prompt: 'technician', voice: 'not-allowed' }), undefined);
  assert.equal(speechText({ prompt: '__proto__' }), undefined);
  assert.equal(speechText({ prompt: 'preview', total: '75000' }), undefined);
});

test('전화번호를 짧게 묻고 결제와 수정 안내도 같은 음성 경로를 사용합니다', () => {
  assert.equal(speechText({ prompt: 'phoneNumber' }), '전화번호를 말씀해주세요.');
  assert.equal(speechText({ prompt: 'paymentMethod', confirmed: true }), '결제수단을 말씀해주세요.');
  assert.match(speechText({ prompt: 'editDescription' }), /정비 내용을 다시/);
  assert.match(speechText({ prompt: 'editPrice' }), /정비 가격을 다시/);
  assert.equal(speechText({ prompt: 'editCancelled' }), '수정을 취소했어요.');
  assert.equal(speechText({ prompt: 'paymentMethod', text: '개인정보' }), undefined);
});

test('도쿄바이크 출처와 승인 계정을 모두 요구합니다', async () => {
  const reject = async () => { throw new Error('한도 예약·합성을 호출하면 안 됩니다'); };
  const handler = createTokyoBikeVoice({ verify: async () => false, reserve: reject, synthesize: reject });
  const cases = [
    [{ ...request, headers: { ...request.headers, origin: 'https://example.com' } }, 403],
    [{ ...request, headers: { origin } }, 401],
    [{ ...request, body: { prompt: 'price', text: '전화번호' } }, 400],
    [{ ...request, body: { prompt: 'price', voice: 'Fenrir' } }, 400],
    [request, 403],
    [{ ...request, method: 'OPTIONS' }, 204],
  ];
  for (const [req, code] of cases) {
    const res = response(); await handler(req, res); assert.equal(res.code, code);
    assert.equal(res.headers['Access-Control-Allow-Origin'], req.headers.origin === origin ? origin : undefined);
  }
});

test('공유 한도가 거절되면 구글을 호출하지 않습니다', async () => {
  let calls = 0;
  const handler = createTokyoBikeVoice({
    verify: async () => true, reserve: async () => ({ ok: false, status: 429 }), synthesize: async () => ++calls,
  });
  const res = response(); await handler(request, res);
  assert.equal(res.code, 429); assert.equal(calls, 0);
});

test('예약 성공 시에만 지정 한국어 Chirp 음성을 반환합니다', async () => {
  const calls = [];
  const audio = Buffer.from([0xff, 0xfb]);
  const handler = createTokyoBikeVoice({
    verify: async (value) => { assert.equal(value, token); calls.push('verify'); return true; },
    reserve: async (units) => { assert.ok(units > 0); calls.push('reserve'); return { ok: true }; },
    synthesize: async (text, voice) => { assert.equal(text, '담당자는요?'); assert.equal(voice, 'ko-KR-Chirp3-HD-Kore'); calls.push('speak'); return audio; },
  });
  const res = response(); await handler(request, res);
  assert.deepEqual(calls, ['verify', 'reserve', 'speak']);
  assert.equal(res.code, 200); assert.equal(res.headers['Content-Type'], 'audio/mpeg'); assert.equal(res.body, audio);
});

test('한국어 샘플에서 선택한 성우를 사용합니다', async () => {
  const handler = createTokyoBikeVoice({
    verify: async () => true,
    reserve: async () => ({ ok: true }),
    synthesize: async (_text, voice) => { assert.equal(voice, 'ko-KR-Chirp3-HD-Charon'); return Buffer.from([0xff, 0xfb]); },
  });
  const res = response();
  await handler({ ...request, body: { prompt: 'technician', voice: 'Charon' } }, res);
  assert.equal(res.code, 200);
});
