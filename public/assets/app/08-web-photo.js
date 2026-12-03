// 최신 인터넷 실사진 검색 (네이버 공식 이미지 API / 구글 Serper / 위키미디어 폴백 + 안전 프록시)
const arWebPhotoCache = new Map();

function arSmartPhotoSeed(rawTopic, rawProduct) {
  const product = String(rawProduct || '').replace(/\s+/g, ' ').trim();
  if (product && product.length <= 36) return product;
  const raw = String(rawTopic || '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  // 긴 홍보/대본 문장에서 불필요한 수식어를 덜어내고 핵심 검색어만 추출
  const cleaned = raw
    .replace(/[#@][^\s]+/g, ' ')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/(?:처음\s*방문|등록할\s*때|꼭\s*확인해야\s*할|알아두면\s*좋은|모르면\s*손해|가장\s*많이\s*묻는|추천\s*주제|핵심\s*정리|체크리스트|비포애프터|프로모션|특별\s*할인|즉시\s*출고|무료\s*상담|꿀팁|방법|이유|기준|루틴|가이드|주의점|질문|비교|\d+\s*가지|\d+\s*단계)/g, ' ')
    .replace(/[^\w가-힣\s.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = cleaned.split(' ').filter((w) => w.length >= 2);
  return words.slice(0, 3).join(' ').slice(0, 40);
}

function arQuickPhotoSuggestions(seed, indKey) {
  const clean = String(seed || '').trim();
  if (clean && (indKey === 'auto' || /\b(?:gv\d{2}|g\d{2}|ev\d|k\d|bmw|benz|tesla|audi)\b|쏘렌토|그랜저|카니발|팰리세이드|아이오닉|스포티지|싼타페|쏘나타|아반떼|투싼|제네시스|벤츠|아우디|테슬라/i.test(clean))) {
    const base = clean.replace(/\s+(실내|후면|전면|외관|인테리어)$/i, '').trim();
    return [base, `${base} 실내`, `${base} 외관`, `${base} 후면`];
  }
  const byInd = {
    auto: ['GV90', '쏘렌토 하이브리드', '팰리세이드 실내', '그랜저 외관'],
    cafe: ['아이스 아메리카노', '성수 카페 인테리어', '크루아상 디저트', '라떼아트'],
    restaurant: ['삼겹살 숯불구이', '파스타 플레이팅', '오마카세 초밥', '맛집 인테리어'],
    beauty: ['네일아트 디자인', '미용실 헤어스타일', '피부관리 에스테틱', '속눈썹 연장'],
    fitness: ['필라테스 기구', '헬스장 실내', '웨이트 트레이닝', '요가 스튜디오'],
    realestate: ['신축 아파트 거실', '모던 오피스텔', '아파트 단지 조경', '주방 인테리어'],
    interior: ['거실 리모델링', '화이트 우드 주방', '호텔식 욕실 인테리어', '미니멀 침실'],
    clinic: ['치과 진료실', '피부과 상담실', '병원 대기실 인테리어'],
    academy: ['스터디카페 책상', '학원 강의실', '공부 노트 필기'],
    shop: ['데일리룩 코디', '미니멀 의류 매장', '패션 언박싱']
  };
  const baseList = byInd[indKey] || byInd.auto;
  return clean && !baseList.includes(clean) ? [clean, ...baseList.slice(0, 3)] : baseList;
}

function arPhotoProxyUrl(rawUrl) {
  return `/api/trends?photoProxy=${encodeURIComponent(rawUrl)}`;
}

function arResolveTargetPhotoCut(initialCut, totalCuts) {
  const valid = (n) => Number.isInteger(n) && n >= 0 && n < totalCuts;
  if (valid(initialCut)) return initialCut;
  const activeJump = document.querySelector('#cutMediaJumpBar .ar-cut-jump-btn.is-active');
  if (activeJump) {
    const jIdx = Number(activeJump.getAttribute('data-jump-cut'));
    if (valid(jIdx)) return jIdx;
  }
  if (valid(window.__arActiveMediaCut)) return window.__arActiveMediaCut;
  if (valid(window.__arPinnedCut)) return window.__arPinnedCut;
  const curT = (window.__timelines && window.__timelines.main) ? (window.__timelines.main.currentTime || 0) : 0;
  if (typeof getCutIndexAt === 'function') {
    const tIdx = getCutIndexAt(curT);
    if (valid(tIdx)) return tIdx;
  }
  return 0;
}

function arOpenWebPhotoSearch(initialCut) {
  const dialog = document.getElementById('webPhotoDialog');
  if (!dialog || dialog.open) return;
  // 컷 편집 시트는 기존 제작 패널을 숨긴다. 검색창은 숨겨지는 패널 밖에서 연다.
  if (dialog.parentElement !== document.body) document.body.append(dialog);

  const titleEl = document.getElementById('webPhotoTitle');
  const cut = document.getElementById('webPhotoCut');
  const sortEl = document.getElementById('webPhotoSort');
  const query = document.getElementById('webPhotoQuery');
  const results = document.getElementById('webPhotoResults');
  const status = document.getElementById('webPhotoStatus');
  const suggestions = document.getElementById('webPhotoSuggestions');
  let request;
  let typingTimer;

  function nextRequest() {
    clearTimeout(typingTimer);
    request?.abort();
    request = new AbortController();
    return request;
  }

  const totalCuts = getTargetCutCount();
  cut.replaceChildren();
  for (let i = 0; i < totalCuts; i++) {
    // 자막의 이모지는 목록에서 빼고 글자만 보여 줌
    const caption = String(campaign.cutCaptions?.[i] || '').replace(/[\p{Extended_Pictographic}️‍]/gu, '').replace(/\s+/g, ' ').trim();
    cut.add(new Option((i + 1) + '컷' + (caption ? ' · ' + caption.slice(0, 34) : ''), String(i)));
  }
  const chosenCut = arResolveTargetPhotoCut(initialCut, cut.length);
  cut.selectedIndex = chosenCut;
  const syncDialogTitle = () => {
    const idx = Number(cut.value) || 0;
    if (titleEl) titleEl.textContent = `최신 실사진 검색 · ${idx + 1}컷`;
  };
  syncDialogTitle();
  cut.onchange = () => {
    syncDialogTitle();
    if (results.querySelector('[aria-busy="true"]')) search();
  };
  results.replaceChildren();
  suggestions.replaceChildren();

  const indKey = (typeof IND !== 'undefined' && IND?.key) ? IND.key : 'auto';
  const topic = document.getElementById('aiPromptInput')?.value || window.arTodayTopic?.title || '';
  const product = arHasEnteredVehicle() ? campaign.vehicle : '';
  const seed = arSmartPhotoSeed(topic, product);
  query.value = seed;

  const chips = arQuickPhotoSuggestions(seed, indKey);
  for (const label of chips) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-secondary';
    btn.textContent = label;
    btn.onclick = () => {
      query.value = label;
      search();
    };
    suggestions.append(btn);
  }

  function renderItems(items) {
    results.replaceChildren();
    for (const photo of items) {
      const card = document.createElement('article');
      const choose = document.createElement('button');
      choose.type = 'button';
      choose.title = '선택한 컷에 적용';
      choose.setAttribute('aria-label', `${photo.title} · 선택한 컷에 적용`);

      const thumb = new Image();
      thumb.loading = 'lazy';
      thumb.alt = '';
      const proxiedThumb = photo.needsProxy ? arPhotoProxyUrl(photo.thumbUrl) : photo.thumbUrl;
      thumb.src = proxiedThumb;
      thumb.onerror = () => {
        if (!thumb.dataset.fb && photo.fullUrl && photo.fullUrl !== photo.thumbUrl) {
          thumb.dataset.fb = '1';
          thumb.src = photo.needsProxy ? arPhotoProxyUrl(photo.fullUrl) : photo.fullUrl;
        } else {
          thumb.hidden = true;
        }
      };

      const title = document.createElement('span');
      title.className = 'wp-title';
      title.textContent = photo.title;

      const action = document.createElement('span');
      action.className = 'wp-apply';
      action.textContent = '이 사진 적용';
      choose.append(thumb, title, action);
      choose.onclick = () => apply(photo, choose, action);

      const meta = document.createElement('div');
      meta.className = 'wp-meta';
      const host = document.createElement('span');
      host.className = 'wp-host';
      const datePart = photo.date ? `${photo.date} · ` : '';
      const dims = photo.width && photo.height ? ` · ${photo.width}×${photo.height}` : '';
      host.textContent = `${datePart}${photo.host || photo.license}${dims}`;
      const link = document.createElement('a');
      link.textContent = '원본 ↗';
      link.href = photo.sourceUrl || photo.fullUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      meta.append(host, link);

      card.append(choose, meta);
      results.append(card);
    }
  }

  async function search() {
    const controller = nextRequest();
    const term = String(query.value || '').replace(/\s+/g, ' ').trim();
    const sort = sortEl?.value === 'date' ? 'date' : 'sim';
    results.replaceChildren();
    if (!term) {
      status.textContent = '찾을 사진의 검색어를 입력해 주세요. (예: GV90, 성수 카페, 필라테스)';
      return;
    }
    status.textContent = `${sort === 'date' ? '최신' : '정확한'} 실사진을 찾는 중…`;

    const cacheKey = `${indKey}::${sort}::${term.toLowerCase()}`;
    try {
      let data = arWebPhotoCache.get(cacheKey);
      if (!data) {
        const url = `/api/trends?webPhoto=1&q=${encodeURIComponent(term)}&sort=${encodeURIComponent(sort)}&industry=${encodeURIComponent(indKey)}`;
        const timer = setTimeout(() => controller.abort('timeout'), 30000);
        try {
          const resp = await fetch(url, { signal:controller.signal, cache: 'no-store' });
          if (!resp.ok) throw new Error('사진 검색 요청이 지연되고 있어요. 잠시 후 다시 시도해 주세요.');
          data = await resp.json();
        } finally { clearTimeout(timer); }
        if (controller.signal.aborted) return;
        if (!data?.ok) throw new Error(data?.message || '사진 검색을 완료하지 못했어요.');
        if (Array.isArray(data.items) && data.items.length) {
          if (arWebPhotoCache.size >= 30) arWebPhotoCache.delete(arWebPhotoCache.keys().next().value);
          arWebPhotoCache.set(cacheKey, data);
        }
      }
      if (controller.signal.aborted) return;
      const items = Array.isArray(data.items) ? data.items : [];
      renderItems(items);
      if (items.length) {
        const tag = data.providerLabel ? `${data.providerLabel} · ` : '';
        status.textContent = `${tag}${items.length}장 찾았습니다. 사진을 누르면 선택한 컷에 바로 들어갑니다.`;
      } else if (!data.configuredWebSearch) {
        status.textContent = `"${term}" 검색 결과가 없어요. 영어 모델명(예: Genesis GV90)으로 검색하거나, 서버에 네이버 검색 API 키를 등록하면 한국 최신 인터넷 사진이 바로 나옵니다.`;
      } else {
        status.textContent = `"${term}" 검색 결과가 없어요. 다른 키워드나 정확도순으로 바꿔 보세요.`;
      }
    } catch (error) {
      if (request===controller && dialog.open && (!controller.signal.aborted || controller.signal.reason==='timeout')) {
        status.textContent = controller.signal.aborted
          ? '검색이 지연되고 있어요. 잠시 후 다시 시도해 주세요.'
          : (error.message || '사진을 불러오지 못했어요.');
      }
    }
  }

  async function apply(photo, choose, action) {
    if (choose.getAttribute('aria-busy') === 'true') return;
    const controller = nextRequest();
    const index = Number(cut.value);
    const context = arSceneImageContextKey();
    const current = () => dialog.open && !controller.signal.aborted && Number(cut.value) === index && context === arSceneImageContextKey();
    status.textContent = `${index + 1}컷에 사진을 불러오는 중…`;
    choose.setAttribute('aria-busy','true');
    action.textContent = '적용 중…';
    try {
      for (const url of new Set([photo.fullUrl, photo.thumbUrl].filter(Boolean))) {
        if (!current()) return;
        const download = new AbortController();
        const cancel = () => download.abort();
        controller.signal.addEventListener('abort', cancel, {once:true});
        const timer = setTimeout(cancel, 10000);
        let blob;
        try {
          const resp = await fetch(photo.needsProxy ? arPhotoProxyUrl(url) : url, {
            signal:download.signal, credentials:photo.needsProxy ? 'same-origin' : 'omit'
          });
          if (resp.ok) blob = await resp.blob();
        } catch (_) {
          // 원본 연결이 끊겨도 다음 후보인 검색 미리보기 이미지를 시도한다.
        } finally {
          clearTimeout(timer);
          controller.signal.removeEventListener('abort', cancel);
        }
        if (!current()) return;
        if (!blob?.size || !/^image\/(?:jpeg|jpg|png|webp|gif|avif)$/i.test(blob.type)) continue;
        const file = new File([blob], 'web-photo.' + blob.type.slice(6), {type:blob.type});
        if (await arReplaceCutMediaFile(index, file, null, {title:photo.title, current})) {
          dialog.close();
          const message = url === photo.fullUrl ? '실사진을 적용했어요.' : '미리보기 크기의 사진을 적용했어요.';
          if (typeof arToast === 'function') arToast(`${index + 1}컷에 ${message}`, true);
          return;
        }
      }
      if (current()) status.textContent = '이 사진을 불러오지 못했어요. 다른 사진을 골라 주세요.';
    } catch (error) {
      if (current()) {
        status.textContent = error.name === 'TimeoutError'
          ? '사진 다운로드가 지연되고 있어요. 다른 사진을 선택해 주세요.'
          : (error.message || '사진을 적용하지 못했어요.');
      }
    } finally {
      choose.removeAttribute('aria-busy');
      action.textContent = '이 사진 적용';
    }
  }

  function scheduleSearch(event) {
    request?.abort();
    clearTimeout(typingTimer);
    results.replaceChildren();
    status.textContent = '';
    if (!event.isComposing) typingTimer = setTimeout(search, 450);
  }
  query.oninput = scheduleSearch;
  query.oncompositionend = scheduleSearch;
  document.getElementById('webPhotoForm').onsubmit = (e) => {
    e.preventDefault();
    search();
  };
  if (sortEl) sortEl.onchange = () => { if (query.value.trim()) search(); };
  document.getElementById('webPhotoClose').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (dialog.open) return;
    clearTimeout(typingTimer);
    request?.abort();
    results.replaceChildren();
  };

  dialog.showModal();
  // 열자마자 [닫기]에 파란 포커스 테두리가 뜨지 않게 처음 포커스는 창 자체로 (Tab을 누르면 창 안 버튼으로 이동)
  dialog.tabIndex = -1;
  dialog.focus({ preventScroll: true });
  dialog.querySelector('.web-photo-body').scrollTop = 0;
  status.textContent = '검색어를 입력하면 최신 실사진을 찾아 컷에 바로 적용할 수 있습니다.';
  if (query.value.trim()) search();
}

document.getElementById('openWebPhotoSearch')?.addEventListener('click', () => arOpenWebPhotoSearch());
