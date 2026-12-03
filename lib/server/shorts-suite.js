/**
 * AutoReelsMaker Shorts Suite Server Module
 * - handleAnimeShorts: Animated info-shorts script + consistent character sheet + per-cut no-text illustration prompts
 * - handleMultilangPack: 1-shot KO/EN/JA translation & cultural adaptation of current script + upload copy
 */

const ANIME_STYLES = {
  webtoon: {
    label: '한국 웹툰 (셀 셰이딩)',
    en: 'modern Korean webtoon 2D illustration, crisp clean ink linework, cel shading, vibrant soft studio lighting, expressive anime character'
  },
  ghibli: {
    label: '따뜻한 2D 감성 애니',
    en: 'warm hand-painted Japanese 2D anime film still, soft watercolor gouache textures, golden cinematic lighting, charming expressive character'
  },
  minimal_char: {
    label: '미니멀 귀여운 캐릭터',
    en: 'clean minimal flat-shaded 2D explainer animation character, cute simple round proportions, bold pastel background, high-contrast modern YouTube Shorts style'
  },
  pixar3d: {
    label: '3D 픽사 시네마틱',
    en: 'stylized 3D animated movie character render, soft subsurface scattering, Pixar-like expressive eyes, cinematic rim lighting, shallow depth of field'
  },
  cyber_pop: {
    label: '네온 그래픽 노블',
    en: 'stylized neo-pop graphic novel 2D illustration, dramatic dark navy shadows with bright cyan and amber highlights, sharp dynamic angles'
  }
};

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

  const styleKey = Object.hasOwn(ANIME_STYLES, body.style) ? body.style : 'webtoon';
  const styleInfo = ANIME_STYLES[styleKey];
  const characterHint = clip(body.character || '', 120);
  const lang = ['en', 'ja'].includes(body.lang) ? body.lang : 'ko';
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
- characterSheet: ONE concise English visual description (30~45 words) of the SINGLE recurring protagonist (hair, face, glasses/expression, exact outfit colors) matching this art style: "${styleInfo.en}".
- sceneImagePrompts: array of ${cutCount} English vertical 9:16 illustration prompts. EVERY prompt MUST feature the EXACT same protagonist from characterSheet in a distinct pose/camera angle/environment matching that cut's story, and MUST end with "vertical 9:16 framing, no text, no letters, no watermark, no speech bubbles".
- thumbnailHook: bold 2~4 word click-worthy thumbnail headline (max 18 chars).
- ytTitle: viral YouTube Shorts title (max 50 chars, include #shorts).
- ytDescription: 2~3 engaging lines + 4~5 relevant hashtags.
- pinnedComment: engaging question to drive comments.

Output PURE JSON ONLY:
{"characterSheet":"","cutCaptions":[],"ttsLines":[],"sceneImagePrompts":[],"thumbnailHook":"","ytTitle":"","ytDescription":"","pinnedComment":""}`;

  const userMsg = [
    `Topic: ${topic}`,
    `Art Style: ${styleInfo.label} (${styleInfo.en})`,
    characterHint ? `Character preference: ${characterHint}` : 'Character preference: friendly relatable young protagonist fitting the topic',
    `Cuts: ${cutCount}`
  ].join('\n');

  const parsed = await callJsonLlm(sysPrompt, userMsg, deps);

  const fallbackChar = characterHint
    ? `${styleInfo.en}, consistent recurring protagonist (${characterHint}), same face and outfit across scenes`
    : `${styleInfo.en}, consistent recurring friendly young East Asian character in a crisp navy hoodie and white t-shirt, expressive eyes`;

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
    const clean = clip(p, 420);
    const withStyle = clean.toLowerCase().includes('9:16')
      ? clean
      : `${clean}, ${styleInfo.en}, vertical 9:16 framing, no text, no letters, no watermark, no speech bubbles`;
    return withStyle || `${characterSheet}, ${fallbackScenes[idx % fallbackScenes.length]}, vertical 9:16 framing, no text, no letters, no watermark`;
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

module.exports = { ANIME_STYLES, handleAnimeShorts, handleMultilangPack };
