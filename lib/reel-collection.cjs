'use strict';
const {personalSources, readAccount, isPromotional, isEntertainmentPost} = require('./instagram-popular.cjs');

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
    !/(?:#(?:인스타툰|웹툰|광고|협찬)|(?:^|[\s#“”‘’"'])\b(?:AD|PR)\b(?:$|[\s“”‘’"'])|댓글에.{0,18}남겨|\bclient\s*@|(?:펜션|호텔|독채|숙소|가게|카페|맛집|본점)[\s\S]{0,240}(?:추천|저장해|소개합니다)|맞춤컨설팅)/iu.test(row.caption || '')).map(row => ({
      url:'https://www.instagram.com/reel/'+row.permalink.split('/').filter(Boolean).at(-1)+'/',
      author, title:String(row.caption || '').trim().split('\n')[0].slice(0,80) || '@'+author+' 릴스',
      postedAt:row.timestamp || null,
      likes:Number.isSafeInteger(row.like_count) ? row.like_count : null,
      comments:Number.isSafeInteger(row.comments_count) ? row.comments_count : null
    }));
}

async function graphReels(handle, id, token) {
  const version = process.env.META_GRAPH_VERSION || 'v23.0';
  const url = new URL('https://graph.facebook.com/'+version+'/'+encodeURIComponent(id));
  url.searchParams.set('fields','business_discovery.username('+handle+'){username,media.limit(25){media_product_type,permalink,timestamp,caption,like_count,comments_count}}');
  const response = await fetch(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('source_unavailable');
  const discovery = (await response.json()).business_discovery;
  if (discovery?.username?.toLowerCase()!==handle || !Array.isArray(discovery.media?.data)) throw Error('source_unavailable');
  return selectReels(discovery.media.data,handle);
}

async function publicReels(handle) {
  const posts = await readAccount(handle);
  const rows = posts.filter(post => post.mediaKind === 'video' && post.author.toLowerCase() === handle &&
    post.url.startsWith('https://www.instagram.com/reel/') && post.fullCaption).map(post => ({
    media_product_type: 'REELS', permalink: post.url, caption: post.fullCaption, timestamp: post.postedAt,
    coauthors: post.coauthors, like_count: post.stats.likes, comments_count: post.stats.comments
  }));
  return selectReels(rows, handle);
}

async function collect({readTrendCache, writeTrendCache}) {
  const cached = memory || (await readTrendCache(cacheKey,168))?.items?.[0];
  const saved = cached && Date.now()-Date.parse(cached.updatedAt)<7*86400000 ? cached : null;
  const previous = saved?.items || [];
  const updatedAt = saved?.updatedAt || null;
  const snapshot = (items, time, status) => ({items, updatedAt:time, status, reviewed});
  const token = process.env.IG_ACCESS_TOKEN, id = process.env.IG_USER_ID;
  if (Date.now()-Date.parse(updatedAt)<3600000) return snapshot(previous,updatedAt,saved.status);
  if (Date.now()<retryAfter) return snapshot(previous,updatedAt,'unavailable');
  const groups = await Promise.allSettled(handles.map(async handle => {
    if (token && id) {
      try { return {source:'graph', items:await graphReels(handle,id,token)}; }
      catch { /* 공식 API에서 읽지 못한 계정만 공개 목록으로 다시 확인합니다. */ }
    }
    return {source:'public', items:await publicReels(handle)};
  }));
  const failed = handles.filter((_,i)=>groups[i].status==='rejected');
  if (failed.length===handles.length) {
    retryAfter=Date.now()+900000;
    return snapshot(previous,updatedAt,'unavailable');
  }
  const now = new Date().toISOString();
  const rows = groups.filter(g=>g.status==='fulfilled').flatMap(g=>g.value.items.map(row=>({...row,checkedAt:now})));
  rows.push(...previous.filter(row=>failed.includes(row.author) && Date.now()-Date.parse(row.checkedAt)<7*86400000));
  const items = [...new Map(rows.map(row=>[row.url,row])).values()].sort((a,b)=>(Date.parse(b.postedAt)||0)-(Date.parse(a.postedAt)||0));
  const status = failed.length?'partial':'ready';
  memory={items,updatedAt:now,status};
  const sources = new Set(groups.filter(g=>g.status==='fulfilled').map(g=>g.value.source));
  const source = sources.size > 1 ? 'instagram_mixed' : sources.has('public') ? 'instagram_public' : 'instagram_graph';
  await writeTrendCache(cacheKey,source,'reels',[memory]);
  return snapshot(items,now,status);
}
function collection(deps) {
  if (!pending) pending=collect(deps).finally(()=>{pending=null;});
  return pending;
}
module.exports={collection,selectReels};
