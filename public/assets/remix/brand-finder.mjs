import { linkedFile } from './on-phone.mjs';
import { mediaEvent } from './analysis.mjs';

const el=id=>document.getElementById(id);
const key='ar_brand_reference_cards_v1';
const roles=['도입','핵심','마무리'];
const time=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')+'.'+Math.floor((s%1)*10);
const source=item=>item.kind==='ad'?'메타 광고':'인스타 릴스 · 광고 여부 미확인';
function node(tag,label){const n=document.createElement(tag);n.textContent=label;return n;}
function sourceLink(item){
  return item.kind==='ad'?'https://www.facebook.com/ads/library/?id='+encodeURIComponent(item.id.slice(3)):'https://www.instagram.com/reel/'+encodeURIComponent(item.id.slice(3))+'/';
}
async function lookup(brand,source,signal,method='GET'){
  const q=new URLSearchParams({collection:'brand-references',brand,source});
  const response=await fetch('/api/trends?'+q,{method,signal});
  const data=await response.json();
  if(!response.ok || !data.ok)throw Error(data.message || '검색 결과를 불러오지 못했어요.');
  return data;
}
export function setupBrandFinder(apply){
  let saved=[];
  try{const rows=JSON.parse(localStorage.getItem(key));if(Array.isArray(rows))saved=rows;}catch{}
  const video=el('brandVideo');
  let results=[],current,file,blob,search,selection,timer,frames={},watched=false;
  function card(item){
    const b=node('button','');b.type='button';b.className='secondary';
    const cover=item.poster || item.frames?.[0]?.image;
    if(cover){const img=document.createElement('img');img.src=cover;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';b.append(img);}
    b.append(node('small',source(item)),node('strong',item.title),node('small',item.brand+' · '+(item.state || '장면 보기')));
    b.onclick=()=>open(item);return b;
  }
  function shelf(){
    const query=el('brandFilter').value.trim().toLowerCase();
    const rows=saved.filter(i=>[i.title,i.brand,i.tags,i.notes,i.idea,i.state].join(' ').toLowerCase().includes(query));
    el('brandSaved').replaceChildren(...(rows.length?rows.map(card):[node('small',query?'일치하는 카드가 없어요.':'저장한 카드가 여기에 표시돼요.')]));
  }
  function release(){
    selection?.abort();video.pause();video.removeAttribute('src');video.load();
    if(blob)URL.revokeObjectURL(blob);
    file=null;blob=null;current=null;el('brandApply').disabled=true;el('brandDetail').hidden=true;
  }
  function drawFrames(){
    const marks=roles.flatMap((r,i)=>{
      if(!frames[i])return [];
      const f=node('figure',''),img=document.createElement('img');img.src=frames[i].image;img.alt=r+' 장면';
      f.append(img,node('figcaption',r+' '+time(frames[i].seconds)));return [f];
    });
    el('brandMarks').replaceChildren(...marks);
  }
  function capture(i){
    if(!watched || !file || video.readyState<2)return;
    const c=document.createElement('canvas');c.width=Math.max(1,Math.round(video.videoWidth*140/Math.max(video.videoWidth,video.videoHeight)));c.height=Math.max(1,Math.round(video.videoHeight*140/Math.max(video.videoWidth,video.videoHeight)));
    c.getContext('2d').drawImage(video,0,0,c.width,c.height);
    frames[i]={image:c.toDataURL('image/jpeg',.76),seconds:video.currentTime};drawFrames();
  }
  const captureButtons=roles.map((r,i)=>{const b=node('button',r+' 캡처');b.type='button';b.className='secondary';b.onclick=()=>capture(i);return b;});
  el('brandCaptures').replaceChildren(...captureButtons);
  function watchState(){
    el('brandWatch').textContent=watched?'재생 확인 · 원하는 장면에서 캡처하세요.':'미시청 · 원본을 재생해 장면을 확인하세요.';
    captureButtons.forEach(b=>b.disabled=!watched || !file);
    el('brandApply').disabled=!watched || !file;
  }
  video.ontimeupdate=()=>{if(current && file && !video.paused && !video.seeking && video.played.length && video.currentTime>0){watched=true;watchState();}};
  async function open(item){
    release();const ctrl=selection=new AbortController();
    const stored=saved.find(i=>i.id===item.id);
    const live=results.find(i=>i.id===item.id);
    current={...item,...stored};frames={...current.frames};watched=!!current.watched;
    el('brandFrom').value=current.range?.from ?? 0;el('brandTo').value=current.range?.to ?? '';
    for(const [id,k] of [['brandTags','tags'],['brandNotes','notes'],['brandIdea','idea'],['brandState','state']])el(id).value=current[k] || (k==='state'?'후보':'');
    el('brandTitle').textContent=current.title;el('brandOriginal').href=sourceLink(current);
    el('brandMeta').textContent=[source(current),current.author,(current.kind==='ad'?'광고 시작 ':'게시 ')+(current.published || '미확인'),'수집 '+String(current.collected).slice(0,10),current.otherIds?.length?'동일 소재 광고 '+(1+current.otherIds.length)+'건':''].filter(Boolean).join(' · ');
    el('brandCopies').replaceChildren(...(current.otherIds||[]).map(id=>{const a=node('a','동일 소재 광고 '+id);a.href='https://www.facebook.com/ads/library/?id='+encodeURIComponent(id);a.target='_blank';a.rel='noopener noreferrer';return a;}));
    el('brandDetail').hidden=false;video.hidden=true;el('brandFeedback').textContent='';drawFrames();watchState();
    el('brandDetail').scrollIntoView({block:'start'});
    try{
      let media=live?.media || item.media;
      if(!media){
        const data=await lookup(current.brand,current.kind==='ad'?'ads':'reels',ctrl.signal);
        media=data.items.find(i=>i.id===item.id)?.media;
      }
      if(!media)throw Error('원본 열기에서 게시물을 확인할 수 있어요. 브랜드를 다시 검색하면 최신 영상 주소를 가져옵니다.');
      const loaded=await linkedFile(media,ctrl.signal,s=>{el('brandFeedback').textContent=s;});
      ctrl.signal.throwIfAborted();file=loaded.file;blob=URL.createObjectURL(file);
      video.hidden=false;await mediaEvent(video,'loadedmetadata',()=>{video.src=blob;video.load();},ctrl.signal);
      watchState();el('brandFeedback').textContent='';
    }catch(err){if(!ctrl.signal.aborted)el('brandFeedback').textContent=err instanceof TypeError?'기기에서 영상을 읽지 못했어요. 원본 열기로 확인해 주세요.':err.message;}
  }
  function range(){
    const from=Number(el('brandFrom').value),text=el('brandTo').value,to=text?Number(text):null;
    if(!Number.isFinite(from)||from<0||(to!==null && (!Number.isFinite(to)||to<=from)) || (file && (from>=video.duration || (to!==null && to>video.duration+.05))))throw Error('원본 영상 길이 안에서 참고 시작과 끝을 지정해 주세요.');
    return {from,to};
  }
  function save(state){
    if(!current)return false;
    const {media,poster,...base}=current;
    let span;try{span=range();}catch(err){el('brandFeedback').textContent=err.message;return false;}
    const entry={...base,frames,watched,range:span,tags:el('brandTags').value,notes:el('brandNotes').value,idea:el('brandIdea').value,state};
    const next=[entry,...saved.filter(i=>i.id!==entry.id)];
    try{localStorage.setItem(key,JSON.stringify(next));}catch{el('brandFeedback').textContent='기기의 저장 공간을 확인해 주세요.';return false;}
    saved=next;shelf();return true;
  }
  el('brandSave').onclick=()=>{if(save(el('brandState').value))el('brandFeedback').textContent='이 기기에 카드를 저장했어요.';};
  el('brandApply').onclick=async()=>{
    if(!file || !watched)return;
    const ctrl=selection;
    el('brandApply').disabled=true;video.pause();
    try{
      await apply(file,{...current,notes:el('brandNotes').value,tags:el('brandTags').value},el('brandIdea').value,range(),ctrl.signal,s=>{el('brandFeedback').textContent=s;});
      ctrl.signal.throwIfAborted();el('brandState').value='제작에 사용';
      if(save('제작에 사용'))el('brandFinder').open=false;
      el('arrange').scrollIntoView({block:'start'});
    }catch(err){if(!ctrl.signal.aborted)el('brandFeedback').textContent=err.message;}
    finally{if(!ctrl.signal.aborted)watchState();}
  };
  el('brandForm').onsubmit=e=>{
    e.preventDefault();const brand=el('brandQuery').value.trim();if(!brand)return;
    search?.abort();clearTimeout(timer);release();results=[];el('brandResults').replaceChildren();
    const {signal}=search=new AbortController();
    const link=el('brandLibrary');link.href='https://www.facebook.com/ads/library/?'+new URLSearchParams({country:'KR',ad_type:'all',active_status:'active',media_type:'video',q:brand,search_type:'keyword_unordered'});link.hidden=false;
    const draw=items=>{results.push(...items);el('brandResults').replaceChildren(...results.map(card));};
    async function load(source,attempt=0){
      const ads=source==='ads',info=el(ads?'brandAdsStatus':'brandReelsStatus'),name=ads?'광고':'인스타 릴스';
      if(!attempt)info.textContent=name+' 검색 중…';
      try{
        const data=await lookup(brand,source,signal,ads&&!attempt?'POST':'GET');signal.throwIfAborted();
        if(data.status==='pending'){
          info.textContent=attempt>=12?'광고 수집 대기 중 · 잠시 뒤 다시 찾아 주세요.':'광고 수집 대기 중…';
          if(attempt<12)timer=setTimeout(()=>load(source,attempt+1),5000);return;
        }
        if(data.status==='handle_needed'){info.textContent='릴스는 브랜드의 인스타 @계정명으로 찾아 주세요.';return;}
        if(data.status!=='ready'){info.textContent=name+' 수집을 완료하지 못했어요.';return;}
        draw(data.items);info.textContent=name+' '+data.items.length+'개';
      }catch(err){if(!signal.aborted)info.textContent=name+' · '+err.message;}
    }
    load('reels');load('ads');
  };
  el('brandFilter').oninput=shelf;shelf();
}
