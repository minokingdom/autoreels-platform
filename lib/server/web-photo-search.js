'use strict';

const dns = require('node:dns').promises;
const net = require('node:net');

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);

// 10개 업종 + 주요 국산/수입차 한글→영어 변환 사전 (위키미디어 폴백 및 글로벌 검색 보강용)
const KO_EN_PHOTO_MAP = [
  ['비엠더블유', 'BMW'], ['벤츠', 'Mercedes-Benz'], ['메르세데스', 'Mercedes-Benz'],
  ['아우디', 'Audi'], ['테슬라', 'Tesla'], ['포르쉐', 'Porsche'], ['볼보', 'Volvo'],
  ['렉서스', 'Lexus'], ['현대', 'Hyundai'], ['기아', 'Kia'], ['제네시스', 'Genesis'],
  ['그랜저', 'Grandeur'], ['쏘나타', 'Sonata'], ['아반떼', 'Elantra'], ['쏘렌토', 'Sorento'],
  ['카니발', 'Carnival'], ['팰리세이드', 'Palisade'], ['펠리세이드', 'Palisade'],
  ['아이오닉', 'Ioniq'], ['투싼', 'Tucson'], ['스포티지', 'Sportage'], ['싼타페', 'Santa Fe'],
  ['코나', 'Kona'], ['캐스퍼', 'Casper'], ['레이', 'Kia Ray'], ['토레스', 'Torres'],
  ['실내', 'interior'], ['인테리어', 'interior'], ['전면', 'front'], ['후면', 'rear'], ['측면', 'side'],
  ['하이브리드', 'hybrid'], ['전기차', 'electric car'], ['세단', 'sedan'], ['신차', 'new car'],
  ['아메리카노', 'iced americano coffee'], ['라떼', 'cafe latte'], ['커피', 'coffee'],
  ['카페', 'cafe coffee shop'], ['디저트', 'dessert cake'], ['크루아상', 'croissant'], ['베이커리', 'bakery'],
  ['삼겹살', 'Korean BBQ pork belly'], ['파스타', 'pasta'], ['스테이크', 'steak'],
  ['초밥', 'sushi'], ['오마카세', 'omakase sushi'], ['라면', 'ramen'], ['라멘', 'ramen'],
  ['국밥', 'Korean soup'], ['치킨', 'fried chicken'], ['맛집', 'restaurant food'], ['음식점', 'restaurant'],
  ['미용실', 'hair salon'], ['헤어', 'hairstyle'], ['네일샵', 'nail salon'], ['네일', 'nail art'],
  ['피부관리', 'skincare facial'], ['에스테틱', 'beauty spa'], ['속눈썹', 'eyelash'],
  ['필라테스', 'pilates studio'], ['헬스장', 'gym fitness'], ['헬스클럽', 'gym fitness'],
  ['피트니스', 'fitness gym'], ['요가', 'yoga studio'], ['크로스핏', 'crossfit gym'],
  ['아파트', 'apartment building'], ['오피스텔', 'modern studio apartment'], ['부동산', 'real estate building'],
  ['거실', 'modern living room'], ['주방', 'modern kitchen'], ['욕실', 'modern bathroom'],
  ['리모델링', 'home interior renovation'], ['학원', 'classroom study'], ['공부', 'studying desk'],
  ['치과', 'dental clinic'], ['피부과', 'dermatology clinic'], ['병원', 'medical clinic'],
  ['한의원', 'clinic interior'], ['코디', 'fashion outfit'], ['쇼핑몰', 'clothing boutique'],
  ['강아지', 'dog'], ['고양이', 'cat'], ['야외', 'outdoor'], ['서울', 'Seoul']
];

function stripHtml(text) {
  return String(text || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function hostFromUrl(raw) {
  try {
    return new URL(raw).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function toEnglishSearchQuery(text) {
  let out = String(text || '').trim();
  for (const [ko, en] of KO_EN_PHOTO_MAP) {
    if (out.includes(ko)) out = out.split(ko).join(' ' + en + ' ');
  }
  out = out
    .replace(/(\d)\s*시리즈/g, '$1 Series')
    .replace(/(\d{4})년형?/g, '$1')
    .replace(/\b(gv\d{2}|g\d{2}|ev\d|k\d)\b/gi, (m) => m.toUpperCase())
    .replace(/\s+/g, ' ')
    .trim();
  // 제네시스 단독 모델코드(GV90, GV80, GV70, G90, G80 등)면 Genesis 보강
  if (/^(?:GV[6789]0|G[789]0)(?:\s|$)/i.test(out) && !/genesis/i.test(out)) {
    out = 'Genesis ' + out;
  }
  return out;
}

function isPrivateIp(ip) {
  if (!ip) return true;
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (family === 6) {
    const low = ip.toLowerCase();
    if (low === '::' || low === '::1') return true;
    if (low.startsWith('fc') || low.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(low)) return true;
    if (low.startsWith('ff')) return true;
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl) {
  let u;
  try {
    u = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('invalid_url');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('invalid_protocol');
  if (u.username || u.password) throw new Error('invalid_url');
  if (u.port && u.port !== '80' && u.port !== '443') throw new Error('invalid_port');
  const host = u.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('blocked_host');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('blocked_ip');
    return u;
  }
  const addrs = await dns.lookup(host, { all: true });
  if (!addrs || !addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
    throw new Error('blocked_ip');
  }
  return u;
}

const VIDEO_THUMB_URL_RE = /(?:^|\/\/|\.)(?:ytimg\.com|img\.youtube\.com|yt3\.ggpht\.com|i\.vimeocdn\.com|tvcast|kakaotv)/i;
const CAR_MODEL_RE = /\b(?:gv\d{2}|g\d{2}|ev\d|k\d|bmw|benz|tesla|audi|porsche|volvo|lexus|ioniq)\b|제네시스|쏘렌토|그랜저|카니발|팰리세이드|펠리세이드|아이오닉|스포티지|싼타페|쏘나타|아반떼|투싼|코나|캐스퍼|레이|토레스|벤츠|아우디|테슬라|포르쉐|볼보|렉서스|현대차|기아차/i;
const CAR_ANGLE_RE = /실내|외관|전면|후면|측면|디자인|화보|차량|시승|사진|스파이샷|렌더링|예상도|트렁크|휠|인테리어|interior|exterior/i;

function enrichKoreanPhotoQuery(query, industry) {
  let q = String(query || '').replace(/\s+/g, ' ').trim();
  if (!q) return '';
  if (/^(?:GV[6789]0|G[789]0)(?:\s|$)/i.test(q) && !/제네시스|genesis/i.test(q)) {
    q = '제네시스 ' + q;
  }
  const isCar = industry === 'auto' || CAR_MODEL_RE.test(q);
  if (isCar && !CAR_ANGLE_RE.test(q)) {
    q = `${q} 차량 외관 디자인`;
  }
  return q;
}

async function fetchKakaoDaumImages(query, sort, industry) {
  const restKey = String(process.env.KAKAO_REST_API_KEY || '').trim();
  if (!restKey) return null;

  const searchQ = enrichKoreanPhotoQuery(query, industry);
  const url = new URL('https://dapi.kakao.com/v2/search/image');
  url.search = new URLSearchParams({
    query: searchQ,
    sort: sort === 'date' ? 'recency' : 'accuracy',
    page: '1',
    size: '45'
  }).toString();

  const resp = await fetch(url, {
    headers: { Authorization: `KakaoAK ${restKey}` },
    signal: AbortSignal.timeout(8000)
  });
  if (!resp.ok) return [];
  const data = await resp.json().catch(() => null);
  const docs = Array.isArray(data?.documents) ? data.documents : [];
  const out = [];
  const seen = new Set();

  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i];
    const full = String(doc?.image_url || '').trim();
    const thumb = String(doc?.thumbnail_url || full).trim();
    const docUrl = String(doc?.doc_url || full).trim();
    if (!/^https?:\/\//i.test(full) || seen.has(full)) continue;
    // 유튜브 인물·자막 썸네일만 제외 (뉴스 보도사진·블로그·카페 실사는 모두 유지)
    if (VIDEO_THUMB_URL_RE.test(full) || VIDEO_THUMB_URL_RE.test(thumb) || /youtube\.com|youtu\.be/i.test(docUrl)) continue;
    const w = Number(doc?.width || 0);
    const h = Number(doc?.height || 0);
    if (w > 0 && h > 0 && w < 280 && h < 280) continue;
    seen.add(full);

    const site = stripHtml(doc?.display_sitename) || hostFromUrl(docUrl || full) || 'daum.net';
    const dateStr = /^\d{4}-\d{2}-\d{2}/.test(String(doc?.datetime || '')) ? String(doc.datetime).slice(0, 10) : '';
    out.push({
      id: `kakao_${i}_${Buffer.from(full).toString('base64url').slice(0, 14)}`,
      title: `${query} · ${site}`,
      thumbUrl: thumb,
      fullUrl: full,
      sourceUrl: docUrl || full,
      host: site,
      date: dateStr,
      license: '다음·카카오 웹 검색',
      width: w || null,
      height: h || null,
      needsProxy: true
    });
    if (out.length >= 24) break;
  }
  return out;
}

async function fetchNaverImages(query, sort) {
  const clientId = String(process.env.NAVER_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.NAVER_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) return null;

  const naverSort = sort === 'date' ? 'date' : 'sim';
  async function runFilter(filterMode) {
    const url = new URL('https://openapi.naver.com/v1/search/image');
    url.search = new URLSearchParams({
      query,
      display: '30',
      start: '1',
      sort: naverSort,
      filter: filterMode
    }).toString();
    const resp = await fetch(url, {
      headers: {
        'X-Naver-Client-Id': clientId,
        'X-Naver-Client-Secret': clientSecret
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!resp.ok) return [];
    const data = await resp.json().catch(() => null);
    return Array.isArray(data?.items) ? data.items : [];
  }

  let raw = await runFilter('large');
  if (raw.length < 6) {
    const more = await runFilter('all');
    const seen = new Set(raw.map((x) => x.link));
    for (const it of more) {
      if (it?.link && !seen.has(it.link)) {
        seen.add(it.link);
        raw.push(it);
      }
    }
  }

  const out = [];
  const seen = new Set();
  for (let i = 0; i < raw.length; i++) {
    const it = raw[i];
    const link = String(it?.link || '').trim();
    const thumb = String(it?.thumbnail || link).trim();
    if (!/^https?:\/\//i.test(link) || seen.has(link)) continue;
    seen.add(link);
    const w = Number(it.sizewidth || 0);
    const h = Number(it.sizeheight || 0);
    if (w > 0 && h > 0 && w < 220 && h < 220) continue;
    out.push({
      id: `naver_${i}_${Buffer.from(link).toString('base64url').slice(0, 14)}`,
      title: stripHtml(it.title) || query,
      thumbUrl: thumb,
      fullUrl: link,
      sourceUrl: link,
      host: hostFromUrl(link) || 'naver.com',
      license: '네이버 웹 검색',
      width: w || null,
      height: h || null,
      needsProxy: true
    });
    if (out.length >= 24) break;
  }
  return out;
}

async function fetchSerperImages(query, sort) {
  const key = String(process.env.SERPER_API_KEY || '').trim();
  if (!key) return null;
  const payload = { q: query, gl: 'kr', hl: 'ko', num: 24 };
  if (sort === 'date') payload.tbs = 'qdr:y';
  const resp = await fetch('https://google.serper.dev/images', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-KEY': key },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(9000)
  });
  if (!resp.ok) return [];
  const data = await resp.json().catch(() => null);
  const rows = Array.isArray(data?.images) ? data.images : [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < rows.length; i++) {
    const it = rows[i];
    const link = String(it?.imageUrl || '').trim();
    const thumb = String(it?.thumbnailUrl || link).trim();
    if (!/^https?:\/\//i.test(link) || seen.has(link)) continue;
    seen.add(link);
    out.push({
      id: `serper_${i}_${Buffer.from(link).toString('base64url').slice(0, 14)}`,
      title: stripHtml(it.title) || query,
      thumbUrl: thumb,
      fullUrl: link,
      sourceUrl: String(it.link || link),
      host: hostFromUrl(it.link || link) || 'web',
      license: '구글 웹 검색',
      width: Number(it.imageWidth || 0) || null,
      height: Number(it.imageHeight || 0) || null,
      needsProxy: true
    });
    if (out.length >= 24) break;
  }
  return out;
}

async function fetchWikimediaFallback(query, sort) {
  const enQuery = toEnglishSearchQuery(query);
  const queries = [enQuery];
  if (enQuery !== query && /[가-힣]/.test(query)) queries.push(query);

  const collected = [];
  const seen = new Set();

  for (const q of queries) {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    const params = {
      action: 'query',
      format: 'json',
      formatversion: '2',
      generator: 'search',
      gsrnamespace: '6',
      gsrlimit: '28',
      gsrsearch: `${q} filetype:bitmap`,
      prop: 'imageinfo',
      iiprop: 'url|mime|size|extmetadata',
      iiextmetadatafilter: 'LicenseShortName',
      iiurlwidth: '480'
    };
    if (sort === 'date') params.gsrsort = 'create_timestamp_desc';
    url.search = new URLSearchParams(params).toString();

    const resp = await fetch(url, {
      headers: { 'User-Agent': 'AutoReelsMaker/1.0 (https://autoreelsmaker.kr)' },
      signal: AbortSignal.timeout(9000)
    });
    if (!resp.ok) continue;
    const data = await resp.json().catch(() => null);
    const pages = (data?.query?.pages || []).sort((a, b) => (a.index || 0) - (b.index || 0));
    for (const page of pages) {
      const info = page?.imageinfo?.[0];
      if (!info || !['image/jpeg', 'image/png', 'image/webp'].includes(info.mime)) continue;
      if (seen.has(page.pageid)) continue;
      const lic = String(info.extmetadata?.LicenseShortName?.value || '').trim();
      if (lic && /non-commercial|nc|no derivatives|nd/i.test(lic)) continue;
      const thumb = info.thumburl || info.url;
      const full = info.url || thumb;
      if (!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(thumb)) continue;
      seen.add(page.pageid);
      collected.push({
        id: `wiki_${page.pageid}`,
        title: String(page.title || '').replace(/^File:/, '').replace(/\.(?:jpe?g|png|webp)$/i, '').replace(/_/g, ' '),
        thumbUrl: thumb,
        fullUrl: full,
        sourceUrl: info.descriptionurl || full,
        host: 'commons.wikimedia.org',
        license: lic || 'Wikimedia',
        width: Number(info.width || 0) || null,
        height: Number(info.height || 0) || null,
        needsProxy: false
      });
      if (collected.length >= 24) break;
    }
    if (collected.length >= 16) break;
  }
  return collected;
}

async function searchWebPhotos({ query, sort = 'sim', industry = '' }) {
  const cleanQ = String(query || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  const cleanSort = sort === 'date' ? 'date' : 'sim';
  if (!cleanQ) {
    return { ok: true, provider: 'none', providerLabel: '', configuredWebSearch: false, sort: cleanSort, query: '', items: [] };
  }

  const hasKakao = Boolean(String(process.env.KAKAO_REST_API_KEY || '').trim());
  const hasNaver = Boolean(String(process.env.NAVER_CLIENT_ID || '').trim() && String(process.env.NAVER_CLIENT_SECRET || '').trim());
  const hasSerper = Boolean(String(process.env.SERPER_API_KEY || '').trim());

  if (hasKakao) {
    try {
      const items = await fetchKakaoDaumImages(cleanQ, cleanSort, industry);
      if (items && items.length) {
        return {
          ok: true, provider: 'kakao', providerLabel: '카카오·다음 실사진 검색',
          configuredWebSearch: true, sort: cleanSort, query: cleanQ, items
        };
      }
    } catch (_) {}
  }

  if (hasNaver) {
    try {
      const items = await fetchNaverImages(cleanQ, cleanSort);
      if (items && items.length) {
        return {
          ok: true, provider: 'naver', providerLabel: '네이버 최신 웹 검색',
          configuredWebSearch: true, sort: cleanSort, query: cleanQ, items
        };
      }
    } catch (_) {}
  }

  if (hasSerper) {
    try {
      const items = await fetchSerperImages(cleanQ, cleanSort);
      if (items && items.length) {
        return {
          ok: true, provider: 'serper', providerLabel: '구글 최신 웹 검색',
          configuredWebSearch: true, sort: cleanSort, query: cleanQ, items
        };
      }
    } catch (_) {}
  }

  const wikiItems = await fetchWikimediaFallback(cleanQ, cleanSort).catch(() => []);
  return {
    ok: true,
    provider: 'wikimedia',
    providerLabel: hasKakao || hasNaver || hasSerper ? '위키미디어 보조 검색' : '위키미디어 공용 검색',
    configuredWebSearch: hasKakao || hasNaver || hasSerper,
    sort: cleanSort,
    query: cleanQ,
    items: wikiItems
  };
}

async function proxyWebPhoto(req, res, rawUrl) {
  try {
    let target = await assertSafeExternalUrl(rawUrl);
    let response = null;
    for (let hop = 0; hop < 4; hop++) {
      response = await fetch(target.toString(), {
        redirect: 'manual',
        signal: AbortSignal.timeout(10000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          'Referer': `${target.protocol}//${target.hostname}/`
        }
      });
      if (response.status >= 300 && response.status < 400) {
        const loc = response.headers.get('location');
        if (!loc) throw new Error('bad_redirect');
        target = await assertSafeExternalUrl(new URL(loc, target).toString());
        continue;
      }
      break;
    }
    if (!response || !response.ok) return res.status(502).end();
    const rawMime = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (!ALLOWED_IMAGE_MIMES.has(mime)) return res.status(415).end();

    const chunks = [];
    let total = 0;
    for await (const chunk of response.body) {
      total += chunk.length;
      if (total > MAX_IMAGE_BYTES) return res.status(413).end();
      chunks.push(chunk);
    }
    if (!total) return res.status(404).end();

    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    return res.status(200).end(Buffer.concat(chunks));
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).end();
  }
}

module.exports = { searchWebPhotos, proxyWebPhoto, toEnglishSearchQuery };
