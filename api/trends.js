/**
 * Vercel Serverless Function: GET /api/trends?industry=beauty&q=...&refresh=1
 * ----------------------------------------------------------------------------
 * 운영자 계정(APIFY_TOKEN 또는 IG_ACCESS_TOKEN+IG_USER_ID)이 등록되어 있으면
 * 인스타그램 릴스 인기 게시물을 가져오고, 미등록 시 YouTube Shorts(#릴스 #쇼츠)로 자동 폴백합니다.
 * 기본 업종 조회는 Postgres(ar_trend_cache) + Vercel Edge 캐시(s-maxage)에 저장해
 * 다수 사용자에게 0.1초 만에 무료·안정적으로 제공합니다.
 * industry=capcut 은 업종이 아닌 모션 참고용 수집입니다(인스타 캡컷 템플릿 릴스, 시간당 조회수순 12개).
 */

const { Pool } = require('pg');

const INDUSTRY_QUERIES = {
  auto: { yt: '신차 중고차 출고 릴스 쇼츠', ig: '자동차' },
  restaurant: { yt: '맛집 메뉴 웨이팅 외식 추천', ig: '맛집추천' },
  cafe: { yt: '카페 디저트 신메뉴 릴스 쇼츠', ig: '카페추천' },
  beauty: { yt: '미용실 네일샵 릴스 쇼츠', ig: '미용실' },
  realestate: { yt: '부동산 매물 투어 릴스 쇼츠', ig: '부동산' },
  academy: { yt: '학원 공부법 성적 릴스 쇼츠', ig: '공부법' },
  clinic: { yt: '병원 의사 건강 릴스 쇼츠', ig: '건강정보' },
  fitness: { yt: '헬스 필라테스 오운완 릴스 쇼츠', ig: '오운완' },
  shop: { yt: '쇼핑몰 코디 언박싱 릴스 쇼츠', ig: '데일리룩' },
  interior: { yt: '인테리어 룸투어 비포애프터 릴스 쇼츠', ig: '인테리어' },
  // 업종이 아닌 모션 참고용: 인스타 캡컷 템플릿 릴스의 전환·컷 박자·텍스트 모션을 디자인 키트 프리셋으로 옮기기 위한 수집
  // 영상은 가져오지 않고 링크·지표·음악·길이만 저장합니다. (GET /api/trends?industry=capcut)
  capcut: { yt: '캡컷 템플릿 트랜지션 릴스', ig: ['캡컷템플릿', 'capcuttemplate', 'capcut'], motion: true, limit: 12 }
};

// 게시 후 시간당 조회수(없으면 좋아요) — 작은 계정에서 빠르게 뜨는 영상을 위로
function perHourScore(plays, likes, timestamp) {
  const ts = Date.parse(timestamp || '');
  const hours = Number.isNaN(ts) ? 0 : Math.max(1, (Date.now() - ts) / 3600000);
  const base = plays > 0 ? plays : likes;
  return hours ? Math.round(base / hours) : 0;
}

let trendPool = null;
let trendTableReady = false;

function getTrendPool() {
  const cs = String(process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim();
  if (!cs) return null;
  if (!trendPool) {
    const local = /localhost|127\.0\.0\.1|host=\/tmp/.test(cs);
    trendPool = new Pool({
      connectionString: cs,
      max: 2,
      idleTimeoutMillis: 10000,
      ssl: local ? false : { rejectUnauthorized: false }
    });
  }
  return trendPool;
}

async function ensureTrendTable(pool) {
  if (trendTableReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ar_trend_cache (
      industry_key TEXT PRIMARY KEY,
      source TEXT NOT NULL DEFAULT '',
      query TEXT NOT NULL DEFAULT '',
      items JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  trendTableReady = true;
}

async function readTrendCache(indKey, maxAgeHours = 24) {
  const pool = getTrendPool();
  if (!pool) return null;
  try {
    await ensureTrendTable(pool);
    const { rows } = await pool.query(
      `SELECT source, query, items, updated_at
       FROM ar_trend_cache
       WHERE industry_key = $1
         AND updated_at > now() - ($2 || ' hours')::interval`,
      [indKey, String(maxAgeHours)]
    );
    if (!rows.length || !Array.isArray(rows[0].items) || !rows[0].items.length) return null;
    return rows[0];
  } catch (e) {
    return null;
  }
}

async function writeTrendCache(indKey, source, query, items) {
  const pool = getTrendPool();
  if (!pool || !items || !items.length) return;
  try {
    await ensureTrendTable(pool);
    await pool.query(
      `INSERT INTO ar_trend_cache (industry_key, source, query, items, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, now())
       ON CONFLICT (industry_key) DO UPDATE SET
         source = EXCLUDED.source,
         query = EXCLUDED.query,
         items = EXCLUDED.items,
         updated_at = now()`,
      [indKey, source, query, JSON.stringify(items)]
    );
  } catch (e) {}
}

function themeSpecFromTitle(title, indKey, idx, prefix = '📡', fullCaption = '') {
  const t = String(title || '');
  const lower = t.toLowerCase();
  const presets = [
    { layout: 'dim', cap: 'stack', font: 'gasoek', deco: 'grain', trans: 'flash', outro: 'vlogend', grade: 'noir', head: 'kicker', bg: 'dark', accent: '#facc15', accent2: '#ffffff' },
    { layout: 'handheld', cap: 'vsub', font: 'sans', deco: 'camera', trans: 'zoom', outro: 'vlogend', grade: 'warm', head: 'profile', bg: 'dark', accent: '#38bdf8', accent2: '#e0f2fe' },
    { layout: 'split', cap: 'pill', font: 'jua', deco: 'sparkle', trans: 'slide', outro: 'polaroid', grade: 'vivid', head: 'pill', bg: 'dark', accent: '#ec4899', accent2: '#fce7f3' },
    { layout: 'cards', cap: 'checkl', font: 'sans', deco: 'corners', trans: 'slide', outro: 'receipt', grade: 'cool', head: 'counter', bg: 'white', accent: '#2563eb', accent2: '#dbeafe' },
    { layout: 'arch', cap: 'cinema', font: 'serif', deco: 'leak', trans: 'fade', grade: 'film', head: 'kicker', bg: 'paper', accent: '#d97706', accent2: '#fef3c7' },
    { layout: 'duo', cap: 'band', font: 'dohyeon', deco: 'dots', trans: 'wipe', grade: 'vivid', head: 'box', bg: 'dark', accent: '#22c55e', accent2: '#dcfce7' }
  ];
  let chosen = { ...presets[idx % presets.length] };

  if (/비포|애프터|전후|변신|before|after/.test(lower)) {
    chosen = { ...presets[5] };
  } else if (/브이로그|일상|하루|출근|오픈|현장|vlog/.test(lower)) {
    chosen = { ...presets[1] };
  } else if (/꿀팁|방법|체크|정리|루틴|추천|이유|주의|인기/.test(lower)) {
    chosen = { ...presets[3] };
  } else if (/할인|특가|가격|세일|이벤트|무료|문의/.test(lower)) {
    chosen = { layout: 'full', cap: 'band', font: 'impact', deco: 'dots', trans: 'flash', outro: 'ticket', grade: 'vivid', head: 'pill', bg: 'dark', accent: '#ef4444', accent2: '#fde047' };
  } else if (/감성|무드|분위기|야경|카페|예쁜|결감/.test(lower)) {
    chosen = { ...presets[4] };
  } else if (/소리|꼭|절대|실화|충격|레전드/.test(lower)) {
    chosen = { ...presets[0] };
  }

  const cleaned = t
    .replace(/#[^\s#]+/g, '')
    .replace(/@[a-zA-Z0-9._]+/g, '')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, '')
    .replace(/[^\w가-힣\s·!?,.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const shortLabel = (cleaned.slice(0, 12) || '실시간 릴스').trim();
  const shortName = `${prefix} ${(cleaned.slice(0, 11) || '실시간 트렌드').trim()}`;
  const hookCaption = (cleaned.slice(0, 28) || '지금 가장 많이 본 릴스 스타일').trim();
  const tags = (String(fullCaption || t).match(/#[가-힣a-zA-Z0-9_]+/g) || []).slice(0, 5);

  return {
    id: `live_${indKey}_${Date.now().toString(36)}_${idx}`,
    name: shortName,
    label: shortLabel,
    hookCaption,
    hashtags: tags,
    ...chosen
  };
}

async function fetchInstagramApify(hashtag, diag, opts = {}) {
  const token = String(process.env.APIFY_TOKEN || '').trim();
  if (!token) return [];
  const tags = (Array.isArray(hashtag) ? hashtag : [hashtag])
    .map(h => opts.keyword ? String(h || '').trim() : String(h || '').replace(/^#/, '').replace(/\s+/g, ''))
    .filter(Boolean);
  if (!tags.length) return [];
  const tag = tags[0];
  const limit = opts.limit || 6;
  // 해시태그 여러 개(모션 수집)는 24초 안에 끝나지 않아 TIMED-OUT 이 났음 → 대기 45초, 해시태그당 20개
  // (vercel.json 의 trends maxDuration 60초 안에서 YouTube 대체 조회까지 끝나도록)
  const multi = tags.length > 1;
  const waitSec = multi ? 45 : opts.posts ? 36 : 24;
  const url = `https://api.apify.com/v2/acts/apify~instagram-hashtag-scraper/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=${waitSec}`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hashtags: tags, resultsType: opts.posts ? 'posts' : 'reels', keywordSearch: Boolean(opts.keyword), resultsLimit: multi ? 20 : 50 }),
    signal: AbortSignal.timeout((waitSec + 2) * 1000)
  });
  if (diag) diag.apifyStatus = r.status;
  if (!r.ok) {
    if (diag) diag.apifyErr = (await r.text().catch(() => '')).slice(0, 180);
    return [];
  }
  const rows = await r.json();
  if (!Array.isArray(rows)) return [];
  const monthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentRows = rows.filter((p) => {
    const cap = String(p.caption || '').trim();
    if (cap.length < 4 || cap === '-') return false;
    if (!p.timestamp) return true;
    const ts = Date.parse(p.timestamp);
    return Number.isNaN(ts) || ts >= monthAgo;
  });
  const pool = recentRows.length ? recentRows : rows.filter((p) => String(p.caption || '').trim().length >= 4);
  const seen = new Set();
  const scored = pool
    .filter((p) => {
      if (opts.posts && (isPromotional(p) || isEntertainmentPost(p))) return false;
      // 해시태그 여러 개로 받으면 같은 게시물이 겹칠 수 있음
      const key = p.shortCode || p.id || p.url;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((p) => {
      const play = Number(p.videoViewCount || p.videoPlayCount || 0);
      const likes = Number(p.likesCount) > 0 ? Number(p.likesCount) : 0;
      const perHour = perHourScore(play, likes, p.timestamp);
      // 기본: 한 달 기준 조회수 최우선 (조회수가 없는 경우에만 좋아요 보조)
      // 모션 수집(캡컷): 시간당 조회수 우선 — 지금 막 뜨는 템플릿
      const score = opts.motion ? perHour : (play > 0 ? play * 1000 + likes : likes);
      return { p, play, likes, perHour, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map(({ p, play, likes, perHour }) => {
    const firstLine = String(p.caption || '').split('\n').map((s) => s.trim()).find((s) => s && s !== '-') || `#${tag} 인기 릴스`;
    const kind = mediaKind(p.type,p.isVideo);
    const statLabel = play > 0
      ? `인스타 조회 ${play.toLocaleString()}회`
      : likes > 0
        ? `인스타 좋아요 ${likes.toLocaleString()}개`
        : '인스타 릴스';
    return {
      videoId: p.shortCode || p.id || '',
      mediaKind:kind,coauthors:coauthorHandles(p),
      url: p.url || (p.shortCode ? `https://www.instagram.com/${['photo','carousel'].includes(kind)?'p':'reel'}/${p.shortCode}/` : 'https://www.instagram.com/'),
      title: firstLine.slice(0, 80),
      fullCaption: String(p.caption || '').slice(0, opts.posts ? 2200 : 300),
      views: statLabel,
      countryCode: locationCountry(p.location) || p.locationCountryCode || '',
      author: p.ownerUsername ? `@${p.ownerUsername}` : 'Instagram',
      platform: 'instagram',
      // 모션 분석·급상승 판단용 지표 (영상 파일은 저장하지 않음)
      stats: { plays: p.videoViewCount ?? p.videoPlayCount ?? null, likes: p.likesCount ?? null, comments: p.commentsCount ?? null, perHour },
      postedAt: p.timestamp || null,
      durationSec: Number(p.videoDuration) > 0 ? Math.round(Number(p.videoDuration) * 10) / 10 : null,
      music: p.musicInfo && (p.musicInfo.song_name || p.musicInfo.artist_name)
        ? `${p.musicInfo.song_name || ''}${p.musicInfo.artist_name ? ` - ${p.musicInfo.artist_name}` : ''}`.trim()
        : null
    };
  });
}

const { accounts: instagramAccounts, personalSources, coauthorHandles, isEntertainmentPost, mediaKind, isFeedPost, isPersonalFeedPost, popularitySources, publicInstagramPost, readAccount, findPosts, searchPublicInstagram, domesticPost, locationCountry, isPromotional } = require('../lib/instagram-popular.cjs');
const instagramLoads = new Map();
const instagramMemory = new Map();

async function loadInstagramIndustry(industry,postsOnly,key) {
  const fresh = instagramMemory.get(key);
  if (fresh && Date.now() - Date.parse(fresh.updatedAt) < 3600000) return fresh;
  const cached = await readTrendCache(key, 24);
  if (cached && Date.now() - Date.parse(cached.updated_at) < 3600000) {
    const result = { items:cached.items, updatedAt:cached.updated_at };
    instagramMemory.set(key,result);
    return result;
  }
  let received = false;
  const handles=postsOnly?personalSources[industry]:(instagramAccounts[industry] || popularitySources[industry]);
  const rows = await Promise.all(handles.map(async handle => {
    const items = await readAccount(handle,postsOnly).catch(() => null);
    if (items) {
      received = true;
      return items.map(p => ({...p, industry, account:handle, checkedAt:new Date().toISOString()}));
    }
    return (cached?.items || fresh?.items || []).filter(p=>p.account===handle && Date.now()-Date.parse(p.checkedAt)<86400000);
  }));
  const items = rows.flat();
  if (!items.length) return { items, updatedAt:received ? new Date().toISOString() : null };
  const updatedAt = items.map(p=>p.checkedAt).sort().at(-1);
  if (!fresh || updatedAt !== fresh.updatedAt) await writeTrendCache(key,'instagram_profiles',industry,items);
  const result = { items, updatedAt };
  instagramMemory.set(key,result);
  return result;
}
function instagramIndustry(industry,postsOnly) {
  const prefix=postsOnly && industry==='beauty'?'instagram_personal_photos_v3_':postsOnly?'instagram_personal_photos_v2_':'instagram_public_kr_v4_';
  const key=prefix+industry;
  if (!instagramLoads.has(key)) instagramLoads.set(key,
    loadInstagramIndustry(industry,postsOnly,key).finally(()=>instagramLoads.delete(key)));
  return instagramLoads.get(key);
}
const {reviewed:cardNewsReferences,eligible:eligibleCard,discoverSeries,visualStudies}=require('../lib/instagram-cardnews.cjs');

let cardNewsSnapshot, cardNewsLoad;
async function loadCardNews() {
  const discovered=discoverSeries(new Set(cardNewsReferences.map(([code])=>code))).catch(()=>[]);
  const checked = await Promise.allSettled(cardNewsReferences.map(async ([code,author,title,cardSlides]) => {
    const [post] = await publicInstagramPost('https://www.instagram.com/p/'+code+'/');
    if (!eligibleCard(post) || post.author !== author || post.slideCount !== cardSlides) return null;
    return {...post,title,cardSlides};
  }));
  const items = checked.flatMap(entry=>entry.status==='fulfilled' && entry.value ? [entry.value] : []);
  items.push(...await discovered);
  const received = items.length>0 || checked.some(entry=>entry.status==='fulfilled');
  const snapshot = {items,updatedAt:received ? new Date().toISOString() : null};
  if (received && checked.every(entry=>entry.status==='fulfilled')) cardNewsSnapshot=snapshot;
  return snapshot;
}
async function cardNewsRanking(keyword,scope) {
  if (!cardNewsSnapshot || Date.now()-Date.parse(cardNewsSnapshot.updatedAt)>=3600000) {
    cardNewsLoad ||= loadCardNews().finally(()=>{cardNewsLoad=null;});
  }
  const snapshot = cardNewsLoad ? await cardNewsLoad : cardNewsSnapshot;
  const terms=keyword.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const items=snapshot.items.filter(post=>{
    const text=(post.title+' '+post.fullCaption+' '+post.author).normalize('NFKC').toLowerCase();
    return domesticPost(post,scope,keyword) && terms.every(term=>text.includes(term.replace(/^#/,'')));
  });
  return {items,total:snapshot.items.length,accounts:new Set(snapshot.items.map(p=>p.author)).size,updatedAt:snapshot.updatedAt,source:'instagram_cardnews'};
}

async function instagramRanking(scope, keyword = '', popularity = false, postsOnly = false) {
  const keys = postsOnly ? (Object.hasOwn(personalSources,scope) && !keyword ? [scope] : Object.keys(personalSources)) : popularity ? [...Object.keys(instagramAccounts),...Object.keys(popularitySources)] : scope === 'all' ? Object.keys(instagramAccounts) : [scope];
  const items = [];
  const cards = postsOnly && popularity ? cardNewsRanking('',scope) : null;
  let checkedAt = null;
  for (let i=0;i<keys.length;i+=4) {
    const groups=await Promise.all(keys.slice(i,i+4).map(industry=>instagramIndustry(industry,postsOnly)));
    for (const group of groups) {
      items.push(...group.items);
      if (group.updatedAt && (!checkedAt || Date.parse(group.updatedAt)>Date.parse(checkedAt))) checkedAt=group.updatedAt;
    }
  }
  if (cards) {
    const group=await cards;
    items.push(...group.items);
    if (group.updatedAt && (!checkedAt || Date.parse(group.updatedAt)>Date.parse(checkedAt))) checkedAt=group.updatedAt;
  }
  const byId = new Map();
  for (const post of items) {
    const prior = byId.get(post.videoId);
    // 카드 상세에는 게시일이 빠질 수 있어 동일 게시물의 공개 프로필에서 확인한 날짜를 보존합니다.
    byId.set(post.videoId, prior
      ? {...prior, ...post, postedAt:post.postedAt || prior.postedAt}
      : post);
  }
  const unique=[...byId.values()];
  const candidates=unique.filter(post=>!isPromotional(post) && !isEntertainmentPost(post) && (!postsOnly || isPersonalFeedPost(post)));
  const domestic=(post,industry)=>domesticPost({...post,author:post.author || post.account},industry,keyword);
  const scoped=scope==='all' ? candidates : candidates.filter(post=>domestic(post,scope));
  const eligible=popularity ? scoped : findPosts(scoped.filter(post=>domestic(post,'all')),keyword,postsOnly?'all':scope);
  const ranked = popularity && postsOnly ? eligible.map(post => {
    const study = visualStudies.get(post.videoId);
    return study && study.author === post.author && post.mediaKind === 'carousel' ? {...post, study} : post;
  }) : eligible;
  return { items:ranked, total:scoped.length, accounts:new Set((postsOnly || scope!=='all'?scoped:items).map(p=>p.account || p.author)).size,
    updatedAt:checkedAt, source:popularity?'instagram_popularity':'instagram_profiles' };
}

async function fetchInstagramApifyUrl(postUrl, diag) {
  const token = String(process.env.APIFY_TOKEN || '').trim();
  if (!token || !/^https?:\/\/(?:www\.|m\.)?instagram\.com\//i.test(String(postUrl || ''))) return [];
  const cleanUrl = String(postUrl).split('?')[0];
  const url = `https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=24`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ directUrls: [cleanUrl], resultsType: 'posts', resultsLimit: 1 }),
    signal: AbortSignal.timeout(26000)
  });
  if (diag) diag.apifyUrlStatus = r.status;
  if (!r.ok) return [];
  const rows = await r.json().catch(() => []);
  if (!Array.isArray(rows) || !rows.length) return [];
  const p = rows[0];
  if (!p) return [];
  const play = Number(p.videoViewCount || p.videoPlayCount || 0);
  const likes = Number(p.likesCount) > 0 ? Number(p.likesCount) : 0;
  const kind = mediaKind(p.type, p.isVideo);
  const caption = String(p.caption || '').trim();
  const firstLine = caption.split('\n').map((s) => s.trim()).find((s) => s && s !== '-') || (p.ownerUsername ? `@${p.ownerUsername} 게시물` : '인스타 게시물');
  const labels = [
    play > 0 ? `조회 ${play.toLocaleString('ko-KR')}` : '',
    likes > 0 ? `좋아요 ${likes.toLocaleString('ko-KR')}` : '',
    Number(p.commentsCount) > 0 ? `댓글 ${Number(p.commentsCount).toLocaleString('ko-KR')}` : ''
  ].filter(Boolean);
  return [{
    videoId: p.shortCode || p.id || '',
    mediaKind: kind,
    coauthors: coauthorHandles(p),
    url: p.url || cleanUrl,
    title: firstLine.slice(0, 90),
    fullCaption: caption.slice(0, 2200),
    views: labels.join(' · ') || '인스타 게시물',
    countryCode: locationCountry(p.location) || p.locationCountryCode || '',
    author: p.ownerUsername ? `@${p.ownerUsername}` : 'Instagram',
    platform: 'instagram',
    stats: { plays: p.videoViewCount ?? p.videoPlayCount ?? null, likes: p.likesCount ?? null, comments: p.commentsCount ?? null },
    postedAt: p.timestamp || null,
    durationSec: Number(p.videoDuration) > 0 ? Math.round(Number(p.videoDuration) * 10) / 10 : null
  }];
}

async function fetchInstagramGraph(hashtag, limit = 12, creds = null, diag = null) {
  const token = String(creds?.token || process.env.IG_ACCESS_TOKEN || '').trim();
  const userId = String(creds?.userId || process.env.IG_USER_ID || '').trim();
  const graphBase = String(creds?.graph || 'https://graph.facebook.com/v21.0').replace(/\/$/, '');
  if (!token || !userId) return [];
  const tag = String(hashtag || '').replace(/^#/, '').replace(/\s+/g, '').replace(/[^\p{L}\p{N}_]/gu, '');
  if (!tag) return [];

  // Meta 공식 API는 7일당 해시태그 30개 제한이 있어 12시간 캐시로 쿼터를 보호합니다.
  const graphCacheKey = `ig_graph:${tag.toLowerCase()}`;
  const cachedGraph = await readTrendCache(graphCacheKey, 12).catch(() => null);
  if (cachedGraph && Array.isArray(cachedGraph.items) && cachedGraph.items.length) {
    if (diag) diag.graphCached = true;
    return cachedGraph.items.slice(0, limit);
  }

  const searchUrl = `${graphBase}/ig_hashtag_search?user_id=${encodeURIComponent(userId)}&q=${encodeURIComponent(tag)}&access_token=${encodeURIComponent(token)}`;
  const sr = await fetch(searchUrl, { signal: AbortSignal.timeout(6000) });
  if (diag) diag.graphSearchStatus = sr.status;
  if (!sr.ok) return [];
  const sj = await sr.json().catch(() => null);
  const hid = sj?.data?.[0]?.id;
  if (!hid) return [];

  const fields = 'id,caption,like_count,comments_count,permalink,media_type,media_url,thumbnail_url,timestamp';
  const fetchEdge = async (edge) => {
    const mediaUrl = `${graphBase}/${encodeURIComponent(hid)}/${edge}?limit=${Math.min(50, Math.max(limit, 12))}&user_id=${encodeURIComponent(userId)}&fields=${fields}&access_token=${encodeURIComponent(token)}`;
    const mr = await fetch(mediaUrl, { signal: AbortSignal.timeout(6500) });
    if (!mr.ok) return [];
    const mj = await mr.json().catch(() => null);
    return Array.isArray(mj?.data) ? mj.data : [];
  };
  let list = await fetchEdge('top_media');
  if (!list.length) list = await fetchEdge('recent_media');
  const mapped = list.slice(0, limit).map((p) => {
    const cap = String(p.caption || '').trim();
    const firstLine = cap.split('\n').map((s) => s.trim()).find(Boolean) || `#${tag} 인기 게시물`;
    const permalink = p.permalink || 'https://www.instagram.com/';
    const scMatch = /\/(?:reels?|p|tv)\/([\w-]+)/i.exec(permalink);
    const labels = [
      Number(p.like_count) > 0 ? `좋아요 ${Number(p.like_count).toLocaleString('ko-KR')}` : '',
      Number(p.comments_count) > 0 ? `댓글 ${Number(p.comments_count).toLocaleString('ko-KR')}` : ''
    ].filter(Boolean);
    return {
      videoId: scMatch ? scMatch[1] : (p.id || ''),
      mediaKind: mediaKind(p.media_type, p.media_type === 'VIDEO'),
      url: permalink,
      fullCaption: cap.slice(0, 1200),
      stats: { plays: null, likes: p.like_count ?? null, comments: p.comments_count ?? null },
      title: firstLine.slice(0, 90),
      views: labels.join(' · ') || '인스타 공식 API 인기 게시물',
      author: 'Instagram',
      postedAt: p.timestamp || null,
      platform: 'instagram'
    };
  }).filter((x) => x.title && x.url);
  if (mapped.length) {
    writeTrendCache(graphCacheKey, 'instagram_graph', `#${tag}`, mapped).catch(() => {});
  }
  return mapped;
}

function extractVideosFromYtHtml(html) {
  const marker = 'var ytInitialData = ';
  const idx = html.indexOf(marker);
  if (idx < 0) return [];
  const sub = html.slice(idx + marker.length);
  const end = sub.indexOf(';</script>');
  if (end < 0) return [];
  try {
    const data = JSON.parse(sub.slice(0, end));
    const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
    const results = [];
    const seen = new Set();
    // 2026년 이후 YouTube 쇼츠 검색 결과 형식: gridShelfViewModel > shortsLockupViewModel
    const pushShort = (sl) => {
      const videoId = sl?.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId
        || String(sl?.entityId || '').replace(/^shorts-shelf-item-/, '');
      const title = sl?.overlayMetadata?.primaryText?.content || '';
      if (!videoId || !title || seen.has(videoId)) return;
      seen.add(videoId);
      results.push({
        videoId,
        url: `https://www.youtube.com/shorts/${videoId}`,
        title,
        views: sl?.overlayMetadata?.secondaryText?.content || '',
        author: '',
        platform: 'youtube'
      });
    };
    for (const sec of sections) {
      const items = sec?.itemSectionRenderer?.contents || [];
      for (const item of items) {
        const shelf = item.gridShelfViewModel?.contents || item.reelShelfRenderer?.items || [];
        for (const s of shelf) {
          if (s?.shortsLockupViewModel) pushShort(s.shortsLockupViewModel);
          if (results.length >= 6) return results;
        }
        const vr = item.videoRenderer;
        if (!vr || !vr.videoId || seen.has(vr.videoId)) continue;
        const title = vr.title?.runs?.map((r) => r.text).join('') || '';
        if (!title) continue;
        seen.add(vr.videoId);
        results.push({
          videoId: vr.videoId,
          url: `https://www.youtube.com/watch?v=${vr.videoId}`,
          title,
          views: vr.viewCountText?.simpleText || vr.shortViewCountText?.simpleText || '',
          author: vr.ownerText?.runs?.[0]?.text || '',
          platform: 'youtube'
        });
        if (results.length >= 6) return results;
      }
    }
    return results;
  } catch (e) {
    return [];
  }
}

async function fetchTrendsForIndustry(indKey, customQ = '', { publicOnly = false, instagramOnly = false, postsOnly = false, igGraphCreds = null } = {}) {
  const conf = instagramOnly && indKey === 'all' ? { ig:'인기릴스', yt:'' } : INDUSTRY_QUERIES[indKey] || INDUSTRY_QUERIES.auto;
  // ig 는 해시태그 하나(문자열) 또는 여러 개(배열)
  const igTags = customQ ? [instagramOnly ? customQ : customQ.replace(/\s+/g, '')] : (Array.isArray(conf.ig) ? conf.ig : [conf.ig]);
  const igTag = igTags[0];
  const ytQuery = customQ || conf.yt;
  const hasGraph = Boolean(igGraphCreds?.token && igGraphCreds?.userId) || Boolean(process.env.IG_ACCESS_TOKEN && process.env.IG_USER_ID);
  const diag = {
    hasApify: !publicOnly && Boolean(process.env.APIFY_TOKEN),
    hasGraph: !publicOnly && hasGraph,
    graphSource: igGraphCreds?.source || (process.env.IG_ACCESS_TOKEN ? 'env' : null),
    hasKakaoWeb: Boolean(process.env.KAKAO_REST_API_KEY)
  };
  if (instagramOnly && /^https?:\/\//i.test(customQ)) {
    let items = await publicInstagramPost(customQ, { explicitUrl: true }).catch(() => []);
    if (!items.length && diag.hasApify) {
      items = await fetchInstagramApifyUrl(customQ, diag).catch(() => []);
    }
    const filtered = postsOnly ? items.filter(isPersonalFeedPost) : items;
    return {
      source: 'instagram_link',
      query: customQ,
      diag,
      items: filtered.map((v, idx) => ({ ...v, theme: themeSpecFromTitle(v.title, indKey, idx, '📸', v.fullCaption || '') }))
    };
  }
  const started=Date.now();
  const relevantDomestic = rows => {
    const local = rows.filter(p=>(!postsOnly || isPersonalFeedPost(p)) && domesticPost(p,indKey,customQ) && !isPromotional(p));
    return findPosts(local.map(p=>({...p,industry:indKey==='all'?undefined:indKey})),customQ,'all');
  };
  const apifyOpts = instagramOnly ? { posts:postsOnly, keyword:Boolean(customQ && !customQ.startsWith('#')), limit:24 } : { motion: Boolean(conf.motion), limit: conf.limit || 6 };

  let source = 'empty';
  let rawVideos = [];

  // 1) Meta 공식 Instagram Graph API (운영자 토큰 또는 현재 로그인 사용자의 연결된 인스타 비즈니스 계정)
  if (!publicOnly && hasGraph) {
    const graphItems = await fetchInstagramGraph(igTag, instagramOnly ? 24 : 6, igGraphCreds, diag).catch(() => []);
    if (graphItems.length) {
      if (instagramOnly) {
        const details = await Promise.all(graphItems.slice(0, 6).map(post => publicInstagramPost(post.url).catch(() => [])));
        const enriched = relevantDomestic(details.flat());
        rawVideos = enriched.length ? enriched : (postsOnly ? graphItems.filter(isFeedPost) : graphItems);
      } else {
        rawVideos = graphItems;
      }
      if (rawVideos.length) source = 'instagram_graph';
    }
  }

  // 2) Apify 인스타 전용 수집 API (해시태그 30개 제한 없이 릴스/게시물 직접 조회 + 3시간 캐시)
  if (!rawVideos.length && diag.hasApify) {
    const apifyCacheKey = customQ ? `ig_apify:${indKey}:${postsOnly ? 'p' : 'r'}:${igTag.toLowerCase().slice(0, 48)}` : '';
    let apifyItems = apifyCacheKey ? (await readTrendCache(apifyCacheKey, 3).catch(() => null))?.items || [] : [];
    if (!apifyItems.length) {
      apifyItems = await fetchInstagramApify(igTags, diag, apifyOpts).catch((e) => { diag.apifyEx = e?.message; return []; });
      if (apifyItems.length && apifyCacheKey) writeTrendCache(apifyCacheKey, 'instagram_apify', igTag, apifyItems).catch(() => {});
    } else {
      diag.apifyCached = true;
    }
    if (instagramOnly && apifyItems.length) {
      const scoped = relevantDomestic(apifyItems);
      rawVideos = scoped.length ? scoped : (customQ ? apifyItems.slice(0, 12) : []);
    } else {
      rawVideos = apifyItems;
    }
    if (rawVideos.length) source = 'instagram_apify';
  }

  // 3) 공개 인스타 검색 폴백 (카카오·다음 웹 검색 + 네이버 공개 검색)
  if (instagramOnly && !rawVideos.length && customQ && customQ.length<=120 && Date.now()-started<30000) {
    const items=await searchPublicInstagram(customQ,indKey,postsOnly).catch(()=>null);
    const eligible=postsOnly ? items?.filter(isPersonalFeedPost) : items;
    if (eligible?.length) {
      return {
        source:'instagram_public_search',
        query:customQ,
        diag,
        items: eligible.map((v, idx) => ({ ...v, theme: v.theme || themeSpecFromTitle(v.title, indKey, idx, '📸', v.fullCaption || '') }))
      };
    }
    if (items) return {source:'instagram_public_search',query:customQ,diag,items:[],reason:'no_results'};
  }
  if (instagramOnly && !rawVideos.length) {
    return { source: 'instagram', query: igTag, diag, items: [], reason: publicOnly || (!diag.hasApify && !diag.hasGraph) ? 'search_unavailable' : 'no_results' };
  }

  // 3) YouTube Data API (YOUTUBE_API_KEY) — 최근 30일 조회수순
  if (!publicOnly && !rawVideos.length && process.env.YOUTUBE_API_KEY) {
    const monthAgoIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const apiUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=short&order=viewCount&publishedAfter=${encodeURIComponent(monthAgoIso)}&maxResults=6&regionCode=KR&relevanceLanguage=ko&q=${encodeURIComponent(ytQuery)}&key=${encodeURIComponent(process.env.YOUTUBE_API_KEY)}`;
    const r = await fetch(apiUrl, { signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const j = await r.json();
      rawVideos = (j.items || []).map((it) => ({
        videoId: it.id?.videoId,
        url: `https://www.youtube.com/watch?v=${it.id?.videoId}`,
        title: it.snippet?.title || '',
        views: '인기 쇼츠',
        author: it.snippet?.channelTitle || '',
        platform: 'youtube'
      })).filter((v) => v.videoId && v.title);
      if (rawVideos.length) source = 'youtube_api';
    }
  }

  // 4) 무료 공개 YouTube Shorts 검색 폴백
  if (!rawVideos.length) {
    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}&sp=EgIYAQ%3D%3D`;
    const r = await fetch(ytUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8'
      },
      signal: AbortSignal.timeout(5500)
    });
    if (r.ok) {
      const html = await r.text();
      rawVideos = extractVideosFromYtHtml(html);
      if (rawVideos.length) source = 'youtube_live';
    }
  }

  const prefix = source.startsWith('instagram') ? '📸' : '📡';
  const items = rawVideos.map((v, idx) => ({
    ...v,
    theme: themeSpecFromTitle(v.title, indKey, idx, prefix, v.fullCaption || '')
  }));
  const igLabel = source === 'instagram_apify' ? igTags.map((t) => `#${t}`).join(' ') : `#${igTag}`;
  return { source, query: source.startsWith('instagram') ? igLabel : ytQuery, items, diag };
}

const { isSameSiteRequest, resolveSubject, trialFor, consume, refundUsage } = require('../lib/server/usage');
const { timingSafeEqual } = require('node:crypto');
const { runScheduledSpecialtyTrends } = require('../lib/server/specialty-trends');

async function sendInstagramCover(code, res, slide) {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{5,20}$/.test(code)) return res.status(400).end();
  const study = visualStudies.get(code);
  if (slide !== undefined && (!study || String(study.slide) !== slide)) return res.status(404).end();
  try {
    const signal = AbortSignal.timeout(7000);
    let target;
    if (study) {
      const {readEmbed} = require('../lib/instagram-popular.cjs');
      const post = (await readEmbed('p/'+code+'/embed/captioned/')).gql_data?.shortcode_media;
      if (post?.shortcode !== code || post.owner?.username !== study.author) throw Error('cover_unavailable');
      const node = post.edge_sidecar_to_children?.edges?.[(slide ? study.slide : 1)-1]?.node;
      const resource = node?.display_resources?.find(item=>item.config_width >= 320);
      target = new URL(resource?.src || node?.display_url);
    } else {
      const original = await fetch('https://www.instagram.com/p/' + code + '/media/?size=m', { redirect:'manual', signal });
      if (original.status < 300 || original.status > 399) throw Error('cover_unavailable');
      target = new URL(original.headers.get('location') || '', original.url);
    }
    if (target.protocol !== 'https:' || target.port || target.username || target.password ||
        !['.cdninstagram.com','.fbcdn.net'].some(domain => target.hostname.endsWith(domain))) throw Error('cover_unavailable');
    const image = await fetch(target, { redirect:'error', signal });
    const type = (image.headers.get('content-type') || '').split(';')[0];
    if (!image.ok || !['image/jpeg','image/webp','image/png'].includes(type)) throw Error('cover_unavailable');
    const chunks = [];
    let size = 0;
    for await (const chunk of image.body) {
      size += chunk.length;
      if (size > 750000) throw Error('cover_too_large');
      chunks.push(chunk);
    }
    if (!size) throw Error('empty_cover');
    res.setHeader('Content-Type',type);
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','public, max-age=900, s-maxage=3600, stale-while-revalidate=3600');
    return res.status(200).end(Buffer.concat(chunks));
  } catch {
    res.setHeader('Cache-Control','public, max-age=15, s-maxage=30');
    return res.status(404).end();
  }
}

async function handler(req, res) {
  if (req.query?.specialtyCron === '1' && req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    const secret = process.env.CRON_SECRET;
    if (!secret) return res.status(503).json({ ok: false, error: 'cron_not_configured' });
    const expected = Buffer.from('Bearer ' + secret);
    const actual = Buffer.from(String(req.headers?.authorization || ''));
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return res.status(401).json({ ok: false, error: 'unauthorized' });
    }
    try {
      const summary = await runScheduledSpecialtyTrends();
      console.log('[specialty-trends]', summary);
      return res.status(200).json({ ok: true, ...summary });
    } catch (e) {
      console.error('[specialty-trends]', e.code || e.name);
      return res.status(500).json({ ok: false, error: 'specialty_refresh_failed' });
    }
  }
  if (!isSameSiteRequest(req)) {
    return res.status(403).json({ ok: false, error: 'forbidden_origin' });
  }
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET' && req.query?.collection==='creator-reels') {
    const result=await require('../lib/reel-collection.cjs').collection({readTrendCache,writeTrendCache});
    res.setHeader('Cache-Control','public, s-maxage=900');
    return res.status(200).json(result);
  }

  if (req.query?.collection==='brand-references' || req.query?.collection==='brand-worker') {
    return require('../lib/brand-references.cjs').handle(req,res,{getPool:getTrendPool,resolveSubject,consume});
  }
  if (req.method === 'GET' && req.query?.igCover !== undefined) return sendInstagramCover(req.query.igCover,res,req.query.slide);
  if (req.method === 'GET' && req.query?.photoProxy) {
    return require('../lib/server/web-photo-search').proxyWebPhoto(req, res, req.query.photoProxy);
  }
  if (req.method === 'GET' && req.query?.productUrl) {
    const quota = await consume(req, 'trends', 1);
    if (!quota.ok) return res.status(quota.status).json(quota.body);
    const { extractProductFromUrl } = require('../lib/server/product-link-scraper');
    const out = await extractProductFromUrl({
      url: String(req.query.productUrl || '').trim(),
      fallbackQuery: String(req.query.q || '').trim()
    });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(out);
  }
  if (req.method === 'GET' && req.query?.viralSafe === '1') {
    const { fetchSafeViralIssues } = require('../lib/server/viral-cardnews');
    const out = await fetchSafeViralIssues();
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
    return res.status(200).json(out);
  }
  if (req.method === 'GET' && req.query?.webPhoto === '1') {
    const quota = await consume(req, 'trends', 1);
    if (!quota.ok) return res.status(quota.status).json(quota.body);
    const { searchWebPhotos } = require('../lib/server/web-photo-search');
    const out = await searchWebPhotos({
      query: req.query.q || '',
      sort: req.query.sort === 'date' ? 'date' : 'sim',
      industry: String(req.query.industry || '').trim()
    });
    res.setHeader('Cache-Control', 'public, max-age=180, s-maxage=300');
    return res.status(200).json(out);
  }
  const postsOnly = req.query?.media==='posts';
  if (req.method === 'GET' && req.query?.collection === 'instagram') {
    const scope=String(req.query.industry || 'all');
    if (scope!=='all' && !Object.hasOwn(instagramAccounts,scope)) return res.status(400).json({ok:false,error:'invalid_industry'});
    const popularity=req.query.feed==='popularity';
    const order=String(req.query.metric || (postsOnly?'comments':popularity?'plays':'likes'));
    if (!(postsOnly?['likes','comments']:['likes','comments','plays']).includes(order)) return res.status(400).json({ok:false,error:'invalid_metric'});
    const keyword=String(req.query.q || '').slice(0,120);
    const result=postsOnly && req.query.format==='cardnews' ? await cardNewsRanking(keyword,scope) : await instagramRanking(scope,keyword,popularity,postsOnly);
    if (req.query.metric) result.items=result.items.filter(p=>p.stats[order]!=null);
    result.items.sort((a,b)=>(b.stats[order]??-1)-(a.stats[order]??-1));
    res.setHeader('Cache-Control',result.updatedAt?'public, s-maxage=900, stale-while-revalidate=3600':'no-store');
    return res.status(result.updatedAt?200:503).json({ok:Boolean(result.updatedAt),...result,message:result.updatedAt?undefined:'인스타 게시물을 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.'});
  }

  const indKey = String(req.query.industry || 'auto').trim();
  const customQ = String(req.query.q || '').trim();
  const instagramOnly = req.query.platform === 'instagram';
  const forceRefresh = req.query.refresh === '1';
  const cacheKey = instagramOnly ? (postsOnly?'ig_personal_photo_search_v2_':'ig_editorial_search_kr_v3_') + indKey : indKey;

  try {
    if (req.query.cron === '1') {
      const secret = process.env.CRON_SECRET || process.env.ADMIN_TOKEN || '';
      const auth = String((req.headers && req.headers.authorization) || '').replace(/^Bearer\s+/i, '');
      const tok = String((req.headers && req.headers['x-admin-token']) || '');
      if (!secret || (auth !== secret && tok !== secret)) {
        return res.status(403).json({ ok: false, error: 'forbidden' });
      }
      const keys = Object.keys(INDUSTRY_QUERIES);
      const summary = {};
      for (const k of keys) {
        const { source, query, items } = await fetchTrendsForIndustry(k, '');
        if (items.length) await writeTrendCache(k, source, query, items);
        summary[k] = { source, count: items.length };
      }
      return res.status(200).json({ ok: true, updatedAt: new Date().toISOString(), summary });
    }
    // 기본 업종 조회는 서버 DB 캐시 우선 (0.1초 응답 & 비용/한도 절약)
    if (!customQ && !forceRefresh) {
      const cached = await readTrendCache(cacheKey, instagramOnly ? 6 : 24);
      if (cached && (!instagramOnly || cached.source.startsWith('instagram'))) {
        res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
        return res.status(200).json({
          ok: true,
          cached: true,
          source: cached.source,
          industry: indKey,
          query: cached.query,
          fetchedAt: cached.updated_at,
          items: cached.items
        });
      }
    }

    const gate = await consume(req, 'trends', 1);
    if (!gate.ok) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(gate.status).json(gate.body);
    }

    const hasProvider = Boolean(process.env.APIFY_TOKEN || process.env.IG_ACCESS_TOKEN || process.env.YOUTUBE_API_KEY || instagramOnly);
    const subject = hasProvider ? await resolveSubject(req) : null;
    const publicOnly = Boolean(subject && (subject.kind !== 'user' || (subject.tier === 'free' && !trialFor(subject.createdAt, undefined, subject.trialUntil).active)));
    let igGraphCreds = null;
    if (instagramOnly && !publicOnly) {
      try {
        const { resolveInstagramGraphCreds } = require('../lib/server/sns');
        igGraphCreds = await resolveInstagramGraphCreds(subject?.kind === 'user' ? subject.userId : null);
      } catch {}
    }
    const { source, query, items, diag, reason } = await fetchTrendsForIndustry(indKey, customQ, { publicOnly, instagramOnly, postsOnly, igGraphCreds });
    if (!items.length) await refundUsage(req, 'trends', 1);
    if (!customQ && items.length && !publicOnly) {
      await writeTrendCache(cacheKey, source, query, items);
      res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    } else res.setHeader('Cache-Control', 'no-store');

    return res.status(200).json({
      ok: true,
      cached: false,
      reason,
      source,
      industry: indKey,
      query,
      fetchedAt: new Date().toISOString(),
      diag,
      items
    });
  } catch (err) {
    return res.status(200).json({
      ok: false,
      source: 'error',
      industry: indKey,
      query: customQ,
      message: err?.message || '실시간 트렌드 조회 실패',
      items: []
    });
  }
}

module.exports = handler;
module.exports.INDUSTRY_QUERIES = INDUSTRY_QUERIES;
module.exports.fetchTrendsForIndustry = fetchTrendsForIndustry;
module.exports.readTrendCache = readTrendCache;
module.exports.writeTrendCache = writeTrendCache;
