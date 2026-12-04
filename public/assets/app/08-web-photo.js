// 최신 인터넷 실사진 검색 (네이버 공식 이미지 API / 구글 Serper / 위키미디어 폴백 + 안전 프록시)
const arWebPhotoCache = new Map();
const arLowResolutionPhotos = new Set();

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

function arOpenWebPhotoSearch(initialCut, suggestedQuery = '') {
  const dialog = document.getElementById('webPhotoDialog');
  if (!dialog || dialog.open) return;
  // 컷 편집 시트는 기존 제작 패널을 숨긴다. 검색창은 숨겨지는 패널 밖에서 연다.
  if (dialog.parentElement !== document.body) document.body.append(dialog);

  const cuts = document.getElementById('webPhotoCuts');
  const confirm = document.getElementById('webPhotoApply');
  const summary = document.getElementById('webPhotoAssignments');
  const sortEl = document.getElementById('webPhotoSort');
  const query = document.getElementById('webPhotoQuery');
  const results = document.getElementById('webPhotoResults');
  const status = document.getElementById('webPhotoStatus');
  const suggestions = document.getElementById('webPhotoSuggestions');
  let request;
  let typingTimer;
  let importJob;
  let visiblePhotos = [];

  function nextRequest() {
    clearTimeout(typingTimer);
    request?.abort();
    request = new AbortController();
    return request;
  }

  const totalCuts = getTargetCutCount();
  const chosenCut = arResolveTargetPhotoCut(initialCut, totalCuts);
  const selected = new Map([[chosenCut,null]]);
  const nextCut = () => [...selected.keys()].sort((a,b)=>a-b).find(i=>!selected.get(i));
  cuts.replaceChildren();
  for (let i = 0; i < totalCuts; i++) {
    const button=document.createElement('button');
    button.type='button';
    button.className='btn-secondary';
    button.textContent=(i+1)+'컷';
    button.title=campaign.cutCaptions?.[i] || button.textContent;
    button.onclick=()=>{
      if (selected.has(i)) selected.delete(i); else selected.set(i,null);
      updateSelection();
    };
    cuts.append(button);
  }
  function updateSelection() {
    const next=nextCut();
    const ready=[...selected.values()].filter(Boolean).length;
    Array.from(cuts.children).forEach((button,i)=>{
      button.setAttribute('aria-pressed',String(selected.has(i)));
      button.textContent=(selected.get(i)?'✓ ':'')+(i+1)+'컷';
      button.disabled=!!importJob;
    });
    for (const {photo,choose,action} of visiblePhotos) {
      const assigned=[...selected].find(([,item])=>item?.fullUrl===photo.fullUrl);
      choose.setAttribute('aria-pressed',String(!!assigned));
      choose.disabled=!!importJob || (!assigned && next===undefined);
      action.textContent=assigned ? (assigned[0]+1)+'컷 선택됨 · 해제' : next===undefined?'사진 선택':(next+1)+'컷에 선택';
    }
    summary.textContent=next!==undefined ? (next+1)+'컷에 넣을 사진을 고르세요' :
      ready ? [...selected.keys()].sort((a,b)=>a-b).map(i=>i+1).join('·')+'컷 선택 완료' : '교체할 컷을 골라 주세요';
    confirm.disabled=!!importJob || !ready || ready!==selected.size;
    confirm.textContent=importJob?'사진 준비 중…':ready ? ready+'개 컷 교체':'사진 교체';
  }
  updateSelection();
  results.replaceChildren();
  suggestions.replaceChildren();

  const indKey = (typeof IND !== 'undefined' && IND?.key) ? IND.key : 'auto';
  const topic = document.getElementById('aiPromptInput')?.value || window.arTodayTopic?.title || '';
  const product = arHasEnteredVehicle() ? campaign.vehicle : '';
  const storageKey='ar-web-photo-query:'+String(window.AR_SERVER?.me?.user?.id || 'guest')+':'+indKey;
  let savedQuery=null;
  try { savedQuery=localStorage.getItem(storageKey); } catch (_) {}
  const seed = savedQuery ?? (suggestedQuery || arSmartPhotoSeed(topic, product));
  query.value = seed;
  function rememberQuery() {
    try { localStorage.setItem(storageKey,query.value); } catch (_) {}
  }

  const chips = arQuickPhotoSuggestions(seed, indKey);
  for (const label of chips) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-secondary';
    btn.textContent = label;
    btn.onclick = () => {
      query.value = label;
      rememberQuery();
      search();
    };
    suggestions.append(btn);
  }

  function renderItems(items) {
    results.replaceChildren();
    visiblePhotos=[];
    for (const photo of items) {
      const card = document.createElement('article');
      const choose = document.createElement('button');
      choose.type = 'button';
      choose.setAttribute('aria-label', `${photo.title} · 사진 선택`);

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
      choose.append(thumb, title, action);
      visiblePhotos.push({photo,choose,action});
      choose.onclick = () => {
        const assigned=[...selected].find(([,item])=>item?.fullUrl===photo.fullUrl);
        if (assigned) selected.set(assigned[0],null);
        else if(nextCut()!==undefined) selected.set(nextCut(),photo);
        updateSelection();
      };

      const meta = document.createElement('div');
      meta.className = 'wp-meta';
      const badges = document.createElement('span');
      badges.className = 'wp-badges';
      let domain = String(photo.host || '').trim().replace(/^www\./i, '');
      if (!domain && photo.sourceUrl) {
        try { domain = new URL(photo.sourceUrl).hostname.replace(/^www\./i, ''); } catch (_) {}
      }
      const domainEl = document.createElement('span');
      domainEl.className = 'wp-domain';
      domainEl.textContent = domain || photo.license || '웹 출처';
      domainEl.title = photo.date ? `${domain || photo.license || ''} (${photo.date})` : (domain || '');
      badges.append(domainEl);
      if (photo.width && photo.height) {
        const resEl = document.createElement('span');
        resEl.className = 'wp-res';
        resEl.textContent = `${photo.width}×${photo.height}`;
        badges.append(resEl);
      }
      const link = document.createElement('a');
      link.className = 'wp-source-link';
      link.textContent = '원본 ↗';
      link.href = photo.sourceUrl || photo.fullUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      meta.append(badges, link);

      card.append(choose, meta);
      results.append(card);
    }
    updateSelection();
  }

  async function search() {
    const controller = nextRequest();
    const term = String(query.value || '').replace(/\s+/g, ' ').trim();
    const sort = sortEl.querySelector('input:checked')?.value === 'date' ? 'date' : 'sim';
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
      const items = (data.items || []).filter(photo=>
        arWebPhotoHasResolution(photo.width, photo.height) && !arLowResolutionPhotos.has(photo.fullUrl));
      renderItems(items);
      if (items.length) {
        const tag = data.providerLabel ? `${data.providerLabel} · ` : '';
        status.textContent = `${tag}${items.length}장 · 선택한 컷 번호 순서로 사진을 고르세요.`;
      } else {
        status.textContent = `"${term}"에서 짧은 변이 720px 이상인 사진을 찾지 못했어요. 다른 검색어를 입력해 주세요.`;
      }
    } catch (error) {
      if (request===controller && dialog.open && (!controller.signal.aborted || controller.signal.reason==='timeout')) {
        status.textContent = controller.signal.aborted
          ? '검색이 지연되고 있어요. 잠시 후 다시 시도해 주세요.'
          : (error.message || '사진을 불러오지 못했어요.');
      }
    }
  }

  async function preparePhoto(photo, cutIdx, signal) {
    let tooSmall=false;
    for (const url of new Set([photo.fullUrl, photo.thumbUrl].filter(Boolean))) {
      if (signal.aborted) throw new Error();
      const download=new AbortController();
      const cancel=()=>download.abort();
      signal.addEventListener('abort',cancel,{once:true});
      const timer=setTimeout(cancel,10000);
      try {
        const response=await fetch(photo.needsProxy ? arPhotoProxyUrl(url) : url, {
          signal:download.signal, credentials:photo.needsProxy ? 'same-origin' : 'omit'
        });
        if (!response.ok) continue;
        const blob=await response.blob();
        if (!blob.size || !/^image\/(?:jpeg|jpg|png|webp|gif|avif)$/i.test(blob.type)) continue;
        const mediaObj=await arImportPhoto(new File([blob],'web-photo.'+blob.type.slice(6),{type:blob.type}));
        if (!arWebPhotoHasResolution(mediaObj.naturalWidth,mediaObj.naturalHeight)) {
          arReleasePhoto(mediaObj);
          tooSmall=true;
          continue;
        }
        mediaObj._label=(cutIdx+1)+'. '+photo.title;
        mediaObj._sceneTitle=photo.title;
        return {cutIdx,mediaObj};
      } catch (_) {
        // 원본을 읽을 수 없으면 검색에 표시된 미리보기로 다시 시도한다.
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort',cancel);
      }
    }
    if (tooSmall && !signal.aborted) {
      arLowResolutionPhotos.add(photo.fullUrl);
      selected.set(cutIdx,null);
      visiblePhotos=visiblePhotos.filter(entry=>{
        if(entry.photo.fullUrl!==photo.fullUrl) return true;
        entry.choose.closest('article').remove();
        return false;
      });
      throw Error((cutIdx+1)+'컷 사진은 해상도가 낮아 제외했어요. 다른 사진을 골라 주세요.');
    }
    throw Error((cutIdx+1)+'컷 사진을 불러오지 못했어요. 사진을 다시 고르거나 재시도해 주세요.');
  }

  confirm.onclick=async()=>{
    if (confirm.disabled) return;
    const controller=new AbortController();
    importJob=controller;
    const context=arSceneImageContextKey();
    const prepared=[];
    let committed=false;
    updateSelection();
    try {
      for (const [cutIdx,photo] of [...selected].sort(([a],[b])=>a-b)) {
        prepared.push(await preparePhoto(photo,cutIdx,controller.signal));
        if (controller.signal.aborted || !dialog.open) return;
      }
      if(context!==arSceneImageContextKey()) throw Error('편집 중인 컷이 달라졌어요. 검색창을 다시 열어 주세요.');
      // 모든 사진을 읽은 다음 컷에 함께 반영해 부분 교체를 방지한다.
      committed=true;
      arApplyCutMediaBatch(prepared);
      dialog.close();
      arToast(prepared.length+'개 컷의 사진을 교체했어요.',true);
    } catch(error) {
      if (!controller.signal.aborted) status.textContent=error.message || '사진을 교체하지 못했어요.';
    } finally {
      if(!committed) prepared.forEach(({mediaObj})=>arReleasePhoto(mediaObj));
      importJob=null;
      if (!controller.signal.aborted && dialog.open) updateSelection();
    }
  };

  function scheduleSearch(event) {
    rememberQuery();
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
    importJob?.abort();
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
document.getElementById('openLocalCutPhoto')?.addEventListener('click', () =>
  triggerCutPhotoReplace(arResolveTargetPhotoCut(undefined,getTargetCutCount()),'gallery'));

// 제작 단계의 버튼 이름·순서·사용 가능 상태를 컷 카드와 길게 누른 편집창에서도 공유한다.
customElements.define('ar-cut-photo-tools', class extends HTMLElement {
  connectedCallback() {
    const original=document.querySelector('#photoStepTools .photo-step-actions');
    if (!original) return;
    this.classList.add('photo-step-actions');
    this.setAttribute('role','group');
    this.setAttribute('aria-label','사진과 구도');
    const cut=Number(this.dataset.cut);
    const buttons=Array.from(original.children,source=>{
      const button=document.createElement('button');
      button.type='button';
      button.onclick=()=>{
        if(source.disabled) return;
        if(source.id==='openLocalCutPhoto') { triggerCutPhotoReplace(cut,'gallery'); return; }
        closeCutPhotoReplaceModal();
        if(source.id==='openWebPhotoSearch') { arOpenWebPhotoSearch(cut); return; }
        if(source.id==='openPhotoAnimeBtn') { closeCutEditor(); switchStudioTab('photo'); }
        if(source.hasAttribute('data-unify-cut-photo')) {
          const idx=campaign.scenePlan?.[cut]?.photoIdx ?? arDefaultCutPhotoIndex(cut,campaign.uploadedPhotos.length,getTargetCutCount());
          arApplySinglePhotoAllCuts(idx);
          return;
        }
        source.click();
      };
      return {source,button};
    });
    const sync=()=>buttons.forEach(({source,button})=>{
      button.className=source.className;
      button.disabled=source.disabled;
      button.textContent=source.textContent;
      button.title=source.title;
    });
    sync();
    this.replaceChildren(...buttons.map(item=>item.button));
    this.observer=new MutationObserver(sync);
    this.observer.observe(original,{attributes:true,subtree:true,childList:true,characterData:true});
  }
  disconnectedCallback(){ this.observer?.disconnect(); }
});
