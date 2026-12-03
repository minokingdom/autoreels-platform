'use strict';
/**
 * Viral Issue & Global Translation Carousel Card News Engine (MVP)
 * - fetchSafeViralIssues(): real-time KR Google Trends & Science/Tech/Life RSS with strict politics/crime/scandal filter
 * - handleViralCardNews(): analyzes uploaded screenshot (Gemini Vision), public URL, or issue text into a
 *   Korean viral 5~10 slide carousel + copyright-safe per-slide English z-image prompts + IG caption & pinned comment
 */
const net = require('node:net');

const UNSAFE_TOPIC_RE = /(대통령|국회|총선|대선|탄핵|여당|야당|민주당|국민의힘|정치|선거|장관|검찰|특검|구속|체포|기소|재판|살인|폭행|성폭행|성범죄|성추행|음주운전|마약|도박|사망|자살|참사|테러|전쟁|미사일|폭격|불륜|이혼|학폭|갑질|논란|고소|고발|사기죄|횡령|배임|피의자|혐의|파업|시위|비하|조롱|저격)/i;
const CAUTION_TOPIC_RE = /(연예인|배우|가수|아이돌|유튜버|인플루언서|기업|브랜드|가격|부작용|효능|질병|암|치료|다이어트약|주식|코인|부동산)/i;

const FALLBACK_SAFE_ISSUES = [
  { title: '수면 부족이 뇌에 남기는 의외의 흔적 5가지', tag: '건강·생활', source: '추천 안전 이슈' },
  { title: '일본 편의점에서 한국인만 꼭 사온다는 의외의 품목', tag: '해외 화제', source: '추천 안전 이슈' },
  { title: '하루 커피 2잔, 시간대만 바꿔도 피로가 확 줄어드는 이유', tag: '생활 꿀팁', source: '추천 안전 이슈' },
  { title: 'AI가 2026년에 가장 먼저 바꾼 직장인 습관 TOP 5', tag: 'IT·트렌드', source: '추천 안전 이슈' },
  { title: '비행기 창가 vs 복도, 승무원이 실제로 고르는 명당 자리', tag: '여행·꿀팁', source: '추천 안전 이슈' },
  { title: '부자들이 아침 첫 30분에 절대 안 하는 행동 4가지', tag: '자기계발', source: '추천 안전 이슈' },
  { title: '냉장고에 넣으면 오히려 빨리 상하는 식재료 6가지', tag: '생활 팩트', source: '추천 안전 이슈' },
  { title: '해외에서 난리 난 3분 집중력 회복 타이머 법칙', tag: '해외 화제', source: '추천 안전 이슈' }
];

function decodeXml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSafeViralTopic(title) {
  const s = String(title || '').trim();
  if (!s || s.length < 2 || s.length > 90) return false;
  if (UNSAFE_TOPIC_RE.test(s)) return false;
  return true;
}

function assessIssueSafety(text) {
  const s = String(text || '').trim();
  if (!s) {
    return {
      level: 'safe',
      reason: '일반 정보·생활 주제입니다. 원본 사진 대신 새 이미지를 생성하면 저작권·중복 노출 걱정 없이 안전하게 올릴 수 있어요.'
    };
  }
  const riskMatch = UNSAFE_TOPIC_RE.exec(s);
  if (riskMatch) {
    return {
      level: 'risk',
      reason: `주의 키워드('${riskMatch[1]}')가 감지되었습니다. 정치·사건사고·연예인 부정 이슈는 인스타 계정 제한·명예훼손 위험이 높아 가벼운 생활·해외 화제 주제로 바꾸는 것을 권장합니다.`
    };
  }
  const cautionMatch = CAUTION_TOPIC_RE.exec(s);
  if (cautionMatch) {
    return {
      level: 'caution',
      reason: `'${cautionMatch[1]}' 관련 주제는 특정 인물 초상권·확인되지 않은 효능·단정적 표현을 피하고 객관적인 정보 위주로 표현하는 것이 안전합니다.`
    };
  }
  return {
    level: 'safe',
    reason: '계정 운영에 안전한 주제입니다. 캡처 원본 사진 대신 새 AI 이미지로 재창조하면 메타 오리지널리티(노출)와 저작권 모두 안전합니다.'
  };
}

async function fetchRssTitles(url, tag, limit = 8) {
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AutoReelsMaker/1.0)', 'Accept-Language': 'ko-KR,ko;q=0.9' },
      signal: AbortSignal.timeout(4500)
    });
    if (!resp.ok) return [];
    const xml = await resp.text();
    const out = [];
    const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
    let m;
    while ((m = itemRe.exec(xml)) !== null && out.length < limit) {
      const block = m[1];
      const tMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(block);
      const rawTitle = decodeXml(tMatch ? tMatch[1] : '')
        .replace(/\s*[-|]\s*[^-|]{2,26}$/, '')
        .trim();
      if (!isSafeViralTopic(rawTitle)) continue;
      if (out.some((x) => x.title === rawTitle)) continue;
      const trafficMatch = /<ht:approx_traffic[^>]*>([\s\S]*?)<\/ht:approx_traffic>/i.exec(block);
      const traffic = decodeXml(trafficMatch ? trafficMatch[1] : '');
      out.push({
        title: rawTitle.slice(0, 56),
        tag: traffic ? `${tag} · ${traffic}` : tag,
        source: 'live_rss'
      });
    }
    return out;
  } catch (_) {
    return [];
  }
}

async function fetchSafeViralIssues() {
  const [trendsKr, techKr, sciKr] = await Promise.all([
    fetchRssTitles('https://trends.google.com/trending/rss?geo=KR', '실시간', 8),
    fetchRssTitles('https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=ko&gl=KR&ceid=KR:ko', 'IT·테크', 6),
    fetchRssTitles('https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=ko&gl=KR&ceid=KR:ko', '과학·생활', 6)
  ]);

  const seen = new Set();
  const merged = [];
  const pushFrom = (arr, maxAdd, minLen = 2) => {
    let added = 0;
    for (const item of arr) {
      if (added >= maxAdd || merged.length >= 12) break;
      if (item.title.length < minLen) continue;
      const key = item.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
      added++;
    }
  };
  // 읽기 좋은 헤드라인(IT·테크, 과학·생활)을 앞쪽에 배치하고 실시간 급상승·추천 안전 이슈를 균형 있게 섞음
  pushFrom(techKr, 4, 8);
  pushFrom(sciKr, 3, 8);
  pushFrom(trendsKr, 3, 3);
  pushFrom(FALLBACK_SAFE_ISSUES, 12, 4);
  return {
    ok: true,
    updatedAt: new Date().toISOString(),
    liveCount: trendsKr.length + techKr.length + sciKr.length,
    items: merged
  };
}

function isPrivateOrBlockedHost(hostname) {
  const h = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === 'metadata.google.internal' || h === '169.254.169.254') return true;
  const ipType = net.isIP(h);
  if (ipType === 4) {
    const p = h.split('.').map(Number);
    if (p[0] === 10 || p[0] === 127 || p[0] === 0) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
  } else if (ipType === 6) {
    if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80') || h.startsWith('::ffff:127.')) return true;
  }
  return false;
}

async function fetchPublicArticleSummary(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(s)) return null;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (!['http:', 'https:'].includes(u.protocol) || isPrivateOrBlockedHost(u.hostname)) return null;
  try {
    const resp = await fetch(u.href, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(6000)
    });
    if (!resp.ok) return { url: u.href, title: '', text: '' };
    const finalHost = (() => { try { return new URL(resp.url).hostname; } catch { return u.hostname; } })();
    if (isPrivateOrBlockedHost(finalHost)) return null;
    const ctype = String(resp.headers.get('content-type') || '').toLowerCase();
    if (!ctype.includes('text/html') && !ctype.includes('application/xhtml')) return { url: u.href, title: '', text: '' };
    const html = (await resp.text()).slice(0, 140000);
    const meta = (name) => {
      const r1 = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([^"']+)["']`, 'i');
      const r2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${name}["']`, 'i');
      const m = r1.exec(html) || r2.exec(html);
      return m ? decodeXml(m[1]) : '';
    };
    const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const title = (meta('og:title') || meta('twitter:title') || decodeXml(titleTag ? titleTag[1] : '')).slice(0, 140);
    const desc = (meta('og:description') || meta('description') || meta('twitter:description')).slice(0, 400);
    const cleanedBody = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<header[\s\S]*?<\/header>/gi, ' ');
    const pTexts = [];
    const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
    let pm;
    while ((pm = pRe.exec(cleanedBody)) !== null && pTexts.join(' ').length < 1300) {
      const t = decodeXml(pm[1]);
      if (t.length >= 22) pTexts.push(t);
    }
    const text = [desc, ...pTexts].filter(Boolean).join('\n').slice(0, 1600);
    return { url: u.href, title, text };
  } catch (_) {
    return { url: u.href, title: '', text: '' };
  }
}

function extractBase64Jpeg(dataUrl) {
  const m = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(String(dataUrl || '').trim());
  if (!m) return '';
  if (m[1].length > 900000) return ''; // ~675KB 안전 상한
  return m[1];
}

function buildFallbackViralCarousel(topicText, slideCount) {
  const cleanTopic = String(topicText || '오늘 꼭 알아둘 화제 이슈').trim().slice(0, 36);
  const slides = [];
  for (let i = 0; i < slideCount; i++) {
    if (i === 0) {
      slides.push({
        role: 'cover',
        kicker: '화제 이슈',
        title: cleanTopic,
        body: '핵심만 30초 만에 훑어보기\n옆으로 넘겨 확인해 보세요',
        highlight: '밀어서 핵심 보기 →',
        imagePrompt: 'striking modern editorial lifestyle photograph, warm studio daylight, shallow depth of field, clean uncluttered background, vertical 3:4 magazine photography'
      });
    } else if (i === slideCount - 1) {
      slides.push({
        role: 'cta',
        kicker: '마무리',
        title: '여러분 생각은\n어떠신가요?',
        body: '나중에 다시 꺼내 보려면 저장해 두고\n여러분의 경험이나 의견을 댓글로 남겨 주세요.',
        highlight: '저장하고 친구에게 공유하기',
        imagePrompt: 'minimalist aesthetic desk scene with coffee cup and notebook in soft morning sunlight, clean calm composition, vertical 3:4 photography'
      });
    } else {
      slides.push({
        role: 'point',
        kicker: `POINT 0${i}`,
        title: `핵심 포인트 ${i}`,
        body: `${cleanTopic}에서 사람들이 가장 많이\n놓치고 지나가는 핵심 내용을 정리했습니다.`,
        highlight: '한 줄 핵심 체크포인트',
        imagePrompt: 'clean contemporary Korean lifestyle editorial photography, crisp natural light, subtle depth of field, vertical 3:4 composition'
      });
    }
  }
  return {
    detectedTopic: cleanTopic,
    sourceSummary: '입력하신 내용을 바탕으로 바이럴 카드뉴스 초안을 구성했습니다.',
    safety: assessIssueSafety(cleanTopic),
    slides,
    igCaption: `${cleanTopic}\n\n핵심만 ${slideCount}장으로 깔끔하게 정리했습니다.\n가장 인상 깊었던 장은 몇 번인가요? 댓글로 알려주세요!\n\n#카드뉴스 #트렌드 #화제이슈 #일상정보 #꿀팁 #저장각`,
    pinnedComment: '여러분은 이 내용 어떻게 보시나요? 경험이나 의견을 댓글로 남겨주세요!'
  };
}

async function handleViralCardNews(body, res, deps) {
  const { generateStudioJson, HUMAN_TONE_RULES } = deps;
  const rawTopic = String(body.topic || body.prompt || '').trim().slice(0, 300);
  const rawUrl = String(body.sourceUrl || '').trim().slice(0, 500);
  const rawText = String(body.sourceText || '').trim().slice(0, 2600);
  const tone = ['viral_issue', 'global_meme', 'life_tip'].includes(body.tone) ? body.tone : 'viral_issue';
  const slideCount = Math.max(5, Math.min(10, Math.floor(Number(body.slideCount || body.count) || 6)));
  const accountName = String(body.accountName || '').trim().slice(0, 40);
  const shotBase64 = extractBase64Jpeg(body.screenshotDataUrl);

  let urlText = '';
  let urlTitle = '';
  let effectiveUrl = rawUrl;
  if (!effectiveUrl && /^https?:\/\/\S+$/i.test(rawTopic)) {
    effectiveUrl = rawTopic;
  }
  if (effectiveUrl) {
    const fetched = await fetchPublicArticleSummary(effectiveUrl);
    if (fetched) {
      urlTitle = fetched.title || '';
      urlText = fetched.text || '';
    }
  }

  const hasAnyInput = Boolean(rawTopic || rawText || urlTitle || urlText || shotBase64);
  if (!hasAnyInput) {
    return res.status(400).json({ ok: false, message: '이슈 제목, 캡처 이미지, 또는 게시물 링크 중 하나를 입력해 주세요.' });
  }

  const combinedInputForSafety = [rawTopic, rawText, urlTitle, urlText].filter(Boolean).join(' ');
  const detSafety = assessIssueSafety(combinedInputForSafety);

  const toneGuide = tone === 'global_meme'
    ? '해외 바이럴 게시물·밈을 한국 독자가 바로 웃거나 공감하도록 자연스럽게 의역·현지화하세요. 직역 투 금지, 짧은 호흡과 반전 펀치라인 중심.'
    : tone === 'life_tip'
      ? '일상·건강·경제·IT 생활 꿀팁과 의외의 팩트를 숫자·비교·체크리스트로 깔끔하게 정리하세요. 저장하고 다시 꺼내 보게 만드세요.'
      : '인스타그램 캐러셀 조회수·저장·댓글이 폭발하는 화제 이슈 에디터 톤. 1장에서 강력한 호기심을 만들고, 2~N-1장에서 스토리·반전·의외의 사실을 리듬감 있게 풀고, 마지막 장에 댓글 토론 질문을 던지세요.';

  const sysPrompt = `당신은 대한민국 인스타그램 캐러셀(카드뉴스) 조회수·저장률 최상위 바이럴 에디터입니다.
제공된 ${shotBase64 ? '첨부 캡처 이미지(해외/국내 게시물)와 ' : ''}자료에서 핵심 스토리·흥미 포인트만 추출해, 한국 독자가 끝까지 넘겨보는 ${slideCount}장짜리 오리지널 한국어 카드뉴스로 재창조하세요.
${HUMAN_TONE_RULES}

[저작권 · 계정 안전 필수 규칙]
1. 원문 문장·계정명·워터마크를 그대로 베끼지 말고 한국어 오리지널 스토리로 완전히 재구성하세요.
2. 정치인 비하·조롱, 연예인 음주운전·스캔들, 범죄·폭력·확인되지 않은 루머가 포함되면 safety.level을 "risk"로 표시하고 중립적·안전한 표현으로 순화하세요.
3. 각 슬라이드의 imagePrompt는 원본 사진을 복제하지 않는 **완전히 새로운 영문 사진/일러스트 묘사**로 작성하세요:
   - 반드시 순수 영어만 사용 (한글/한자/일어 금지)
   - 글자·로고·자막·워터마크·말풍선·실존 연예인/정치인 얼굴 묘사 금지
   - 그 슬라이드 내용을 시각적으로 상징하는 고화질 에디토리얼 사진 또는 깔끔한 일러스트 장면을 구체적으로 묘사 (vertical 3:4 portrait framing)
4. 톤 가이드: ${toneGuide}

[출력 JSON 스키마 — 반드시 순수 JSON만 출력]
{
  "detectedTopic": "한눈에 꽂히는 한국어 이슈 제목 (24자 이내)",
  "sourceSummary": "원본 캡처/링크/주제에서 뽑은 핵심 요약 1줄 (55자 이내)",
  "safety": {
    "level": "safe | caution | risk",
    "reason": "저작권·계정 안전성 한 줄 진단 (한국어)"
  },
  "slides": [
    {
      "role": "cover | point | cta",
      "kicker": "짧은 상단 배지 (예: 해외 화제, 01, 반전, 정리 — 8자 이내)",
      "title": "시선을 멈추는 제목 (표지 22자 / 본문 18자 이내, 필요 시 \\n 줄바꿈 1회)",
      "body": "구체적이고 몰입감 있는 설명 (35~68자, \\n으로 2~3줄 나누기)",
      "highlight": "하단 핵심 한 줄 또는 다음 장 유도 (22자 이내)",
      "imagePrompt": "Pure English copyright-safe editorial scene prompt for this exact slide, clean uncluttered background, vertical 3:4 framing"
    }
  ],
  "igCaption": "인스타그램 업로드용 완성 본문 (첫 줄 훅 + 2~3줄 핵심 + 댓글 유도 질문 + 빈 줄 + 한국어 해시태그 8~10개)",
  "pinnedComment": "게시 직후 첫 댓글로 달아 대댓글을 유도하는 짧은 질문 1줄"
}`;

  const userMsg = [
    rawTopic && rawTopic !== effectiveUrl ? `입력 주제/메모: ${rawTopic}` : '',
    effectiveUrl ? `참고 URL: ${effectiveUrl}` : '',
    urlTitle ? `웹페이지 제목: ${urlTitle}` : '',
    urlText ? `웹페이지 추출 본문:\n${urlText}` : '',
    rawText ? `추가 원문/자료:\n${rawText}` : '',
    shotBase64 ? '첨부된 스크린샷 이미지의 외국어/한국어 텍스트와 핵심 맥락을 모두 읽어 한국어 오리지널 카드뉴스로 재구성해 주세요.' : '',
    `총 장수: 정확히 ${slideCount}장 (1장 cover, 2~${slideCount - 1}장 point, ${slideCount}장 cta)`,
    accountName ? `계정명: ${accountName}` : ''
  ].filter(Boolean).join('\n\n');

  const fallback = buildFallbackViralCarousel(urlTitle || (rawTopic !== effectiveUrl ? rawTopic : '') || '화제 이슈 총정리', slideCount);

  const normalize = (raw) => {
    const arr = Array.isArray(raw?.slides) ? raw.slides : [];
    if (arr.length < 3) return null;
    const slides = [];
    for (let i = 0; i < slideCount; i++) {
      const src = arr[i] || fallback.slides[i];
      const role = i === 0 ? 'cover' : (i === slideCount - 1 ? 'cta' : 'point');
      const rawImgPrompt = String(src.imagePrompt || fallback.slides[i].imagePrompt || '')
        .replace(/[가-힣ㄱ-ㅎㅏ-ㅣ\u4E00-\u9FFF\u3040-\u30FF]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      slides.push({
        role,
        kicker: String(src.kicker || fallback.slides[i].kicker).trim().slice(0, 20),
        title: String(src.title || fallback.slides[i].title).trim().slice(0, 60),
        body: String(src.body || fallback.slides[i].body).trim().slice(0, 190),
        highlight: String(src.highlight || fallback.slides[i].highlight || '').trim().slice(0, 48),
        imagePrompt: (rawImgPrompt.length >= 16 ? rawImgPrompt : fallback.slides[i].imagePrompt).slice(0, 420)
      });
    }
    const aiLevel = ['safe', 'caution', 'risk'].includes(raw?.safety?.level) ? raw.safety.level : 'safe';
    const rank = { safe: 0, caution: 1, risk: 2 };
    const finalLevel = rank[detSafety.level] >= rank[aiLevel] ? detSafety.level : aiLevel;
    const finalReason = rank[detSafety.level] >= rank[aiLevel]
      ? detSafety.reason
      : String(raw?.safety?.reason || detSafety.reason).trim().slice(0, 180);

    return {
      detectedTopic: String(raw?.detectedTopic || fallback.detectedTopic).trim().slice(0, 60),
      sourceSummary: String(raw?.sourceSummary || fallback.sourceSummary).trim().slice(0, 160),
      safety: { level: finalLevel, reason: finalReason },
      slides,
      igCaption: String(raw?.igCaption || fallback.igCaption).trim().slice(0, 2000),
      pinnedComment: String(raw?.pinnedComment || fallback.pinnedComment).trim().slice(0, 200)
    };
  };

  const shots = shotBase64 ? [shotBase64] : [];
  const { result, provider } = await generateStudioJson(body, sysPrompt, userMsg, normalize, shots);
  const out = result || fallback;
  return res.status(200).json({
    ok: true,
    provider,
    ...out
  });
}

module.exports = {
  fetchSafeViralIssues,
  handleViralCardNews,
  assessIssueSafety
};
