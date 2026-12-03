/**
 * AutoReelsMaker Shorts Suite Server Module
 * - handleAnimeShorts: Animated info-shorts script + consistent character sheet + per-cut no-text illustration prompts
 * - handleMultilangPack: 1-shot KO/EN/JA translation & cultural adaptation of current script + upload copy
 */

const ANIME_STYLES = {
  cartoon_mascot: {
    label: '2D 카툰 마스코트 (유튜브 인기)',
    en: 'charming 2D editorial cartoon illustration, thick crisp black ink outlines, vibrant flat-plus-cel shading, expressive cute anthropomorphic mascot character with big smiling cartoon eyes, rich lively city or story backdrop, viral YouTube explainer animation style'
  },
  stickman: {
    label: '졸라맨 · 2D 스틱맨',
    en: 'clean viral YouTube explainer 2D stickman cartoon illustration, bold hand-drawn black ink outlines on crisp off-white and soft pastel tinted paper background, expressive funny stick-figure character acting out the scene with clear visual props'
  },
  whiteboard: {
    label: '화이트보드 흑백 스케치',
    en: 'minimalist monochrome editorial doodle illustration, clean black marker ink line drawing on bright clean off-white canvas with subtle warm gray shading and one minimal accent color, clever visual storytelling sketch'
  },
  webtoon: {
    label: '한국 웹툰 (셀 셰이딩)',
    en: 'premium Korean Naver Webtoon manhwa key visual, ultra-clean crisp ink lineart, polished anime cel-shading, rich atmospheric lighting, expressive handsome/pretty stylized character design, studio quality digital illustration'
  },
  minimal_char: {
    label: '미니멀 귀여운 캐릭터',
    en: 'high-craft modern YouTube Shorts 2D explainer animation frame, adorable stylized minimalist character with clean thick outlines, bold harmonious pastel color blocking, crisp studio vector-like illustration finish'
  },
  ghibli: {
    label: '따뜻한 2D 감성 애니',
    en: 'theatrical Japanese 2D anime feature film still in Studio Ghibli and Makoto Shinkai aesthetic, lush hand-painted watercolor gouache backgrounds, luminous golden hour rim light, charming expressive anime character'
  },
  pixar3d: {
    label: '3D 픽사 시네마틱',
    en: 'Pixar and Disney feature animation 3D film still, ultra-detailed stylized 3D character render with expressive glossy eyes, soft subsurface skin shading, cinematic warm rim lighting, dreamy shallow depth of field'
  }
};

function koreanCharacterToEnglish(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (!/[가-힣]/.test(s)) return s;
  const parts = [];
  // 성별 (절대 누락 금지)
  if (/여자|여성|여교수|여의사|여대생|엄마|어머니|아줌마|할머니|소녀|언니|누나|아내|여직원/.test(s)) parts.push('Korean female woman');
  else if (/남자|남성|남교수|남의사|남대생|아빠|아버지|아저씨|할아버지|소년|오빠|형|남편|남직원/.test(s)) parts.push('Korean male man');
  // 연령대
  const ageMatch = /(\d{2})\s*대/.exec(s);
  if (ageMatch) parts.push(`in their ${ageMatch[1]}s`);
  else if (/할머니|할아버지|노인|시니어/.test(s)) parts.push('elderly in their 60s-70s');
  else if (/어린이|아이|초등/.test(s)) parts.push('young child');
  else if (/중학생|고등학생|청소년/.test(s)) parts.push('teenager');
  // 직업/역할/마스코트
  if (/교수|강사|박사|선생님|교사/.test(s)) parts.push('university professor wearing smart tailored blazer, intelligent warm expression');
  if (/의사|한의사|약사/.test(s)) parts.push('medical doctor wearing crisp white lab coat');
  if (/직장인|회사원|대표|사장|CEO|사업가/i.test(s)) parts.push('polished business professional in modern suit');
  if (/학생|대학생/.test(s)) parts.push('friendly university student in casual knitwear');
  if (/요리사|셰프/.test(s)) parts.push('friendly chef in crisp apron');
  if (/트레이너|운동|헬스/.test(s)) parts.push('athletic fitness coach in sporty wear');
  if (/돈|달러|지폐|코인/.test(s)) parts.push('cute anthropomorphic smiling dollar bill mascot character with cartoon arms and legs');
  if (/졸라맨|스틱맨/.test(s)) parts.push('expressive minimalist 2D stick-figure cartoon character');
  if (/고양이/.test(s)) parts.push('cute stylized cartoon cat mascot character');
  if (/강아지|개/.test(s)) parts.push('cute stylized cartoon dog mascot character');
  // 외형 디테일
  if (/안경/.test(s)) parts.push('wearing stylish glasses');
  if (/단발/.test(s)) parts.push('with neat shoulder-length bob hair');
  if (/긴\s*머리|장발/.test(s)) parts.push('with long flowing hair');
  if (/후드/.test(s)) parts.push('wearing a clean navy hoodie');
  if (/정장|수트|자켓|블레이저/.test(s)) parts.push('wearing a sharp tailored blazer');
  if (/미소|웃는|친근/.test(s)) parts.push('friendly warm smile');
  // 영문 단어 보존
  const engTokens = s.replace(/[가-힣ㄱ-ㅎㅏ-ㅣ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (engTokens && /[A-Za-z]{2,}/.test(engTokens)) parts.push(engTokens);
  return parts.length ? parts.join(', ') : 'expressive Korean character';
}

function sanitizeIllustrationPrompt(rawPrompt) {
  let clean = String(rawPrompt || '').trim();
  if (/[가-힣]/.test(clean)) {
    const koHint = koreanCharacterToEnglish(clean);
    clean = clean.replace(/[가-힣ㄱ-ㅎㅏ-ㅣ\u4E00-\u9FFF\u3040-\u30FF]+/g, ' ');
    if (koHint) clean = `${koHint}, ${clean}`;
  } else {
    clean = clean.replace(/[\u4E00-\u9FFF\u3040-\u30FF]+/g, ' ');
  }
  // Strip negative phrases ("no text", "no watermark", "no speech bubbles") that can trigger artifacts in diffusion models
  clean = clean.replace(/\b(?:no|without|zero|avoid|never)\s+(?:any\s+)?(?:text|letters?|words?|captions?|subtitles?|watermarks?|logos?|speech\s+bubbles?|dialogue\s+boxes?|signage|signs?)(?:\s*(?:,|and|or)\s*(?:text|letters?|words?|captions?|subtitles?|watermarks?|logos?|speech\s+bubbles?|dialogue\s+boxes?|signage|signs?))*/gi, ' ');
  clean = clean.replace(/\s*,\s*(?:,\s*)+/g, ', ').replace(/\s+/g, ' ').replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '').trim();
  const suffix = ', pure wordless visual storytelling art, clean uncluttered background surfaces, vibrant high-resolution masterpiece animated film frame, vertical 9:16 portrait composition';
  return (clean.slice(0, 880) + suffix).slice(0, 1000);
}

async function generateGeminiNativeIllustration(geminiKey, prompt, aspectRatio, referenceImageDataUrl, modelList) {
  const models = Array.isArray(modelList) && modelList.length ? modelList : ['gemini-3-pro-image-preview', 'gemini-2.5-flash-image'];
  const parts = [];
  const refMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(referenceImageDataUrl || '').trim());
  if (refMatch && refMatch[2].length < 400000) {
    parts.push({ inlineData: { mimeType: refMatch[1] === 'image/jpg' ? 'image/jpeg' : refMatch[1], data: refMatch[2] } });
    parts.push({
      text: `Draw the NEXT scene in this animated short story while keeping the EXACT same main character (identical face, hairstyle, clothing colors, proportions, and illustration art style) from the attached reference image. Keep the entire artwork completely wordless with smooth clean backgrounds (zero letters, zero speech bubbles, zero captions). Scene description: ${prompt}`
    });
  } else {
    parts.push({
      text: `Create a high-resolution, studio-quality vertical 9:16 animated illustration frame. Keep the entire artwork completely wordless with clean surfaces (zero letters, zero speech bubbles, zero UI). Scene description: ${prompt}`
    });
  }

  for (const model of models) {
    try {
      const generationConfig = {
        responseModalities: ['IMAGE', 'TEXT'],
        imageConfig: { aspectRatio: aspectRatio === '1:1' ? '1:1' : '9:16' }
      };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig
        })
      });
      if (!r.ok) continue;
      const d = await r.json().catch(() => null);
      const candParts = d?.candidates?.[0]?.content?.parts || [];
      const imgPart = candParts.find((p) => p?.inlineData?.data && /^image\//i.test(p.inlineData.mimeType || ''));
      if (imgPart) {
        return {
          dataUrl: `data:${imgPart.inlineData.mimeType};base64,${imgPart.inlineData.data}`,
          engine: model
        };
      }
    } catch (_) {}
  }
  return null;
}

async function generateOpenAiIllustration(openaiKey, prompt, aspectRatio) {
  try {
    const r = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
      signal: AbortSignal.timeout(28000),
      body: JSON.stringify({
        model: 'gpt-image-1',
        prompt,
        size: aspectRatio === '1:1' ? '1024x1024' : '1024x1536',
        quality: 'high'
      })
    });
    if (!r.ok) return null;
    const d = await r.json().catch(() => null);
    const b64 = d?.data?.[0]?.b64_json;
    if (b64) return { dataUrl: `data:image/png;base64,${b64}`, engine: 'gpt-image-1' };
  } catch (_) {}
  return null;
}

async function generateKieIllustration(kieKey, prompt, aspectRatio) {
  const headers = { Authorization: `Bearer ${kieKey}`, 'Content-Type': 'application/json' };
  const ar = aspectRatio === '1:1' ? '1:1' : '9:16';
  // PRO 전용 최상위 일러스트 모델만 사용 (저화질 z-image 제외)
  const candidates = [
    { model: 'nano-banana-pro', input: { prompt, aspect_ratio: ar, output_format: 'png', resolution: '2K' } },
    { model: 'nano-banana-pro', input: { prompt, aspect_ratio: ar, output_format: 'png', resolution: '1K' } },
    { model: 'google/imagen4', input: { prompt, aspect_ratio: ar } },
    { model: 'flux-2/pro-text-to-image', input: { prompt, aspect_ratio: ar, resolution: '1K' } }
  ];

  for (const spec of candidates) {
    try {
      const created = await fetch('https://api.kie.ai/api/v1/jobs/createTask', {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify(spec)
      });
      const task = await created.json().catch(() => null);
      if (!created.ok || Number(task?.code) !== 200 || !task?.data?.taskId) continue;
      const started = Date.now();
      while (Date.now() - started < 34000) {
        await new Promise((resolve) => setTimeout(resolve, 2200));
        const poll = await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(task.data.taskId)}`, {
          headers,
          signal: AbortSignal.timeout(7000)
        });
        const info = await poll.json().catch(() => null);
        if (!poll.ok || Number(info?.code) !== 200) break;
        if (info?.data?.state === 'fail') break;
        if (info?.data?.state !== 'success') continue;
        const result = info.data.response || JSON.parse(info.data.resultJson || '{}');
        const rawUrl = result?.resultUrls?.[0] || result?.url || '';
        if (!rawUrl) break;
        const url = new URL(rawUrl);
        if (url.protocol !== 'https:' || url.username || url.password || url.port) break;
        const img = await fetch(url.href, { signal: AbortSignal.timeout(9000), redirect: 'follow' });
        const mime = (img.headers.get('content-type') || '').split(';')[0].toLowerCase();
        if (!img.ok || !['image/png', 'image/jpeg', 'image/webp'].includes(mime)) break;
        const chunks = [];
        let size = 0;
        for await (const chunk of img.body) {
          size += chunk.length;
          if (size > 4000000) { size = 0; break; }
          chunks.push(Buffer.from(chunk));
        }
        if (!size) break;
        return {
          dataUrl: `data:${mime};base64,${Buffer.concat(chunks).toString('base64')}`,
          engine: spec.model
        };
      }
    } catch (_) {}
  }
  return null;
}

async function generateHighQualityIllustration({ prompt, aspectRatio = '9:16', referenceImageDataUrl = '', index = 0, qualityMode = 'kie_pro' }) {
  const cleanPrompt = sanitizeIllustrationPrompt(prompt);
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  const openaiKey = String(process.env.OPENAI_API_KEY || '').trim();
  const kieKey = String(process.env.KIE_API_KEY || '').trim();
  const qMode = ['flash', 'kie_pro', 'pro'].includes(qualityMode) ? qualityMode : 'kie_pro';

  if (qMode === 'flash') {
    if (geminiKey) {
      const g = await generateGeminiNativeIllustration(geminiKey, cleanPrompt, aspectRatio, referenceImageDataUrl, ['gemini-2.5-flash-image']);
      if (g?.dataUrl) return { ok: true, image: { index, dataUrl: g.dataUrl, engine: g.engine } };
    }
    if (kieKey) {
      const k = await generateKieIllustration(kieKey, cleanPrompt, aspectRatio);
      if (k?.dataUrl) return { ok: true, image: { index, dataUrl: k.dataUrl, engine: k.engine } };
    }
  } else if (qMode === 'kie_pro') {
    // Kie.ai nano-banana-pro (Gemini 3 Pro Image 동일 모델, 약 33% 저렴 · 장당 $0.09)
    if (kieKey) {
      const k = await generateKieIllustration(kieKey, cleanPrompt, aspectRatio);
      if (k?.dataUrl) return { ok: true, image: { index, dataUrl: k.dataUrl, engine: `kie/${k.engine}` } };
    }
    if (geminiKey) {
      const g = await generateGeminiNativeIllustration(geminiKey, cleanPrompt, aspectRatio, referenceImageDataUrl, ['gemini-3-pro-image-preview', 'gemini-2.5-flash-image']);
      if (g?.dataUrl) return { ok: true, image: { index, dataUrl: g.dataUrl, engine: g.engine } };
    }
  } else {
    // pro: Google Gemini 3 Pro Image (1컷 레퍼런스 캐릭터 고정) -> Kie nano-banana-pro -> OpenAI gpt-image-1
    if (geminiKey) {
      const g = await generateGeminiNativeIllustration(geminiKey, cleanPrompt, aspectRatio, referenceImageDataUrl, ['gemini-3-pro-image-preview', 'gemini-2.5-flash-image']);
      if (g?.dataUrl) return { ok: true, image: { index, dataUrl: g.dataUrl, engine: g.engine } };
    }
    if (kieKey) {
      const k = await generateKieIllustration(kieKey, cleanPrompt, aspectRatio);
      if (k?.dataUrl) return { ok: true, image: { index, dataUrl: k.dataUrl, engine: `kie/${k.engine}` } };
    }
  }

  if (openaiKey) {
    const o = await generateOpenAiIllustration(openaiKey, cleanPrompt, aspectRatio);
    if (o?.dataUrl) return { ok: true, image: { index, dataUrl: o.dataUrl, engine: o.engine } };
  }
  return { ok: false, image: null, error: 'illustration_generation_failed' };
}

async function callJsonLlm(sysPrompt, userMsg, { parseJsonLoose, readKieStream, timeoutMs = 24000, temperature = 0.75 }) {
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  const kieKey = String(process.env.KIE_API_KEY || '').trim();
  const openaiKey = String(process.env.OPENAI_API_KEY || '').trim();
  const geminiModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const openaiModel = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const kieModels = ['gemini-2.5-flash', 'gemini-3-flash'];

  if (geminiKey) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userMsg }] }],
          generationConfig: { temperature, responseMimeType: 'application/json' }
        })
      });
      if (r.ok) {
        const d = await r.json();
        const parsed = parseJsonLoose(d?.candidates?.[0]?.content?.parts?.[0]?.text || '');
        if (parsed) return parsed;
      }
    } catch (_) {}
  }

  if (kieKey) {
    for (const m of kieModels) {
      try {
        const r = await fetch(`https://api.kie.ai/${encodeURIComponent(m)}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${kieKey}` },
          signal: AbortSignal.timeout(timeoutMs),
          body: JSON.stringify({
            stream: true,
            reasoning_effort: 'low',
            messages: [
              { role: 'system', content: [{ type: 'text', text: sysPrompt }] },
              { role: 'user', content: [{ type: 'text', text: userMsg }] }
            ]
          })
        });
        if (r.ok) {
          const { text } = await readKieStream(r);
          const parsed = parseJsonLoose(text);
          if (parsed) return parsed;
        }
      } catch (_) {}
    }
  }

  if (openaiKey) {
    try {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model: openaiModel,
          temperature,
          response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userMsg }]
        })
      });
      if (r.ok) {
        const d = await r.json();
        const parsed = parseJsonLoose(d?.choices?.[0]?.message?.content || '');
        if (parsed) return parsed;
      }
    } catch (_) {}
  }

  return null;
}

function clip(v, n) {
  return String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
}

async function handleAnimeShorts(body, res, deps) {
  const topic = clip(body.topic || body.prompt, 100);
  if (!topic) return res.status(400).json({ ok: false, message: '주제 키워드를 입력해 주세요.' });

  const styleKey = Object.hasOwn(ANIME_STYLES, body.style) ? body.style : 'cartoon_mascot';
  const styleInfo = ANIME_STYLES[styleKey];
  const characterHintRaw = clip(body.character || '', 120);
  const characterHintEn = koreanCharacterToEnglish(characterHintRaw);
  const lang = ['en', 'ja'].includes(body.lang) ? body.lang : 'ko';
  const targetDuration = Math.max(6, Math.min(90, Math.round(Number(body.targetDuration) || 30)));
  const cutCount = Math.max(4, Math.min(8, Math.floor(Number(body.cutCount) || 6)));

  const langRule = lang === 'en'
    ? 'Write cutCaptions, ttsLines, ytTitle, ytDescription, pinnedComment, and thumbnailHook in punchy natural English for YouTube Shorts.'
    : lang === 'ja'
      ? 'cutCaptions, ttsLines, ytTitle, ytDescription, pinnedComment, thumbnailHook を自然な日本語のYouTubeショート口調で書いてください。'
      : 'cutCaptions, ttsLines, ytTitle, ytDescription, pinnedComment, thumbnailHook을 모두 몰입감 있는 자연스러운 한국어 구어체로 작성하세요.';

  const sysPrompt = `You are a viral animated explainer YouTube Shorts director.
Produce a ${cutCount}-cut animated information Shorts package as STRICT JSON ONLY.
${lang === 'ko' && deps.HUMAN_TONE_RULES ? deps.HUMAN_TONE_RULES : ''}
${langRule}

[Storytelling Rules]
- Cut 1 (0~2s Hook): Surprising counter-intuitive fact or irresistible curiosity hook that stops scrolling immediately.
- Cuts 2..${cutCount - 1}: Concrete, practical, memorable insights (1 clear insight per cut, smooth storytelling flow).
- Cut ${cutCount} (Outro CTA): Memorable punchline + natural follow/save CTA.
- cutCaptions: array of ${cutCount} short on-screen captions (max 24 chars each).
- ttsLines: array of ${cutCount} smooth narration sentences (max 46 chars each).
- characterSheet: ONE concise English visual description (30~45 words) of the SINGLE recurring protagonist (STRICTLY matching the user's requested gender, age, role, hair, and outfit in English!) matching this art style: "${styleInfo.en}".
- sceneImagePrompts: array of ${cutCount} vivid English vertical 9:16 animated film scene prompts. EVERY prompt MUST explicitly state the protagonist's EXACT gender, age, hairstyle, and outfit from characterSheet in a distinct pose, expressive emotion, camera angle, lighting, and storytelling environment matching that cut's story. Do NOT include any negative words like "no text" or depict signs/books/screens — describe pure visual storytelling and smooth clean backgrounds.
- thumbnailHook: bold 2~4 word click-worthy thumbnail headline (max 18 chars).
- ytTitle: viral YouTube Shorts title (max 50 chars, include #shorts).
- ytDescription: 2~3 engaging lines + 4~5 relevant hashtags.
- pinnedComment: engaging question to drive comments.

Output PURE JSON ONLY:
{"characterSheet":"","cutCaptions":[],"ttsLines":[],"sceneImagePrompts":[],"thumbnailHook":"","ytTitle":"","ytDescription":"","pinnedComment":""}`;

  const userMsg = [
    `Topic: ${topic}`,
    `Art Style: ${styleInfo.label} (${styleInfo.en})`,
    characterHintRaw ? `MANDATORY Protagonist Character (translate accurately to English and NEVER change gender/age): ${characterHintRaw} (${characterHintEn})` : 'Character preference: friendly relatable protagonist fitting the topic and art style',
    `Target Duration: ~${targetDuration} seconds across ${cutCount} cuts (pace ttsLines so total spoken narration fits ~${targetDuration}s naturally)`
  ].join('\n');

  const parsed = await callJsonLlm(sysPrompt, userMsg, deps);

  const fallbackChar = characterHintEn
    ? `${styleInfo.en}, consistent recurring protagonist: ${characterHintEn}, same face, gender, age, hair and outfit across every scene`
    : `${styleInfo.en}, consistent recurring friendly protagonist fitting ${topic}, expressive eyes and clear iconic silhouette`;

  const fallbackCuts = lang === 'en'
    ? [
        `Nobody tells you this about ${topic}`,
        'First, look at the hidden habit behind it',
        'Most people quit right before the tipping point',
        'Change just one tiny step starting today',
        'Within weeks, the compounding becomes obvious',
        'Save this and try step one tonight'
      ]
    : lang === 'ja'
      ? [
          `${topic}、実は9割が誤解してます`,
          'まず見落としがちな最初のポイント',
          '結果が出る人だけが守る小さな習慣',
          '今日から変えられる一番カンタンな行動',
          '続けるほど差が開く仕組みとは',
          '保存して今日から1つ試してみて'
        ]
      : [
          `${topic}, 대부분 여기서 막힙니다`,
          '첫째, 겉으로 안 보이는 핵심 습관부터 다릅니다',
          '보통 사람들은 딱 이 지점에서 포기합니다',
          '오늘부터 딱 한 가지만 반대로 바꿔 보세요',
          '작은 차이가 몇 주 뒤 큰 결과로 벌어집니다',
          '저장해 두고 오늘 바로 하나만 실천해 보세요'
        ];

  const fallbackScenes = [
    'close-up surprised reaction looking toward glowing abstract idea lightbulb in dark room',
    'medium shot holding notebook in cozy modern desk setup, curious focused expression',
    'wide shot standing at a fork in a glowing city street at twilight, thoughtful pose',
    'dynamic over-the-shoulder shot taking decisive first step on bright stairs',
    'warm sunlit window scene smiling confidently with rising golden light particles',
    'cheerful medium close-up giving confident thumbs up with clean soft backdrop'
  ];

  const cutCaptions = Array.isArray(parsed?.cutCaptions) && parsed.cutCaptions.length >= 4
    ? parsed.cutCaptions.slice(0, cutCount).map((s) => clip(s, 36)).filter(Boolean)
    : fallbackCuts.slice(0, cutCount);
  const ttsLines = Array.isArray(parsed?.ttsLines) && parsed.ttsLines.length >= cutCaptions.length
    ? parsed.ttsLines.slice(0, cutCaptions.length).map((s) => clip(s, 90))
    : cutCaptions.slice();
  const characterSheet = clip(parsed?.characterSheet || fallbackChar, 320);

  const rawPrompts = Array.isArray(parsed?.sceneImagePrompts) && parsed.sceneImagePrompts.length >= cutCaptions.length
    ? parsed.sceneImagePrompts.slice(0, cutCaptions.length)
    : cutCaptions.map((_, idx) => `${characterSheet}, ${fallbackScenes[idx % fallbackScenes.length]}`);

  const sceneImagePrompts = rawPrompts.map((p, idx) => {
    const clean = clip(p, 460);
    return `${clean || `${characterSheet}, ${fallbackScenes[idx % fallbackScenes.length]}`}, ${styleInfo.en}`;
  });

  const data = {
    topic,
    style: styleKey,
    styleLabel: styleInfo.label,
    lang,
    characterSheet,
    cutCaptions,
    ttsLines,
    sceneImagePrompts,
    thumbnailHook: clip(parsed?.thumbnailHook || cutCaptions[0] || topic, 26),
    ytTitle: clip(parsed?.ytTitle || `${topic} #shorts`, 75),
    ytDescription: String(parsed?.ytDescription || `${topic}\n\n#shorts #정보쇼츠 #애니메이션쇼츠`).trim().slice(0, 600),
    pinnedComment: String(parsed?.pinnedComment || (lang === 'en' ? 'Which tip surprised you most? Drop a comment below!' : lang === 'ja' ? '一番気になったポイントはどれですか？コメントで教えてください！' : '가장 와닿았던 포인트는 몇 번째였나요? 댓글로 남겨 주세요!')).trim().slice(0, 400)
  };

  return res.status(200).json({ ok: true, mode: 'anime-shorts', data });
}

async function handleMultilangPack(body, res, deps) {
  const srcCaptions = Array.isArray(body.cutCaptions) ? body.cutCaptions.map((s) => clip(s, 80)).filter(Boolean) : [];
  const srcTts = Array.isArray(body.ttsLines) ? body.ttsLines.map((s) => clip(s, 140)) : srcCaptions;
  if (!srcCaptions.length) {
    return res.status(400).json({ ok: false, message: '먼저 대본을 작성한 뒤 다국어 팩을 만들어 주세요.' });
  }
  const cutCount = srcCaptions.length;
  const srcMeta = {
    ytTitle: clip(body.ytTitle || srcCaptions[0] || '', 80),
    ytDescription: String(body.ytDescription || '').trim().slice(0, 600),
    pinnedComment: String(body.pinnedComment || '').trim().slice(0, 400),
    thumbnailHook: clip(body.thumbnailHook || srcCaptions[0] || '', 30)
  };

  const sysPrompt = `You are a native multilingual YouTube Shorts localization producer (Korean, English, Japanese).
Adapt the given ${cutCount}-cut short-form script and upload metadata into ALL THREE languages: "ko", "en", and "ja".
Rules:
- Keep EXACTLY ${cutCount} items in cutCaptions and ${cutCount} items in ttsLines for EACH language ("ko", "en", "ja").
- Do NOT translate literally; localize naturally so each version feels written by a native creator in Korea, the US, and Japan.
- Keep cutCaptions concise (max 26 chars for ko/ja, max 42 chars for en) and ttsLines natural to speak aloud.
- Include ytTitle (with #shorts), ytDescription, pinnedComment, and thumbnailHook for each language.
Output STRICT JSON ONLY:
{"ko":{"cutCaptions":[],"ttsLines":[],"ytTitle":"","ytDescription":"","pinnedComment":"","thumbnailHook":""},"en":{"cutCaptions":[],"ttsLines":[],"ytTitle":"","ytDescription":"","pinnedComment":"","thumbnailHook":""},"ja":{"cutCaptions":[],"ttsLines":[],"ytTitle":"","ytDescription":"","pinnedComment":"","thumbnailHook":""}}`;

  const userMsg = JSON.stringify({
    cutCaptions: srcCaptions,
    ttsLines: srcTts.slice(0, cutCount),
    meta: srcMeta
  });

  const parsed = await callJsonLlm(sysPrompt, userMsg, { ...deps, timeoutMs: 28000, temperature: 0.6 });
  if (!parsed || (!parsed.ko && !parsed.en && !parsed.ja)) {
    return res.status(200).json({ ok: false, message: '다국어 번역을 만들지 못했어요. 잠시 후 다시 시도해 주세요.' });
  }

  const normalizeLang = (obj, fallbackObj) => {
    const caps = Array.isArray(obj?.cutCaptions) && obj.cutCaptions.length >= cutCount
      ? obj.cutCaptions.slice(0, cutCount).map((s) => clip(s, 60))
      : fallbackObj.cutCaptions;
    const tts = Array.isArray(obj?.ttsLines) && obj.ttsLines.length >= cutCount
      ? obj.ttsLines.slice(0, cutCount).map((s) => clip(s, 140))
      : caps;
    return {
      cutCaptions: caps,
      ttsLines: tts,
      ytTitle: clip(obj?.ytTitle || fallbackObj.ytTitle, 90),
      ytDescription: String(obj?.ytDescription || fallbackObj.ytDescription || '').trim().slice(0, 700),
      pinnedComment: String(obj?.pinnedComment || fallbackObj.pinnedComment || '').trim().slice(0, 500),
      thumbnailHook: clip(obj?.thumbnailHook || caps[0] || fallbackObj.thumbnailHook, 32)
    };
  };

  const baseFallback = { cutCaptions: srcCaptions, ttsLines: srcTts.slice(0, cutCount), ...srcMeta };
  const pack = {
    ko: normalizeLang(parsed.ko, baseFallback),
    en: normalizeLang(parsed.en, baseFallback),
    ja: normalizeLang(parsed.ja, baseFallback)
  };

  return res.status(200).json({ ok: true, mode: 'multilang-pack', pack });
}

async function handleAnimePrompts(body, res, deps) {
  const captions = Array.isArray(body.cutCaptions) ? body.cutCaptions.map((s) => clip(s, 90)).filter(Boolean) : [];
  const topic = clip(body.topic || captions[0] || '', 100);
  if (!captions.length && !topic) {
    return res.status(400).json({ ok: false, message: '먼저 대본을 작성한 뒤 일러스트를 생성해 주세요.' });
  }
  const cutCount = Math.max(1, Math.min(10, captions.length || Number(body.cutCount) || 6));
  const styleKey = Object.hasOwn(ANIME_STYLES, body.style) ? body.style : 'cartoon_mascot';
  const styleInfo = ANIME_STYLES[styleKey];
  const characterHintRaw = clip(body.character || '', 140);
  const characterHintEn = koreanCharacterToEnglish(characterHintRaw);

  const sysPrompt = `You are an animation art director creating visual storyboards for a ${cutCount}-cut vertical 9:16 YouTube Short.
Given the finalized cut captions, design ONE consistent protagonist character sheet and ${cutCount} vivid English visual scene prompts matching each cut in exact order.
Rules:
- characterSheet: ONE concise English description (30~45 words) of the SINGLE recurring protagonist (STRICTLY preserving the user's exact requested gender, age, role, hair, and outfit in English!) matching this art style: "${styleInfo.en}".
- sceneImagePrompts: array of EXACTLY ${cutCount} English vertical 9:16 animated film scene prompts. EVERY prompt MUST explicitly repeat that protagonist's EXACT gender, age, hair, and outfit in a distinct pose, emotion, camera angle, and environment matching that cut's story. Do NOT include any negative words like "no text" or depict signs/books/screens — describe pure visual storytelling and smooth uncluttered backgrounds.
Output STRICT JSON ONLY: {"characterSheet":"","sceneImagePrompts":[]}`;

  const userMsg = [
    `Topic: ${topic}`,
    `Art Style: ${styleInfo.label} (${styleInfo.en})`,
    characterHintRaw ? `MANDATORY Protagonist Character (NEVER change gender/age): ${characterHintRaw} (${characterHintEn})` : 'Character preference: friendly relatable protagonist fitting the story and art style',
    `Cut Captions (${cutCount}):\n${(captions.length ? captions : [topic]).map((c, i) => `${i + 1}. ${c}`).join('\n')}`
  ].join('\n');

  const parsed = await callJsonLlm(sysPrompt, userMsg, deps);
  const fallbackChar = characterHintEn
    ? `${styleInfo.en}, consistent recurring protagonist: ${characterHintEn}, same gender, age, face, hair and outfit across every scene`
    : `${styleInfo.en}, consistent recurring expressive protagonist fitting the story`;
  const characterSheet = clip(parsed?.characterSheet || fallbackChar, 320);
  const fallbackAngles = [
    'expressive close-up reaction with warm dramatic lighting',
    'medium shot demonstrating the key point with confident gesture',
    'dynamic three-quarter angle in atmospheric modern setting',
    'thoughtful wide shot with glowing golden particles',
    'energetic over-the-shoulder action frame',
    'cheerful warm sunlit portrait smiling toward viewer'
  ];
  const rawPrompts = Array.isArray(parsed?.sceneImagePrompts) && parsed.sceneImagePrompts.length >= cutCount
    ? parsed.sceneImagePrompts.slice(0, cutCount)
    : Array.from({ length: cutCount }, (_, i) => `${characterSheet}, ${fallbackAngles[i % fallbackAngles.length]}`);
  const sceneImagePrompts = rawPrompts.map((p, idx) => {
    const base = clip(p, 420) || `${characterSheet}, ${fallbackAngles[idx % fallbackAngles.length]}`;
    // Guarantee the translated character gender/role anchor is present in every cut prompt
    const anchor = characterHintEn && !base.toLowerCase().includes(characterHintEn.split(',')[0].toLowerCase()) ? `${characterHintEn}, ` : '';
    return `${anchor}${base}, ${styleInfo.en}`;
  });

  return res.status(200).json({ ok: true, mode: 'anime-prompts', data: { topic, style: styleKey, styleLabel: styleInfo.label, characterSheet, sceneImagePrompts } });
}

module.exports = { ANIME_STYLES, handleAnimeShorts, handleAnimePrompts, handleMultilangPack, generateHighQualityIllustration };
