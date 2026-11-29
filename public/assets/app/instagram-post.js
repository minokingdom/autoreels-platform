'use strict';
const byId = id => document.getElementById(id);
const industry = byId('industry');
try {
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

function postPreview(post) {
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
previewDialog.addEventListener('close',()=>previewDialog.querySelector('iframe')?.remove());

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
  const visible = posts.filter(p => (directLink || metric(p,rankMetric()) !== null) && [...document.querySelectorAll('[data-min]')].every(input => {
    if (!input.value) return true;
    const count = metric(p, input.dataset.min);
    return count != null && count >= Number(input.value);
  }));
  const order = rankMetric();
  if (order) visible.sort((a,b) => (metric(b,order) ?? -1) - (metric(a,order) ?? -1));
  byId('message').textContent = sourceDescription + (visible.length ? ' · 조건에 맞는 게시물 '+visible.length+'개' : ' · 해당 수치가 공개된 검색 결과가 없습니다.');
  for (const [index,post] of visible.entries()) {
    const box = el('article', '', 'card studio-card');
    box.setAttribute('aria-roledescription','슬라이드');
    box.setAttribute('aria-label',(index+1)+' / '+visible.length);
    const stats = [['plays','조회'],['likes','좋아요'],['comments','댓글']].flatMap(([key,label]) => {
      const n = metric(post,key);
      return n == null ? [] : [label + ' ' + n.toLocaleString('ko-KR')];
    });
    const original = el('a','인스타 원본 ↗','btn-secondary'); original.href = post.url; original.target = '_blank'; original.rel = 'noopener noreferrer';
    const use = el('button','이 게시물로 만들기','btn-primary'); use.type = 'button';
    use.addEventListener('click', () => startPost(post));
    const actions = el('div','','actions'); actions.append(original,use);
    box.append(el('p', (directLink ? '' : (index+1)+'위 · ') + (post.author || 'Instagram')),postPreview(post),el('h3',post.title),el('p',stats.join(' · ') || post.views || '공개 지표 미제공'),actions);
    list.append(box);
  }
  list.scrollLeft = 0;
  updateNavigation();
}
let sourceDescription = '', directLink = false, metricChosen = false;
for (const option of industry.options) byId('scope').add(option.cloneNode(true));
try { if (localStorage.getItem('autoreels_industry') === industry.value) byId('scope').value = industry.value; } catch {}
function rankMetric() { return document.querySelector('[name="metric"]:checked').value; }

async function searchPosts() {
  const id = ++searchId, query = byId('query').value.trim();
  const scope = byId('scope').value;
  byId('listTitle').textContent = query ? '검색 결과' : '국내 인스타 인기 게시물';
  previewObserver.disconnect();
  track.replaceChildren(); posts = [];
  updateNavigation();
  byId('message').textContent = '인스타 공개 게시물과 반응 수치를 가져오는 중…';
  async function request(params) {
    const response = await fetch('/api/trends?' + new URLSearchParams({...params,region:'kr',feed:'editorial'}));
    const data = await response.json();
    if (!response.ok || !data.ok) throw Error(data.message || '게시물을 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    return data;
  }
  try {
    const link = Boolean(instagramUrl(query));
    let data;
    try {
      data = await request({industry:scope,q:query,platform:'instagram'});
    } catch (err) {
      if (link) throw err;
    }
    if (id !== searchId) return;
    if (!link && !data?.items?.length) data = await request({collection:'instagram',industry:scope,q:query});
    if (id !== searchId) return;
    directLink = link;
    sourceDescription = data.source === 'instagram_profiles' ? '국내 계정 '+data.accounts+'개 · 수집한 게시물 '+data.total+'개' :
      link ? '국내 인스타 원본' : '국내 인스타 검색 '+(data.query || query)+' · 후보 '+(data.items?.length || 0)+'개';
    if (data.updatedAt) sourceDescription += ' · ' + new Date(data.updatedAt).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}) + ' 확인';
    posts = (data.items || []).filter(p => p.platform === 'instagram' && instagramUrl(p.url)).map(p => ({...p,url:instagramUrl(p.url)}));
    if (!metricChosen && !directLink && posts.length) {
      const initialMetric = ['plays','likes','comments'].find(key=>posts.some(p=>metric(p,key)!==null));
      if (initialMetric) document.querySelector('[name=metric][value='+initialMetric+']').checked = true;
    }
    renderPosts();
  } catch (error) { if (id === searchId) byId('message').textContent = error.message; }
}
async function generate(body) {
  const response = await fetch('/api/generate-script', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data = await response.json();
  if (!response.ok || !data.ok) throw Error(data.message || (response.status === 401 ? '먼저 스튜디오에서 로그인해 주세요.' : '생성하지 못했습니다. 다시 시도해 주세요.'));
  return data;
}
function startPost(post) {
  if (busy) return;
  current = post; draft = null;
  byId('selected').textContent = '참고한 게시물 · ' + post.title;
  byId('browse').hidden = true; byId('result').hidden = false;
  byId('picture').hidden = byId('download').hidden = byId('copyArea').hidden = true;
  byId('picture').removeAttribute('src'); byId('download').removeAttribute('href');
  window.scrollTo(0,0);
  makePost();
}
async function makePost() {
  if (busy || !current) return;
  busy = true;
  const progress = byId('progress');
  byId('retry').hidden = true; byId('back').disabled = true;
  progress.setAttribute('aria-busy','true');
  try {
    if (!draft) {
      progress.textContent = '원본을 참고해 주제와 게시글을 쓰는 중…';
      const ref = [current.referenceNote, current.fullCaption || current.title].filter(Boolean).join('\n');
      const data = await generate({mode:'instagram-draft',industry:industry.selectedOptions[0].text,reference:ref});
      if (!data.topic || !data.caption || !data.imagePrompt) throw Error('주제와 글이 완성되지 않았습니다.');
      draft = data; byId('topic').value = data.topic; byId('caption').value = data.caption; byId('copyArea').hidden = false;
    }
    progress.textContent = '작성한 글에 맞춰 사진을 만드는 중…';
    const data = await generate({mode:'scene-image',industry:industry.value,imagePrompt:draft.imagePrompt,aspectRatio:'1:1'});
    const src = data.image?.dataUrl || '';
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(src)) throw Error('이미지를 가져오지 못했습니다.');
    byId('picture').src = src; await byId('picture').decode();
    byId('download').href = src; byId('download').download = 'autoreels-instagram.' + src.slice(11,src.indexOf(';')).replace('jpeg','jpg');
    byId('download').hidden = byId('picture').hidden = false; progress.textContent = '사진과 글이 완성됐어요.';
  } catch (error) {
    progress.textContent = (draft ? '글은 준비됐어요. 사진 생성에 실패했습니다. ' : '') + error.message;
    byId('retry').textContent = draft ? '사진만 다시 만들기' : '다시 만들기'; byId('retry').hidden = false;
  } finally { busy = false; byId('back').disabled = false; progress.setAttribute('aria-busy','false'); }
}
byId('search').addEventListener('submit', e => {e.preventDefault(); searchPosts();});
byId('metrics').addEventListener('change',()=>{metricChosen=true; if(posts.length) renderPosts();});
byId('scope').addEventListener('change',()=>{
  const scope = byId('scope').value;
  if (scope !== 'all') industry.value = scope;
  searchPosts();
});
document.querySelectorAll('[data-min]').forEach(i => i.addEventListener('input',renderPosts));
byId('back').addEventListener('click', () => {byId('result').hidden = true; byId('browse').hidden = false;});
byId('retry').addEventListener('click',makePost);
byId('copy').addEventListener('click',async () => {
  try { await navigator.clipboard.writeText(byId('caption').value); byId('progress').textContent = '게시글을 복사했어요.'; }
  catch { byId('caption').focus(); byId('caption').select(); byId('progress').textContent = '선택된 게시글을 복사해 주세요.'; }
});
searchPosts();
