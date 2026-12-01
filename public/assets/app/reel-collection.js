'use strict';
(() => {
  const active=new URLSearchParams(location.search).get('media')==='reels';
  byId(active?'reelTab':'postTab').setAttribute('aria-current','page');
  byId('photoCollection').hidden=active;
  byId('reelCollection').hidden=!active;
  if (!active) return;
  const key='autoreels.savedReelLinks';
  function canonical(value) {
    try {
      const url=new URL(value);
      if(url.protocol!=='https:' || !['www.instagram.com','instagram.com'].includes(url.hostname)) return '';
      const match=/^\/(?:[\w.]+\/)?reels?\/([\w-]{5,20})\/?$/.exec(url.pathname);
      return match?'https://www.instagram.com/reel/'+match[1]+'/':'';
    } catch {return '';}
  }
  function savedLinks() {
    try {return JSON.parse(localStorage.getItem(key)||'[]').filter(url=>canonical(url)===url);} catch {return [];}
  }
  function render(id,items) {
    const rail=byId(id);
    rail.replaceChildren();
    for(const item of items) {
      const url=canonical(item.url);
      if(!url) continue;
      const card=el('article','','card studio-card');
      card.append(el('h3',item.title || url.split('/').at(-2)));
      if(item.note) card.append(el('p',item.note));
      const info=[item.author && '@'+item.author, item.postedAt?.slice(0,10),
        Number.isInteger(item.comments) && '댓글 '+item.comments.toLocaleString('ko-KR'),
        Number.isInteger(item.likes) && '좋아요 '+item.likes.toLocaleString('ko-KR')].filter(Boolean);
      if(info.length) card.append(el('p',info.join(' · ')));
      const actions=el('div','','actions');
      const preview=el('button','미리보기','btn-secondary'); preview.type='button';
      preview.onclick=()=>{previewDialog.append(makeFrame(url+'embed/',item.title||'인스타 릴스'));previewDialog.showModal();};
      const link=el('a','인스타 원본 ↗','btn-secondary');link.href=url;link.target='_blank';link.rel='noopener noreferrer';
      actions.append(preview,link);card.append(actions);rail.append(card);
    }
  }
  function showSaved(){render('savedReels',savedLinks().map(url=>({url})));}
  showSaved();
  byId('saveReel').onsubmit=event=>{
    event.preventDefault();
    const url=canonical(byId('reelUrl').value.trim()), status=byId('savedStatus');
    if(!url){status.textContent='인스타 릴스 원본 링크를 입력하세요.';return;}
    const previous=savedLinks();
    if(previous.includes(url)){status.textContent='이미 저장한 릴스입니다.';return;}
    try {localStorage.setItem(key,JSON.stringify([url,...previous]));}
    catch {status.textContent='기기에 링크를 저장할 수 없어요.';return;}
    byId('reelUrl').value='';status.textContent='이 기기에 저장했어요.';showSaved();
  };
  async function refresh(){
    const status=byId('reelStatus');
    status.textContent='릴스 수집 목록을 불러오는 중…';
    try{
      const response=await fetch('/api/trends?collection=creator-reels');
      if(!response.ok) throw Error();
      const data=await response.json();
      render('reviewedReels',data.reviewed);render('collectedReels',data.items);
      const time=data.updatedAt && new Date(data.updatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
      const messages={not_configured:'자동 수집을 위한 인스타 계정 연결이 필요합니다.',unavailable:'인스타에서 최신 목록을 받지 못했어요.',partial:'일부 계정만 갱신했어요.'};
      status.textContent=[messages[data.status],time && ('마지막 수집 '+time+' · '+data.items.length+'개')].filter(Boolean).join(' ');
    }catch{status.textContent='수집 목록을 불러오지 못했어요. 잠시 후 다시 열어 주세요.';}
  }
  refresh();
})();
