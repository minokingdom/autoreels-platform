// AutoReels — 11-script-presets.js  (public/index.html 에서 나눔. 일반 <script> 로 순서대로 불러오며 전역 이름을 공유함)
    // ==========================================================================
    // ★ AI 대본 3안 (혜택 강조형 · 고객 공감형 · 신뢰·전문성형)
    // ==========================================================================
    const arScriptVariants = { list: [], index: 0, strip: null, keepProduct: false };

    function arDealerContactIdentity(d) {
      const view = arDisplayDealer(d);
      const { name, title, branch } = arDealerForCopy(view);
      return name.trim() ? [name.trim(), title.trim()].filter(Boolean).join(' ') : branch.trim() || '담당자';
    }

    // 예전 대본에 저장된 명함 이름을 문의 문구에서만 새 명함 이름으로 맞춥니다.
    function arSyncEndingContactCopy(previousIdentity = '') {
      const next = arDealerContactIdentity(getSelectedDealer());
      const aliases = [previousIdentity, `사용자 ${IND.title || ''}`, `사용자 ${IND.role || ''}`, `담당자 ${IND.title || ''}`, '사용자', '담당자']
        .map(value => value.trim()).filter(value => value && value !== next);
      if (!aliases.length) return false;
      const prefixes = [...new Set(aliases)].sort((a, b) => b.length - a.length)
        .map(alias => alias.split(/\s+/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'));
      const pattern = new RegExp(`^([\\s\\p{Extended_Pictographic}✔★-]*)(?:${prefixes.join('|')})(?=\\s*(?:님\\s*)?(?:(?:에게|께|로)\\s*)?(?:문의|상담|예약|견적|연락|직통)\\s*(?:[.!?~]|$|해\\s?주세요|하세요|하시면|하기|주시면|주세요|가능|환영|부탁|보세요|출고))`, 'u');
      const rewrite = text => typeof text === 'string' ? text.replace(pattern, (_, lead) => lead + next) : text;
      let changed = false;
      const rewriteCuts = (script) => {
        for (const field of ['cutCaptions', 'ttsLines']) {
          if (!Array.isArray(script[field])) continue;
          script[field].forEach((text, index) => {
            const updated = rewrite(text);
            if (updated === text) return;
            script[field][index] = updated;
            if (script !== campaign) return;
            changed = true;
            const input = document.getElementById(`${field === 'cutCaptions' ? 'cutSub' : 'cutTts'}${index}`);
            if (input) input.value = field === 'cutCaptions' ? updated.replace(/\n/g, ' / ') : updated;
          });
        }
      };
      rewriteCuts(campaign);
      cutElementOverrides.forEach((element) => {
        const caption = element?.caption;
        if (!caption) return;
        const updated = rewrite(caption.text);
        if (updated === caption.text) return;
        caption.text = updated;
        changed = true;
      });
      arScriptVariants.list.forEach(rewriteCuts);
      return changed;
    }

    // 대본 하나를 campaign 에 반영 (AI 생성 직후와 3안 전환에서 같이 사용)
    function applyAiScriptToCampaign(ai, d, stripExcludedLocal, keepProduct = arHasEnteredVehicle()) {
        if (!keepProduct) {
          if (ai.vehicle) campaign.vehicle = stripExcludedLocal(ai.vehicle) || ai.vehicle;
          if (ai.discountNum !== undefined && !isNaN(Number(ai.discountNum))) {
            campaign.discountNum = Number(ai.discountNum);
          }
          if (ai.discount) campaign.discount = stripExcludedLocal(ai.discount) || ai.discount;
          else if (IND.key === 'personal' || ai.discount === '') campaign.discount = '';
        }
        if (ai.hook) {
          campaign.hook = stripExcludedLocal(ai.hook);
          if (d.variation) d.variation.hook = campaign.hook;
        }
        // AI가 영상 컷 수만큼 써 주면 전부 반영 (모자라면 화면이 나머지를 채움)
        const nCuts = Math.max(4, Math.min(10, ai.ttsLines?.length || ai.cutCaptions?.length || getTargetCutCount()));
        if (Array.isArray(ai.cutCaptions) && ai.cutCaptions.length >= 4) {
          campaign.cutCaptions = ai.cutCaptions.slice(0, nCuts).map(stripExcludedLocal);
        }
        if (Array.isArray(ai.ttsLines) && ai.ttsLines.length >= 4) {
          campaign.ttsLines = ai.ttsLines.slice(0, nCuts).map(stripExcludedLocal);
        } else {
          campaign.ttsLines = [...campaign.cutCaptions];
        }
        if (Array.isArray(ai.kakaoChat) && ai.kakaoChat.length >= 4) {
          campaign.kakaoChat = ai.kakaoChat.slice(0, 4).map((m) =>
            m && typeof m === 'object' ? { ...m, text: stripExcludedLocal(m.text || '') } : m
          );
        }
        if (Array.isArray(ai.bullets) && ai.bullets.length >= 2) {
          campaign.bullets = ai.bullets.map(stripExcludedLocal);
          if (d.variation) d.variation.bullets = [...campaign.bullets];
        }
        if (IND.key === 'personal' || (!keepProduct && Array.isArray(ai.kakaoChat) && !ai.kakaoChat.length)) campaign.kakaoChat = [];
        if (IND.key === 'personal' || (!keepProduct && Array.isArray(ai.bullets) && !ai.bullets.length)) {
          campaign.bullets = [];
          if (d.variation) d.variation.bullets = [];
        }
        if (ai.ctaKeyword && d.variation) {
          d.variation.ctaKeyword = ai.ctaKeyword;
        }
        if (ai.ctaBanner && d.variation) {
          d.variation.ctaBanner = ai.ctaBanner;
        }
        if (ai.themeId && DIRECTOR_THEMES[ai.themeId]) {
          campaign.themeId = ai.themeId;
        }
        if (Array.isArray(ai.scenePlan) && ai.scenePlan.length >= 4) {
          campaign.scenePlan = arMergeScenePlanKeepCustomer(ai.scenePlan.slice(0, 4));
        } else {
          proceduralRestyleCurrentScene();
        }
        arSyncEndingContactCopy();
        if (typeof saveAiScriptPrefs === 'function') saveAiScriptPrefs();
    }

    // ★ 컷 문구에 맞는 기본 사진 고르기
    //   예전에는 1컷=1번 사진, 2컷=2번 사진처럼 순서대로만 붙어서 "두피 상태 확인" 컷에 네일 사진이 나왔음.
    //   손님이 직접 올린 사진이나 컷별로 직접 고른 사진은 건드리지 않음.
    const AR_PHOTO_SYNONYMS = [
      [/머리|머릿결|헤어|펌|염색|커트|컷트|스타일|변신|볼륨|매직/, ' 헤어 스타일링 모발'],
      [/두피|각질|탈모|모발|클리닉/, ' 두피 모발 진단 케어'],
      [/손톱|네일|젤/, ' 네일 아트'],
      [/피부|얼굴|관리|팩|진정/, ' 피부 케어'],
      [/예약|위치|오시는 길|방문|문의|만나요|찾아오/, ' 위치 예약 안내 매장'],
      [/국물|탕|찌개|메뉴|요리|한 그릇|맛/, ' 시그니처 메인 요리'],
      [/점심|정식|가성비/, ' 점심 특선 정식'],
      [/회식|모임|단체/, ' 단체 회식 모임'],
      [/포장|배달/, ' 포장 배달'],
      [/커피|라떼|음료|원두/, ' 라떼 원두 음료'],
      [/케이크|디저트|빵|베이커리/, ' 케이크 디저트 베이커리'],
      [/혜택|할인|적립|쿠폰|이벤트/, ' 혜택 적립 쿠폰']
    ];
    function arPhotoMatchText(t) {
      let out = String(t || '');
      AR_PHOTO_SYNONYMS.forEach(([re, add]) => { if (re.test(out)) out += add; });
      return out;
    }
    function arBigrams(t) {
      const set = new Set();
      String(t || '').split(/[^가-힣a-zA-Z0-9]+/).forEach((w) => {
        for (let i = 0; i + 1 < w.length; i++) set.add(w.slice(i, i + 2));
      });
      return set;
    }
    function arMatchPhotosToCaptions() {
      if (window.__arScriptGenerating || (storyDraft() && !storyDraft().approved)) return;
      if (campaign.isUserCustomPhotos) return;
      if (Array.isArray(campaign.scenePlan) && campaign.scenePlan.some((p) => p && p.photoManual)) return;
      const photos = Array.isArray(campaign.uploadedPhotos) ? campaign.uploadedPhotos.filter(Boolean) : [];
      const caps = Array.isArray(campaign.cutCaptions) ? campaign.cutCaptions : [];
      const nCuts = Math.min(getTargetCutCount(), caps.length);
      if (photos.length < 2 || !nCuts || photos.length !== campaign.uploadedPhotos.length) return;
      const deck = (typeof AR_INDUSTRY_SCENE_DECKS !== 'undefined' && AR_INDUSTRY_SCENE_DECKS[IND.key]) || [];
      const deckRow = (ph) => deck.find((r) => r[1] === ph._sceneTitle) || [];
      const gramsOf = (ph) => arBigrams([ph._sceneTitle || String(ph._label || '').replace(/^\d+\.\s*/, ''), deckRow(ph)[2]].filter(Boolean).join(' '));
      const pg = photos.map(gramsOf);
      // 화면은 사진을 순서대로 컷 길이에 나눠 보여 주므로, 사진 순서를 컷 문구에 맞게 다시 줄 세움
      // (컷 c의 구간에는 그 컷 문구와 가장 잘 맞는 사진이 먼저 오도록)
      const n = photos.length;
      const used = new Set();
      const slotsOf = (c) => Math.round(((c + 1) * n) / nCuts) - Math.round((c * n) / nCuts);
      const picks = Array.from({ length: nCuts }, () => []);
      // 1차: 컷마다 문구와 맞는 사진(점수 > 0)만 먼저 가져감 (점수가 높은 컷 → 낮은 컷 순)
      const scores = Array.from({ length: nCuts }, (_, c) => {
        // 화면 자막(굵게 보이는 문구)을 성우 대사보다 두 배로 침
        const gc = arBigrams(arPhotoMatchText(caps[c]));
        const gt = arBigrams(arPhotoMatchText(campaign.ttsLines && campaign.ttsLines[c]));
        return photos.map((ph, i) => { let sc = 0; pg[i].forEach((x) => { if (gc.has(x)) sc += 2; else if (gt.has(x)) sc += 1; }); return { i, sc }; });
      });
      // 라운드마다 각 컷이 가장 잘 맞는 사진을 하나씩 가져감 (한 컷이 맞는 사진을 다 가져가지 않게)
      for (let round = 0; round < n; round++) {
        const wants = [];
        for (let c = 0; c < nCuts; c++) {
          if (picks[c].length >= slotsOf(c)) continue;
          const best = scores[c].filter((r) => r.sc > 0 && !used.has(r.i)).sort((x, y) => y.sc - x.sc || x.i - y.i)[0];
          if (best) wants.push({ c, i: best.i, sc: best.sc });
        }
        if (!wants.length) break;
        wants.sort((x, y) => y.sc - x.sc || x.c - y.c);
        wants.forEach(({ c, i }) => { if (!used.has(i) && picks[c].length < slotsOf(c)) { used.add(i); picks[c].push(i); } });
      }
      // 2차: 빈 자리는 남은 사진을 원래 순서대로
      const rest = photos.map((_, i) => i).filter((i) => !used.has(i));
      picks.forEach((arr, c) => { while (arr.length < slotsOf(c) && rest.length) { const i = rest.shift(); used.add(i); arr.push(i); } });
      const order = [].concat(...picks);
      photos.forEach((_, i) => { if (!used.has(i)) order.push(i); });
      if (order.every((v, k) => v === k)) return;
      campaign.uploadedPhotos = order.map((i) => photos[i]);
      // 사진 이름 앞 번호도 새 순서로
      campaign.uploadedPhotos.forEach((ph, k) => {
        if (ph && ph._label) ph._label = `${k + 1}. ${String(ph._label).replace(/^\d+\.\s*/, '')}`;
      });
      if (Array.isArray(campaign.scenePlan)) campaign.scenePlan.forEach((pl) => { if (pl && !pl.photoManual) delete pl.photoIdx; });
      if (typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
      if (typeof renderPhotoThumbnailsGrid === 'function') renderPhotoThumbnailsGrid();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
    }

    // 자동차: 서버에 연결하지 못했을 때 화면에서 바로 채우는 기본 대본
    function arFillAutoScriptOffline(parsedLocal, d) {
        if (arHasEnteredVehicle()) {
          const vehicle = campaign.vehicle;
          const offer = [
            campaign.discountNum > 0 ? `최대 ${campaign.discountNum.toLocaleString()}만원 할인` : '',
            campaign.discount
          ].filter(Boolean).join(' · ') || '자세한 조건은 문의해 주세요.';
          const contact = arDealerContactIdentity(d);
          applyAiScriptToCampaign({
            hook: `${vehicle} 살펴보기`,
            cutCaptions: [vehicle, '차량 선택 체크 포인트', offer, `${contact}에게 문의해 주세요.`],
            ttsLines: [`${vehicle} 소개해 드릴게요.`, '차량을 고를 때 확인할 점을 살펴봐요.', offer, `${contact}에게 문의해 주세요.`],
            kakaoChat: [
              { role: 'customer', text: `${vehicle} 궁금해요.` },
              { role: 'dealer', text: '어떤 점이 가장 궁금하세요?' },
              { role: 'customer', text: '구매 조건도 알려 주세요.' },
              { role: 'dealer', text: offer }
            ],
            bullets: ['차종 안내', '구매 조건 확인', '견적 상담']
          }, d, text => text);
          return;
        }
        const personaPrefix = parsedLocal.targetPersona ? `${parsedLocal.targetPersona} 인기 1위! ` : '';
        const newHook = `${personaPrefix}${campaign.vehicle} 당월 즉시출고 특판`;
        campaign.hook = newHook;
        if (d.variation) d.variation.hook = newHook;

        campaign.cutCaptions = [
          `🚨 ${newHook}`,
          `✨ 인기 색상 선점 ${parsedLocal.stockNum}대 대기 없이 즉시 배정!`,
          campaign.discountNum ? `💰 최대 -${campaign.discountNum.toLocaleString()}만원 혜택 · ${campaign.discount}` : campaign.discount,
          `🔑 ${d.name} ${d.title} 책임출고!`
        ];
        campaign.ttsLines = [
          `${campaign.vehicle}, 이번 달 특별 조건!`,
          `선점 재고 ${parsedLocal.stockNum}대, 이번 주 바로 출고.`,
          campaign.discountNum ? `최대 ${campaign.discountNum}만 원 할인 받으세요.` : '자세한 조건은 상담해 드릴게요.',
          `계약하면 바로 출고해 드립니다.`
        ];
        campaign.kakaoChat = [
          { role: 'customer', text: `팀장님! ${parsedLocal.targetPersona ? parsedLocal.targetPersona + '이 타기 좋은 ' : ''}${campaign.vehicle} 즉시출고 되나요? 😭` },
          { role: 'dealer', text: `네 고객님! 인기 트림 선점 물량 ${parsedLocal.stockNum}대 확보해둬서 이번 주 바로 출고 가능합니다 🚗` },
          { role: 'customer', text: '오 대박!! 이번 달 할인이랑 월 납입 조건은 어떻게 되나요?' },
          { role: 'dealer', text: campaign.discountNum ? `최대 -${campaign.discountNum.toLocaleString()}만원 혜택으로 ${campaign.discount}입니다! 👇` : '현재 조건을 확인해 알려 드릴게요.' }
        ];
        proceduralRestyleCurrentScene();
    }

    function saveAiScriptPrefs() {
      try {
        const promptEl = document.getElementById('aiPromptInput');
        const payload = {
          industry: typeof IND !== 'undefined' ? IND.key : 'auto',
          vehicle: campaign.vehicle || '',
          vehicleEntered: arHasEnteredVehicle(),
          discountNum: campaign.discountNum,
          discount: campaign.discount || '',
          hook: campaign.hook || '',
          cutCaptions: Array.isArray(campaign.cutCaptions) ? campaign.cutCaptions : [],
          ttsLines: Array.isArray(campaign.ttsLines) ? campaign.ttsLines : [],
          kakaoChat: Array.isArray(campaign.kakaoChat) ? campaign.kakaoChat : [],
          bullets: Array.isArray(campaign.bullets) ? campaign.bullets : [],
          priceTag: campaign.priceTag || '',
          scriptReview: campaign.scriptReview, targetSeconds: BASE_DURATION,
          rawPrompt: promptEl ? promptEl.value : ''
        };
        localStorage.setItem('autoreels_saved_ai_script_'+(window.AR_SERVER?.me?.user?.id||'guest'), JSON.stringify(payload));
      } catch (e) {}
    }
    function restoreAiScriptPrefs() {
      try {
        const raw = localStorage.getItem('autoreels_saved_ai_script_'+(window.AR_SERVER?.me?.user?.id||'guest'));
        if (!raw) return false;
        const s = JSON.parse(raw);
        if (!s || s.industry !== (typeof IND !== 'undefined' ? IND.key : 'auto')) return false;
        if (!Array.isArray(s.cutCaptions) || s.cutCaptions.length < (s.scriptReview ? 1 : 4)) return false;
        if (typeof s.vehicle === 'string') campaign.vehicle = s.vehicle;
        campaign.vehicleEntered = s.vehicleEntered ?? (IND.key === 'auto' && Boolean(s.vehicle));
        if (s.discountNum !== undefined) campaign.discountNum = s.discountNum;
        if (typeof s.discount === 'string') campaign.discount = s.discount;
        if (s.hook) campaign.hook = s.hook;
        campaign.cutCaptions = [...s.cutCaptions];
        if (s.scriptReview && typeof s.scriptReview.text === 'string') { campaign.scriptReview = s.scriptReview; campaign.cutCountOverride = s.cutCaptions.length; if (s.targetSeconds >= 6 && s.targetSeconds <= 90) BASE_DURATION = s.targetSeconds; }
        campaign.ttsLines = Array.isArray(s.ttsLines) && s.ttsLines.length ? [...s.ttsLines] : [...s.cutCaptions];
        if (Array.isArray(s.kakaoChat) && s.kakaoChat.length) campaign.kakaoChat = s.kakaoChat;
        if (Array.isArray(s.bullets) && s.bullets.length) campaign.bullets = [...s.bullets];
        if (s.priceTag !== undefined) campaign.priceTag = s.priceTag;
        const vEl = document.getElementById('inputVehicle'); if (vEl) vEl.value = campaign.vehicle;
        arSyncProductRows();
        const dnEl = document.getElementById('inputDiscountNum'); if (dnEl) dnEl.value = campaign.discountNum;
        const dEl = document.getElementById('inputDiscount'); if (dEl) dEl.value = campaign.discount;
        const pEl = document.getElementById('aiPromptInput'); if (pEl && s.rawPrompt) pEl.value = s.rawPrompt;
        if (arSyncEndingContactCopy()) saveAiScriptPrefs();
        if (typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
        return true;
      } catch (e) { return false; }
    }

    // 대본 반영 후 컷과 미리보기를 갱신하고, 정지한 위치에서 재생할 때 음성을 준비합니다.
    function arFinishScriptApply(totalCuts) {
      storyBegin();
      saveAiScriptPrefs();
      const noticeEl = document.getElementById('aiGenNotice');
      // 설정된 영상 길이(4~10컷)에 맞춰 추가 사진 및 추가 컷 대본·성우 문장 자동 확장!
      syncDynamicCutCountAndPhotos();

      if (noticeEl) {
        const themeObj = DIRECTOR_THEMES[campaign.themeId] || DIRECTOR_THEMES.royal;
        const themeName = themeObj.name || themeObj.label || '로얄 골드';
        noticeEl.textContent = `[${campaign.vehicle}] ${totalCuts}컷 대본을 적용했어요. 디자인: ${themeName}`;
      }

      document.getElementById('inputVehicle').value = campaign.vehicle;
      document.getElementById('inputDiscountNum').value = campaign.discountNum;
      document.getElementById('inputDiscount').value = campaign.discount;
      arSyncProductRows();
      syncPreviewPanel();
      syncTechPanel();

      arResetAndRebuildNarration();
      window.__timelines.main.seek(window.__timelines.main.currentTime);
    }

    function renderScriptVariantPicker() {
      const wrap = document.getElementById('aiVariantPicker');
      const listEl = document.getElementById('aiVariantList');
      if (!wrap || !listEl) return;
      const list = arScriptVariants.list;
      if (!Array.isArray(list) || list.length < 2) {
        wrap.classList.add('hidden');
        listEl.innerHTML = '';
        return;
      }
      const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      listEl.innerHTML = list.map((v, i) => {
        const on = i === arScriptVariants.index;
        const label = v.angleLabel || `대본 ${i + 1}`;
        const hook = v.hook || (Array.isArray(v.cutCaptions) ? v.cutCaptions[0] : '');
        // 인스타 카드처럼: 몇 번째 안 · 말투, 첫 문장 크게, 이어지는 컷 문구 미리보기
        const rest = (Array.isArray(v.cutCaptions) ? v.cutCaptions.slice(1, 4) : []).map((x) => esc(String(x).replace(/\n+/g, ' '))).join(' · ');
        return `<button type="button" data-script-variant="${i}" aria-pressed="${on}" class="ig-variant ${on ? 'on' : ''}">`
          + `<span class="ig-variant-top"><em>${i + 1}안</em><span>${esc(label)}</span>${on ? '<b>✓ 선택됨</b>' : ''}</span>`
          + `<strong>${esc(String(hook).replace(/\n+/g, ' '))}</strong>`
          + `<small>${rest}</small></button>`;
      }).join('');
      wrap.classList.remove('hidden');
    }

    function selectScriptVariant(index) {
      const list = arScriptVariants.list;
      if (!Array.isArray(list) || !list[index] || index === arScriptVariants.index) return;
      arScriptVariants.index = index;
      if (!AudioEngine.enabled) toggleAudioMaster(true);
      else AudioEngine.ensureContext();
      const strip = arScriptVariants.strip || ((t) => (typeof indWord === 'function' ? indWord(String(t || '')) : String(t || '')));
      applyAiScriptToCampaign(list[index], getSelectedDealer(), strip, arScriptVariants.keepProduct || arHasEnteredVehicle());
      renderScriptVariantPicker();
      arFinishScriptApply(getTargetCutCount());
    }

    document.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-script-variant]');
      if (!btn) return;
      selectScriptVariant(Number(btn.getAttribute('data-script-variant')));
    });


    // ==========================================================================
    // ★ 차종 프리셋 사이드바: 미리보기를 왼쪽/오른쪽으로 밀면 그 쪽에서 미리보기 높이만큼 열림
    // ==========================================================================
    // 사이드바 목록 = 디자인 스타일 (묶음 탭 + 미리보기 그림)
    let pdCat = '전체';
    function selectPdCat(cat) {
      pdCat = cat;
      renderPresetDrawer();
    }
    let pdMood = '';
    function selectPdMood(id) {
      pdMood = pdMood === id ? '' : id;
      renderPresetDrawer();
      const list = document.getElementById('presetDrawerList');
      if (list && pdMood) list.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    // 위쪽 추천 줄: "지금 대본에 어울려요" + 분위기 칩 (인스타 템플릿 추천처럼)
    function renderPresetRecommend(urls, blank) {
      const box = document.getElementById('pdRecommend');
      if (!box || typeof arRecommendDesigns !== 'function') return;
      const recos = arRecommendDesigns(6);
      const fine = (d) => (typeof arDesignFineEdit === 'function' && arDesignFineEdit(d) ? AR_FINE_BADGE : '');
      box.innerHTML = `
        <div class="pd-reco-head"><strong>지금 대본에 어울려요</strong><button type="button" onclick="renderPresetDrawer()" aria-label="다른 추천">↻</button></div>
        <div class="pd-reco-row no-scrollbar">
          ${recos.map(({ d, why }) => `<button type="button" class="pd-reco-card" onclick="choosePresetFromDrawer('${d.id}')" title="${d.desc}">
              ${fine(d)}
              <img id="pdreco_${d.id}" src="${urls[d.id] || blank}" alt="" loading="lazy" />
              <em>${why}</em>
              <span>${d.name}</span>
            </button>`).join('')}
        </div>
        <div class="pd-mood-row no-scrollbar">
          ${AR_DESIGN_MOODS.map((m) => `<button type="button" class="pd-mood ${pdMood === m.id ? 'on' : ''}" onclick="selectPdMood('${m.id}')">#${m.label}</button>`).join('')}
        </div>`;
    }
    let pdSearchQuery = '';
    let pdGenre = '';
    const PD_GENRE_CHIPS = [
      { id: '', label: '전체 화풍' },
      { id: 'art', label: '🎨 아트' },
      { id: 'film', label: '🎞️ 필름' },
      { id: 'editorial', label: '🏛️ 매거진' },
      { id: 'kinetic', label: '⚡ 타이포' },
      { id: 'broadcast', label: '📺 방송' },
      { id: 'game', label: '🎮 게임·만화' },
      { id: 'note', label: '📝 칠판·노트' },
      { id: 'food', label: '🍽️ 푸드·카페' },
      { id: 'lifestyle', label: '✨ 뷰티·라이프' },
      { id: 'business', label: '💼 비즈니스' }
    ];
    function setPdSearchQuery(val) {
      pdSearchQuery = String(val || '').trim();
      const inp = document.getElementById('pdStyleSearch');
      if (inp && inp.value !== pdSearchQuery && !val) inp.value = '';
      const clr = document.getElementById('pdSearchClearBtn');
      if (clr) clr.classList.toggle('hidden', !pdSearchQuery);
      renderPresetDrawer();
    }
    window.setPdSearchQuery = setPdSearchQuery;
    function selectPdGenre(id) {
      pdGenre = (pdGenre === id) ? '' : id;
      if (pdGenre) pdCat = '전체';
      renderPresetDrawer();
    }
    window.selectPdGenre = selectPdGenre;

    function renderPresetDrawer() {
      const list = document.getElementById('presetDrawerList');
      if (!list || typeof DESIGN_STYLES === 'undefined') return;
      const gWrap = document.getElementById('pdGenreChips');
      if (gWrap) {
        gWrap.innerHTML = PD_GENRE_CHIPS.map((g) => `<button type="button" onclick="selectPdGenre('${g.id}')" class="shrink-0 px-2 py-1 rounded-full text-[10.5px] font-semibold border cursor-pointer transition ${pdGenre === g.id ? 'bg-[#ededed] text-[#111113] border-[#ededed]' : 'bg-[#1c1c21] text-[#a1a1aa] border-white/10 hover:text-white'}">${g.label}</button>`).join('');
      }
      const cats = document.getElementById('pdCats');
      if (cats) {
        cats.innerHTML = '<button type="button" class="pd-cat pd-shuffle-filter" onclick="toggleShuffleFilterPanel(true)">⚙ 섞기 범위</button>' + arDesignCats().map((c) => `<button type="button" class="pd-cat ${!pdGenre && c === pdCat ? 'on' : ''}" onclick="pdGenre='';selectPdCat('${c}')">${c}</button>`).join('');
      }
      const cnt = document.getElementById('pdCount');
      if (cnt) cnt.textContent = String(arVisibleDesigns().length + arCustomDesigns.length);
      const active = getActiveDesign().id;
      const urls = (typeof designThumbCache !== 'undefined' && designThumbCache.urls) || {};
      const blank = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      if (!arDesignCats().includes(pdCat)) pdCat = '전체';
      renderPresetRecommend(urls, blank);
      const vis = pdMood && typeof arDesignsForMood === 'function' ? arDesignsForMood(pdMood) : arVisibleDesigns();
      let items = pdGenre
        ? vis.filter((d) => d.s100Genre === pdGenre)
        : (pdCat === '전체' ? vis : vis.filter((d) => arDesignMatchesCat(d, pdCat)));
      if (pdSearchQuery) {
        const q = pdSearchQuery.toLowerCase();
        items = vis.filter((d) => {
          const hay = [d.name, d.label, d.cat, d.desc, d.s100Genre, d.id].filter(Boolean).join(' ').toLowerCase();
          return hay.includes(q);
        });
      }
      list.innerHTML = (pdCat === '전체' && !pdGenre && !pdSearchQuery ? arCustomPickerCards('pdthumb_') : '') + (!pdSearchQuery ? `<button type="button" class="pd-card pd-random" onclick="pickRandomTheme(true)" title="디자인·색상·배경음악을 무작위로 바꿔 봅니다">
          <span class="pd-dice">🎲</span>
          <div>랜덤 테마</div>
        </button>` : '') + (items.length ? items.map((d) => `<button type="button" class="pd-card ${d.id === active ? 'on' : ''}" onclick="choosePresetFromDrawer('${d.id}')" title="${d.desc}">
          ${typeof arDesignFineEdit === 'function' && arDesignFineEdit(d) ? AR_FINE_BADGE : ''}
          <img id="pdthumb_${d.id}" src="${urls[d.id] || blank}" alt="" loading="lazy" />
          <div>${d.name}</div>
        </button>`).join('') : `<div style="grid-column:1/-1;padding:24px 12px;text-align:center;color:#85858b;font-size:12px;">'${pdSearchQuery.replace(/</g, '&lt;')}'에 맞는 스타일이 없어요</div>`);
      if (typeof scheduleDesignThumbs === 'function') scheduleDesignThumbs();
    }
    function openPresetDrawer(side) {
      const dr = document.getElementById('presetDrawer');
      if (!dr) return;
      arWatchEditSheet(dr, 'open');
      if (typeof closeCanvasDirectTextEdit === 'function') closeCanvasDirectTextEdit(true);
      if (typeof closeInlineQuickEdit === 'function') closeInlineQuickEdit();
      if (typeof closeCutEditor === 'function') closeCutEditor();
      renderPresetDrawer();
      dr.classList.toggle('from-left', side === 'left');
      // 방향을 바꾼 직후에도 미끄러져 들어오도록 한 프레임 쉬었다가 열기
      // 모바일: 위쪽 고정 바(라이브 도크)에 사이드바 윗부분이 가려지지 않도록 미리보기를 그 아래로 맞춤
      const dock = document.getElementById('mobileLiveDock');
      const vp = document.getElementById('previewViewport');
      if (dock && vp && getComputedStyle(dock).display !== 'none' && dock.getBoundingClientRect().height > 0) {
        const dockBottom = dock.getBoundingClientRect().bottom;
        const top = vp.getBoundingClientRect().top;
        if (top < dockBottom + 8) window.scrollBy({ top: top - (dockBottom + 8), behavior: 'smooth' });
      }
      void dr.offsetWidth;
      dr.classList.add('open');
      dr.setAttribute('aria-hidden', 'false');
      if (typeof scheduleDesignThumbs === 'function') scheduleDesignThumbs();
    }
    function closePresetDrawer() {
      const dr = document.getElementById('presetDrawer');
      if (!dr) return;
      dr.classList.remove('open');
      dr.setAttribute('aria-hidden', 'true');
    }
    // 대본 탭의 "디자인 바꾸기" 버튼: 미리보기로 올라가서 사이드바 열기
    function openDesignSidebarFromPanel() {
      const vp = document.getElementById('previewViewport');
      if (vp) vp.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => openPresetDrawer('right'), 350);
    }
    function setSfxMode(v) {
      const allowed = ['scene', 'whoosh', 'ka-ching', 'impact', 'sparkle', 'pop', 'shutter', 'boost', 'tick', 'drop', 'off'];
      AudioEngine.sfxMode = allowed.includes(v) || AR_LIBRARY_EFFECTS.has(v) ? v : 'scene';
      try { localStorage.setItem('autoreels_sfx', AudioEngine.sfxMode); } catch (e) {}
      if (AudioEngine.sfxMode !== 'off') AudioEngine.previewSfxMode(AudioEngine.sfxMode);
    }

    // 🎲 랜덤 테마: 지금 분류 안에서 다른 디자인 + 다른 색을 무작위로
    function pickRandomTheme(fromDrawer) {
      const vis = arVisibleDesigns();
      const pool = (typeof pdCat !== 'undefined' && fromDrawer && pdCat !== '전체' ? vis.filter((d) => arDesignMatchesCat(d, pdCat)) : vis)
        .filter((d) => d.id !== getActiveDesign().id);
      if (!pool.length) return;
      const ds = pool[Math.floor(Math.random() * pool.length)];
      selectDesignStyle(ds.id);
      if (typeof arShuffleRandomBgm === 'function') arShuffleRandomBgm();
      if (typeof COLOR_PALETTES !== 'undefined' && typeof selectColorPalette === 'function') {
        const colors = COLOR_PALETTES.filter((c) => c.id !== campaign.colorKey);
        const c = Math.random() < 0.4 ? { id: 'default' } : colors[Math.floor(Math.random() * colors.length)];
        if (c) selectColorPalette(c.id);
      }
      if (AudioEngine.enabled && AudioEngine.sfxMode !== 'off' && AudioEngine.ctx) {
        if (!AudioEngine.playPlink('pop', { gain: 0.3 })) AudioEngine.sfxPop(AudioEngine.ctx.currentTime + 0.01);
      }
      renderPresetDrawer();
    }

    function choosePresetFromDrawer(id) {
      selectDesignStyle(id);
      renderPresetDrawer();
      setTimeout(closePresetDrawer, 260);
    }
    // 2026-11-14: 미리보기를 옆으로 밀면 사이드바가 열리던 기능은 없앰.
    //   컷 편집(스티커·글자 옮기기, 그리기)도 같은 미리보기 위에서 하므로, 옆으로 끌기만 해도 사이드바가 열리고 화면이 움직였음.
    //   이제 여는 것은 "디자인" 손잡이·"디자인 바꾸기" 버튼뿐. 닫기는 사이드바 안에서 시작한 밀기(열린 쪽 바깥으로)만.
    (function setupPresetSwipe() {
      const dr = document.getElementById('presetDrawer');
      if (!dr) return;
      let sx = 0;
      let sy = 0;
      let tracking = false;
      const end = (x, y) => {
        if (!tracking) return;
        tracking = false;
        if (!dr.classList.contains('open')) return;
        const dx = x - sx;
        const dy = y - sy;
        if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
        const fromLeft = dr.classList.contains('from-left');
        if ((fromLeft && dx < 0) || (!fromLeft && dx > 0)) closePresetDrawer();
      };
      dr.addEventListener('touchstart', (ev) => {
        if (ev.target.closest && ev.target.closest('.pd-cats, #pdPopularTrendChips')) return; // 분류 줄은 가로로 넘기는 곳
        const t = ev.touches[0];
        sx = lx = t.clientX; sy = ly = t.clientY; tracking = true;
      }, { passive: true });
      // 목록이 스크롤되면 touchend 대신 touchcancel 이 올 수 있어 마지막 손가락 위치로 판단
      let lx = 0, ly = 0;
      dr.addEventListener('touchmove', (ev) => { const t = ev.touches[0]; lx = t.clientX; ly = t.clientY; }, { passive: true });
      dr.addEventListener('touchend', (ev) => {
        const t = ev.changedTouches[0];
        end(t.clientX, t.clientY);
      }, { passive: true });
      dr.addEventListener('touchcancel', () => end(lx, ly), { passive: true });
    })();

    function applyPreset(key) {
      if (IND.key !== 'auto') return applyIndustryPreset(key);
      const p = presets[key];
      if (!p) return;
      const d = getSelectedDealer();
      delete campaign.priceTag;
      delete campaign.priceLine;
      campaign.presetKey = key;
      campaign.hook = p.hook;
      campaign.vehicle = p.vehicle;
      campaign.discountNum = p.discountNum;
      campaign.discount = p.discount;
      campaign.bullets = [...p.bullets];
      campaign.bgGradient = p.bgGradient;
      campaign.neonColor = p.neonColor;
      campaign.cutCaptions = [
        p.hook,
        (p.bullets[0] || '').replace('✔ ', ''),
        `최대 -${p.discountNum.toLocaleString()}만원 혜택 · ${p.discount}`,
        `계약 즉시 출고 가능!`
      ];
      campaign.ttsLines = [
        `${p.vehicle}, 이번 달 특별 조건!`,
        `인기 색상 선점 물량, 바로 출고됩니다.`,
        `최대 ${p.discountNum}만 원 할인 받으세요.`,
        `계약하면 바로 출고해 드립니다.`
      ];
      campaign.kakaoChat = [
        { role: 'customer', text: `팀장님! ${p.vehicle} 지금 계약하면 대기 기간이 얼마나 걸리나요? 😭` },
        { role: 'dealer', text: `아닙니다 고객님! ${(p.bullets[0] || '선점 재고 즉시출고').replace('✔ ', '')} 가능합니다 🚗` },
        { role: 'customer', text: '오 대박!! 이번 달 할인이랑 월 납입 조건은 어떻게 되나요?' },
        { role: 'dealer', text: `최대 -${p.discountNum.toLocaleString()}만원 혜택으로 ${p.discount}에 출고 가능하세요! 👇` }
      ];

      if (d && d.variation) {
        d.variation.hook = p.hook;
        d.variation.bullets = [...p.bullets];
      }

      const hookEl = document.getElementById('inputHook');
      if (hookEl) hookEl.value = campaign.hook;
      document.getElementById('inputVehicle').value = campaign.vehicle;
      document.getElementById('inputDiscountNum').value = campaign.discountNum;
      document.getElementById('inputDiscount').value = campaign.discount;
      const bulletsEl = document.getElementById('inputBullets');
      if (bulletsEl) bulletsEl.value = campaign.bullets.join('\n');
      syncPreviewPanel();
      syncTechPanel();
      AudioEngine.lastSpokenCut = -1;
      AudioEngine.prefetchTtsBuffers();
      window.__timelines['main'].seek(0.2);
    }

    // 자동차가 아닌 업종의 상품 프리셋
    function applyIndustryPreset(key) {
      const p = (AR_INDUSTRY_PRESETS[IND.key] || {})[key];
      if (!p) return;
      const d = getSelectedDealer();
      const strip = (x) => String(x || '').replace(/^✔\s*/, '');
      campaign.presetKey = key;
      campaign.hook = p.hook;
      campaign.vehicle = p.vehicle;
      campaign.discountNum = p.discountNum || 0;
      campaign.discount = p.discount;
      campaign.priceTag = p.priceTag;
      campaign.priceLine = p.priceLine;
      campaign.bullets = [...p.bullets];
      campaign.bgGradient = p.bgGradient;
      campaign.neonColor = p.neonColor;
      campaign.cutCaptions = [p.hook, strip(p.bullets[0]), `${p.priceLine} · ${p.discount}`, strip(p.bullets[1]) || `${IND.cta} 문의 환영합니다`];
      campaign.ttsLines = [`${p.vehicle}, 소개해 드릴게요.`, `${strip(p.bullets[0])}.`, `${strip(p.bullets[1])}.`, `${IND.cta} 문의 기다릴게요.`];
      campaign.kakaoChat = [
        { role: 'customer', text: `${p.vehicle} 문의드려요!` },
        { role: 'dealer', text: `네! ${strip(p.bullets[0])} 😊` },
        { role: 'customer', text: '혜택은 어떻게 되나요?' },
        { role: 'dealer', text: `${p.priceLine}, ${p.discount}입니다 👇` }
      ];
      if (d && d.variation) {
        d.variation.hook = p.hook;
        d.variation.bullets = [...p.bullets];
      }
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      setVal('inputHook', campaign.hook);
      setVal('inputVehicle', campaign.vehicle);
      setVal('inputDiscountNum', campaign.discountNum);
      setVal('inputDiscount', campaign.discount);
      setVal('inputBullets', campaign.bullets.join('\n'));
      arMatchPhotosToCaptions();
      syncPreviewPanel();
      syncTechPanel();
      AudioEngine.lastSpokenCut = -1;
      AudioEngine.prefetchTtsBuffers();
      if (window.__timelines && window.__timelines['main']) window.__timelines['main'].seek(0.2);
    }

    function arHasEnteredVehicle() {
      return IND.key !== 'personal' && campaign.vehicleEntered === true && Boolean(campaign.vehicle?.trim());
    }

    function updateCampaignFromInputs(event) {
      setTimeout(() => { if (typeof arSyncProductRows === 'function') arSyncProductRows(); }, 0);
      const field = event?.target?.id;
      if (IND.key !== 'personal' && ['inputVehicle', 'inputDiscountNum', 'inputDiscount'].includes(field)) {
        if (IND.key === 'auto' && !campaign.vehicleEntered) {
          // 처음 직접 입력할 때 기본 차량 예시의 혜택이 따라가지 않게 합니다.
          if (field !== 'inputDiscountNum') document.getElementById('inputDiscountNum').value = 0;
          if (field !== 'inputDiscount') document.getElementById('inputDiscount').value = '';
          delete campaign.priceTag;
          delete campaign.priceLine;
        }
        campaign.vehicleEntered = true;
        arScriptVariants.list = [];
        renderScriptVariantPicker();
      }
      const d = getSelectedDealer();
      const hookEl = document.getElementById('inputHook');
      if (hookEl) campaign.hook = hookEl.value;
      campaign.vehicle = document.getElementById('inputVehicle').value;
      campaign.discountNum = Number(document.getElementById('inputDiscountNum').value) || 0;
      campaign.discount = document.getElementById('inputDiscount').value;
      const bulletsEl = document.getElementById('inputBullets');
      if (bulletsEl) {
        campaign.bullets = bulletsEl.value.split('\n').filter((line) => line.trim().length > 0);
      }
      if (d && d.variation) {
        d.variation.hook = campaign.hook;
        d.variation.bullets = [...campaign.bullets];
      }
      clearTimeout(window._arCampaignInputDebounce);
      window._arCampaignInputDebounce = setTimeout(() => {
        const capEl = document.getElementById('dlrCaptionTextarea');
        if (capEl && document.activeElement !== capEl) capEl.value = buildCaption(d);
        syncTechPanel();
        if (typeof arResetAndRebuildNarration === 'function') arResetAndRebuildNarration();
        if (window.__timelines?.main) window.__timelines['main'].seek(window.__timelines['main'].currentTime || 0);
      }, 220);
    }

    function batchGenerateToStaging() {
      randomizeAllDealersVariation();
      dealers.forEach((d) => {
        if (d.status !== 'PUBLISHED') d.status = 'PENDING';
      });
      renderQuickSelector();
      renderAdminDealerList();
      switchMainTab('preview');
    }

    function closeExportedVideoModal() {
      const modal = document.getElementById('exportedVideoModal');
      const vid = document.getElementById('exportedVideoPlayer');
      if (vid) vid.pause();
      if (modal) modal.classList.add('hidden');
    }

    let arExportBusy = false;
    let arPendingExport = null;
    function arRecordedFilename(blob, seconds) {
      return `autoreelsmaker_dealer_${Math.round(seconds)}s.${String(blob.type).includes('mp4') ? 'mp4' : 'webm'}`;
    }
    function arCheckExportDuration(duration, seconds) {
      const tolerance = Math.min(0.5, Math.max(0.08, seconds * 0.08));
      if (!Number.isFinite(duration) || duration <= 0 || duration + tolerance < seconds) {
        throw new Error(`전체 ${seconds.toFixed(1)}초 중 ${Number.isFinite(duration) ? duration.toFixed(1) : '0'}초만 기록돼 저장하지 않았습니다. 다시 만들어 주세요.`);
      }
    }

    function arLoadExportModule() {
      // 이전 응답의 잘못된 Content-Type이 브라우저 캐시에 남아 있어도 다시 받는다.
      return import('/assets/vendor/mediabunny-1.66.2/mediabunny.min.mjs?v=2');
    }

    async function arCheckExportTracks(blob, seconds, expectAudio) {
      const { Input, BlobSource, ALL_FORMATS } = await arLoadExportModule();
      const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
      try {
        const tracks = [await input.getPrimaryVideoTrack()];
        if (expectAudio) tracks.push(await input.getPrimaryAudioTrack());
        for (const track of tracks) {
          if (!track) throw new Error('영상 또는 오디오 트랙이 빠져 저장하지 않았습니다. 다시 만들어 주세요.');
          const duration = (await track.computeDuration()) - (await track.getFirstTimestamp());
          arCheckExportDuration(duration, seconds);
        }
      } finally { input.dispose(); }
    }

    async function arValidateRecordedVideo(blob, seconds, expectAudio) {
      if (!blob || blob.size < 1000) throw new Error('영상 파일이 완성되지 않았습니다. 다시 만들어 주세요.');
      const url = URL.createObjectURL(blob);
      const video = document.createElement('video');
      try {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('완성 영상 확인 시간이 초과되었습니다.')), 10000);
          video.onloadedmetadata = () => { clearTimeout(timer); resolve(); };
          video.onerror = () => { clearTimeout(timer); reject(new Error('완성 영상을 읽지 못했습니다.')); };
          video.src = url;
        });
        if (video.videoWidth !== 1080 || video.videoHeight !== 1920) throw new Error('영상 해상도를 확인하지 못했습니다. 다시 만들어 주세요.');
        if (Number.isFinite(video.duration)) arCheckExportDuration(video.duration, seconds);
        await arCheckExportTracks(blob, seconds, expectAudio);
      } finally { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); }
    }
    // 실시간 녹화의 불규칙한 타임스탬프를 저장 전에 일정한 프레임 간격으로 맞춘다.
    async function arFinalizeExportFrames(recorded, bitrate, text, remuxOnly = false) {
      const isMp4 = recorded.type.includes('mp4');
      if (remuxOnly && !isMp4) return recorded;
      const { Input, BlobSource, ALL_FORMATS, Output, BufferTarget, Mp4OutputFormat, WebMOutputFormat, Conversion } =
        await arLoadExportModule();
      const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(recorded) });
      try {
        const video = await input.getPrimaryVideoTrack();
        if (!video) return recorded;
        const target = new BufferTarget();
        const output = new Output({ format: isMp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
        const conversion = await Conversion.init({
          input, output, ...(remuxOnly ? {} : {video:{codec: video.codec, frameRate: arExportFps, bitrate, forceTranscode: true}})
        });
        if (!conversion.isValid || conversion.discardedTracks.length) return recorded;
        conversion.onProgress = progress => {
          if (text) text.textContent = '영상 움직임 정리 중 ' + Math.round(progress * 100) + '%';
        };
        await conversion.execute();
        return new Blob([target.buffer], { type: recorded.type });
      } finally { input.dispose(); }
    }

    async function exportSynthesizedVideo() {
      if (arExportBusy) return;
      if (!arFinalAudioUnlocked) {
        arToast('엔딩까지 마치면 발행 단계에서 완성본을 만들 수 있어요.');
        switchStudioTab(arFirstMissingStep() || 'publish'); return;
      }
      const d = getSelectedDealer(), drmCode = evaluateDealerDrmStatus(d);
      if (drmCode === 3) { arToast('엔딩 연락처와 구독에 등록된 연락처를 확인해 주세요.'); return; }
      if (drmCode !== 1) { openBillingCheckoutModal(true); return; }
      if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
        arToast('이 브라우저는 영상 저장을 지원하지 않습니다. 최신 Chrome 또는 Safari에서 열어 주세요.'); return;
      }
      const candidates = [
        'video/mp4;codecs="avc1.640028,mp4a.40.2"',
        'video/mp4;codecs=avc1.640028,mp4a.40.2',
        'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'
      ];
      const mimeType = candidates.find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) { arToast('이 브라우저에서 지원하는 영상 저장 형식이 없습니다.'); return; }
      const btn = document.getElementById('exportVideoBtn'), text = document.getElementById('exportBtnText');
      const width = canvas.width, height = canvas.height;
      const fingerprint = JSON.stringify([campaign.vehicle, campaign.cutCaptions, campaign.ttsLines, campaign.designStyle, campaign.scenePlan, campaign.cutTransitions, campaign.cutOverlays, (campaign.uploadedPhotos || []).map(p => p && p.src), AudioEngine.ttsVoice, AudioEngine.bgmStyle, AudioEngine.bgmStyle === "custom_mp3" ? AudioEngine.customBgmAudioEl?.src : "", AudioEngine.sfxMode, arCardEmpty(), d.name, d.phone, d.branch]);
      let canvasStream, recorder, progressTimer, stopTimer, onVisibility;
      arExportBusy = true;
      if (btn) btn.disabled = true;
      try {
        let pending = arPendingExport && arPendingExport.fingerprint === fingerprint ? arPendingExport : null;
        if (!pending) {
          arPendingExport = null;
          if (document.hidden) throw new Error('화면을 열어 둔 상태에서 영상을 만들어 주세요.');
          isPlaying = false; AudioEngine.stopTts();
          if (!AudioEngine.enabled) toggleAudioMaster(true);
          const audioContext = AudioEngine.ensureContext();
          await audioContext.resume();
          const effectsReady = AudioEngine.prepareSceneSfx();
          let skipVoiceForExport = AudioEngine.ttsVoice === 'off';
          if (!skipVoiceForExport && arVoiceAllowed() && (!arActiveMemeDialogue() || campaign.cutCaptions.some(line => String(line || '').trim()))) {
            if (text) text.textContent = '성우 음성 준비 중…';
            let timeout;
            let ttsErr = null;
            try {
              const ready = AudioEngine.prefetchTtsBuffers(true);
              await Promise.race([ready, new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('성우 음성이 아직 준비되지 않았습니다.')), 45000); })]);
            } catch (e) {
              ttsErr = e;
            } finally { clearTimeout(timeout); }
            const missingVoice = Boolean(ttsErr) || !AudioEngine.masterBuffer || (AudioEngine.masterWantKey && AudioEngine.masterKey !== AudioEngine.masterWantKey);
            if (missingVoice) {
              const goWithoutVoice = window.confirm('성우 음성을 준비하지 못했습니다.\n성우 없이 배경음악(BGM)·자막만으로 바로 영상을 만들까요?\n\n(확인: BGM·자막만으로 만들기 · 취소: 다시 시도)');
              if (goWithoutVoice) {
                skipVoiceForExport = true;
                AudioEngine.stopTts();
                if (typeof arToast === 'function') arToast('성우 없이 배경음악(BGM)·자막만으로 영상을 만듭니다.', true);
              } else {
                throw new Error(ttsErr?.message || '성우 음성을 만들지 못했습니다. 음성을 다시 준비하거나 [성우 없이 만들기]를 선택해 주세요.');
              }
            }
          }
          if (!skipVoiceForExport) refitDurationToNarration();
          await effectsReady;
          if (typeof window.__arPinnedCut === 'number' && window.__arPinnedCut >= 0) window.__arPinnedCut = -1;
          canvas.width = 1080; canvas.height = 1920;
          window.__exportingVideo = true;
          window.__exportStartedAt = 0;
          window.__timelines.main.seek(0);
          const firstClip = arActiveMemeDialogue() && campaign.uploadedPhotos[0];
          if (firstClip?._isVideo) {
            firstClip.pause();
            const start = firstClip._continuousVideo ? Number(firstClip._trimStart) || 0 : 0;
            if (Math.abs(firstClip.currentTime - start) > 0.001) firstClip.currentTime = start;
            await new Promise((resolve, reject) => {
              const finish = () => {
                clearTimeout(timer);
                firstClip.removeEventListener('seeked', ready);
                firstClip.removeEventListener('loadeddata', ready);
              };
              const ready = () => {
                if (firstClip.seeking || firstClip.readyState < 2) return;
                finish();
                resolve();
              };
              const timer = setTimeout(() => {
                finish();
                reject(new Error('첫 장면을 불러오지 못했습니다. 다시 저장해 주세요.'));
              }, 5000);
              firstClip.addEventListener('seeked',ready);
              firstClip.addEventListener('loadeddata',ready);
              ready();
            });
            firstClip._memeFrameStamp = null;
            window.__timelines.main.seek(0);
          }
          canvasStream = canvas.captureStream(arExportFps);
          const tracks = [...canvasStream.getVideoTracks(), ...(AudioEngine.streamDest ? AudioEngine.streamDest.stream.getAudioTracks() : [])];
          const isMobileExport = (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 768px)').matches) || (typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0);
          const bitrate = isMobileExport ? 8000000 : 12000000;
          recorder = new MediaRecorder(new MediaStream(tracks), { mimeType, videoBitsPerSecond: bitrate });
          const cleanMime = recorder.mimeType.includes('mp4') ? 'video/mp4' : 'video/webm';
          const fullVoice = !skipVoiceForExport && AudioEngine.ttsVoice !== 'off' && !AudioEngine.shouldUseCutSyncedPlayback() ? AudioEngine.masterBuffer : null;
          const seconds = Math.max(0.1, Number(TOTAL_DURATION) || 12, fullVoice?.duration || 0), chunks = [];
          const recorded = await new Promise((resolve, reject) => {
            let stopped = false;
            const fail = message => {
              if (stopped) return; stopped = true;
              if (recorder.state !== 'inactive') recorder.stop();
              reject(new Error(message));
            };
            onVisibility = () => { if (document.hidden) fail('화면이 닫혀 영상 만들기를 중단했습니다. 이용 횟수는 차감하지 않았습니다.'); };
            document.addEventListener('visibilitychange', onVisibility);
            recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
            recorder.onerror = () => fail('영상 저장 중 오류가 발생했습니다. 이용 횟수는 차감하지 않았습니다.');
            recorder.onstop = () => { if (!stopped) { stopped = true; resolve(new Blob(chunks, { type: cleanMime })); } };
            const started = performance.now();
            window.__exportStartedAt = started;
            const audioStart = audioContext.currentTime;
            window.__arExportElapsed = () => Math.max(0, audioContext.currentTime - audioStart);
            // timeslice(200) 없이 단일 컨테이너로 녹화해야 인스타 스토리·갤러리에서 2~3초로 잘려 인식되는 프래그먼트 MP4 문제를 방지함
            recorder.start();
            AudioEngine.lastSfxSlot = -2;
            AudioEngine.lastSfxTime = -1;
            isPlaying = true;
            if (firstClip?._isVideo) syncCutVideos(0, 0);
            AudioEngine.handleSceneSfx(0);
            AudioEngine.lastTimelineT = 0;
            if (!skipVoiceForExport && AudioEngine.ttsVoice !== 'off') AudioEngine.playMasterAt(0);
            const voiceSource = fullVoice ? AudioEngine.masterSource : null;
            if (fullVoice && !voiceSource) { fail('나레이션을 시작하지 못했습니다. 다시 저장해 주세요.'); return; }
            let voiceEnd = null;
            voiceSource?.addEventListener('ended', () => { voiceEnd = audioContext.currentTime; }, {once:true});
            AudioEngine.startBgmLoop();
            if (AudioEngine.bgmStyle === 'custom_mp3' && AudioEngine.customBgmAudioEl) {
              AudioEngine.customBgmAudioEl.currentTime = 0; AudioEngine.customBgmAudioEl.play().catch(() => {});
            }
            progressTimer = setInterval(() => { if (text) text.textContent = `영상 만드는 중 ${Math.min(99, Math.round((performance.now() - started) / (seconds * 10)))}%`; }, 200);
            // 화면과 음성을 같은 오디오 시계로 재고, 마지막 샘플이 인코더로 전달될 때까지 기다린다.
            const finish = () => {
              if (stopped || recorder.state !== 'recording') return;
              const remaining = seconds - window.__arExportElapsed();
              const tailReady = !voiceSource || (voiceEnd !== null && audioContext.currentTime >= voiceEnd + .08);
              if (remaining <= 0 && tailReady) { recorder.stop(); return; }
              if (performance.now() - started > (seconds + 10) * 1000) {
                fail('녹화 중 오디오가 멈췄습니다. 다시 저장해 주세요.');
                return;
              }
              stopTimer = setTimeout(finish, Math.max(40, Math.min(250, remaining * 1000)));
            };
            stopTimer = setTimeout(finish, seconds * 1000);
          });
          isPlaying = false; AudioEngine.onPlayStateChange(false);
          clearInterval(progressTimer);
          const expectAudio = tracks.some(track => track.kind === 'audio');
          await arCheckExportTracks(recorded, seconds, expectAudio);
          let blob, fixedFrameRate = false;
          if (typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined') {
            try {
              const converted = await arFinalizeExportFrames(recorded, bitrate, text);
              if (converted !== recorded) {
                await arValidateRecordedVideo(converted, seconds, expectAudio);
                blob = converted;
                fixedFrameRate = true;
              }
            } catch { /* 변환본이 짧으면 원본 패킷으로 다시 구성한다. */ }
          }
          if (!blob) {
            if (cleanMime === 'video/mp4') {
              try {
                const remuxed = await arFinalizeExportFrames(recorded, bitrate, text, true);
                await arValidateRecordedVideo(remuxed, seconds, expectAudio);
                blob = remuxed;
              } catch { /* 원본도 플레이어가 전체 길이로 인식할 때만 사용한다. */ }
            }
            if (!blob) {
              await arValidateRecordedVideo(recorded, seconds, expectAudio);
              blob = recorded;
            }
          }
          pending = { blob, seconds, fixedFrameRate, fingerprint, requestId: crypto.randomUUID() };
          arPendingExport = pending;
        }
        if (window.AR_SERVER && AR_SERVER.mode) {
          if (text) text.textContent = '완성 영상 저장 확인 중…';
          const q = await arApi('consume-export', { requestId: pending.requestId });
          if (!q.ok) throw new Error((q.body && q.body.message) || '저장 확인을 완료하지 못했습니다. 다시 누르면 같은 영상으로 재시도합니다.');
          if (AR_SERVER.me && AR_SERVER.me.usage) { AR_SERVER.me.usage.exports = q.body.used; AR_SERVER.me.usage.exportLimit = q.body.cap; }
        }
        if (window.lastRecordedVideoUrl) URL.revokeObjectURL(window.lastRecordedVideoUrl);
        window.lastRecordedVideoBlob = pending.blob;
        window.lastRecordedVideoUrl = URL.createObjectURL(pending.blob);
        window.lastRecordedMime = pending.blob.type;
        document.getElementById('exportDownloadLabel').textContent =
          pending.blob.type.includes('mp4') ? 'MP4 영상 다운로드' : 'WebM 영상 다운로드';
        window.lastRecordedFilename = arRecordedFilename(pending.blob, pending.seconds);
        arPendingExport = null;
        const player = document.getElementById('exportedVideoPlayer');
        if (player) { player.src = window.lastRecordedVideoUrl; player.play().catch(() => {}); }
        const meta = document.getElementById('exportedVideoMeta');
        if (meta) meta.textContent = `${Math.round(pending.seconds)}초 · 1080×1920 · ${pending.fixedFrameRate ? arExportFps + 'fps · ' : ''}${pending.blob.type.includes('mp4') ? 'MP4' : 'WebM (이 브라우저는 MP4 저장 미지원)'} · ${(pending.blob.size / 1048576).toFixed(1)}MB`;
        document.getElementById('exportedVideoModal')?.classList.remove('hidden');
      } catch (e) {
        arToast(e.message || '영상 만들기에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      } finally {
        clearInterval(progressTimer); clearTimeout(stopTimer);
        if (onVisibility) document.removeEventListener('visibilitychange', onVisibility);
        if (recorder && recorder.state !== 'inactive') recorder.stop();
        if (canvasStream) canvasStream.getTracks().forEach(track => track.stop());
        window.__exportingVideo = false; window.__exportStartedAt = 0; window.__arExportElapsed = null; isPlaying = false;
        pauseAllCutVideos(); AudioEngine.onPlayStateChange(false);
        canvas.width = width; canvas.height = height;
        window.__timelines.main.seek(0);
        if (typeof updatePlayPauseUI === 'function') updatePlayPauseUI();
        arExportBusy = false;
        if (btn) btn.disabled = false;
        if (text) text.textContent = arPendingExport ? '완성 영상 저장 다시 확인' : `영상 만들기 · ${Math.round(TOTAL_DURATION)}초`;
      }
    }

    const arShareCopies = new WeakMap();
    const arShareLimit = 50 * 1024 * 1024;

    async function arPrepareShareCopy(blob, onProgress) {
      // Mediabunny 1.66.2 (MPL-2.0), 원본 https://github.com/Vanilagy/mediabunny
      const { Input, ALL_FORMATS, BlobSource, Output, Mp4OutputFormat, BufferTarget, Conversion } =
        await arLoadExportModule();
      const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
      try {
        const duration = await input.computeDuration();
        if (!Number.isFinite(duration) || duration <= 0) throw Error('영상 길이 확인 실패');
        const bitrate = Math.min(4500000, Math.floor(arShareLimit * 8 * 0.8 / duration) - 192000);
        if (bitrate < 200000) throw Error('공유 가능한 영상 길이 초과');
        const target = new BufferTarget();
        const output = new Output({ format: new Mp4OutputFormat(), target });
        const conversion = await Conversion.init({
          input, output, video: { codec: 'avc', width: 720, frameRate: 30, bitrate, forceTranscode: true }
        });
        if (!conversion.isValid || conversion.discardedTracks.length) throw Error('공유용 영상 변환 미지원');
        conversion.onProgress = onProgress;
        await conversion.execute();
        if (!target.buffer?.byteLength || target.buffer.byteLength > arShareLimit) throw Error('공유 용량 초과');
        const copy = new Blob([target.buffer], { type: 'video/mp4' });
        await arCheckExportTracks(copy, duration, Boolean(await input.getPrimaryAudioTrack()));
        return copy;
      } finally { input.dispose(); }
    }

    async function shareRecordedVideoMobile() {
      const notice = document.getElementById('saveStatusNotice');
      const blob = window.lastRecordedVideoBlob;
      if (!blob?.size) {
        notice.textContent = '먼저 영상을 만들어 주세요.';
        return;
      }

      const btn = document.getElementById('shareVideoBtn');
      const needsCopy = blob.size > arShareLimit && /Android/.test(navigator.userAgent);
      if (navigator.share && needsCopy && !arShareCopies.has(blob)) {
        if (btn.disabled) return;
        btn.disabled = true;
        document.getElementById('exportedVideoPlayer')?.pause();
        notice.textContent = '공유용 영상을 준비하고 있어요…';
        try {
          const copy = await arPrepareShareCopy(blob, progress => {
            if (window.lastRecordedVideoBlob === blob) notice.textContent = `공유용 영상 준비 중 · ${Math.round(progress * 100)}%`;
          });
          arShareCopies.set(blob, copy);
          if (window.lastRecordedVideoBlob === blob) notice.textContent = '영상이 준비됐어요. 앱으로 공유를 한 번 더 눌러 주세요.';
        } catch {
          if (window.lastRecordedVideoBlob === blob) notice.textContent = '공유용 영상을 준비하지 못했어요. 다운로드로 저장한 뒤 앱에서 선택해 주세요.';
        } finally { btn.disabled = false; }
        return;
      }

      const copy = arShareCopies.get(blob);
      let filename = window.lastRecordedFilename || arRecordedFilename(blob, Math.round(TOTAL_DURATION));
      if (copy) filename = filename.replace(/\.[^.]+$/, '') + '.mp4';
      const file = new File([copy || blob], filename, { type: (copy || blob).type || window.lastRecordedMime });
      const data = { files: [file] };
      if (!navigator.share || (navigator.canShare && !navigator.canShare(data))) {
        notice.textContent = '이 브라우저에서 이 영상을 공유할 수 없어요. 위의 다운로드 버튼으로 저장한 뒤 앱에서 선택해 주세요.';
        return;
      }

      try {
        notice.textContent = '영상을 공유할 앱을 선택해 주세요.';
        await navigator.share(data);
        notice.textContent = '휴대폰 공유창으로 영상을 전달했어요.';
      } catch (error) {
        notice.textContent = error.name === 'AbortError' ? '공유를 취소했어요.'
          : '휴대폰에서 영상 공유를 열지 못했어요. 위의 다운로드 버튼으로 저장한 뒤 앱에서 선택해 주세요.';
      }
    }

    async function saveRecordedVideoToDisk() {
      const notice = document.getElementById('saveStatusNotice');
      const blob = window.lastRecordedVideoBlob;
      const durSec = Math.round(TOTAL_DURATION || 12);
      const safeFilename = window.lastRecordedFilename || arRecordedFilename(blob, durSec);

      if (!blob) {
        if (notice) notice.textContent = '⚠️ 먼저 영상 제작 버튼을 눌러 녹화를 완료해주세요.';
        return;
      }

      // 1. 브라우저의 네이티브 파일 저장 다이얼로그(showSaveFilePicker) 시도 (크롬·엣지 윈도우/맥 100% 호환)
      if (typeof window.showSaveFilePicker === 'function') {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: safeFilename,
            types: [{
              description: blob.type.includes('mp4') ? 'MP4 동영상' : 'WebM 동영상',
              accept: { [blob.type.includes('mp4') ? 'video/mp4' : 'video/webm']: [blob.type.includes('mp4') ? '.mp4' : '.webm'] }
            }]
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          if (notice) {
            notice.innerHTML = `✅ <b>${safeFilename}</b> 파일 저장이 완료되었습니다!`;
            notice.className = 'text-[12px] text-[#4cc38a] text-center font-medium leading-relaxed pt-1';
          }
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return; // 사용자가 취소한 경우
          console.warn('showSaveFilePicker fallback:', err);
        }
      }

      // 2. 브라우저의 미디어 형식 검사(코덱 미지원 차단)를 우회하기 위해 바이너리 스트림으로 변환 후 다운로드
      try {
        const downloadBlob = new Blob([blob], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(downloadBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = safeFilename;
        a.rel = 'noopener';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          a.remove();
          URL.revokeObjectURL(url);
        }, 60000);

        if (notice) {
          notice.innerHTML = `✅ <b>${safeFilename}</b> 다운로드가 시작되었습니다.<br><span class="text-[#a1a1a6]">혹시 앱 내 브라우저에서 다운로드가 막힌다면 위의 <b>[새 창에서 영상 열기]</b>를 눌러 우클릭 또는 길게 눌러 저장하세요.</span>`;
          notice.className = 'text-[12px] text-[#4cc38a] text-center leading-relaxed pt-1';
        }
      } catch (err) {
        console.error('Download error:', err);
        // 3. 다운로드 실패 시 새 창 열기로 자동 전환
        openRecordedVideoInNewTab();
      }
    }

    function openRecordedVideoInNewTab() {
      const blob = window.lastRecordedVideoBlob;
      if (!blob) {
        alert('먼저 영상 제작을 완료해주세요.');
        return;
      }
      const durSec = Math.round(TOTAL_DURATION || 12);
      const safeFilename = window.lastRecordedFilename || arRecordedFilename(blob, durSec);
      const url = window.lastRecordedVideoUrl || URL.createObjectURL(blob);
      if (!window.lastRecordedVideoUrl) window.lastRecordedVideoUrl = url;

      const win = window.open('', '_blank');
      if (win) {
        win.document.write(`
          <!DOCTYPE html>
          <html lang="ko">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>AutoReelsMaker — 릴스 영상 다운로드</title>
            <style>
              * { box-sizing: border-box; }
              body {
                margin: 0;
                padding: 24px 16px;
                background: #09090b;
                color: #ededed;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                min-height: 100vh;
                text-align: center;
              }
              video {
                width: 100%;
                max-width: 320px;
                aspect-ratio: 9/16;
                border-radius: 16px;
                box-shadow: 0 20px 50px rgba(0,0,0,0.85);
                border: 1px solid #27272a;
                background: #000;
              }
              .box {
                margin-top: 20px;
                display: flex;
                flex-direction: column;
                gap: 12px;
                width: 100%;
                max-width: 320px;
              }
              .btn-dl {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                padding: 12px 20px;
                border-radius: 10px;
                font-weight: 600;
                text-decoration: none;
                font-size: 14px;
                background: #3b82f6;
                color: #fff;
              }
              .btn-close {
                padding: 10px;
                background: #18181b;
                color: #a1a1a6;
                border: 1px solid #27272a;
                border-radius: 10px;
                cursor: pointer;
                font-size: 13px;
              }
              .tip {
                margin-top: 16px;
                font-size: 12px;
                color: #71717a;
                line-height: 1.6;
                word-break: keep-all;
                background: #18181b;
                padding: 12px;
                border-radius: 10px;
                border: 1px solid #27272a;
              }
            </style>
          </head>
          <body>
            <video src="${url}" controls autoplay loop playsinline></video>
            <div class="box">
              <a href="${url}" download="${safeFilename}" class="btn-dl">⬇️ 동영상 파일 직접 저장하기</a>
              <button onclick="window.close()" class="btn-close">창 닫기</button>
            </div>
            <div class="tip">
              💡 <b>모바일:</b> 위 영상을 1~2초간 <b>길게 꾹 누르면</b> [동영상 저장] 또는 [사진에 저장] 메뉴가 뜹니다.<br>
              💡 <b>PC:</b> 위 영상을 마우스 <b>우클릭</b>한 뒤 [동영상을 다른 이름으로 저장]을 누르셔도 저장됩니다.
            </div>
          </body>
          </html>
        `);
      } else {
        // 팝업이 차단된 환경일 경우 현재 창에서 직접 열기
        window.location.href = url;
      }
    }

    function copyLocalStudioPath() {
      const localPath = 'C:\\Users\\ektjt\\.gemini\\antigravity\\scratch\\dealer-reels-platform\\public\\index.html';
      const notice = document.getElementById('saveStatusNotice');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(localPath).then(() => {
          if (notice) {
            notice.textContent = `✅ 경로가 복사되었습니다! 크롬(Chrome) 주소창에 Ctrl+V로 붙여넣고 엔터를 누르면 파일 저장이 100% 작동합니다: ${localPath}`;
            notice.className = 'text-xs text-emerald-400 font-bold text-center leading-relaxed';
          }
        }).catch(() => {
          if (notice) notice.textContent = `경로: ${localPath}`;
        });
      } else if (notice) {
        notice.textContent = `경로: ${localPath}`;
      }
    }

    async function approveAndPublishToInstagram() {
      if (window.AR_SERVER && AR_SERVER.mode) return arSnsPublish();
      const d = getSelectedDealer();
      const logBox = document.getElementById('publishLogBox');
      const logLines = document.getElementById('publishLogLines');
      const stepStatus = document.getElementById('publishStepStatus');

      const selectedChannels = [];
      if (document.getElementById('snsCheckIg')?.checked) selectedChannels.push('instagram');
      if (document.getElementById('snsCheckYt')?.checked) selectedChannels.push('youtube');
      if (document.getElementById('snsCheckTt')?.checked) selectedChannels.push('tiktok');
      if (document.getElementById('snsCheckFb')?.checked) selectedChannels.push('facebook');
      if (document.getElementById('snsCheckTh')?.checked) selectedChannels.push('threads');
      if (selectedChannels.length === 0) selectedChannels.push('instagram');

      logBox.classList.remove('hidden');
      logLines.innerHTML = '';
      const schedOn = document.getElementById('snsScheduleEnabled')?.checked;
      const schedAt = document.getElementById('snsScheduleAt')?.value;
      stepStatus.textContent = schedOn && schedAt
        ? `선택된 ${selectedChannels.length}개 SNS 채널 예약 설정 중...`
        : `선택된 ${selectedChannels.length}개 SNS 채널 동시 발행 중...`;

      // 체험 모드: 실제 SNS에는 올라가지 않음 (회원 서버가 켜지면 내 계정을 연결해 실제로 발행)
      const steps = [
        `체험 모드입니다 — 실제 SNS에는 올라가지 않습니다.`,
        `[1] ${d.name} ${d.title} 시안 확인 → 9:16 영상 준비`
      ];
      if (schedOn && schedAt) steps.push(`[예약] ${schedAt.replace('T', ' ')} 자동 발행 예약 확인`);
      const nameOf = { instagram: '인스타그램 릴스', youtube: '유튜브 쇼츠', tiktok: '틱톡', facebook: '페이스북 릴스', threads: '스레드' };
      selectedChannels.forEach((c) => steps.push(`[체험] ${nameOf[c] || c} 발행 흐름 확인`));
      steps.push(`체험 완료 — 실제 발행은 회원 가입 후 SNS 계정을 연결하면 쓸 수 있습니다.`);

      steps.forEach((msg, index) => {
        setTimeout(() => {
          const line = document.createElement('div');
          line.textContent = msg;
          if (index === steps.length - 1) {
            line.className = 'text-emerald-400 font-bold pt-1';
            d.status = 'PUBLISHED';
            stepStatus.textContent = `${selectedChannels.length}개 채널 게시 완료!`;
            renderQuickSelector();
            renderAdminDealerList();
            syncPreviewPanel();
          }
          logLines.appendChild(line);
        }, (index + 1) * 420);
      });
    }

    function requestRevision() {
      const d = getSelectedDealer();
      d.status = 'REVISION';
      renderQuickSelector();
      renderAdminDealerList();
      syncPreviewPanel();
    }

    function syncTechPanel() {
      const d = getSelectedDealer();
      document.getElementById('hfCodeBlock').textContent =
`<!-- HyperFrames 표준 DOM 클립 & 타임라인 등록 -->
<div id="clip-hook" class="clip" data-start="0" data-duration="3" data-track-index="0"></div>
<div id="clip-showcase" class="clip" data-start="3" data-duration="5" data-track-index="0"></div>
<div id="clip-lower-third" class="clip" data-start="0" data-duration="8" data-track-index="1">
  ${d.branch} | ${d.name} ${d.title} | ${d.phone}
</div>
<div id="clip-dealer-outro" class="clip" data-start="8" data-duration="4" data-track-index="0">
  3D Metallic Business Card + QR (${d.token})
</div>

<script>
  // Paused deterministic timeline registered on window.__timelines
  window.__timelines = window.__timelines || {};
  window.__timelines["main"] = tl; // seek(frame / 60)
<\/script>`;

      document.getElementById('igApiCodeBlock').textContent =
`// hyperframes-renderer.js: 프레임 단위 시킹 캡처 -> FFmpeg 파이프
for (let frame = 0; frame < 720; frame++) {
  await page.evaluate((t) => window.__timelines["main"].seek(t), frame / 60);
  const png = await page.screenshot({ type: 'png' });
  ffmpeg.stdin.write(png);
}

// 승인 완료 즉시 Instagram Graph API REELS 발행
POST https://graph.facebook.com/v19.0/${d.igUsername.replace('@', '')}/media
{
  "media_type": "REELS",
  "video_url": "https://staging.autoreels.kr/renders/hf_reel_${d.id}.mp4",
  "caption": ${JSON.stringify(buildCaption(d))}
}`;
    }

    function openNewDealerModal() {
      arFillNewDealerFieldsForIndustry();
      document.getElementById('newDealerModal').classList.remove('hidden');
    }
    function closeNewDealerModal() {
      document.getElementById('newDealerModal').classList.add('hidden');
    }
    function submitNewDealer() {
      const name = document.getElementById('modalName').value.trim();
      const title = document.getElementById('modalTitle').value.trim();
      const branch = document.getElementById('modalBranch').value.trim();
      const phone = document.getElementById('modalPhone').value.trim() || '010-0000-0000';
      const igUsername = document.getElementById('modalIgId').value.trim() || '@dealer_official';
      const promoTag = document.getElementById('modalPromo').value.trim();

      const colors = ['#8b5cf6', '#ec4899', '#06b6d4', '#3b82f6'];
      const newId = 'dlr_' + (dealers.length + 1);
      dealers.push({
        id: newId,
        name,
        title,
        branch,
        phone,
        igUsername: igUsername.startsWith('@') ? igUsername : '@' + igUsername,
        igPwMasked: 'AES256:7c4e...91a0 (암호화 보관)',
        accentColor: colors[dealers.length % colors.length],
        promoTag,
        token: 'tok_' + Math.random().toString(36).substring(2, 8),
        avatarImg: null,
        status: 'PENDING',
        variation: createShuffledVariation()
      });

      closeNewDealerModal();
      selectDealer(newId, true);
    }

    // --- 내장 AI 실사 차량 화보 4종 & 한국인 카마스터 실사 프로필 3종 탑재 완료 ---
    const BUILT_IN_AI_CAR_PHOTOS = [{"label":"1. 쏘렌토 외관","dataUrl":"/assets/samples/builtin-car-1.jpg"},{"label":"2. 쏘렌토 운전석","dataUrl":"/assets/samples/builtin-car-2.jpg"},{"label":"3. 2열 캡틴시트","dataUrl":"/assets/samples/builtin-car-3.jpg"},{"label":"4. 쏘렌토 출고","dataUrl":"/assets/samples/builtin-car-4.jpg"}];

    function renderPhotoThumbnailsGrid() {
      const thumbContainer = document.getElementById('aiPhotoThumbnails');
      if (!thumbContainer) return;
      const targetCuts = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      const mainDur = typeof getMainDuration === 'function' ? getMainDuration() : 10;
      thumbContainer.innerHTML = '';
      (campaign.uploadedPhotos || []).forEach((imgObj, idx) => {
        const sceneUnit = mainDur / Math.max(1, campaign.uploadedPhotos.length);
        const sceneStart = typeof toRealTime === 'function' ? toRealTime(idx * sceneUnit) : idx * sceneUnit;
        const sceneEnd = idx + 1 >= campaign.uploadedPhotos.length
          ? mainDur
          : (typeof toRealTime === 'function' ? toRealTime((idx + 1) * sceneUnit) : (idx + 1) * sceneUnit);
        const sTime = sceneStart.toFixed(1);
        const eTime = sceneEnd.toFixed(1);
        const label =
          imgObj._label ||
          (!campaign.isUserCustomPhotos && BUILT_IN_AI_CAR_PHOTOS[idx] && BUILT_IN_AI_CAR_PHOTOS[idx].label) ||
          `${idx + 1}. 컷 ${idx + 1}`;
        const srcUrl = imgObj._dataUrl || imgObj.src || '';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.onclick = () => { if (typeof seekToTime === 'function') seekToTime(sceneStart + 0.1); };
        btn.className =
          'relative rounded-[8px] overflow-hidden border border-[var(--border)] hover:border-[#3b82f6] transition group aspect-[9/14] bg-black cursor-pointer';
        btn.innerHTML = `
          ${srcUrl ? `<img src="${srcUrl}" class="w-full h-full object-cover group-hover:scale-105 transition" />` : ''}
          <span class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/80 font-mono text-[10px] text-[#4cc38a]">${sTime}~${eTime}s</span>
          ${imgObj._isVideo ? '<span class="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#3b82f6] text-[10px] text-white">영상</span>' : ''}
          <span class="absolute bottom-0 inset-x-0 bg-black/80 text-[#ededed] text-[11px] py-0.5 text-center truncate px-1">${label}</span>
        `;
        thumbContainer.appendChild(btn);
      });
      const statusEl = document.getElementById('photoUploadStatus');
      if (statusEl) {
        const sceneCount = (campaign.uploadedPhotos || []).length;
        statusEl.textContent = `${campaign.isUserCustomPhotos ? '내가 올린' : '기본'} 사진·영상 ${sceneCount}개 · 대본 ${targetCuts}컷`;
      }
      arRenderLookbookPhotoTools();
    }

    const arLookbookUploadJobs = new WeakMap();
    document.getElementById('arLookbookFinishedCards')?.addEventListener('change', (event) => {
      campaign.lookbookFinishedCards = event.target.checked;
      arRenderLookbookPhotoTools();
      const timeline = window.__timelines?.main;
      if (timeline) timeline.seek(timeline.currentTime);
    });
    function arRenderLookbookPhotoTools() {
      const section = document.getElementById('arLookbookPhotoTools');
      if (!section) return;
      const cuts = getTargetCutCount();
      const show = arFindDesign(campaign.designStyle)?.mstyle === 'in_lookbook_still';
      section.classList.toggle('hidden', !show);
      if (!show) return;
      const finished = Boolean(campaign.lookbookFinishedCards);
      document.getElementById('arLookbookFinishedCards').checked = finished;
      document.getElementById('arLookbookPhotoHelp').textContent = finished
        ? '위의 사진 올리기에서 완성된 카드를 순서대로 선택해 주세요. 사진과 글자가 포함된 카드가 그대로 표시돼요.'
        : '왼쪽에 놓을 상품컷을 상세 컷마다 최대 4장 골라 주세요. 오른쪽에는 해당 컷의 착용 사진이 보여요.';
      const rows = document.getElementById('arLookbookPhotoRows');
      rows.replaceChildren();
      if (finished) return;
      for (let cut = 1; cut < cuts - 1; cut++) {
        const row = document.createElement('div');
        const count = campaign.scenePlan?.[cut]?.lookbookItems?.length || 0;
        row.className = 'flex items-center justify-between gap-2';
        row.innerHTML = `
          <span class="text-[12px] text-[#a1a1a6]">${cut + 1}컷 · ${count}장</span>
          <div class="flex items-center gap-1.5">
            <label class="btn-secondary min-h-9 px-2.5 text-[12px] inline-flex items-center cursor-pointer">
              ${count ? '사진 바꾸기' : '사진 선택'}
              <input class="sr-only" type="file" accept="image/*" multiple data-lookbook-cut="${cut}" aria-label="${cut + 1}컷 상품 사진 선택">
            </label>
            ${count ? `<button type="button" class="btn-secondary min-h-9 px-2.5 text-[12px]" aria-label="${cut + 1}컷 상품 사진 지우기">지우기</button>` : ''}
          </div>`;
        row.querySelector('input').addEventListener('change', (event) => arLoadLookbookPhotos(event.target, cut));
        row.querySelector('button')?.addEventListener('click', () => {
          const plan = campaign.scenePlan?.[cut];
          if (!plan) return;
          arLookbookUploadJobs.delete(plan);
          delete plan.lookbookItems;
          arLookbookItemCache.delete(plan);
          arRefreshLookbookPhotoCut(cut);
        });
        rows.appendChild(row);
      }
    }

    function arRefreshLookbookPhotoCut(cut) {
      arRenderLookbookPhotoTools();
      seekToTime(getCutStart(cut) + 0.03);
    }

    async function arLoadLookbookPhotos(input, cut) {
      const files = Array.from(input.files || []);
      if (!files.length) return;
      if (files.length > 4) {
        input.value = '';
        arToast('한 컷에 상품 사진을 4장까지 고를 수 있어요.');
        return;
      }
      if (!Array.isArray(campaign.scenePlan)) campaign.scenePlan = [];
      const plan = campaign.scenePlan[cut] ||= {};
      const job = {};
      arLookbookUploadJobs.set(plan, job);
      await arWithPhotoImport(input, async () => {
        const images = [];
        for (const file of files) images.push(await arImportPhoto(file, { dataUrl: true, transparent: true, webp: true, maxEdge: 280 }));
        if (campaign.scenePlan?.[cut] !== plan || arLookbookUploadJobs.get(plan) !== job) return;
        const sources = images.map((img) => img._dataUrl);
        plan.lookbookItems = sources;
        arLookbookItemCache.set(plan, { sources, images });
        arRefreshLookbookPhotoCut(cut);
      });
    }

    function pickCutDefaultPhoto(cutIdx, photoIdx) {
      const idx = parseInt(photoIdx, 10);
      if (isNaN(idx) || idx < 0) return;
      if (!Array.isArray(campaign.scenePlan)) campaign.scenePlan = [];
      if (!campaign.scenePlan[cutIdx]) campaign.scenePlan[cutIdx] = {};
      campaign.scenePlan[cutIdx].photoIdx = idx;
      campaign.scenePlan[cutIdx].photoManual = true;
      if (typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
      if (typeof seekToTime === 'function' && typeof getCutStart === 'function') {
        seekToTime(getCutStart(cutIdx) + 0.1);
      }
    }

    function updateCutSceneSetting(cutIdx, field, value) {
      if (!Array.isArray(campaign.scenePlan)) campaign.scenePlan = [];
      if (!campaign.scenePlan[cutIdx]) campaign.scenePlan[cutIdx] = {};
      if (field === 'customCam') {
        if (value === '' || value === 'auto') {
          delete campaign.scenePlan[cutIdx].customCam;
        } else {
          campaign.scenePlan[cutIdx].customCam = parseInt(value, 10);
        }
      } else {
        campaign.scenePlan[cutIdx][field] = value;
        if (field === 'widget') {
          campaign.scenePlan[cutIdx]._customWidget = true;
          const kitMap = {
            BREAKING_NEWS: { layout: 'full', cap: 'lower3', deco: 'corners' },
            MAGAZINE_COVER: { layout: 'mat', cap: 'headline', deco: 'border' },
            GIANT_DISCOUNT_STAMP: { layout: 'split', cap: 'stamp', deco: 'dots' },
            KAKAO_CHAT_PAIR: { layout: 'cards', cap: 'bubble', deco: 'confetti' },
            RECEIPT_QUOTE: { layout: 'polaroid', cap: 'ticket', deco: 'none' },
            CHECKLIST_GLASS: { layout: 'notebook', cap: 'checkl', deco: 'corners' },
            NEON_TITLE: { layout: 'dim', cap: 'neon', deco: 'grain' },
            DYNAMIC_ISLAND: { layout: 'arch', cap: 'pill', deco: 'sparkle' },
            TECH_HUD: { layout: 'diag', cap: 'typer', deco: 'grid' },
            RACING_RIBBON: { layout: 'duo', cap: 'band', deco: 'leak' },
            LOWER_THIRD: { layout: 'full', cap: 'lower3', deco: 'none' },
            SPEC_FLOATING_TAGS: { layout: 'circle', cap: 'glass', deco: 'dots' },
            VS_FINANCE_BATTLE: { layout: 'duo', cap: 'words', deco: 'none' },
            STOCK_COUNTDOWN: { layout: 'dim', cap: 'marker', deco: 'corners' },
            VIP_BLACK_CARD: { layout: 'mat', cap: 'quotecard', deco: 'sparkle' },
            SCRATCH_COUPON: { layout: 'polaroid', cap: 'sticky', deco: 'confetti' }
          };
          // 표에 없는 구도도 서로 다른 레이아웃·자막 모양이 나오게 (예전에는 모두 같은 모양이라 [변경]을 눌러도 그대로였음)
          const FALLBACK_KIT = [
            { layout: 'split', cap: 'glass', deco: 'none' }, { layout: 'full', cap: 'band', deco: 'corners' },
            { layout: 'polaroid', cap: 'sticky', deco: 'sparkle' }, { layout: 'circle', cap: 'pill', deco: 'dots' },
            { layout: 'diag', cap: 'outline', deco: 'grid' }, { layout: 'mat', cap: 'headline', deco: 'border' },
            { layout: 'arch', cap: 'neon', deco: 'grain' }, { layout: 'cards', cap: 'checkl', deco: 'confetti' }
          ];
          let wHash = 0;
          for (const ch of String(value)) wHash = (wHash * 31 + ch.charCodeAt(0)) >>> 0;
          const mapped = kitMap[value] || FALLBACK_KIT[wHash % FALLBACK_KIT.length];
          campaign.scenePlan[cutIdx].customLayout = mapped.layout;
          campaign.scenePlan[cutIdx].customCap = mapped.cap;
          campaign.scenePlan[cutIdx].customDeco = mapped.deco;
        }
      }
      if (field === 'widget') {
        const badge = document.getElementById(`cutWidgetBadge${cutIdx}`);
        if (badge) {
          const rawLabel = (typeof WIDGET_LABELS !== 'undefined' && WIDGET_LABELS[value]) || value;
          badge.textContent = typeof indWord === 'function' ? indWord(rawLabel) : rawLabel;
        }
      }
      if (typeof seekToTime === 'function' && typeof getCutStart === 'function') {
        seekToTime(getCutStart(cutIdx) + 0.1);
      } else if (window.__timelines?.main) {
        window.__timelines.main.seek(window.__timelines.main.currentTime);
      }
    }

    // 사진 탭 '꾸밈': 효과(지금 디자인 위에 겹침) 또는 그래픽(이 컷만 구도가 바뀜). '랜덤'은 효과 중에서 무작위로 섞음
    function arPickCutDeco(cutIdx, value) {
      const effects = (window.AR_CUT_DECO_OPTIONS || []).map((o) => o.id).filter((id) => id && id !== 'none');
      let v = String(value || 'none');
      if (v === 'random') {
        const cur = campaign.cutDecos && campaign.cutDecos[cutIdx];
        const pool = effects.filter((id) => id !== cur);
        if (!pool.length) return;
        v = 'deco:' + pool[Math.floor(Math.random() * pool.length)];
      }
      if (!Array.isArray(campaign.scenePlan)) campaign.scenePlan = [];
      if (!campaign.scenePlan[cutIdx]) campaign.scenePlan[cutIdx] = {};
      const plan = campaign.scenePlan[cutIdx];
      if (v.startsWith('widget:')) {
        if (Array.isArray(campaign.cutDecos)) campaign.cutDecos[cutIdx] = 'none';
        updateCutSceneSetting(cutIdx, 'widget', v.slice(7));
      } else {
        // 효과·없음은 디자인을 그대로 두고 위에만 겹치므로 그래픽으로 바꿨던 구도는 되돌림
        delete plan._customWidget;
        delete plan.customLayout;
        delete plan.customCap;
        delete plan.customDeco;
        if (typeof setCutDeco === 'function') setCutDeco(cutIdx, v.startsWith('deco:') ? v.slice(5) : 'none');
        if (typeof seekToTime === 'function' && typeof getCutStart === 'function') seekToTime(getCutStart(cutIdx) + 0.1);
      }
      if (typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
    }

    // 사진 탭 '움직임': 자동 / 랜덤 / 14종. '랜덤'은 지금과 다른 움직임으로 무작위
    function arPickCutCam(cutIdx, value) {
      let v = String(value || 'auto');
      if (v === 'random') {
        const n = typeof CAMERA_NAMES !== 'undefined' && CAMERA_NAMES.length ? CAMERA_NAMES.length : 14;
        const cur = campaign.scenePlan && campaign.scenePlan[cutIdx] ? campaign.scenePlan[cutIdx].customCam : undefined;
        let pick = Math.floor(Math.random() * n);
        if (n > 1 && pick === cur) pick = (pick + 1 + Math.floor(Math.random() * (n - 1))) % n;
        v = String(pick);
      }
      updateCutSceneSetting(cutIdx, 'customCam', v);
      if (typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
    }

    function cycleCutDesign(cutIdx) {
      const keys = (typeof WIDGET_LABELS !== 'undefined' && Object.keys(WIDGET_LABELS)) || (typeof WIDGET_POOL !== 'undefined' && WIDGET_POOL) || [];
      if (!keys.length) return;
      if (!Array.isArray(campaign.scenePlan)) campaign.scenePlan = [];
      if (!campaign.scenePlan[cutIdx]) campaign.scenePlan[cutIdx] = {};
      const cur = campaign.scenePlan[cutIdx].widget || (typeof WIDGET_POOL !== 'undefined' ? WIDGET_POOL[cutIdx % WIDGET_POOL.length] : keys[0]);
      const idx = keys.indexOf(cur);
      const next = keys[(idx + 1) % keys.length];
      campaign.scenePlan[cutIdx]._customWidget = true;
      const sel = document.getElementById(`cutWidgetSelect${cutIdx}`);
      if (sel) sel.value = 'widget:' + next;
      updateCutSceneSetting(cutIdx, 'widget', next);
      const rawLbl = (typeof WIDGET_LABELS !== 'undefined' && WIDGET_LABELS[next]) || next;
      const wLbl = typeof indWord === 'function' ? indWord(rawLbl) : rawLbl;
      if (typeof arToast === 'function') arToast(`CUT ${cutIdx + 1} 디자인 → ${wLbl}`, true);
    }

    function replaceCutMedia(cutIdx, event) {
      return arReplaceCutMediaFile(cutIdx, event?.target?.files?.[0], event?.target);
    }

    function arApplyCutMediaBatch(replacements) {
      if (!Array.isArray(campaign.uploadedPhotos)) campaign.uploadedPhotos = [];
      const targetCuts = getTargetCutCount();
      if (!Array.isArray(campaign.scenePlan)) campaign.scenePlan = [];
      const basePhotoLen = campaign.uploadedPhotos.length;
      for (let i = 0; i < targetCuts; i++) {
        if (!campaign.scenePlan[i]) campaign.scenePlan[i] = {};
        if (campaign.scenePlan[i].photoIdx === undefined && basePhotoLen > 0) {
          campaign.scenePlan[i].photoIdx = typeof arDefaultCutPhotoIndex === 'function'
            ? arDefaultCutPhotoIndex(i, basePhotoLen, targetCuts)
            : (i % basePhotoLen);
        }
      }
      for (const {cutIdx, mediaObj} of replacements) {
        const curSlot = campaign.scenePlan[cutIdx].photoIdx;
        const sharedByOtherCut = typeof curSlot === 'number' && campaign.scenePlan.some((p, i) => i !== cutIdx && p && p.photoIdx === curSlot);
        let targetSlot;
        if (typeof curSlot === 'number' && curSlot >= 0 && curSlot < campaign.uploadedPhotos.length && !sharedByOtherCut) {
          const previous = campaign.uploadedPhotos[curSlot];
          campaign.uploadedPhotos[curSlot] = mediaObj;
          if (!campaign.uploadedPhotos.includes(previous)) arReleasePhoto(previous);
          targetSlot = curSlot;
        } else {
          targetSlot = campaign.uploadedPhotos.push(mediaObj) - 1;
        }
        campaign.scenePlan[cutIdx].photoIdx = targetSlot;
        campaign.scenePlan[cutIdx].photoManual = true;
      }
      campaign.isUserCustomPhotos = true;
      const cutIdx = replacements[0].cutIdx;
      window.__arActiveMediaCut = cutIdx;
      arPendingExport = null;
      window.lastRecordedVideoBlob = null;
      renderPhotoThumbnailsGrid();
      if (typeof window.arVaultSaveImages === 'function') window.arVaultSaveImages(campaign.uploadedPhotos, 'upload');
      if (typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
      if (typeof renderCutEditorPanel === 'function') renderCutEditorPanel();
      if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
      if (typeof arJumpToCutCard === 'function') {
        arJumpToCutCard('photo', cutIdx);
      }
      if (typeof seekToTime === 'function' && typeof getCutStart === 'function') {
        seekToTime(getCutStart(cutIdx) + 0.12);
      } else if (window.__timelines?.main) {
        window.__timelines.main.seek(window.__timelines.main.currentTime);
      }
    }

    async function arReplaceCutMediaFile(cutIdx, file, input, source) {
      if (!file) return;
      const jobs = replaceCutMedia.jobs || (replaceCutMedia.jobs = {});
      const job = jobs[cutIdx] = (jobs[cutIdx] || 0) + 1;

      if (file.type && file.type.startsWith('video/')) {
        const vid = document.createElement('video');
        vid.muted = true;
        vid.playsInline = true;
        vid.loop = true;
        vid.preload = 'auto';
        vid._isVideo = true;
        vid._label = `${cutIdx + 1}. ${cutIdx + 1}컷 내 영상`;
        const vidUrl = URL.createObjectURL(file);
        vid._arObjectUrl = vidUrl;
        vid.src = vidUrl;
        vid.addEventListener('loadeddata', () => {
          if (typeof seekToTime === 'function' && typeof getCutStart === 'function') {
            seekToTime(getCutStart(cutIdx) + 0.1);
          }
        }, { once: true });
        campaign.hasCustomVideo = true;
        arApplyCutMediaBatch([{cutIdx, mediaObj:vid}]);
        if(input) input.value = '';
        return;
      }

      // 같은 컷을 연속 교체하면 마지막 선택만 적용한다.
      let applied = false;
      await arWithPhotoImport(input, async () => {
        const img = await arImportPhoto(file);
        if (jobs[cutIdx] !== job || (source && typeof source.current === 'function' && !source.current())) { arReleasePhoto(img); return; }
        img._label = source ? `${cutIdx + 1}. ${source.title}` : `${cutIdx + 1}. ${cutIdx + 1}컷 내 사진`;
        if (source) img._sceneTitle = source.title;
        arApplyCutMediaBatch([{cutIdx, mediaObj:img}]);
        applied = true;
      });
      return applied;
    }

    function resetToAiPhotos() {
      if (Array.isArray(campaign.scenePlan)) campaign.scenePlan.forEach((p) => { if (p) { delete p.photoIdx; delete p.photoManual; } });
      campaign.uploadedPhotos.forEach(arReleasePhoto);
      if (IND.key !== 'auto') { pauseAllCutVideos(); campaign.isUserCustomPhotos = false; campaign.hasCustomVideo = false; return arApplyIndustryPhotos(); }
      pauseAllCutVideos();
      campaign.uploadedPhotos = [];
      campaign.hasCustomVideo = false;
      campaign.isUserCustomPhotos = false;
      if (Array.isArray(campaign.scenePlan)) {
        campaign.scenePlan.forEach((p) => { if (p) delete p.photoIdx; });
      }

      BUILT_IN_AI_CAR_PHOTOS.forEach((item) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img._label = item.label;
        img._dataUrl = item.dataUrl;
        img.onload = () => {
          if (window.__timelines?.main) {
            window.__timelines.main.seek(window.__timelines.main.currentTime);
          }
        };
        img.src = item.dataUrl;
        campaign.uploadedPhotos.push(img);
      });

      // 자동차 기본 이미지도 총 10장으로 채워 4~10컷 모든 장면이 실제 사진으로 겹치지 않게 구성
      const autoExtraDeck = (typeof AR_INDUSTRY_SCENE_DECKS !== 'undefined' && Array.isArray(AR_INDUSTRY_SCENE_DECKS.auto))
        ? AR_INDUSTRY_SCENE_DECKS.auto.slice(BUILT_IN_AI_CAR_PHOTOS.length)
        : [];
      autoExtraDeck.forEach(([icon, title, sub, grad], extraIdx) => {
        const num = BUILT_IN_AI_CAR_PHOTOS.length + extraIdx + 1;
        const label = `${num}. ${title}`;
        const url = `/assets/scenes/auto/${num}.jpg`;
        const sceneImg = new Image();
        sceneImg.crossOrigin = 'anonymous';
        sceneImg._label = label;
        sceneImg._sceneTitle = title;
        sceneImg._dataUrl = url;
        sceneImg.onload = () => {
          if (window.__timelines?.main) {
            window.__timelines.main.seek(window.__timelines.main.currentTime);
          }
        };
        sceneImg.onerror = () => {
          if (sceneImg._fellBack) return;
          sceneImg._fellBack = true;
          if (typeof createThemedSceneImage === 'function') {
            const fb = createThemedSceneImage(icon, title, sub, grad, label, num);
            sceneImg._dataUrl = fb.src;
            sceneImg.src = fb.src;
          }
        };
        sceneImg.src = url;
        campaign.uploadedPhotos.push(sceneImg);
      });

      renderPhotoThumbnailsGrid();

      const statusEl = document.getElementById('photoUploadStatus');
      if (statusEl) {
        statusEl.textContent = `기본 사진 ${campaign.uploadedPhotos.length}장으로 되돌렸습니다.`;
      }

      // 기본 사진 로드 완료 후 영상 길이(4~10컷)에 맞춰 타임라인 동기화
      const baseImgs = campaign.uploadedPhotos.slice(0, BUILT_IN_AI_CAR_PHOTOS.length);
      Promise.all(
        baseImgs.map((im) => (im.complete && im.naturalWidth > 0)
          ? Promise.resolve()
          : new Promise((r) => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); }))
      ).then(() => {
        if (!campaign.isUserCustomPhotos && typeof applyVideoDurations === 'function') {
          applyVideoDurations();
          if (window.__timelines?.main) {
            window.__timelines.main.seek(window.__timelines.main.currentTime);
          }
        }
      });
    }

    const BUILT_IN_DEALER_AVATARS = ["/assets/samples/builtin-avatar-1.jpg","/assets/samples/builtin-avatar-2.jpg","/assets/samples/builtin-avatar-3.jpg"];

    let __arDealerAvatarsLoaded = false;
    function initDealerAvatars() {
      if (__arDealerAvatarsLoaded) return;
      if (typeof IND !== 'undefined' && IND.key !== 'auto') return;
      __arDealerAvatarsLoaded = true;
      dealers.forEach((d, idx) => {
        const b64Url = BUILT_IN_DEALER_AVATARS[idx % BUILT_IN_DEALER_AVATARS.length];
        if (!b64Url) return;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          // 견본 딜러 사진은 자동차 업종에서만 (늦게 불러와져 미용실 명함에 자동차 딜러 얼굴이 덮어써지던 문제)
          if (d._autoOrig) d._autoOrig.avatarImg = img;
          if ((typeof IND === 'undefined' || IND.key === 'auto') && !d._customAvatar) d.avatarImg = img;
          window.__timelines['main'].seek(window.__timelines['main'].currentTime);
        };
        img.src = b64Url;
      });
    }
