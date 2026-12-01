'use strict';
const byId = id => document.getElementById(id);
const industry = byId('industry');
const period = byId('postPeriod');
const periods = Array.from(period.options, option => ({option,label:option.text,days:Number(option.value)}));
try {
  const savedPeriod = localStorage.getItem('autoreels_post_period');
  if (periods.some(({option}) => option.value === savedPeriod)) period.value = savedPeriod;
  const saved = localStorage.getItem('autoreels_industry');
  if ([...industry.options].some(o => o.value === saved)) industry.value = saved;
} catch {}
let posts = [], current = null, draft = null, busy = false, searchId = 0;

function instagramUrl(raw) {
  try {
    const url = new URL(raw);
    const path = /^\/(p|reels?|tv)\/([\w-]+)\/?$/.exec(url.pathname);
    if (['instagram.com','www.instagram.com'].includes(url.hostname) && path) {
      return 'https://www.instagram.com/' + path[1].replace(/^reels$/, 'reel') + '/' + path[2] + '/';
    }
  } catch {}
  return '';
}
function metric(post, key) {
  const value = post.stats?.[key];
  return value != null && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
}
function el(tag, text, cls) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (cls) element.className = cls;
  return element;
}
const track = byId('cards');
const previewDialog = byId('postPreview');
function makeFrame(url, title) {
  const frame = el('iframe');
  frame.src = url;
  frame.title = title;
  frame.allowFullscreen = true;
  return frame;
}
const previewObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const preview = entry.target;
    const image = el('img');
    image.alt = '';
    image.decoding = 'async';
    image.addEventListener('load', () => preview.classList.remove('cover-loading'));
    image.addEventListener('error', () => {
      image.remove();
      preview.classList.remove('cover-loading');
      preview.classList.add('cover-missing');
      preview.querySelector('.preview-trigger span').textContent = '원본에서 미리보기';
    });
    image.src = preview.dataset.cover;
    preview.prepend(image);
    previewObserver.unobserve(preview);
  }
}, { root:track, rootMargin:'0px 40% 0px 40%' });

function studyPreview(post) {
  const pair = el('div','','study-pair');
  for (const [number,label] of [[1,'표지'],[post.study.slide,post.study.slide+'장']]) {
    const url='/api/trends?igCover='+encodeURIComponent(post.videoId)+(number===1?'':'&slide='+number);
    const button=el('button'); button.type='button';
    button.setAttribute('aria-label',post.study.title+' · '+label+' 확대');
    const image=el('img'); image.alt=''; image.loading='lazy'; image.src=url;
    image.onerror=()=>{image.hidden=true; button.lastElementChild.textContent=label+' · 원본 보기';};
    button.append(image,el('span',label));
    button.onclick=()=>{
      if (image.hidden) previewDialog.append(makeFrame(post.url+'embed/',post.title));
      else {
        const large=el('img'); large.src=url; large.alt=post.study.title+' · '+label;
        previewDialog.append(large);
      }
      previewDialog.showModal();
    };
    pair.append(button);
  }
  return pair;
}
function postPreview(post) {
  if(post.study) return studyPreview(post);
  const preview = el('div','','post-preview cover-loading');
  const code = new URL(post.url).pathname.split('/')[2];
  preview.dataset.cover = '/api/trends?igCover=' + encodeURIComponent(code);
  preview.dataset.src = post.url + 'embed/';
  const trigger = el('button','','preview-trigger');
  trigger.type = 'button';
  trigger.setAttribute('aria-label',post.title + ' 크게 보기');
  trigger.append(el('span','크게 보기','btn-secondary'));
  trigger.addEventListener('click', () => {
    previewDialog.append(makeFrame(preview.dataset.src,post.title));
    previewDialog.showModal();
  });
  preview.append(trigger);
  previewObserver.observe(preview);
  return preview;
}
previewDialog.addEventListener('close',()=>previewDialog.querySelector('iframe, img')?.remove());

function currentSlide() {
  const first = track.children[0], second = track.children[1];
  if (!second) return 0;
  return Math.min(track.children.length-1,Math.max(0,Math.round(track.scrollLeft / (second.offsetLeft-first.offsetLeft))));
}
function updateNavigation() {
  const count = track.children.length;
  byId('carouselNav').hidden = count < 2;
  if (!count) return;
  const index = currentSlide();
  byId('position').textContent = (index+1) + ' / ' + count;
  byId('prevPost').disabled = index === 0;
  byId('nextPost').disabled = index === count-1;
}
function moveSlide(delta) {
  const next = track.children[currentSlide()+delta];
  if (next) track.scrollTo({left:next.offsetLeft-track.firstElementChild.offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
byId('prevPost').addEventListener('click',()=>moveSlide(-1));
byId('nextPost').addEventListener('click',()=>moveSlide(1));
track.addEventListener('scroll',updateNavigation,{passive:true});
track.addEventListener('keydown',event=>{
  if (event.target === track && ['ArrowLeft','ArrowRight'].includes(event.key)) {
    event.preventDefault();
    moveSlide(event.key === 'ArrowLeft' ? -1 : 1);
  }
});
new ResizeObserver(updateNavigation).observe(track);

function renderPosts() {
  const list = byId('cards');
  previewObserver.disconnect();
  list.replaceChildren();
  const days = period.hidden ? 0 : Number(period.value);
  const now = Date.now();
  function within(p,span) {
    if (!span) return true;
    const published = Date.parse(p.postedAt);
    return published <= now && published >= now - span * 86400000;
  }
  const order = rankMetric();
  const minima = [...document.querySelectorAll('[data-min]')];
  const studyOnly = !byId('studyFilter').hidden && byId('studyOnly').checked;
  if (!byId('studyFilter').hidden) byId('listTitle').textContent = studyOnly ? '시각 디자인 레퍼런스' : '국내 인기 게시글';
  const matching = posts.filter(p => (!studyOnly || p.study) && (directLink || metric(p,order) !== null) && minima.every(input => {
    if (!input.value) return true;
    const count = metric(p, input.dataset.min);
    return count != null && count >= Number(input.value);
  }));
  if (!period.hidden) for (const {option,label,days:span} of periods) {
    option.text = label+' · '+matching.filter(p=>within(p,span)).length+'개';
  }
  const visible = matching.filter(p=>within(p,days));
  if (order) visible.sort((a,b) => (metric(b,order) ?? -1) - (metric(a,order) ?? -1) || (Date.parse(b.postedAt) || 0) - (Date.parse(a.postedAt) || 0));
  byId('message').textContent = sourceDescription + (visible.length ? ' · '+visible.length+'개 표시' : days && !posts.some(p=>within(p,days)) ? ' · 이 기간에 올라온 게시물이 없어요.' : posts.length ? ' · 선택한 반응 수 조건에 맞는 게시물이 없어요.' : directLink ? ' · 표시할 수 있는 국내 공개 게시물이 없어요.' : ' · 일치하는 게시물이 없어요.');
  if (studyOnly) byId('message').textContent = visible.length ? sourceDescription+' · 디자인 선별 '+visible.length+'개 표시' : '이 조건에 맞는 디자인 레퍼런스가 없습니다. 기간이나 최소 반응 수를 바꿔 보세요.';
  for (const [index,post] of visible.entries()) {
    const box = el('article', '', 'card studio-card');
    box.setAttribute('aria-roledescription','슬라이드');
    box.setAttribute('aria-label',(index+1)+' / '+visible.length);
    const stats = [['comments','댓글'],['likes','좋아요']].flatMap(([key,label]) => {
      const n = metric(post,key);
      return n == null ? [] : [label + ' ' + n.toLocaleString('ko-KR')];
    });
    const original = el('a','인스타 원본 ↗','btn-secondary'); original.href = post.url; original.target = '_blank'; original.rel = 'noopener noreferrer';
    const use = el('button','이 게시물로 릴스 만들기','btn-primary'); use.type = 'button';
    use.addEventListener('click', () => startPost(post));
    const actions = el('div','','actions'); actions.append(original,use);
    const published = Date.parse(post.postedAt);
    if (Number.isFinite(published)) stats.unshift(new Date(published).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'numeric',day:'numeric'})+' 게시');
    box.append(el('p', (directLink ? '' : '결과 '+(index+1)+'위 · ') + (post.author || 'Instagram') + (post.cardSlides ? ' · '+post.cardSlides+'장' : '')),postPreview(post),el('h3',post.study?.title || post.matchExcerpt || post.title));
    if(post.study) box.append(el('p',post.study.note,'study-note'));
    box.append(el('p',stats.join(' · ') || '공개 지표 미제공'),actions);
    list.append(box);
  }
  list.scrollLeft = 0;
  updateNavigation();
}
let sourceDescription = '', directLink = false;
let lastFeedRequest = 0;
for (const option of industry.options) byId('scope').add(option.cloneNode(true));
function rankMetric() { return document.querySelector('[name="metric"]:checked').value; }

async function searchPosts() {
  const id = ++searchId, query = byId('query').value.trim();
  const scope = byId('scope').value;
  const originalUrl=instagramUrl(query);
  byId('postPeriod').hidden = Boolean(query);
  byId('studyFilter').hidden = Boolean(query);
  byId('listTitle').textContent = originalUrl ? '직접 입력한 게시물' : query ? '게시글 검색 결과' : scope==='all' ? '국내 인기 게시글' : byId('scope').selectedOptions[0].text+' 인기 게시글';
  previewObserver.disconnect();
  track.replaceChildren(); posts = [];
  updateNavigation();
  sourceDescription=''; directLink=false;
  byId('message').textContent = '인스타 공개 게시물과 반응 수치를 가져오는 중…';
  async function request(params) {
    const response = await fetch('/api/trends?' + new URLSearchParams({region:'kr',feed:'editorial',media:'posts',...params}));
    const data = await response.json();
    if (!response.ok || !data.ok) throw Error(data.message || '게시물을 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    return data;
  }
  try {
    const link=Boolean(originalUrl);
    if (originalUrl && !new URL(originalUrl).pathname.startsWith('/p/')) {
      byId('message').textContent='사진이나 캐러셀 게시글의 링크를 입력해 주세요.';
      return;
    }
    let data, publicSearchUnavailable=false;
    if (!query) {
      lastFeedRequest = Date.now();
      data = await request({collection:'instagram',feed:'popularity',industry:scope});
    } else {
      try {
        data = await request({industry:scope,q:query,platform:'instagram'});
      } catch (err) {
        if (link) throw err;
        publicSearchUnavailable=true;
      }
    }
    if (id !== searchId) return;
    if (query && !link && !data?.items?.length) {
      publicSearchUnavailable ||= data?.reason==='search_unavailable';
      data = await request({collection:'instagram',industry:scope,q:query});
    }
    if (id !== searchId) return;
    directLink = link;
    sourceDescription = data.source === 'instagram_popularity' ? '공개 계정 '+data.accounts+'곳 · 수집 게시물 '+data.total+'개' :
      data.source === 'instagram_profiles' ? (query && publicSearchUnavailable ? '공개 검색 연결 실패 · ' : '')+'등록 계정 '+data.accounts+'곳에서 '+(query?'본문 검색':'수집') :
      data.source==='instagram_public_search' ? '네이버에서 찾고 인스타 원본 확인' :
      link ? '국내 인스타 원본' : '국내 인스타 검색 '+(data.query || query)+' · 후보 '+(data.items?.length || 0)+'개';
    if (data.updatedAt) sourceDescription += ' · 마지막 수집 ' + new Date(data.updatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
    posts = (data.items || []).filter(p => p.platform === 'instagram' && ['photo','carousel'].includes(p.mediaKind) && instagramUrl(p.url)).map(p => ({...p,url:instagramUrl(p.url)}));
    renderPosts();
  } catch (error) { if (id === searchId) byId('message').textContent = error.message; }
}
async function generate(body) {
  const response = await fetch('/api/generate-script', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data = await response.json();
  if (!response.ok || !data.ok) throw Error(data.message || (response.status === 401 ? '먼저 스튜디오에서 로그인해 주세요.' : '생성하지 못했습니다. 다시 시도해 주세요.'));
  return data;
}
const reelCanvas = byId('reelCanvas');
let selectedCut=0, animation=0, savedUrl='';
function stopPreview() {
  cancelAnimationFrame(animation); animation=0;
  byId('playReel').textContent='처음부터 재생';
}
function clearDownload() {
  if (savedUrl) URL.revokeObjectURL(savedUrl);
  savedUrl=''; byId('download').removeAttribute('href'); byId('download').hidden=true;
}
function selectCut(index) {
  const scene=draft.scenes[index]; selectedCut=index;
  byId('cutText').value=scene.text;
  for(const [i,btn] of [...byId('cutList').children].entries()) btn.setAttribute('aria-pressed',String(i===index));
  igReelVideo.draw(reelCanvas,scene);
}
function playPreview() {
  if (animation) { stopPreview(); return; }
  const scenes=draft.scenes, start=performance.now();
  byId('playReel').textContent='일시 정지';
  function tick(now) {
    const sec=(now-start)/1000, {index,fraction}=igReelVideo.at(scenes,sec);
    if(index!==selectedCut) selectCut(index);
    igReelVideo.draw(reelCanvas,scenes[index],fraction);
    if(sec>=igReelVideo.total(scenes)) stopPreview();
    else animation=requestAnimationFrame(tick);
  }
  animation=requestAnimationFrame(tick);
}
function startPost(post) {
  if (busy) return;
  stopPreview(); clearDownload(); current=post; draft=null;
  byId('playReel').disabled=byId('exportReel').disabled=true;
  byId('selected').textContent='참고한 게시물 · '+post.title;
  byId('browse').hidden=true; byId('result').hidden=false;
  byId('reelEditor').hidden=byId('copyArea').hidden=true;
  byId('cutList').replaceChildren();
  window.scrollTo(0,0);
  makePost();
}
async function makePost() {
  if (busy || !current) return;
  busy=true;
  const progress=byId('progress');
  byId('retry').hidden=true; byId('back').disabled=true; progress.setAttribute('aria-busy','true');
  try {
    if (!draft) {
      progress.textContent='원본 장면을 읽고 컷별 구도와 자막을 구성하고 있어요…';
      draft=await generate({mode:'instagram-reel',url:current.url,industry:industry.selectedOptions[0].text});
      byId('topic').value=draft.topic; byId('caption').value=draft.caption; byId('copyArea').hidden=false;
    }
    for (const [index,scene] of draft.scenes.entries()) {
      if (scene.photo) continue;
      progress.textContent=(index+1)+' / '+draft.scenes.length+'컷 · '+scene.text+' — 사진 생성 중';
      const data=await generate({mode:'scene-image',industry:industry.value,imagePrompt:scene.imagePrompt,aspectRatio:'9:16',index});
      const src=data.image?.dataUrl || '';
      if (!/^data:image\/(png|jpeg|webp);base64,/.test(src)) throw Error('사진을 가져오지 못했어요.');
      const photo=new Image(); photo.src=src; await photo.decode();
      scene.photo=photo;
      const btn=el('button',(index+1)+'컷','btn-secondary'); btn.type='button';
      btn.addEventListener('click',()=>{stopPreview();selectCut(index);});
      byId('cutList').append(btn);
      byId('reelEditor').hidden=false;
      selectCut(index);
    }
    selectCut(0); byId('playReel').disabled=byId('exportReel').disabled=false;
    progress.textContent=draft.scenes.length+'컷 릴스가 완성됐어요.'; playPreview();
  } catch(error) {
    progress.textContent=error.message;
    byId('retry').textContent=draft?'남은 컷 이어 만들기':'다시 시도'; byId('retry').hidden=false;
  } finally {busy=false;byId('back').disabled=false;progress.setAttribute('aria-busy','false');}
}
byId('cutText').addEventListener('input',()=>{
  stopPreview();clearDownload();
  draft.scenes[selectedCut].text=byId('cutText').value;
  igReelVideo.draw(reelCanvas,draft.scenes[selectedCut]);
});
byId('playReel').addEventListener('click',playPreview);
byId('exportReel').addEventListener('click',async()=>{
  if(busy) return;
  stopPreview(); clearDownload(); busy=true;
  byId('back').disabled=byId('controls').disabled=true;
  const progress=byId('progress'); progress.setAttribute('aria-busy','true');
  try {
    progress.textContent='영상 파일을 준비하는 중…';
    const blob=await igReelVideo.encode(reelCanvas,draft.scenes,p=>{progress.textContent='영상 저장 중 '+Math.round(p*100)+'%';});
    savedUrl=URL.createObjectURL(blob);
    const link=byId('download'); link.href=savedUrl;
    const ext=blob.type.startsWith('video/mp4')?'mp4':'webm';
    link.download=(draft.topic || '오토릴스')+'.'+ext;
    link.textContent=ext.toUpperCase()+' 다운로드'; link.hidden=false;
    progress.textContent='영상 파일이 준비됐어요.';
  } catch(e) {progress.textContent=e.message || '영상을 저장하지 못했어요.';}
  finally {busy=false;byId('back').disabled=byId('controls').disabled=false; progress.setAttribute('aria-busy','false'); selectCut(selectedCut);}
});
byId('postLookup').addEventListener('toggle',()=>{
  if (byId('postLookup').open || !byId('query').value) return;
  byId('query').value='';
  searchPosts();
});
byId('search').addEventListener('submit', e => {e.preventDefault(); searchPosts();});
byId('metrics').addEventListener('change',()=>{if(sourceDescription) renderPosts();});
byId('studyOnly').addEventListener('change',()=>{if(sourceDescription) renderPosts();});
period.addEventListener('change',()=>{
  try { localStorage.setItem('autoreels_post_period',period.value); } catch {}
  if(sourceDescription) renderPosts();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !byId('photoCollection').hidden && !byId('browse').hidden && !previewDialog.open && !byId('query').value.trim() &&
      Date.now() - lastFeedRequest >= 3600000) searchPosts();
});
byId('scope').addEventListener('change',()=>{
  const scope = byId('scope').value;
  if (scope !== 'all') industry.value = scope;
  searchPosts();
});
document.querySelectorAll('[data-min]').forEach(i => i.addEventListener('input',()=>{if(sourceDescription) renderPosts();}));
byId('back').addEventListener('click', () => {stopPreview();clearDownload();byId('result').hidden = true; byId('browse').hidden = false;});
byId('retry').addEventListener('click',makePost);
byId('copy').addEventListener('click',async () => {
  try { await navigator.clipboard.writeText(byId('caption').value); byId('progress').textContent = '게시글을 복사했어요.'; }
  catch { byId('caption').focus(); byId('caption').select(); byId('progress').textContent = '선택된 게시글을 복사해 주세요.'; }
});
if (new URLSearchParams(location.search).get('media')!=='reels') searchPosts();
