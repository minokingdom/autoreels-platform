/**
 * Vercel Serverless Function: GET /api/tts-script?lines=<JSON 배열>&ref=<보이스 ID>&speed=1.1&tone=bright
 * ----------------------------------------------------------------------------
 * 대본 전체를 Fish Audio에 "한 번에" 보내 한 호흡으로 녹음한 뒤, 문장별 시작·끝 시각을 함께 돌려줍니다.
 * 문장마다 따로 녹음하면 문장 사이의 톤·속도·크기가 달라져 이어 붙인 티가 나기 때문입니다.
 *
 * 응답: { ok, audio_base64 (mp3), duration, lines: [{ start, end }] }  — 시각 단위는 초
 * 브라우저는 이 시각 근처의 가장 조용한 지점에서 잘라 컷별 음성으로 씁니다.
 */

const { isValidVoiceId, CURATED_VOICE_IDS } = require('../lib/fish-voices');
const { normalizeKoreanNumbers } = require('../lib/korean-numbers');
const { MODEL: AIRY_MODEL, usesAiry, synthesizeAiryScript, sendAiryError } = require('../lib/airy-tts');
const {
  CHIRP_MODEL, googleVoiceModel, googleScriptSections, chirpNarrationText, synthesizeGoogleScript, synthesizeChirpScript, sendGoogleTtsError
} = require('../lib/google-tts');
// 유료 크레딧이 없을 때 쓰는 Fish Audio 무료 모델

const FISH_TS_URL = 'https://api.fish.audio/v1/tts/stream/with-timestamp';
const personalVoice = require('../lib/server/personal-voice');
const TONE_TAGS = { bright: '[happy]', excited: '[excited]', plain: '' };
const MAX_LINES = 12;
const MAX_LINE_LENGTH = 200;

// 글자 수 비교용: 한글·영문·숫자만 남김 (말투 지시어 [..] 는 제외)
function countable(text) {
  return String(text).replace(/\[[^\]]*\]/g, '').replace(/[^0-9A-Za-z가-힣]/g, '');
}

function isSameSiteRequest(req) {
  const host = String(req.headers.host || '').toLowerCase();
  const source = req.headers.origin || req.headers.referer || '';
  if (!source) return true;
  try {
    return new URL(source).host.toLowerCase() === host;
  } catch (e) {
    return false;
  }
}

function scriptInput(req) {
  return req.method === 'POST' ? (req.body || {}) : (req.query || {});
}

function readScriptLines(input) {
  try {
    const lines = Array.isArray(input.lines) ? input.lines : JSON.parse(String(input.lines || '[]'));
    return Array.isArray(lines) && lines.length > 0 && lines.length <= MAX_LINES ? lines : null;
  } catch (error) {
    return null;
  }
}

function cleanScriptLines(lines) {
  return lines.map((line) => String(line || '').replace(/\s+/g, ' ').trim().slice(0, MAX_LINE_LENGTH));
}

// 기본 성우의 문장별 MP3를 서버 안에서 정렬한다. 정렬기가 바쁘면 녹음을 바로 반환한다.
async function clipWordMarks(lines, clips) {
  if (process.env.AR_NARRATION_ALIGN !== '1') return undefined;
  try {
    const result=await fetch('http://127.0.0.1:18764/align', {
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({lines,clips}),signal:AbortSignal.timeout(4500)
    });
    return result.ok ? await result.json() : undefined;
  } catch (_) { return undefined; }
}

async function handler(req, res) {
  const input = scriptInput(req);
  const google = googleVoiceModel(input.ref);
  if (req.method !== 'GET' && !(req.method === 'POST' && google)) {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }
  if (!isSameSiteRequest(req)) {
    return res.status(403).json({ ok: false, error: 'forbidden_origin' });
  }
  const apiKey = (process.env.FISH_API_KEY || '').trim();
  const airy = !personalVoice.isPersonal(input.ref) && usesAiry(input.provider);
  if (!google && airy && !(Number(req.query?.v) >= 10)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(409).json({
      ok: false,
      error: 'studio_refresh_required',
      message: '스튜디오를 새로고침한 뒤 성우 음성을 다시 만들어 주세요.'
    });
  }
  if (!google && !airy && !apiKey) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ ok: false, error: 'fish_api_key_missing' });
  }

  const rawLines = readScriptLines(input);
  if (!rawLines) {
    return res.status(400).json({ ok: false, error: 'lines_required' });
  }
  const lines = cleanScriptLines(rawLines);
  if (lines.some((l) => !countable(l))) {
    return res.status(400).json({ ok: false, error: 'empty_line' });
  }

  const ref = String(input.ref || '');
  const referenceId = isValidVoiceId(ref) ? ref : (process.env.FISH_VOICE_FEMALE || '').trim() || CURATED_VOICE_IDS[0];
  const requestedSpeed = Number(input.speed);
  const speed = requestedSpeed >= 0.8 && requestedSpeed <= 1.5 ? requestedSpeed : 1.1;
  const toneKey = Object.prototype.hasOwnProperty.call(TONE_TAGS, String(input.tone)) ? String(input.tone) : 'bright';
  const toneTag = TONE_TAGS[toneKey];

  if (google) {
    res.setHeader('X-TTS-Model', google);
    try {
      const audio = google === CHIRP_MODEL
        ? { clips_base64: await synthesizeChirpScript(lines, ref, speed) }
        : { parts: await synthesizeGoogleScript(lines, ref, speed) };
      if (audio.clips_base64) audio.wordMarks = await clipWordMarks(lines, audio.clips_base64);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ ok: true, model: google, ...audio });
    } catch (error) {
      return sendGoogleTtsError(res, error);
    }
  }

  if (airy) {
    res.setHeader('X-TTS-Model', AIRY_MODEL);
    try {
      const clips_base64 = await synthesizeAiryScript(lines, ref, toneKey);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      return res.status(200).json({ ok: true, model: AIRY_MODEL, clips_base64, wordMarks:await clipWordMarks(lines,clips_base64) });
    } catch (error) {
      return sendAiryError(res, error);
    }
  }

  const spoken = lines.map((l) => normalizeKoreanNumbers(l));
  // 대본을 하나의 글로 합쳐 처음부터 끝까지 이어 읽게 함
  //   (예전에는 문장마다 [happy] 지시어와 [pause]를 넣어 문장마다 새로 읽기 시작하는 것처럼 끊겨 들렸음)
  //   말투 지시어는 맨 앞에 한 번만, 문장 끝 부호가 없는 자막 조각은 쉼표로 이어 자연스럽게 숨만 쉬게 함
  // 각 컷 문장 사이에 자연스러운 마침표 호흡을 두어 숨 가쁘게 이어 읽는 기계적 느낌을 줄임
  const fullText = (toneTag ? `${toneTag} ` : '') + spoken
    .map((l) => (/[.!?~…。]$/.test(l) ? l : `${l}.`))
    .join(' ');

  const encoded = await personalVoice.fishBody(req,res,ref,{
    text: fullText,
    reference_id: referenceId,
    format: 'mp3',
    mp3_bitrate: 192,
    normalize: true,
    chunk_length: 200,
    temperature: 0.72,
    top_p: 0.78,
    latency: 'normal',
    prosody: { speed, volume: 0 }
  });
  if (!encoded) return;
  const callFish = model => fetch(FISH_TS_URL,{
    method:'POST', headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':encoded.type,model}, body:encoded.body
  });
  try {
    const modelUsed = process.env.FISH_TTS_MODEL === 's2-pro' ? 's2-pro' : 's2.1-pro';
    const upstream = await callFish(modelUsed);
    res.setHeader('X-TTS-Model', modelUsed);
    if (!upstream.ok) {
      let detail = '';
      try { if (!personalVoice.isPersonal(ref)) detail = (await upstream.text()).slice(0, 300); } catch (e) {}
      res.setHeader('Cache-Control', 'no-store');
      return res.status(upstream.status === 401 || upstream.status === 402 ? upstream.status : 502).json({
        ok: false, error: 'fish_tts_failed', upstreamStatus: upstream.status, detail
      });
    }

    // SSE 본문: "data: {json}" 줄마다 오디오 조각과 정렬(문장 시각) 스냅샷이 들어 있음
    const raw = await upstream.text();
    const audioParts = [];
    const chunks = new Map(); // chunk_seq → { offset, segments }
    let eventCount = 0;
    for (const line of raw.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue;
      let evt;
      try { evt = JSON.parse(line.slice(5).trim()); } catch (e) { continue; }
      if (!evt || typeof evt !== 'object') continue;
      eventCount++;
      if (evt.audio_base64) audioParts.push(Buffer.from(evt.audio_base64, 'base64'));
      if (evt.alignment && Array.isArray(evt.alignment.segments)) {
        chunks.set(Number(evt.chunk_seq) || 0, {
          offset: Number(evt.chunk_audio_offset_sec) || 0,
          segments: evt.alignment.segments
        });
      }
    }
    const audio = Buffer.concat(audioParts);
    const segments = [];
    [...chunks.keys()].sort((a, b) => a - b).forEach((seq) => {
      const c = chunks.get(seq);
      c.segments.forEach((s) => {
        const text = String(s.text || '');
        if (countable(text)) segments.push({ text, start: c.offset + Number(s.start), end: c.offset + Number(s.end) });
      });
    });
    if (audio.length === 0 || segments.length === 0) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(502).json({ ok: false, error: 'fish_no_alignment', eventCount, audioBytes: audio.length, segments: segments.length });
    }

    // 정렬 구간을 대본 문장에 배분: 글자 수 누적 비율로 각 문장의 끝 구간을 찾음
    const segChars = segments.map((s) => countable(s.text).length);
    const totalSeg = segChars.reduce((a, b) => a + b, 0);
    const lineChars = spoken.map((l) => countable(l).length);
    const totalLine = lineChars.reduce((a, b) => a + b, 0);
    const out = [];
    let segIdx = 0;
    let segCum = 0;
    let lineCum = 0;
    for (let i = 0; i < spoken.length; i++) {
      lineCum += lineChars[i];
      const target = (lineCum / totalLine) * totalSeg;
      const firstSeg = Math.min(segIdx, segments.length - 1);
      let lastSeg = firstSeg;
      while (segIdx < segments.length) {
        const next = segCum + segChars[segIdx];
        // 이 구간의 가운데가 목표 지점을 넘으면 다음 문장 몫으로 넘김 (각 문장은 최소 한 구간)
        if (segIdx > firstSeg && segCum + segChars[segIdx] / 2 > target) break;
        segCum = next;
        lastSeg = segIdx;
        segIdx++;
        if (i === spoken.length - 1) continue; // 마지막 문장은 남은 구간 전부
        if (segments.length - segIdx <= spoken.length - 1 - i) break; // 뒤 문장 몫을 남겨 둠
      }
      out.push({ start: segments[firstSeg].start, end: segments[lastSeg].end });
    }
    const monotonic = out.every((l, i) => l.end > l.start && (i === 0 || l.start >= out[i - 1].start));
    if (out.length !== spoken.length || !monotonic) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(502).json({ ok: false, error: 'fish_alignment_mismatch', lines: out, segments: segments.length });
    }

    const body = { ok: true, model: modelUsed, duration: segments[segments.length - 1].end, lines: out, audio_base64: audio.toString('base64') };
    if (input.debug === '1') {
      body.debug = { eventCount, segments, spoken, fullText };
    }
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).json(body);
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ ok: false, error: 'fish_tts_unreachable', detail: String(err && err.message) });
  }
};

// 사용량 계산·한도 (회원 서버가 켜져 있을 때만 동작)
const { withMeter } = require('../lib/server/meter');
const { consume } = require('../lib/server/usage');
module.exports = withMeter(handler, 'tts', (req) => {
  const input = scriptInput(req);
  const rawLines = readScriptLines(input);
  if (!rawLines) return 0;
  const google = googleVoiceModel(input.ref);
  if (google) {
    const lines = cleanScriptLines(rawLines);
    if (google === CHIRP_MODEL) {
      const text = new Set(lines.map(chirpNarrationText));
      return Array.from(text).reduce((total, line) => total + line.length, 0);
    }
    return googleScriptSections(lines).reduce((total, section) => total + section.units, 0);
  }
  return req.method === 'GET' ? rawLines.join('').replace(/\s+/g, ' ').length : 0;
}, (req, kind, units) => {
  const input = scriptInput(req);
  return consume(req, kind, units, { requirePro: personalVoice.isPersonal(input.ref) || (!googleVoiceModel(input.ref) && !usesAiry(input.provider)) });
});
