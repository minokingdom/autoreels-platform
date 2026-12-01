// 위키미디어에서 썸네일을 먼저 조회하고 고른 사진만 영상용 크기로 가져옵니다.
const arWebPhotoCache = new Map();
const arCommonsBase = 'https://commons.wikimedia.org/w/api.php';

function arWebPhotoQuery(text) {
  const names = {비엠더블유:'BMW',벤츠:'Mercedes-Benz',아우디:'Audi',테슬라:'Tesla',현대:'Hyundai',기아:'Kia',제네시스:'Genesis',쏘나타:'Sonata',그랜저:'Grandeur',아반떼:'Elantra',쏘렌토:'Sorento',카니발:'Carnival',아이오닉:'Ioniq',투싼:'Tucson',스포티지:'Sportage',싼타페:'Santa Fe',실내:'interior',전면:'front',후면:'rear'};
  return text.replace(/비엠더블유|벤츠|아우디|테슬라|현대|기아|제네시스|쏘나타|그랜저|아반떼|쏘렌토|카니발|아이오닉|투싼|스포티지|싼타페|실내|전면|후면/g, word=>' '+names[word]+' ')
    .replace(/(\d)\s*시리즈/g,'$1 Series').replace(/(\d{4})년형?/g,'$1').replace(/\s+/g,' ').trim();
}

async function arCommonsPhotos(params, width, signal) {
  const url = new URL(arCommonsBase);
  url.search = new URLSearchParams({...params,action:'query',format:'json',formatversion:'2',origin:'*',
    prop:'imageinfo',iiprop:'url|mime|extmetadata',iiextmetadatafilter:'LicenseShortName',iiurlwidth:String(width)});
  const response = await fetch(url,{signal,credentials:'omit'});
  if (!response.ok) throw Error('사진 검색이 지연되고 있어요. 잠시 후 다시 시도하세요.');
  const data = await response.json();
  if (data.error) throw Error('위키미디어에서 검색을 완료하지 못했어요.');
  const photos = [];
  for (const page of (data.query?.pages || []).sort((a,b)=>a.index-b.index)) {
    const info = page.imageinfo?.[0];
    if (info?.extmetadata?.LicenseShortName?.value !== 'CC0' || !['image/jpeg','image/png','image/webp'].includes(info.mime)) continue;
    const src = info.thumburl || info.url;
    if (!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(src) || !/^https:\/\/commons\.wikimedia\.org\/wiki\//.test(info.descriptionurl)) continue;
    photos.push({id:page.pageid,title:page.title.replace(/^File:/,'').replace(/\.(?:jpe?g|png|webp)$/i,''),src,original:info.descriptionurl});
  }
  return photos;
}

function arOpenWebPhotoSearch(initialCut) {
  const dialog=document.getElementById('webPhotoDialog');
  if (dialog.open) return;
  const cut=document.getElementById('webPhotoCut'), query=document.getElementById('webPhotoQuery');
  const results=document.getElementById('webPhotoResults'), status=document.getElementById('webPhotoStatus');
  const suggestions=document.getElementById('webPhotoSuggestions');
  const message='위키미디어 공용의 CC0 사진을 찾습니다. 제목과 원본에서 모델·연식을 확인하세요.';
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
  const models=/BMW|비엠더블유/i.test(topic+' '+product) ? [...new Set(Array.from((topic+' '+product).matchAll(/([1-8])\s*(?:시리즈|series)/gi),m=>'BMW '+m[1]+' Series'))] : [];
  query.value=(product || (models.length>1 ? models[0] : topic)).slice(0,120);
  for (const name of models) {
    const button=document.createElement('button');button.type='button';button.className='btn-secondary';button.textContent=name;
    button.onclick=()=>{query.value=name;search();};suggestions.append(button);
  }
  function show(photos) {
    for(const photo of photos) {
      const card=document.createElement('article');
      const choose=document.createElement('button');choose.type='button';choose.title='선택한 컷에 적용';choose.setAttribute('aria-label',photo.title+' · 선택한 컷에 적용');
      const thumb=new Image();thumb.loading='lazy';thumb.alt='';thumb.src=photo.src;
      const title=document.createElement('span');title.textContent=photo.title;
      choose.append(thumb,title);choose.onclick=()=>apply(photo);
      const link=document.createElement('a');link.textContent='원본 · CC0 ↗';link.href=photo.original;link.target='_blank';link.rel='noopener noreferrer';
      card.append(choose,link);results.append(card);
    }
  }
  async function search() {
    const controller=nextRequest();
    const term=arWebPhotoQuery(query.value);
    results.replaceChildren();
    if (!term) {status.textContent='차종이나 찾을 사진의 검색어를 입력하세요.';return;}
    status.textContent='사진을 찾고 있어요…';
    try {
      let photos=arWebPhotoCache.get(term);
      if (!photos) {
        photos=await arCommonsPhotos({generator:'search',gsrnamespace:'6',gsrlimit:'12',gsrsearch:term+' filetype:bitmap haswbstatement:P275=Q6938433'},320,AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]));
        if(controller.signal.aborted) return;
        if(photos.length) {
          if(arWebPhotoCache.size>=24) arWebPhotoCache.delete(arWebPhotoCache.keys().next().value);
          arWebPhotoCache.set(term,photos);
        }
      }
      show(photos);
      status.textContent=photos.length?'사진을 누르면 선택한 컷에 적용합니다.':'맞는 CC0 사진을 찾지 못했어요. 영문 차명이나 세대 코드로 다시 찾아보세요.';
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
  cut.onchange=()=>{nextRequest();status.textContent=results.childElementCount?'선택한 컷에 적용할 사진을 누르세요.':message;};
  document.getElementById('webPhotoForm').onsubmit=e=>{e.preventDefault();search();};
  document.getElementById('webPhotoClose').onclick=()=>dialog.close();
  dialog.onclose=()=>{request?.abort();results.replaceChildren();};
  dialog.showModal();
  if(query.value.trim()) search();
}
document.getElementById('openWebPhotoSearch')?.addEventListener('click',()=>arOpenWebPhotoSearch(window.__arPinnedCut));
