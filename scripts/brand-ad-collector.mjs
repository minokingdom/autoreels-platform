// 에고브라우저 작업 공간 안에서 공개 광고 카드에 표시된 정보만 읽는다.
export async function collectAds(task,brand){
  const page=task.page('p1');
  const url=new URL('https://www.facebook.com/ads/library/');
  url.search=new URLSearchParams({active_status:'active',ad_type:'all',country:'KR',media_type:'video',q:brand.name,search_type:'keyword_unordered'});
  await page.goto(url.href,{timeout:35000});
  await page.waitForFunction(()=>document.querySelector('video') || /검색 결과가 없|광고가 없|No ads match|No results found/i.test(document.body?.innerText || ''),undefined,{timeout:18000});
  return await page.evaluate(brand=>{
    const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\s_.@-]/g,'');
    const allowed=new Set([brand.name,brand.handle,...brand.names].filter(Boolean).map(norm));
    const items=new Map();
    for(const v of document.querySelectorAll('video')){
      let box=v.parentElement;
      while(box&&!/(?:라이브러리 ID|Library ID)\s*:/i.test(box.innerText||''))box=box.parentElement;
      if(!box)continue;
      const text=box.innerText;
      const ids=[...text.matchAll(/(?:라이브러리 ID|Library ID)\s*:\s*(\d+)/gi)];
      if(ids.length!==1)continue;
      const author=[...box.querySelectorAll('a')].find(a=>/^https:\/\/(?:www\.)?facebook\.com\/[\w.%-]+\/?$/i.test(a.href) && a.innerText.trim());
      if(!author || ![author.innerText,new URL(author.href).pathname.replaceAll('/','')].some(x=>allowed.has(norm(x))))continue;
      const media=v.currentSrc||v.getAttribute('src');
      if(!media||!/^https:\/\/[\w.-]+\.fbcdn\.net\//i.test(media))continue;
      const id=ids[0][1];
      const title=text.split(/(?:\n광고\n|\nSponsored\n)/i)[1]?.split('\n').map(s=>s.trim()).find(Boolean)||author.innerText;
      const published=text.split('\n').find(s=>/게재 시작|Started running/i.test(s))||'';
      const key=new URL(media).pathname;
      if(items.has(key)){const row=items.get(key);if(id!==row.id&&!row.otherIds.includes(id))row.otherIds.push(id);}
      else items.set(key,{id,author:author.innerText.trim(),media,title,poster:v.poster,published,otherIds:[]});
    }
    return [...items.values()].slice(0,5);
  },brand);
}
