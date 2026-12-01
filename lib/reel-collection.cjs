'use strict';
const {personalSources, isPromotional, isEntertainmentPost} = require('./instagram-popular.cjs');

const handles = [...new Set([...personalSources.photography, ...personalSources.travel, ...personalSources.explainers])];
const reviewed = [
  {title:'비트 마스크', url:'https://www.instagram.com/reel/DgFtxUZqxBc/', note:'박자에 맞춰 숫자와 사선 패널 안으로 사진이 드러납니다.'},
  {title:'여섯 칸 여행일기', url:'https://www.instagram.com/reel/DfUiUF2BQ0j/', note:'세로로 나눈 여섯 칸에서 사진이 차례로 바뀝니다.'},
  {title:'접히는 엽서', url:'https://www.instagram.com/reel/DdWruNvMns8/', note:'엽서가 펼쳐진 뒤 X자 창과 타일로 장면을 전환합니다.'}
];
const cacheKey = 'kr_creator_reels_graph_v1';
let memory, retryAfter = 0, pending;

function selectReels(rows, author) {
  return rows.filter(row => row.media_product_type === 'REELS' &&
    /^https:\/\/www\.instagram\.com\/(?:[\w.]+\/)?reel\/[\w-]+\/?$/.test(row.permalink) &&
    !isPromotional({...row, author}) && !isEntertainmentPost({...row, author}) &&
    !/#(?:인스타툰|웹툰|광고|협찬)/u.test(row.caption || '')).map(row => ({
      url:'https://www.instagram.com/reel/'+row.permalink.split('/').filter(Boolean).at(-1)+'/',
      author, title:String(row.caption || '').trim().split('\n')[0].slice(0,80) || '@'+author+' 릴스',
      postedAt:row.timestamp || null,
      likes:Number.isSafeInteger(row.like_count) ? row.like_count : null,
      comments:Number.isSafeInteger(row.comments_count) ? row.comments_count : null
    }));
}

async function collect({readTrendCache, writeTrendCache}) {
  const cached = memory || (await readTrendCache(cacheKey,168))?.items?.[0];
  const saved = cached && Date.now()-Date.parse(cached.updatedAt)<7*86400000 ? cached : null;
  const previous = saved?.items || [];
  const updatedAt = saved?.updatedAt || null;
  const snapshot = (items, time, status) => ({items, updatedAt:time, status, reviewed});
  const token = process.env.IG_ACCESS_TOKEN, id = process.env.IG_USER_ID;
  if (!token || !id) return snapshot(previous,updatedAt,'not_configured');
  if (Date.now()-Date.parse(updatedAt)<3600000) return snapshot(previous,updatedAt,saved.status);
  if (Date.now()<retryAfter) return snapshot(previous,updatedAt,'unavailable');
  const version = process.env.META_GRAPH_VERSION || 'v23.0';
  const groups = await Promise.allSettled(handles.map(async handle=>{
    const url = new URL('https://graph.facebook.com/'+version+'/'+encodeURIComponent(id));
    url.searchParams.set('fields','business_discovery.username('+handle+'){username,media.limit(25){media_product_type,permalink,timestamp,caption,like_count,comments_count}}');
    const response = await fetch(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
    if (!response.ok) throw Error('source_unavailable');
    const discovery = (await response.json()).business_discovery;
    if (discovery?.username?.toLowerCase()!==handle || !Array.isArray(discovery.media?.data)) throw Error('source_unavailable');
    return selectReels(discovery.media.data,handle);
  }));
  const failed = handles.filter((_,i)=>groups[i].status==='rejected');
  if (failed.length===handles.length) {
    retryAfter=Date.now()+900000;
    return snapshot(previous,updatedAt,'unavailable');
  }
  const now = new Date().toISOString();
  const rows = groups.filter(g=>g.status==='fulfilled').flatMap(g=>g.value.map(row=>({...row,checkedAt:now})));
  rows.push(...previous.filter(row=>failed.includes(row.author) && Date.now()-Date.parse(row.checkedAt)<7*86400000));
  const items = [...new Map(rows.map(row=>[row.url,row])).values()].sort((a,b)=>(Date.parse(b.postedAt)||0)-(Date.parse(a.postedAt)||0));
  const status = failed.length?'partial':'ready';
  memory={items,updatedAt:now,status};
  await writeTrendCache(cacheKey,'instagram_graph','reels',[memory]);
  return snapshot(items,now,status);
}
function collection(deps) {
  if (!pending) pending=collect(deps).finally(()=>{pending=null;});
  return pending;
}
module.exports={collection,selectReels};
