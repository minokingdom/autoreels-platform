/**
 * SSRF-safe Shopping Product URL Extractor
 * - Extracts product title, price, and up to 6 clean product images from Coupang / Naver SmartStore / general retail pages.
 * - Gracefully falls back to Kakao·Daum real photo search (searchWebPhotos) when a retailer blocks datacenter HTML fetches.
 */

const net = require('node:net');
const { searchWebPhotos } = require('./web-photo-search');

function isPrivateOrBlockedHost(hostname) {
  const h = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === 'metadata.google.internal' || h === '169.254.169.254') return true;
  const ipType = net.isIP(h);
  if (ipType === 4) {
    const parts = h.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  } else if (ipType === 6) {
    if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80') || h.startsWith('::ffff:127.')) return true;
  }
  return false;
}

function decodeHtml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
}

function cleanProductTitle(raw) {
  return decodeHtml(raw)
    .replace(/\s*[-|·:]\s*(쿠팡|coupang|네이버\s*스마트스토어|네이버\s*쇼핑|11번가|G마켓|옥션|SSG|올리브영|무신사|오늘의집|다나와|마켓컬리).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function normalizeImageUrl(raw, baseUrl) {
  const s = String(raw || '').trim();
  if (!s || s.startsWith('data:') || s.startsWith('javascript:')) return '';
  try {
    const u = new URL(s.startsWith('//') ? 'https:' + s : s, baseUrl);
    if (!['https:', 'http:'].includes(u.protocol)) return '';
    if (isPrivateOrBlockedHost(u.hostname)) return '';
    if (/\.(svg|gif|ico)(\?|$)/i.test(u.pathname)) return '';
    if (/(?:sprite|icon|logo|badge|banner_ad|blank|spacer|pixel|tracking|avatar|favicon|1x1)/i.test(u.href)) return '';
    return u.href;
  } catch {
    return '';
  }
}

function extractMetaTag(html, propName) {
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${propName}["'][^>]+content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${propName}["']`, 'i');
  const m = re1.exec(html) || re2.exec(html);
  return m ? decodeHtml(m[1]).trim() : '';
}

function parseJsonLdProducts(html) {
  const out = { title: '', price: '', images: [] };
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const nodes = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed]);
      for (const n of nodes) {
        if (!n || typeof n !== 'object') continue;
        const type = Array.isArray(n['@type']) ? n['@type'].join(' ') : String(n['@type'] || '');
        if (!/Product/i.test(type)) continue;
        if (!out.title && n.name) out.title = cleanProductTitle(n.name);
        const imgs = Array.isArray(n.image) ? n.image : (n.image ? [n.image] : []);
        for (const im of imgs) {
          const u = typeof im === 'string' ? im : (im?.url || '');
          if (u) out.images.push(u);
        }
        const offers = Array.isArray(n.offers) ? n.offers[0] : n.offers;
        const p = offers?.price || offers?.lowPrice;
        if (!out.price && p && Number(p) > 0) {
          out.price = `${Number(p).toLocaleString('ko-KR')}원`;
        }
      }
    } catch {}
  }
  return out;
}

function guessTitleFromUrl(urlObj) {
  try {
    const q = urlObj.searchParams.get('q') || urlObj.searchParams.get('query') || urlObj.searchParams.get('keyword') || '';
    if (q && q.trim().length >= 2) return cleanProductTitle(q);
    const segs = decodeURIComponent(urlObj.pathname).split('/').filter(Boolean);
    for (const seg of segs.reverse()) {
      const cleaned = seg.replace(/[-_]+/g, ' ').trim();
      if (/[가-힣]{2,}/.test(cleaned) && cleaned.length <= 60) return cleanProductTitle(cleaned);
    }
  } catch {}
  return '';
}

async function extractProductFromUrl({ url, fallbackQuery = '' }) {
  let target;
  try {
    target = new URL(String(url || '').trim());
  } catch {
    return { ok: false, message: '올바른 상품 페이지 주소(https://...)를 입력해 주세요.', photos: [] };
  }
  if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password || target.port || isPrivateOrBlockedHost(target.hostname)) {
    return { ok: false, message: '접근할 수 없는 주소입니다. 공개 쇼핑몰 링크를 입력해 주세요.', photos: [] };
  }

  let title = '';
  let price = '';
  const rawImages = [];
  let directBlocked = false;

  try {
    const resp = await fetch(target.href, {
      redirect: 'follow',
      signal: AbortSignal.timeout(7500),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8'
      }
    });
    if (resp.ok) {
      const finalUrl = resp.url || target.href;
      const html = (await resp.text()).slice(0, 320000);
      const ld = parseJsonLdProducts(html);
      title = ld.title || cleanProductTitle(extractMetaTag(html, 'og:title')) || cleanProductTitle((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || '');
      price = ld.price;
      if (!price) {
        const metaPrice = extractMetaTag(html, 'product:price:amount') || extractMetaTag(html, 'og:price:amount');
        if (metaPrice && Number(metaPrice.replace(/[^\d.]/g, '')) > 0) {
          price = `${Math.round(Number(metaPrice.replace(/[^\d.]/g, ''))).toLocaleString('ko-KR')}원`;
        }
      }
      rawImages.push(...ld.images);
      const ogImg = extractMetaTag(html, 'og:image');
      if (ogImg) rawImages.push(ogImg);
      const twImg = extractMetaTag(html, 'twitter:image');
      if (twImg) rawImages.push(twImg);

      // Extract additional gallery images from HTML
      const imgRe = /<img[^>]+(?:data-src|data-origin-src|src)=["']([^"']+)["'][^>]*>/gi;
      let im;
      while ((im = imgRe.exec(html)) !== null && rawImages.length < 30) {
        const candidate = im[1];
        if (/(?:thumbnail|product|goods|item|img\.coupangcdn|shop-phinf\.pstatic|image\.musinsa|cdn\.011st|image\.oliveyoung|bucketplace)/i.test(candidate)) {
          rawImages.push(candidate);
        }
      }

      const seen = new Set();
      const photos = [];
      for (const candidate of rawImages) {
        const norm = normalizeImageUrl(candidate, finalUrl);
        if (!norm || seen.has(norm)) continue;
        seen.add(norm);
        photos.push({
          title: title || '상품 사진',
          thumbUrl: norm,
          fullUrl: norm,
          needsProxy: true,
          source: target.hostname
        });
        if (photos.length >= 6) break;
      }

      if (photos.length >= 1) {
        return {
          ok: true,
          source: 'product_page',
          title: title || fallbackQuery || '',
          price,
          photos
        };
      }
      directBlocked = true;
    } else {
      directBlocked = true;
    }
  } catch {
    directBlocked = true;
  }

  // Fallback: Coupang/Naver bot-wall blocked direct HTML fetch → use extracted/typed product name with Kakao·Daum real photo search!
  const searchTerm = (title || guessTitleFromUrl(target) || String(fallbackQuery || '').trim()).slice(0, 60);
  if (searchTerm) {
    const web = await searchWebPhotos({ query: searchTerm, sort: 'sim', industry: 'shop' }).catch(() => null);
    const webPhotos = Array.isArray(web?.items) ? web.items.slice(0, 6) : [];
    if (webPhotos.length) {
      return {
        ok: true,
        source: 'product_web_fallback',
        directBlocked,
        title: title || searchTerm,
        price,
        photos: webPhotos,
        note: '쇼핑몰 보안 정책으로 직접 페이지 수집이 제한되어, 상품명 기준 고화질 실사진을 자동으로 찾아 채웠습니다.'
      };
    }
  }

  return {
    ok: false,
    directBlocked,
    title: title || '',
    price,
    photos: [],
    message: '쇼핑몰 페이지에서 사진을 바로 읽지 못했어요. 상품명을 입력한 뒤 다시 눌러 주시면 관련 실사진을 자동으로 채워드려요.'
  };
}

module.exports = { extractProductFromUrl };
