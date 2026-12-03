// AutoReels — 13-style-preview.js
// 1) /studio?previewStyle=<id> : /admin 스타일 수집 모달에서 실제 9:16 캔버스 모션을 무음 실시간 재생
// 2) /studio?style=<id>        : 일반 스튜디오에서 해당 스타일을 자동 선택한 상태로 진입
// 3) 일반 /studio              : /admin에서 제외한 스타일(ar_hidden_styles)을 디자인 목록에서 자동 숨김
(function initStylePreviewAndHiddenFilter() {
  const sp = new URLSearchParams(window.location.search || '');
  const previewStyleId = String(window.__AR_STYLE_PREVIEW_ID || sp.get('previewStyle') || '').trim();
  const deepLinkStyleId = !previewStyleId ? String(sp.get('style') || '').trim() : '';

  const PREVIEW_PHOTO_SETS = {
    '브이로그': ['/assets/scenes/cafe/1.jpg', '/assets/scenes/interior/2.jpg', '/assets/scenes/restaurant/3.jpg', '/assets/scenes/cafe/4.jpg', '/assets/scenes/interior/5.jpg'],
    '감성': ['/assets/scenes/interior/1.jpg', '/assets/scenes/cafe/2.jpg', '/assets/scenes/beauty/3.jpg', '/assets/scenes/interior/4.jpg', '/assets/scenes/cafe/5.jpg'],
    '고급': ['/assets/scenes/beauty/1.jpg', '/assets/scenes/auto/2.jpg', '/assets/scenes/interior/3.jpg', '/assets/scenes/beauty/4.jpg', '/assets/scenes/shop/5.jpg'],
    '타이포': ['/assets/scenes/shop/1.jpg', '/assets/scenes/cafe/3.jpg', '/assets/scenes/auto/4.jpg', '/assets/scenes/shop/2.jpg', '/assets/scenes/interior/3.jpg'],
    '테크': ['/assets/scenes/auto/1.jpg', '/assets/scenes/auto/2.jpg', '/assets/scenes/auto/3.jpg', '/assets/scenes/auto/4.jpg', '/assets/scenes/auto/5.jpg'],
    '카드뉴스': ['/assets/scenes/restaurant/1.jpg', '/assets/scenes/restaurant/2.jpg', '/assets/scenes/cafe/3.jpg', '/assets/scenes/restaurant/4.jpg', '/assets/scenes/shop/2.jpg'],
    '스포츠': ['/assets/scenes/fitness/1.jpg', '/assets/scenes/fitness/2.jpg', '/assets/scenes/fitness/3.jpg', '/assets/scenes/fitness/4.jpg', '/assets/scenes/fitness/5.jpg']
  };

  function loadImageEl(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function bootLiveStylePreview(styleId) {
    try {
      if (typeof dismissAutoReelsSplash === 'function') dismissAutoReelsSplash();
      if (typeof AudioEngine !== 'undefined' && AudioEngine) {
        AudioEngine.enabled = false;
        AudioEngine.ttsVoice = 'off';
        if (typeof AudioEngine.stopMasterSource === 'function') AudioEngine.stopMasterSource();
      }
      const spec = (typeof DESIGN_STYLES !== 'undefined' && Array.isArray(DESIGN_STYLES))
        ? DESIGN_STYLES.find((s) => s && s.id === styleId)
        : null;
      if (!spec) {
        try { window.parent?.postMessage({ type: 'ar-preview-ready', styleId, found: false }, window.location.origin); } catch (_) {}
        return;
      }

      const photoUrls = PREVIEW_PHOTO_SETS[spec.cat] || PREVIEW_PHOTO_SETS['브이로그'];
      const imgs = (await Promise.all(photoUrls.map(loadImageEl))).filter(Boolean);

      const applyPreviewState = (seekZero) => {
        if (typeof AudioEngine !== 'undefined' && AudioEngine) {
          AudioEngine.enabled = false;
          AudioEngine.ttsVoice = 'off';
        }
        if (typeof campaign !== 'undefined' && campaign) {
          campaign.hideCardOnVideo = true;
          campaign.hook = spec.name || '스타일 미리보기';
          campaign.cutCaptions = [
            spec.name || '스타일 미리보기',
            '첫 3초에 시선을 사로잡는 구성',
            '자연스러운 모션과 자막 흐름',
            '오토릴스메이커 실시간 스타일'
          ];
          campaign.ttsLines = campaign.cutCaptions.slice();
          campaign.cutCountOverride = 4;
          if (imgs.length) {
            campaign.uploadedPhotos = imgs;
            campaign.scenePlan = [0, 1, 2, 3].map((i) => ({ photoIdx: i % imgs.length }));
          }
        }
        if (typeof BASE_DURATION !== 'undefined') {
          try { BASE_DURATION = 10; } catch (_) {}
        }
        if (typeof selectDesignStyle === 'function') {
          if (typeof campaign === 'undefined' || campaign.designStyle !== spec.id) {
            selectDesignStyle(spec.id);
          }
        } else if (typeof campaign !== 'undefined' && campaign) {
          campaign.designStyle = spec.id;
        }
        if (typeof applyVideoDurations === 'function') applyVideoDurations();
        if (seekZero && window.__timelines && window.__timelines.main) {
          window.__timelines.main.seek(0);
        }
      };

      let userPaused = false;
      applyPreviewState(true);
      if (typeof isPlaying !== 'undefined') isPlaying = true;
      // 비동기 스튜디오 복원(로컬 저장/계정 로드)이 스타일이나 사진을 덮어쓰지 않도록 2회 보정
      [600, 1400].forEach((ms) => {
        setTimeout(() => {
          if (typeof campaign !== 'undefined' && (campaign.designStyle !== spec.id || campaign.uploadedPhotos !== imgs)) {
            applyPreviewState(false);
          }
          if (!userPaused && typeof isPlaying !== 'undefined' && !isPlaying) {
            isPlaying = true;
          }
        }, ms);
      });

      try {
        window.parent?.postMessage({ type: 'ar-preview-ready', styleId: spec.id, found: true }, window.location.origin);
      } catch (_) {}

      // 클릭 시 일시정지 / 재생 토글 (부모 버튼에서도 postMessage로 제어 가능)
      const canvas = document.getElementById('reelCanvas');
      if (canvas) {
        canvas.style.cursor = 'pointer';
        canvas.addEventListener('click', () => {
          if (typeof isPlaying !== 'undefined') {
            isPlaying = !isPlaying;
            userPaused = !isPlaying;
            try {
              window.parent?.postMessage({ type: 'ar-preview-state', playing: !!isPlaying }, window.location.origin);
            } catch (_) {}
          }
        });
      }

      window.addEventListener('message', (ev) => {
        if (ev.origin !== window.location.origin) return;
        const msg = ev.data;
        if (!msg || msg.type !== 'ar-preview-cmd') return;
        if (msg.cmd === 'restart') {
          userPaused = false;
          if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(0);
          if (typeof isPlaying !== 'undefined') isPlaying = true;
          try { window.parent?.postMessage({ type: 'ar-preview-state', playing: true }, window.location.origin); } catch (_) {}
        } else if (msg.cmd === 'toggle') {
          if (typeof isPlaying !== 'undefined') {
            isPlaying = !isPlaying;
            userPaused = !isPlaying;
            try { window.parent?.postMessage({ type: 'ar-preview-state', playing: !!isPlaying }, window.location.origin); } catch (_) {}
          }
        }
      });
    } catch (_) {
      try { window.parent?.postMessage({ type: 'ar-preview-ready', styleId, found: false }, window.location.origin); } catch (_) {}
    }
  }

  async function syncHiddenStylesInStudio() {
    try {
      const res = await fetch('/api/account?action=hidden-styles', { cache: 'no-store' });
      if (!res.ok) return;
      const body = await res.json().catch(() => null);
      const ids = Array.isArray(body?.hiddenIds) ? body.hiddenIds : [];
      if (!ids.length) return;
      const hiddenSet = new Set(ids);

      let removed = 0;
      if (typeof DESIGN_STYLES !== 'undefined' && Array.isArray(DESIGN_STYLES)) {
        for (let i = DESIGN_STYLES.length - 1; i >= 0; i--) {
          if (DESIGN_STYLES[i] && hiddenSet.has(DESIGN_STYLES[i].id)) {
            DESIGN_STYLES.splice(i, 1);
            removed++;
          }
        }
      }
      if (typeof AR_REFERENCE_STYLES !== 'undefined' && Array.isArray(AR_REFERENCE_STYLES)) {
        for (let i = AR_REFERENCE_STYLES.length - 1; i >= 0; i--) {
          if (AR_REFERENCE_STYLES[i] && hiddenSet.has(AR_REFERENCE_STYLES[i].id)) {
            AR_REFERENCE_STYLES.splice(i, 1);
          }
        }
      }
      if (removed > 0) {
        if (typeof campaign !== 'undefined' && campaign && hiddenSet.has(campaign.designStyle) && typeof DESIGN_STYLES !== 'undefined' && DESIGN_STYLES.length) {
          if (typeof selectDesignStyle === 'function') selectDesignStyle(DESIGN_STYLES[0].id);
          else campaign.designStyle = DESIGN_STYLES[0].id;
        }
        if (typeof renderDesignStylePicker === 'function') {
          try { renderDesignStylePicker(); } catch (_) {}
        }
      }
    } catch (_) {}
  }

  function applyDeepLinkStyle(styleId) {
    if (!styleId) return;
    const apply = () => {
      const found = typeof DESIGN_STYLES !== 'undefined' && Array.isArray(DESIGN_STYLES) && DESIGN_STYLES.find((s) => s && s.id === styleId);
      if (!found) return;
      if (typeof selectDesignStyle === 'function') selectDesignStyle(found.id);
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(0);
      try {
        const u = new URL(window.location.href);
        u.searchParams.delete('style');
        history.replaceState(history.state, '', u.pathname + (u.search || '') + (u.hash || ''));
      } catch (_) {}
    };
    setTimeout(apply, 180);
  }

  if (previewStyleId) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(() => void bootLiveStylePreview(previewStyleId), 80), { once: true });
    } else {
      setTimeout(() => void bootLiveStylePreview(previewStyleId), 80);
    }
  } else {
    void syncHiddenStylesInStudio();
    if (deepLinkStyleId) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => applyDeepLinkStyle(deepLinkStyleId), { once: true });
      } else {
        applyDeepLinkStyle(deepLinkStyleId);
      }
    }
  }
})();
