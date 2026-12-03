// AutoReels — 14-viral-cardnews.js
// 바이럴 이슈 · 해외 게시물 캡처(Ctrl+V) 번역 → 저작권 안전 새 이미지(Kie z-image ~5원/장) 카드뉴스 자동 생성 MVP
(function initViralCardNewsModule() {
  const state = {
    mode: 'standard',
    tone: 'viral_issue',
    screenshotDataUrl: '',
    screenshotName: '',
    trendsLoaded: false,
    trends: [],
    busy: false,
    stopImages: false,
    lastPrompts: []
  };

  function byId(id) { return document.getElementById(id); }

  function targetCount() {
    if (typeof _arCnState !== 'undefined' && _arCnState && _arCnState.targetCount) {
      return Math.max(5, Math.min(10, Number(_arCnState.targetCount) || 7));
    }
    return 7;
  }

  function syncViralLabels() {
    const n = targetCount();
    const cost = n * 5;
    const hint = byId('arCnViralCostHint');
    if (hint) hint.textContent = `Kie z-image · 장당 약 5원 (${n}장 예상 약 ${cost}원 · 원본 복제 0%)`;
    const btn = byId('arCnViralGenBtn');
    if (btn && !state.busy) btn.textContent = `⚡ 바이럴 ${n}장 카드뉴스 자동 생성`;
  }

  function setProgress(show, text, pct) {
    const wrap = byId('arCnViralProgressWrap');
    const txt = byId('arCnViralProgressText');
    const pctEl = byId('arCnViralProgressPct');
    const fill = byId('arCnViralProgressFill');
    if (wrap) wrap.classList.toggle('hidden', !show);
    if (txt && text !== undefined) txt.textContent = text;
    if (pctEl && pct !== undefined) pctEl.textContent = `${Math.max(0, Math.min(100, Math.round(pct)))}%`;
    if (fill && pct !== undefined) fill.style.width = `${Math.max(0, Math.min(100, Math.round(pct)))}%`;
  }

  function setBusy(busy, showStop = false) {
    state.busy = busy;
    const btn = byId('arCnViralGenBtn');
    const stopBtn = byId('arCnViralStopBtn');
    const regenBtn = byId('arCnViralRegenImgsBtn');
    if (btn) {
      btn.disabled = busy;
      if (!busy) syncViralLabels();
    }
    if (stopBtn) stopBtn.classList.toggle('hidden', !showStop);
    if (regenBtn) regenBtn.disabled = busy;
  }

  function arCnSwitchMode(mode) {
    const next = mode === 'viral' ? 'viral' : 'standard';
    state.mode = next;
    const stdBtn = byId('arCnModeBtnStandard');
    const virBtn = byId('arCnModeBtnViral');
    const stdWrap = byId('arCnStandardWrap');
    const virWrap = byId('arCnViralWrap');
    if (stdBtn) {
      stdBtn.classList.toggle('is-active', next === 'standard');
      stdBtn.setAttribute('aria-selected', next === 'standard' ? 'true' : 'false');
    }
    if (virBtn) {
      virBtn.classList.toggle('is-active', next === 'viral');
      virBtn.setAttribute('aria-selected', next === 'viral' ? 'true' : 'false');
    }
    if (stdWrap) stdWrap.classList.toggle('hidden', next !== 'standard');
    if (virWrap) virWrap.classList.toggle('hidden', next !== 'viral');
    syncViralLabels();
    if (next === 'viral' && !state.trendsLoaded) {
      void arCnLoadViralTrends(false);
    }
  }

  function arCnSetViralTone(tone) {
    state.tone = ['viral_issue', 'global_meme', 'life_tip'].includes(tone) ? tone : 'viral_issue';
    document.querySelectorAll('[data-viral-tone]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.viralTone === state.tone);
    });
  }

  async function arCnLoadViralTrends(force = false) {
    const row = byId('arCnViralTrendRow');
    const refBtn = byId('arCnViralTrendRefresh');
    if (!row) return;
    if (state.trendsLoaded && !force && state.trends.length) return;
    if (refBtn) { refBtn.disabled = true; refBtn.textContent = '조회 중…'; }
    row.innerHTML = '<span class="text-[11.5px] text-[#71717a]">안전 이슈 불러오는 중…</span>';
    try {
      const resp = await fetch('/api/trends?viralSafe=1', { cache: force ? 'no-store' : 'default' });
      const data = await resp.json().catch(() => null);
      const items = Array.isArray(data?.items) ? data.items : [];
      state.trends = items;
      state.trendsLoaded = items.length > 0;
      row.replaceChildren();
      if (!items.length) {
        row.innerHTML = '<span class="text-[11.5px] text-[#71717a]">불러온 이슈가 없습니다. 아래에 직접 주제나 캡처를 입력해 보세요.</span>';
        return;
      }
      items.slice(0, 10).forEach((item) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ar-cn-viral-chip';
        const tag = document.createElement('em');
        tag.textContent = item.tag || '안전';
        const title = document.createElement('span');
        title.textContent = item.title || '';
        b.append(tag, title);
        b.addEventListener('click', () => {
          const inp = byId('arCnViralInput');
          if (inp) {
            inp.value = item.title || '';
            inp.focus();
          }
          if (typeof arToast === 'function') arToast('이슈를 입력했습니다. 아래 생성 버튼을 누르세요!', true);
        });
        row.appendChild(b);
      });
    } catch (_) {
      row.innerHTML = '<span class="text-[11.5px] text-[#71717a]">이슈 목록을 불러오지 못했습니다. 직접 주제나 캡처를 넣어 주세요.</span>';
    } finally {
      if (refBtn) { refBtn.disabled = false; refBtn.textContent = '↻ 새로고침'; }
    }
  }

  function compressImageToJpegDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read_failed'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode_failed'));
        img.onload = () => {
          const maxSide = 1024;
          const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
          const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
          const cv = document.createElement('canvas');
          cv.width = w;
          cv.height = h;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(cv.toDataURL('image/jpeg', 0.82));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  async function applyViralScreenshotFile(file) {
    if (!file || !/^image\//i.test(file.type || '')) return;
    try {
      const dataUrl = await compressImageToJpegDataUrl(file);
      state.screenshotDataUrl = dataUrl;
      state.screenshotName = file.name || '클립보드 캡처.jpg';
      const prev = byId('arCnViralShotPreview');
      const img = byId('arCnViralShotImg');
      const nameEl = byId('arCnViralShotName');
      const dropTrigger = document.querySelector('#arCnViralDropZone .ar-cn-viral-drop-trigger');
      if (img) img.src = dataUrl;
      if (nameEl) nameEl.textContent = state.screenshotName;
      if (prev) prev.classList.remove('hidden');
      if (dropTrigger) dropTrigger.classList.add('hidden');
      if (typeof arToast === 'function') arToast('캡처 이미지를 불러왔습니다! 이제 자동 생성을 눌러보세요.', true);
    } catch (_) {
      if (typeof arToast === 'function') arToast('이미지를 읽지 못했습니다. PNG 또는 JPG 파일을 선택해 주세요.');
    }
  }

  function arCnHandleViralShotFile(ev) {
    const f = ev?.target?.files?.[0];
    if (ev?.target) ev.target.value = '';
    if (f) void applyViralScreenshotFile(f);
  }

  function arCnClearViralShot() {
    state.screenshotDataUrl = '';
    state.screenshotName = '';
    const prev = byId('arCnViralShotPreview');
    const img = byId('arCnViralShotImg');
    const dropTrigger = document.querySelector('#arCnViralDropZone .ar-cn-viral-drop-trigger');
    if (img) img.removeAttribute('src');
    if (prev) prev.classList.add('hidden');
    if (dropTrigger) dropTrigger.classList.remove('hidden');
  }

  function showSafetyBanner(safety, summary) {
    const box = byId('arCnViralSafetyBanner');
    const badge = byId('arCnViralSafetyBadge');
    const reason = byId('arCnViralSafetyReason');
    const sumEl = byId('arCnViralSourceSummary');
    if (!box) return;
    const level = ['safe', 'caution', 'risk'].includes(safety?.level) ? safety.level : 'safe';
    box.dataset.level = level;
    const labels = {
      safe: '🟢 저작권·계정 안전',
      caution: '🟡 표현 주의 권장',
      risk: '🔴 계정 제한·저작권 위험 경고'
    };
    if (badge) badge.textContent = labels[level];
    if (reason) reason.textContent = safety?.reason || '';
    if (sumEl) {
      sumEl.textContent = summary ? `분석 요약: ${summary}` : '';
      sumEl.classList.toggle('hidden', !summary);
    }
    box.classList.remove('hidden');
  }

  function populateCopyCard(igCaption, pinnedComment) {
    const card = byId('arCnViralCopyCard');
    const capEl = byId('arCnViralCaptionOut');
    const comEl = byId('arCnViralCommentOut');
    if (capEl) capEl.value = igCaption || '';
    if (comEl) comEl.value = pinnedComment || '';
    if (card) card.classList.toggle('hidden', !igCaption && !pinnedComment);
  }

  async function arCnCopyViralText(kind) {
    const el = kind === 'comment' ? byId('arCnViralCommentOut') : byId('arCnViralCaptionOut');
    const text = String(el?.value || '').trim();
    if (!text) {
      if (typeof arToast === 'function') arToast('복사할 내용이 아직 없습니다.');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      if (typeof arToast === 'function') {
        arToast(kind === 'comment' ? '고정 댓글 문구를 복사했습니다!' : '인스타 본문+해시태그를 복사했습니다!', true);
      }
    } catch (_) {
      el?.select?.();
      try { document.execCommand('copy'); } catch {}
      if (typeof arToast === 'function') arToast('클립보드에 복사했습니다.', true);
    }
  }

  async function requestOneZImage(promptText, slideIndex, aspectRatio) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (state.stopImages) return null;
      try {
        const resp = await fetch('/api/generate-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'scene-image',
            imagePrompt: promptText,
            skipTranslation: true,
            index: slideIndex,
            aspectRatio
          })
        });
        if (!resp.ok) continue;
        const data = await resp.json().catch(() => null);
        if (data?.ok && data?.image?.dataUrl) {
          const im = new Image();
          im.src = data.image.dataUrl;
          im._dataUrl = data.image.dataUrl;
          try { await im.decode(); } catch {}
          return im;
        }
        if (data?.error === 'kie_insufficient_credits') {
          if (typeof arToast === 'function') arToast('Kie.ai 잔액이 부족해 새 이미지 생성을 중단했습니다.');
          state.stopImages = true;
          return null;
        }
      } catch (_) {}
    }
    return null;
  }

  async function runSequentialViralImages(prompts) {
    if (typeof _arCnState === 'undefined' || !Array.isArray(_arCnState.slides) || !_arCnState.slides.length) return;
    state.stopImages = false;
    setBusy(true, true);
    const total = _arCnState.slides.length;
    const aspectRatio = _arCnState.ratio === '1:1' ? '1:1' : '4:5';
    const tpl = typeof arCnGetTemplate === 'function' ? arCnGetTemplate(_arCnState.templateId) : null;
    const createdImgs = [];
    let successCount = 0;

    try {
      for (let i = 0; i < total; i++) {
        if (state.stopImages) break;
        const p = prompts[i] || _arCnState.slides[i]?.imagePrompt || 'clean modern editorial lifestyle photograph, natural daylight, vertical 3:4 framing';
        setProgress(true, `저작권 안전 새 이미지 생성 중 (${i + 1} / ${total}장 · Kie z-image)…`, Math.round((i / total) * 100));
        const img = await requestOneZImage(p, i, aspectRatio);
        if (state.stopImages) break;
        if (img && _arCnState.slides[i]) {
          _arCnState.slides[i].bgImg = img;
          _arCnState.slides[i].isUserPhoto = true;
          _arCnState.slides[i].userClearedPhoto = false;
          if (!_arCnState.slides[i].photoLayout || _arCnState.slides[i].photoLayout === 'text_only') {
            _arCnState.slides[i].photoLayout = i === 0 ? (tpl?.coverLayout || 'photo_viral_darkfade') : (tpl?.bodyLayout || 'photo_viral_darkfade');
          }
          createdImgs.push(img);
          successCount++;
          _arCnState.activeIdx = i;
          if (typeof arCnRefreshUI === 'function') arCnRefreshUI(true);
        }
      }
      if (createdImgs.length && typeof window.arVaultSaveImages === 'function') {
        try { window.arVaultSaveImages(createdImgs, 'ai'); } catch {}
      }
      if (_arCnState.slides.length) {
        _arCnState.activeIdx = 0;
        if (typeof arCnRefreshUI === 'function') arCnRefreshUI(true);
      }
      setProgress(true, state.stopImages
        ? `이미지 생성을 중지했습니다 (${successCount}/${total}장 적용됨)`
        : `완료! 새 이미지 ${successCount}/${total}장 적용 (장당 ~5원)`, 100);
      if (typeof arToast === 'function') {
        arToast(
          state.stopImages
            ? `새 이미지 생성을 중지했습니다 (${successCount}장 반영됨).`
            : `바이럴 카드뉴스 ${total}장 + 새 이미지 ${successCount}장 완성! [5 저장]에서 ZIP 저장과 본문 복사를 해보세요.`,
          true
        );
      }
      setTimeout(() => { if (!state.busy) setProgress(false); }, 3200);
    } finally {
      setBusy(false, false);
    }
  }

  function arCnStopViralImages() {
    state.stopImages = true;
    const stopBtn = byId('arCnViralStopBtn');
    if (stopBtn) stopBtn.disabled = true;
    setProgress(true, '현재 장 완료 후 중지합니다…');
  }

  async function arCnRegenerateViralImages() {
    if (state.busy) return;
    if (!state.lastPrompts.length && typeof _arCnState !== 'undefined' && Array.isArray(_arCnState.slides)) {
      state.lastPrompts = _arCnState.slides.map((s) => s.imagePrompt || '');
    }
    if (!state.lastPrompts.some(Boolean)) {
      if (typeof arToast === 'function') arToast('먼저 바이럴 카드뉴스를 생성해 주세요.');
      return;
    }
    await runSequentialViralImages(state.lastPrompts);
  }

  async function arCnGenerateViral() {
    if (state.busy) return;
    const rawInput = String(byId('arCnViralInput')?.value || '').trim();
    const hasShot = Boolean(state.screenshotDataUrl);
    if (!rawInput && !hasShot) {
      if (typeof arToast === 'function') arToast('안전 이슈를 고르거나, 캡처 이미지 또는 링크/주제를 입력해 주세요.');
      byId('arCnViralInput')?.focus();
      return;
    }

    const isUrl = /^https?:\/\/\S+$/i.test(rawInput);
    const n = targetCount();
    const autoImg = Boolean(byId('arCnViralAutoImg')?.checked);

    setBusy(true, false);
    setProgress(true, hasShot ? '캡처 이미지 번역·분석 및 바이럴 구성 중…' : '이슈 분석 및 한국어 바이럴 카드뉴스 작성 중…', 15);
    const btn = byId('arCnViralGenBtn');
    if (btn) btn.textContent = 'AI 분석·작성 중…';

    try {
      const resp = await fetch('/api/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'viral-cardnews',
          topic: isUrl ? '' : rawInput.slice(0, 300),
          sourceUrl: isUrl ? rawInput : '',
          sourceText: (!isUrl && rawInput.length > 140) ? rawInput : '',
          screenshotDataUrl: state.screenshotDataUrl || '',
          tone: state.tone,
          slideCount: n,
          accountName: (typeof _arCnState !== 'undefined' && _arCnState?.handle) || ''
        })
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok || !Array.isArray(data.slides) || !data.slides.length) {
        if (typeof arToast === 'function') arToast(data?.message || '바이럴 카드뉴스를 만들지 못했습니다. 다시 시도해 주세요.');
        setProgress(false);
        setBusy(false, false);
        return;
      }

      // 바이럴 카드뉴스에 가장 어울리는 풀사진 하단페이드 바이럴 템플릿 자동 선택 (사용자가 이미 바이럴 카테고리를 골랐으면 유지)
      if (typeof _arCnState !== 'undefined' && typeof arCnGetTemplate === 'function') {
        const curTpl = arCnGetTemplate(_arCnState.templateId);
        if (!curTpl || curTpl.cat !== '바이럴') {
          if (typeof arCnSetTemplate === 'function') {
            arCnSetTemplate('viral_runner_hook');
          } else {
            _arCnState.templateId = 'viral_runner_hook';
          }
        }
        const tpl = arCnGetTemplate(_arCnState.templateId);
        _arCnState.slides = data.slides.map((s, idx) => ({
          role: s.role || (idx === 0 ? 'cover' : idx === data.slides.length - 1 ? 'cta' : 'point'),
          kicker: s.kicker || '',
          title: s.title || '',
          body: s.body || '',
          highlight: s.highlight || '',
          imagePrompt: s.imagePrompt || '',
          bgImg: null,
          isUserPhoto: false,
          userClearedPhoto: false,
          photoLayout: idx === 0 ? (tpl?.coverLayout || 'photo_viral_darkfade') : (tpl?.bodyLayout || 'photo_viral_darkfade')
        }));
        _arCnState.hasAiGenerated = true;
        _arCnState.activeIdx = 0;
        const stdTopic = byId('arCnTopicInput');
        if (stdTopic && data.detectedTopic) stdTopic.value = data.detectedTopic;
        if (typeof arCnPopulateSamplePhotos === 'function') arCnPopulateSamplePhotos(false);
        if (typeof arCnRefreshUI === 'function') arCnRefreshUI(true);
      }

      state.lastPrompts = data.slides.map((s) => s.imagePrompt || '');
      showSafetyBanner(data.safety, data.sourceSummary);
      populateCopyCard(data.igCaption, data.pinnedComment);

      if (autoImg) {
        await runSequentialViralImages(state.lastPrompts);
      } else {
        setProgress(true, `바이럴 ${data.slides.length}장 원고 완성!`, 100);
        if (typeof arToast === 'function') {
          arToast(`바이럴 ${data.slides.length}장 원고와 인스타 본문을 완성했습니다!`, true);
        }
        setBusy(false, false);
        setTimeout(() => { if (!state.busy) setProgress(false); }, 2500);
      }
    } catch (_) {
      if (typeof arToast === 'function') arToast('서버 연결 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      setProgress(false);
      setBusy(false, false);
    }
  }

  // 카드뉴스 화면이 열려 있을 때 Ctrl+V 클립보드 캡처 붙여넣기 지원
  document.addEventListener('paste', (ev) => {
    const view = byId('viewCardNews');
    if (!view || view.classList.contains('hidden')) return;
    const items = ev.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.kind === 'file' && /^image\//i.test(item.type || '')) {
        const file = item.getAsFile();
        if (file) {
          ev.preventDefault();
          if (state.mode !== 'viral') arCnSwitchMode('viral');
          void applyViralScreenshotFile(file);
          break;
        }
      }
    }
  });

  // 드래그 앤 드롭 + 장수 버튼 변경 시 예상 비용 라벨 자동 동기화
  document.addEventListener('DOMContentLoaded', () => {
    const dz = byId('arCnViralDropZone');
    if (dz) {
      ['dragenter', 'dragover'].forEach((evName) => {
        dz.addEventListener(evName, (e) => { e.preventDefault(); dz.classList.add('is-drag'); });
      });
      ['dragleave', 'drop'].forEach((evName) => {
        dz.addEventListener(evName, (e) => { e.preventDefault(); dz.classList.remove('is-drag'); });
      });
      dz.addEventListener('drop', (e) => {
        const f = e.dataTransfer?.files?.[0];
        if (f && /^image\//i.test(f.type || '')) void applyViralScreenshotFile(f);
      });
    }
    const countRow = byId('arCnCountRow');
    if (countRow) {
      countRow.addEventListener('click', () => setTimeout(syncViralLabels, 20));
    }
    syncViralLabels();
  });

  window.arCnSwitchMode = arCnSwitchMode;
  window.arCnSetViralTone = arCnSetViralTone;
  window.arCnLoadViralTrends = arCnLoadViralTrends;
  window.arCnHandleViralShotFile = arCnHandleViralShotFile;
  window.arCnClearViralShot = arCnClearViralShot;
  window.arCnGenerateViral = arCnGenerateViral;
  window.arCnStopViralImages = arCnStopViralImages;
  window.arCnRegenerateViralImages = arCnRegenerateViralImages;
  window.arCnCopyViralText = arCnCopyViralText;
})();
