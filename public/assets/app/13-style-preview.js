// AutoReels — 13-style-preview.js
// 1) /studio?previewStyle=<id> : /admin 스타일 수집 모달에서 실제 9:16 캔버스 모션을 무음 실시간 재생
// 2) /studio?style=<id>        : 일반 스튜디오에서 해당 스타일을 자동 선택한 상태로 진입
// 3) 일반 /studio              : /admin에서 제외한 스타일(ar_hidden_styles)을 디자인 목록에서 자동 숨김
(function initStylePreviewAndHiddenFilter() {
  const sp = new URLSearchParams(window.location.search || '');
  const previewStyleId = String(window.__AR_STYLE_PREVIEW_ID || sp.get('previewStyle') || '').trim();
  const deepLinkStyleId = !previewStyleId ? String(sp.get('style') || '').trim() : '';

  // 한 업종의 실제 사진 순서와 자막을 함께 보관한다.
  const previewCaptions = {
    cafe: ['오늘의 라테', '거품이 잔 끝까지', '우유로 그린 잎사귀', '한 잔 더 마실까요?'],
    auto: ['차를 볼 때 어디부터 보세요?', '앞모습부터 보고', '헤드램프를 가까이', '마지막으로 운전석에'],
    fitness: ['매트 위에서 시작', '잠깐 숨을 고르고', '팔을 위로 쭉', '다시 매트에 누워요'],
    restaurant: ['오늘은 고기 굽는 날', '굽기 전의 고깃결', '상을 차리고', '불 앞에 섭니다'],
    beauty: ['오늘의 네일', '손끝에 얇게 올린 흰색', '잠시 쉬어 가는 자리', '다음엔 연보라로'],
    interior: ['창으로 들어온 빛', '커튼을 열어 두면', '소파 옆까지 닿아요', '주방은 흰색으로'],
    shop: ['가게를 한 바퀴', '먼저 옷걸이 쪽으로', '나무 옷걸이가 나란히', '밖에서 본 가게'],
    clinic: ['진료실에서', '궁금한 점을 물어보고', '오늘 진료를 마치면', '다시 거리로'],
    academy: ['오늘 수업은', '먼저 혼자 생각하고', '교실에 모여서', '함께 이야기해요'],
    realestate: ['집을 둘러보는 날', '거실에 드는 빛', '실내의 조명까지', '밖에서도 한 번 더']
  };
  const categoryScenes = {
    '감성': 'interior', '고급': 'beauty', '테크': 'auto', '스포츠': 'fitness',
    '카드뉴스': 'restaurant', '타이포': 'shop', '손글씨': 'cafe', '상담·정보': 'realestate',
    '뉴스·방송': 'academy', '비포·애프터': 'beauty', '특가': 'shop', '신뢰': 'clinic'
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

      const scene = Object.hasOwn(previewCaptions, spec.industry) ? spec.industry : (categoryScenes[spec.cat] || 'cafe');
      const captions = previewCaptions[scene];
      const loaded = await Promise.all(captions.map((_, i) => loadImageEl('/assets/scenes/' + scene + '/' + (i + 1) + '.jpg')));
      const imgs = loaded.filter(Boolean);
      const lines = imgs.length ? captions.filter((_, i) => loaded[i]) : captions;

      const applyPreviewState = (seekZero) => {
        if (typeof AudioEngine !== 'undefined' && AudioEngine) {
          AudioEngine.enabled = false;
          AudioEngine.ttsVoice = 'off';
        }
        if (typeof campaign !== 'undefined' && campaign) {
          campaign.hideCardOnVideo = true;
          campaign.hook = lines[0];
          campaign.cutCaptions = lines.slice();
          campaign.ttsLines = lines.slice();
          campaign.cutCountOverride = lines.length;
          if (imgs.length) {
            campaign.uploadedPhotos = imgs;
            campaign.scenePlan = imgs.map((_, photoIdx) => ({ photoIdx }));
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
