// 위키미디어에서 썸네일을 먼저 조회하고 고른 사진만 영상용 크기로 가져옵니다.
const arWebPhotoCache = new Map();
const arCommonsBase = 'https://commons.wikimedia.org/w/api.php';
// 일반 구입 비교용 세단 세대. 검색 결과에 표시할 때는 파일명에서 세대 코드를 다시 확인합니다.
const arBmwSedans = {3:['G50','G20'], 5:['G60']};

function arWebSeries(text) {
  const expanded=text.replace(/([1-8])\s*[·/ㆍ]\s*([1-8])\s*(?:시리즈|series)/gi,'$1시리즈 $2시리즈');
  return [...new Set(Array.from(expanded.matchAll(/(?<!\d)([1-8])\s*[- ]?\s*(?:시리즈|series)/gi),m=>m[1]))];
}

function arWebBmwRequests(term) {
  const parts=term.split(/\s+vs\.?\s+/i);
  if (parts.every(p=>/^BMW [35] Series$/i.test(p))) {
    return parts.flatMap(p=>arBmwSedans[p.match(/[35]/)[0]].map(code=>({text:'BMW '+code,code})));
  }
  const code=/\bBMW\b/i.test(term) && term.match(/\b([EFG]\d{2})\b/i)?.[1].toUpperCase();
  return [{text:term,code}];
}

function arGroupWebPhotos(groups) {
  const unique=new Map();
  const max=Math.max(0,...groups.map(group=>group.length));
  for(let i=0;i<max;i++) for(const group of groups) {
    if(group[i] && !unique.has(group[i].id)) unique.set(group[i].id,group[i]);
  }
  return [...unique.values()];
}

function arWebPhotoQuery(text) {
  const names = {비엠더블유:'BMW',벤츠:'Mercedes-Benz',아우디:'Audi',테슬라:'Tesla',현대:'Hyundai',기아:'Kia',제네시스:'Genesis',쏘나타:'Sonata',그랜저:'Grandeur',아반떼:'Elantra',쏘렌토:'Sorento',카니발:'Carnival',아이오닉:'Ioniq',투싼:'Tucson',스포티지:'Sportage',싼타페:'Santa Fe',실내:'interior',전면:'front',후면:'rear'};
  return text.replace(/비엠더블유|벤츠|아우디|테슬라|현대|기아|제네시스|쏘나타|그랜저|아반떼|쏘렌토|카니발|아이오닉|투싼|스포티지|싼타페|실내|전면|후면/g, word=>' '+names[word]+' ')
    .replace(/(\d)\s*시리즈/g,'$1 Series').replace(/(\d{4})년형?/g,'$1').replace(/\s+/g,' ').trim();
}

function arDomesticPhotoLicense(page, metadata) {
  const categories=(metadata.Categories?.value || '').split('|');
  const points=page.coordinates || [];
  // 국내 분류와 실제 촬영 좌표가 충돌하는 경우(예: 파리에 있는 서울역 기념판)는 제외합니다.
  if (points.some(({lat,lon})=>!(lat>=32.8 && lat<=38.7 && lon>=124.5 && lon<=132))) return '';
  const countries=[metadata.CountryCode?.value, metadata.Country?.value,
    ...points.map(point=>point.country)].filter(Boolean);
  const isKorea=value=>/^(KR|KOR|Republic of Korea|Korea, Republic of|South Korea|대한민국)$/i.test(value.trim());
  if (countries.some(value=>!isKorea(value))) return '';
  const localCategory=categories.some(name=>/^South Korea photographs taken on \d{4}-\d{2}-\d{2}$/i.test(name)
    || (/ in South Korea$/i.test(name) && !/^\d|relations|diaspora|imports|events|history|associated|depicting/i.test(name)));
  if (!countries.length && !localCategory) return '';
  const license=metadata.LicenseShortName?.value;
  if (license==='CC0') return license;
  return license==='Public domain' && categories.includes('PD-self') ? '퍼블릭 도메인' : '';
}

function arGymSearch(term) {
  return /^(?:(?:실내|야외|interior)\s*)?(?:헬스장|헬스클럽|피트니스\s*센터|체력단련실|gym)$/i.test(term);
}

async function arCommonsPhotos(params, width, signal) {
  const url = new URL(arCommonsBase);
  url.search = new URLSearchParams({...params,action:'query',format:'json',formatversion:'2',origin:'*',
    prop:'imageinfo|coordinates',coprop:'country',iiprop:'url|mime|extmetadata',iiextmetadatafilter:'LicenseShortName|Categories|CountryCode|Country',iiurlwidth:String(width)});
  const response = await fetch(url,{signal,credentials:'omit'});
  if (!response.ok) throw Error('사진 검색이 지연되고 있어요. 잠시 후 다시 시도하세요.');
  const data = await response.json();
  if (data.error) throw Error('위키미디어에서 검색을 완료하지 못했어요.');
  const photos = [];
  for (const page of (data.query?.pages || []).sort((a,b)=>a.index-b.index)) {
    const info = page.imageinfo?.[0];
    if (!info || !['image/jpeg','image/png','image/webp'].includes(info.mime)) continue;
    const license=arDomesticPhotoLicense(page,info.extmetadata || {});
    if (!license) continue;
    const src = info.thumburl || info.url;
    if (!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(src) || !/^https:\/\/commons\.wikimedia\.org\/wiki\//.test(info.descriptionurl)) continue;
    photos.push({id:page.pageid,title:page.title.replace(/^File:/,'').replace(/\.(?:jpe?g|png|webp)$/i,''),src,original:info.descriptionurl,license,categories:info.extmetadata.Categories?.value || ''});
  }
  return photos;
}

function arOpenWebPhotoSearch(initialCut) {
  const dialog=document.getElementById('webPhotoDialog');
  if (dialog.open) return;
  const cut=document.getElementById('webPhotoCut'), query=document.getElementById('webPhotoQuery');
  const results=document.getElementById('webPhotoResults'), status=document.getElementById('webPhotoStatus');
  const suggestions=document.getElementById('webPhotoSuggestions');
  const message='위키미디어에서 국내 촬영지와 이용 조건을 확인할 수 있는 사진을 찾습니다.';
  let request;
  function nextRequest() {
    request?.abort();
    request=new AbortController();
    return request;
  }
  cut.replaceChildren();
  for(let i=0;i<getTargetCutCount();i++) {
    const caption=campaign.cutCaptions?.[i];
    cut.add(new Option((i+1)+'컷'+(caption?' · '+caption.slice(0,38):''),String(i)));
  }
  cut.selectedIndex=Number.isInteger(initialCut)&&initialCut>=0&&initialCut<cut.length ? initialCut : 0;
  results.replaceChildren(); suggestions.replaceChildren(); status.textContent=message;
  const topic=document.getElementById('aiPromptInput')?.value || window.arTodayTopic?.title || '';
  const product=arHasEnteredVehicle() ? campaign.vehicle : '';
  const captionAt=()=>campaign.cutCaptions?.[Number(cut.value)] || '';
  const sourceText=[topic, product].filter(Boolean).join(' ');
  const series=/BMW|비엠더블유/i.test(sourceText+' '+captionAt()) ? arWebSeries(sourceText+' '+captionAt()) : [];
  const models=series.map(n=>'BMW '+n+' Series');
  const comparison=models.join(' vs ');
  // 연식·트림·구세대를 명시한 요청을 일반 구입 비교로 바꾸지 않습니다.
  const specific=text=>/\b(?:[EFGI]\d{2}|[123]\d{3}|[1-8]\d{2}[ide]|[mM][1-8]\d{0,2}i?)\b|(?:19|20)\d{2}년|클래식|구형|빈티지|투어링|실내|인테리어|전면|후면|xDrive|interior|touring|wagon|LCI|[Mm]\s*스포츠/i.test(text);
  function cutQuery() {
    const caption=captionAt();
    if(models.length && specific(caption)) return (/BMW|비엠더블유/i.test(caption)?caption:'BMW '+caption).slice(0,120);
    if(models.length && specific(sourceText)) return (topic && specific(topic)?topic:product || topic).slice(0,120);
    const matching=arWebSeries(caption).filter(n=>series.includes(n));
    return (matching.length ? matching.map(n=>'BMW '+n+' Series').join(' vs ') : comparison || product || topic).slice(0,120);
  }
  query.value=cutQuery();
  for (const name of models.length>1 ? [comparison,...models] : models) {
    const button=document.createElement('button');button.type='button';button.className='btn-secondary';button.textContent=name===comparison && models.length>1?'두 차종 함께':name;
    button.onclick=()=>{query.value=name;search();};suggestions.append(button);
  }
  function show(photos) {
    for(const photo of photos) {
      const card=document.createElement('article');
      const choose=document.createElement('button');choose.type='button';choose.title='선택한 컷에 적용';choose.setAttribute('aria-label',photo.title+' · 선택한 컷에 적용');
      const thumb=new Image();thumb.loading='lazy';thumb.alt='';thumb.src=photo.src;
      const title=document.createElement('span');title.textContent=photo.title;
      choose.append(thumb);
      if(photo.series) {
        const model=document.createElement('strong');model.textContent=photo.series+'시리즈 · '+photo.generation;
        choose.append(model);
      }
      choose.append(title);choose.onclick=()=>apply(photo);
      const link=document.createElement('a');link.textContent='원본 · '+photo.license+' ↗';link.href=photo.original;link.target='_blank';link.rel='noopener noreferrer';
      card.append(choose,link);results.append(card);
    }
  }
  async function search() {
    const controller=nextRequest();
    const term=arWebPhotoQuery(query.value);
    results.replaceChildren();
    suggestions.querySelector('[data-outdoor-gym]')?.remove();
    if (!term) {status.textContent='차종이나 찾을 사진의 검색어를 입력하세요.';return;}
    status.textContent='사진을 찾고 있어요…';
    try {
      let photos=arWebPhotoCache.get(term);
      if (!photos) {
        const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]);
        const gym=arGymSearch(term);
        const requests=gym ? [{text:'gym',rights:'incategory:PD-self'},{text:'"fitness center"'},{text:'gym'}] : arWebBmwRequests(term);
        const groups=await Promise.all(requests.map(async ({text,code,rights})=>{
          const matches=await arCommonsPhotos({generator:'search',gsrnamespace:'6',gsrlimit:'40',gsrsearch:text+' "South Korea" filetype:bitmap '+(rights || 'haswbstatement:P275=Q6938433')},320,signal);
          if(gym) return matches.filter(photo=>{
            const label=photo.title+'|'+photo.categories;
            const outdoor=/outdoor|야외/i.test(label);
            return /\bgym\b|\bgyms\b|fitness cent(?:er|re)|weight room|헬스장|체력단련/i.test(label)
              && !/satellite|panoram(?:a|ic) from space|gymnasium|경기장/i.test(label)
              && (/^야외/.test(term) ? outdoor : !outdoor);
          });
          if(!code) return matches;
          const generation=new RegExp('\\b'+code+'\\b','i');
          const series=Object.keys(arBmwSedans).find(n=>arBmwSedans[n].includes(code));
          return matches.filter(photo=>generation.test(photo.title) && /\bBMW\b/i.test(photo.title))
            .sort((a,b)=>Number(/\bi5\b/i.test(a.title))-Number(/\bi5\b/i.test(b.title))).slice(0,12)
            .map(photo=>({...photo,generation:code,series}));
        }));
        photos=arGroupWebPhotos(groups);
        if(controller.signal.aborted) return;
        if(photos.length) {
          if(arWebPhotoCache.size>=24) arWebPhotoCache.delete(arWebPhotoCache.keys().next().value);
          arWebPhotoCache.set(term,photos);
        }
      }
      show(photos);
      const codes=[...new Set(photos.map(photo=>photo.generation).filter(Boolean))];
      status.textContent=photos.length ? (codes.length?'세대 확인 · '+codes.join(' / ')+' · ':'')+'국내 사진 '+photos.length+'장 · 사진을 누르면 선택한 컷에 적용합니다.' : '국내 촬영지와 이용 조건을 확인한 사진이 없어요. 지역이나 시설명을 함께 입력해 보세요.';
      if(!photos.length && arGymSearch(term) && !/^야외/.test(term)) {
        status.textContent='국내 실내 헬스장으로 확인된 사용 가능 사진이 없어요.';
        const outdoor=document.createElement('button');
        outdoor.type='button';outdoor.className='btn-secondary';outdoor.dataset.outdoorGym='';
        outdoor.textContent='야외 운동시설 찾기';
        outdoor.onclick=()=>{query.value='야외 헬스장';search();};
        suggestions.append(outdoor);
      }
    } catch(error) {if(!controller.signal.aborted)status.textContent=error.name==='TimeoutError'?'검색이 지연되고 있어요. 다시 시도하세요.':error.message;}
  }
  async function apply(photo) {
    const controller=nextRequest(), index=Number(cut.value), context=arSceneImageContextKey();
    const current=()=>dialog.open && !controller.signal.aborted && Number(cut.value)===index && context===arSceneImageContextKey();
    status.textContent=(index+1)+'컷에 넣을 사진을 불러오는 중…';
    try {
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);
      const [large]=await arCommonsPhotos({pageids:String(photo.id)},1280,signal);
      if(!large || large.id!==photo.id) throw Error('원본 사진 정보를 확인할 수 없어요.');
      const response=await fetch(large.src,{signal,credentials:'omit'});
      if(!response.ok) throw Error('원본 사진을 내려받지 못했어요.');
      const blob=await response.blob();
      if(!['image/jpeg','image/png','image/webp'].includes(blob.type)) throw Error('지원하는 사진 형식이 아닙니다.');
      if(!current()) return;
      const applied=await arReplaceCutMediaFile(index,new File([blob],large.title,{type:blob.type}),null,{title:large.title,current});
      if(applied && dialog.open) dialog.close();
      else if(current())status.textContent='사진을 적용하지 못했어요. 다른 사진을 선택해 주세요.';
    } catch(error) {if(current()) status.textContent=error.name==='TimeoutError'?'사진 다운로드가 지연되고 있어요. 다시 시도하세요.':error.message;}
  }
  cut.onchange=()=>{
    const next=cutQuery();
    if(models.length && next!==query.value) {query.value=next;search();return;}
    nextRequest();status.textContent=results.childElementCount?'선택한 컷에 적용할 사진을 누르세요.':message;
  };
  document.getElementById('webPhotoForm').onsubmit=e=>{e.preventDefault();search();};
  document.getElementById('webPhotoClose').onclick=()=>dialog.close();
  dialog.onclose=()=>{request?.abort();results.replaceChildren();};
  dialog.showModal();
  dialog.querySelector('.web-photo-body').scrollTop=0;
  if(query.value.trim()) search();
}
document.getElementById('openWebPhotoSearch')?.addEventListener('click',()=>arOpenWebPhotoSearch(window.__arPinnedCut));
