'use strict';

// 공개 프로필의 최근 게시물과 릴스에 실제로 표시되는 반응 수치만 보관한다.
const accounts = {
  "auto": [
    "motorgraphkr"
  ],
  "restaurant": [
    "diningcode",
    "blueribbonsurvey",
    "siksinhot",
    "10000recipe",
    "wtable_official"
  ],
  "cafe": [
    "blackwaterissue"
  ],
  "beauty": [
    "allurekorea"
  ],
  "realestate": [
    "molit.go.kr"
  ],
  "academy": [
    "ebsstory"
  ],
  "clinic": [
    "koreadca",
    "nhis_korea"
  ],
  "fitness": [
    "korea_sports_safety_foundation"
  ],
  "shop": [
    "eyesmag",
    "hypebeastkr"
  ],
  "interior": [
    "brique.mag",
    "monthlydesign"
  ]
};
// 계정은 원본을 찾는 출처이며 인기 순위는 공개된 게시물 지표로만 계산한다.
const popularitySources = {
  creators:['zzangjeolmi'],
  sports:['thekfa','kbo.official','kleague','teamkoreahouse'],
  culture:['sbsnews'],
  everyday:['grim_b','dotorisisters','moongchiii'],
  museums:['seoulmuseumofart','mmcakorea','nationalmuseumofkorea','seoulgrandpark'],
  places:['kma_skylove','busancity','seoul_official','kto9suk9suk'],
  baseball:['doosanbears.1982','hanwhaeagles_soori','always_kia_tigers','ssglanders.incheon','ktwiz.pr']
};
// 공개 프로필과 게시글을 확인한 국내 개인 운영 계정. 목록에 없는 발행자를 개인으로 추정하지 않는다.
const personalSources = {
  beauty:['hm_colog','cosmood_','gyul_loggg','ed.coduck_motd','zzmddr','j._.make','moooill_','shuninail','chell__nail'],
  explainers:['eoyeon_d','ees_ppt','ppt_hunter'],
  travel:['again_gangneung','leeja5139'],
  family:['hamgogo_travel'],
  reading:['gbb_mom','book_withppt'],
  cooking:['salrim_story'],
  illustration:['grim_b','os.mavin','irony.kr','guno9716','o_deng96','tototatatu'],
  photography:['mazect','foto_ycy','_peppermint.b','rimo_kim','sinaeannn'],
  restaurant:['monoblanco99','kimjinsun_lunch'],
  pets:['zzangjeolmi','dotorisisters','moongchiii']
};
const personalHandles=new Set(Object.values(personalSources).flat());
const domesticHandles = new Set([...personalHandles, ...Object.values(accounts).flat(), ...Object.values(popularitySources).flat()]);
const salesAccounts = new Set([
  'bmw_korea','hyundai_kor','kia.kor','porsche.korea','mercedesbenzkr','starbuckskorea','ediya.coffee','theventi_official','paikscoffee_official',
  'oliveyoung_official','jennyhousepr','zigbang','dabang_app','megastudy_insta','andar_kr','xexymix','musinsa.official','29cm.official','wconceptkorea','ikeakr','hanssem_official'
]);
// 작성자·공동 작성자의 공개 계정 정보만 사용한다. 본문 언급이나 사진 태그는 저자로 보지 않는다.
const entertainmentHandles = new Set([
  'psickuniv','mukgostudent','khmnim1513','kieunse','hanhyejin.official','hyeri_0609',
  'akmu_suhyun','younha_holic','sunbin_eyesmag','hyukohofficial','dlwlrma','sarangdungy',
  'todayis_wendy','chaelincl','choi_wooshik','leesiyoung38'
]);
const entertainmentRoles = /^(?:배우|영화배우|탤런트|가수|아이돌|코미디언|개그맨|개그우먼|방송인|음악가(?:\s*\/\s*밴드)?|actor(?:\/director)?|actress|comedian|singer(?:[- /]songwriter)?|musician(?:\s*\/\s*band)?|tv personality|entertainer)$/iu;
function isEntertainmentPost(post) {
  const collaborators=[post.coauthor_producers,post.coauthorProducers,post.coauthors].filter(Array.isArray).flat();
  const credits=[post.owner,post.ownerUsername,post.author,post.account,...collaborators];
  return credits.some(credit=>{
    if (!credit) return false;
    const handle=typeof credit==='string' ? credit : credit.username;
    if (entertainmentHandles.has(String(handle || '').trim().replace(/^@/,'').toLowerCase())) return true;
    return [credit.category_name,credit.categoryName,credit.business_category_name]
      .some(role=>typeof role==='string' && entertainmentRoles.test(role.normalize('NFKC').trim()));
  });
}
function isPromotional(post) {
  if (post.is_paid_partnership || post.isPaidPartnership || post.is_sponsored || post.isSponsored || post.is_ad || post.isAd ||
      post.edge_media_to_sponsor_user?.edges?.length || post.sponsors?.length || post.paidPartnership) return true;
  const author = post.ownerUsername || post.owner?.username || post.author || '';
  if (salesAccounts.has(String(author).replace(/^@/,'').toLowerCase())) return true;
  const text = String(post.caption?.text || post.caption || post.edge_media_to_caption?.edges?.[0]?.node?.text || post.fullCaption || post.title || '')
    .normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g,'');
  if (/(?:^|[\s#\[(【])(?:제품\s*협찬|단순\s*선물|단순\s*협찬)(?:[\s\])】#@!.,:]|$)|^\s*\[\s*협찬(?=[\s\]()·:])/iu.test(text) || /^\s*제공\s*[:)]/u.test(text)) return true;
  if (/(?:프로필|상단)\s*(?:상단\s*)?링크[\s\S]{0,110}(?:full tutorial|유튜브\s*채널)/iu.test(text)) return true;
  if (/(?:^|\n)\s*(?:#\s*)?(?:제품|상품)\s*(?:협찬|제공)(?:\s|[!#@·｜|:]|$)/u.test(text)) return true;
  if (/[\[(【]\s*(?:유료\s*)?(?:광고|협찬|도서\s*제공)\s*[\])】]|(?:^|\n)\s*(?:유료\s*)?(?:광고|협찬)\s*[ᅵ|:]|#(?:도서제공|서평단모집)/u.test(text)) return true;
  if (/(?:신규|한정판)\s*(?:포카|굿즈|유니폼)\s*(?:출시|판매)|(?:앨범|음반)\s*(?:예약\s*판매|프리오더)|pre[- ]?order\s+(?:now|at)|available now (?:at|on)\b/iu.test(text)) return true;
  if (/(?:정규수업|클래스|수강생|참가자)\s*(?:신청|모집)|신청서\s*제출|(?:공구|공동구매)\s*진행\s*중/iu.test(text)) return true;
  if (/(?:댓글|팔로우|친구\s*태그)[\s\S]{0,100}(?:\d+\s*(?:분|명)께|추첨)[\s\S]{0,100}(?:보내\s*드|드려요|드립니다|선물|증정)/u.test(text)) return true;
  if (/티켓\s*(?:단독\s*)?(?:오픈|판매|예매)|예매(?:는|가|를|권)?[^\n]{0,45}(?:부터|오픈|판매|링크)|(?:단독|최초)\s*(?:선공개|공개)[^\n]{0,40}(?:본방사수|만나보세요)|(?:섭외|견적)\s*문의/iu.test(text)) return true;
  if (/#\s*(?:광고|협찬|초대|제작지원|브랜드지원|제품제공|단순제공|원고료|체험단|공구|유료광고|이벤트|세일|ad(?:vert|s)?\b|sponsored\b|gifted\b|giveaway\b|event\b)/iu.test(text)) return true;
  if (/(?:콜라보|협업|팝업)\s*(?:기간|이벤트|오픈|스토어)|(?:오픈|open)\s*d\s*-\s*\d|(?:신규|신상)\s*(?:컬러|메뉴|제품).{0,35}(?:가장 먼저|만나보|만나 보)|(?:방문|예약|주문)\s*(?:문의는|기다릴게요)|(?:구매|예약)\s*(?:문의|바로가기)/iu.test(text)) return true;
  return /유료\s*(?:광고|파트너십)|업체(?:로)?부터.{0,20}제공|(?:제품|상품|원고료|제작비|서비스)\s*(?:을|를)?\s*(?:무상으로\s*)?제공\s*받|협찬\s*(?:받|제공)|파트너스\s*활동|수수료를?\s*(?:제공|받)|광고주|paid\s+partnership|sponsored\s+by|affiliate\s+link|promo\s+code|브랜드\s*앰(?:버|배)서더|제작\s*지원|프로필\s*링크.{0,18}(?:구매|신청|예약)|광고\s*[|｜:：]|프로모션|공동\s*구매|할인\s*(?:코드|쿠폰|혜택|행사)|특가|경품|증정|무료\s*체험|사전\s*(?:예약|구매)|(?:구매|예약|주문|쇼핑)\s*(?:하기|링크|하세요)|신제품\s*출시|댓글\s*이벤트|(?:추첨|선착순).{0,35}(?:선물|드립|제공)|(?:세일|할인)\s*(?:기간|시작|중|혜택)|\d+\s*%\s*(?:할인|OFF)/iu.test(text);
}
const domesticIndustries = new Map(Object.entries(accounts).flatMap(([industry, handles]) => handles.map(handle => [handle, industry])));
const sectorTerms = {
  auto:'자동차 신차 중고차 차량 시승 출고 전기차', restaurant:'음식점 맛집 식당 외식 맛집추천', cafe:'카페 커피 라떼 바리스타 디저트카페',
  beauty:'뷰티 미용 화장품 스킨케어 메이크업 헤어 네일 립스틱 립밤 틴트 블러셔 아이섀도 파운데이션 발색 쿠션팩트 선크림', realestate:'부동산 아파트 청약 분양 매물', academy:'학원 공부법 수능 내신 입시',
  clinic:'병원 진료 의사 치료 질병 건강정보', fitness:'헬스 운동 피트니스 필라테스 오운완', shop:'쇼핑 패션 소매 데일리룩 코디',
  interior:'인테리어 가구 리모델링 집꾸미기'
};
function domesticOrigin(post) {
  const handle = String(post.author || '').replace(/^@/,'').trim().toLowerCase();
  const known = domesticHandles.has(handle);
  const country = String(post.countryCode || '').trim().toUpperCase();
  if (country && !['KR','KOR','KOREA, REPUBLIC OF','REPUBLIC OF KOREA','SOUTH KOREA','대한민국'].includes(country)) return false;
  const caption=String(post.fullCaption || post.title || '');
  // 국가 값이 없을 때는 시·도와 도로명·건물번호가 함께 적힌 국내 주소만 인정한다.
  const hasAddress=/(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)[가-힣]{0,5}\s+(?:[가-힣0-9·]+\s+){0,4}[가-힣0-9·]+(?:로|길)\s*\d{1,5}(?:-\d+)?(?:\D|$)/u.test(caption);
  return Boolean(known || country || hasAddress);
}
function domesticPost(post, industry = 'all', query = '') {
  if (!domesticOrigin(post)) return false;
  const handle=String(post.author || '').replace(/^@/,'').toLowerCase();
  const known=domesticIndustries.get(handle);
  const editorialTopics = {
    'molit.go.kr': /부동산|주택|분양|청약|전세|월세|임대|아파트|집값|주거/,
    ebsstory: /교육|수능|내신|진학|입시|공부|학습|수업|강의|수험생|교사|학생/,
    eyesmag: /패션|의류|코디|컬렉션|스타일링|착장|스니커즈|러닝화|신발|가방|주얼리|웨어/,
    hypebeastkr: /패션|의류|코디|컬렉션|스타일링|착장|스니커즈|러닝화|신발|가방|주얼리|웨어/,
    monthlydesign: /건축|공간|주택|인테리어|가구|집꾸미기|리모델링/,
    allurekorea: /뷰티|메이크업|스킨케어|피부|화장|향수|헤어|립스틱|블러셔|네일/
  };
  const topic = editorialTopics[handle];
  if (topic instanceof RegExp && !topic.test(post.fullCaption || post.title || '')) return false;
  if (industry === 'all') return true;
  if (industry==='beauty') {
    const caption=String(post.fullCaption || post.title || '').normalize('NFKC');
    if (personalSources.pets.includes(handle) || /(?:반려견|애견|강아지|반려묘|고양이)\s*(?:의\s*)?(?:미용|목욕|샴푸|털관리)/u.test(caption)) return false;
    const description=caption.replace(/[#@][\p{L}\p{N}_\.]+/gu,'');
    if (sectorTerms.beauty.split(' ').some(word=>description.includes(word))) return true;
    if (!personalSources.beauty.includes(handle)) return false;
    const tags=postHashtags(caption);
    return [...tags].some(tag=>/^(?:(?:데일리|아트|판타지|면접|아이|립)?메이크업|motd|힛팬|립발색|아이팔레트|립스틱|블러셔|하이라이터|셀프네일|젤네일|네일아트)$/u.test(tag));
  }
  if (known) return known === industry;
  const words = sectorTerms[industry];
  const text = (post.fullCaption || post.title || '').normalize('NFKC');
  if (industry==='restaurant') return restaurantContent(post,query) && (venueTerms.test(text) || recipeTerms.test(text));
  return !!words && words.split(' ').some(w => text.includes(w));
}

const sectors = {
  "auto": "자동차",
  "restaurant": "음식점 맛집 식당",
  "cafe": "카페 커피",
  "beauty": "뷰티 미용 화장품",
  "realestate": "부동산",
  "academy": "교육 학원",
  "clinic": "병원 건강",
  "fitness": "피트니스 헬스 운동",
  "shop": "쇼핑 패션 소매",
  "interior": "인테리어 가구"
};
async function readEmbed(path) {
  const res = await fetch('https://www.instagram.com/' + path, { signal: AbortSignal.timeout(8500), redirect:'error' });
  if (!res.ok) throw Error('instagram_' + res.status);
  let html = await res.text();
  if (!html.includes('"contextJSON":')) html = html.replace(/\\(["\\])/g, '$1');
  const field = /"contextJSON"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(html);
  if (!field) throw Error('embed_unavailable');
  return JSON.parse(JSON.parse(field[1]));
}
function count(n) { return Number.isSafeInteger(n) && n >= 0 ? n : null; }
function locationCountry(location) {
  if (!location) return '';
  let address = location.address_json;
  if (typeof address === 'string') {
    try { address = JSON.parse(address); } catch { address = null; }
  }
  return location.country_code || location.countryCode || address?.country_code || '';
}
function mediaKind(type, isVideo) {
  if (isVideo === true || /^(?:GraphVideo|Video|Reel|Clips)$/i.test(type)) return 'video';
  if (/^(?:GraphSidecar|Sidecar|Carousel|CAROUSEL_ALBUM)$/i.test(type)) return 'carousel';
  if (/^(?:GraphImage|Image|Photo)$/i.test(type)) return 'photo';
  return 'unknown';
}
function creditHandle(credit) {
  return String((typeof credit==='string'?credit:credit?.username) || '').trim().replace(/^@/,'').toLowerCase();
}
function coauthorHandles(post) {
  return [...new Set([post.coauthor_producers,post.coauthorProducers,post.coauthors].filter(Array.isArray).flat().map(creditHandle))];
}
function isPersonalFeedPost(post) {
  const caption = String(post.fullCaption || post.title || '').normalize('NFKC');
  const toonTag = /#[\p{L}\d_]*(?:툰|만화|웹코믹|webtoon|instatoon|comicstrip|webcomic)(?=$|[^\p{L}\d_])/iu;
  return !toonTag.test(caption) && isFeedPost(post) && personalHandles.has(creditHandle(post.author)) &&
    coauthorHandles(post).every(handle=>personalHandles.has(handle));
}
function isFeedPost(item) { return item.mediaKind==='photo' || item.mediaKind==='carousel'; }
function decodeHtmlBasic(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
}
function parseEmbedHtmlFallback(html, kind, code) {
  const userMatch = /class="UsernameText"[^>]*>([^<]+)</i.exec(html)
    || /"username"\s*:\s*"([A-Za-z0-9._]{2,35})"/i.exec(html);
  const author = userMatch ? decodeHtmlBasic(userMatch[1]).replace(/^@/, '').trim() : 'Instagram';
  const capMatch = /class="Caption"[^>]*>([\s\S]*?)<div class="CaptionComments"/i.exec(html)
    || /class="Caption"[^>]*>([\s\S]*?)<\/div>/i.exec(html);
  let caption = '';
  if (capMatch) {
    caption = decodeHtmlBasic(capMatch[1].replace(/<a[^>]*class="CaptionUsername"[^>]*>[\s\S]*?<\/a>/i, '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
      .replace(/\s+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
  }
  if (!caption) {
    const ogMatch = /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i.exec(html)
      || /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i.exec(html);
    if (ogMatch) caption = decodeHtmlBasic(ogMatch[1]).trim();
  }
  if (!caption && author === 'Instagram') return null;
  const firstLine = caption.split('\n').map(s => s.trim()).find(line => /[\p{L}\p{N}]/u.test(line.replace(/ㆍ/g, ''))) || '@' + author + ' 게시물';
  return {
    videoId: code,
    mediaKind: kind === 'reel' || kind === 'tv' ? 'video' : 'photo',
    platform: 'instagram',
    author,
    coauthors: [],
    url: 'https://www.instagram.com/' + (kind === 'reel' ? 'reel' : 'p') + '/' + code + '/',
    title: firstLine.slice(0, 90),
    fullCaption: caption.slice(0, 2200),
    countryCode: '',
    slideCount: null,
    postedAt: null,
    stats: { plays: null, likes: null, comments: null },
    views: '인스타 공개 게시물'
  };
}
function toItem(post, { explicitUrl = false } = {}) {
  if (!post || (!explicitUrl && (isPromotional(post) || isEntertainmentPost(post))) || !/^[\w-]{5,20}$/.test(post.shortcode || '')) return null;
  const caption = String(post.edge_media_to_caption?.edges?.[0]?.node?.text || '').replace(/[\u2800\u200b]/g,'').trim();
  const author = post.owner?.username || 'Instagram';
  return {
    videoId:post.shortcode, mediaKind:mediaKind(post.__typename,post.is_video), platform:'instagram', author, coauthors:coauthorHandles(post), url:'https://www.instagram.com/' + (post.is_video?'reel':'p') + '/' + post.shortcode + '/',
    title:caption.split('\n').map(s=>s.trim()).find(line=>/[\p{L}\p{N}]/u.test(line.replace(/ㆍ/g,'')))?.slice(0,90) || '@' + author + ' 게시물', fullCaption:caption.slice(0,2200),
    countryCode:locationCountry(post.location),
    slideCount:post.edge_sidecar_to_children?.edges?.length || null,
    postedAt:post.taken_at_timestamp ? new Date(post.taken_at_timestamp*1000).toISOString() : null,
    stats:{
      plays:post.like_and_view_counts_disabled ? null : count(post.video_view_count ?? post.video_play_count),
      likes:post.like_and_view_counts_disabled ? null : count(post.edge_media_preview_like?.count ?? post.edge_liked_by?.count),
      comments:post.comments_disabled ? null : count(post.edge_media_to_parent_comment?.count ?? post.edge_media_to_comment?.count)
    }
  };
}
async function publicInstagramPost(input, { explicitUrl = false } = {}) {
  let url;
  try { url=new URL(input); } catch { return []; }
  const path=/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]+)\/?$/.exec(url.pathname);
  if (!path || !['www.instagram.com','instagram.com','m.instagram.com'].includes(url.hostname)) return [];
  const normKind = path[1]==='reels'?'reel':path[1];
  const code = path[2];
  const embedPath = normKind + '/' + code + '/embed/captioned/';
  try {
    const res = await fetch('https://www.instagram.com/' + embedPath, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
        'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8'
      },
      signal: AbortSignal.timeout(8500),
      redirect: 'follow'
    });
    if (!res.ok) return [];
    let html = await res.text();
    let parsedHtml = html;
    if (!parsedHtml.includes('"contextJSON":')) parsedHtml = parsedHtml.replace(/\\(["\\])/g, '$1');
    const field = /"contextJSON"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(parsedHtml);
    if (field) {
      const context = JSON.parse(JSON.parse(field[1]));
      const item = toItem(context.gql_data?.shortcode_media, { explicitUrl });
      if (item && item.videoId === code) {
        const labels=[['plays','조회'],['likes','좋아요'],['comments','댓글']].flatMap(([k,label])=>item.stats[k]===null?[]:[label+' '+item.stats[k].toLocaleString('ko-KR')]);
        return [{...item, views:labels.join(' · ') || '공개 지표 미제공'}];
      }
    }
    if (explicitUrl) {
      const fallbackItem = parseEmbedHtmlFallback(html, normKind, code);
      if (fallbackItem) return [fallbackItem];
    }
  } catch {}
  return [];
}
async function readAccount(handle, postsOnly=false) {
  const profile=(await readEmbed(handle+'/embed/')).context;
  if (profile?.username?.toLowerCase() !== handle || !profile.graphql_media?.length) throw Error('profile_unavailable');
  const posts=profile.graphql_media.map(row=>toItem(row.shortcode_media)).filter(p=>p && domesticOrigin({...p,author:handle}));
  if (postsOnly) return posts.filter(isPersonalFeedPost);
  const checked = await Promise.all(posts.map(async post => {
    if (post.url.includes('/reel/') && post.stats.plays===null) {
      const details = await publicInstagramPost(post.url).catch(()=>null);
      if (details && !details.length) return null;
      if (details?.length) post.stats = details[0].stats;
    }
    return post;
  }));
  return checked.filter(Boolean);
}
const recipeAccounts = new Set(['10000recipe','wtable_official']);
const venueTerms = /식당|맛집|음식점|술집|호프|펍|맥줏?집|생맥주|바[ ]?좌석|혼술|이자카야|포차|노포|외식|방문기|웨이팅|테이블링|다이닝|레스토랑|미쉐린|가게에서/;
const recipeTerms = /레시피|집밥|홈쿡|조리법|만드는\s*법|만들기|요리법/;
const sameMeaning = {
  '호프집':['호프','맥주집','맥줏집','비어펍','동네펍','생맥주집'],
  '혼술':['혼술','혼자한잔','혼자마시','혼자술','나홀로한잔','혼자맥주'],
  '동네':['동네','우리동네','골목','집근처','집앞','로컬']
};
function compact(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[\s#_·]+/g,'');
}
function searchTerms(query) {
  return query.normalize('NFKC').toLowerCase().replace(/[#@]/g,' ').trim().split(/\s+/).filter(Boolean).map(term=>(Object.hasOwn(sameMeaning,term) ? sameMeaning[term] : [term]).map(compact).filter(word=>/[\p{L}\p{N}]/u.test(word)));
}
function postHashtags(text) {
  return new Set([...String(text||'').normalize('NFKC').toLowerCase().matchAll(/#([\p{L}\p{M}\p{N}_]+)/gu)].map(match=>match[1]));
}
function contentMatches(post,query) {
  const requested=postHashtags(query);
  if (requested.size) {
    const available=postHashtags(post.fullCaption || post.title);
    if ([...requested].some(tag=>!available.has(tag))) return false;
  }
  const terms = searchTerms(query);
  if (!terms.length) return !query.trim();
  const text=compact(post.fullCaption || post.title);
  return terms.every(words=>words.some(word=>text.includes(word)));
}
function matchingLine(post,query) {
  const terms=searchTerms(query);
  let best='',highest=0;
  for (const raw of String(post.fullCaption || post.title || '').split(/\n+/)) {
    const line=raw.trim();
    const text=compact(line);
    const count=terms.filter(group=>group.some(word=>text.includes(word))).length;
    const score=count ? count*2+Number(!line.startsWith('#')) : 0;
    if (score>highest) {best=line;highest=score;}
  }
  return best;
}
function restaurantContent(post,query) {
  const author=String(post.author || '').replace(/^@/,'').toLowerCase();
  const caption=post.fullCaption || post.title || '';
  if (recipeTerms.test(query)) return true;
  if (recipeAccounts.has(author)) return false;
  return venueTerms.test(caption) && !(recipeTerms.test(caption) && !/방문|웨이팅|예약한|다녀|주문한/.test(caption));
}
function findPosts(items, query, industry) {
  return items.filter(post=>{
    if (industry && industry!=='all' && post.industry!==industry) return false;
    const sourceIndustry=post.industry || domesticIndustries.get(String(post.author||'').replace(/^@/,'').toLowerCase());
    return !(sourceIndustry==='restaurant' && !restaurantContent(post,query)) && contentMatches(post,query);
  }).map(post=>query.trim()?{...post,matchExcerpt:matchingLine(post,query)}:post);
}
// 검색 페이지는 원본 주소를 찾는 데만 사용한다. 제목·지표·국내 여부는 인스타 원본에서 확인한다.
async function discoverInstagramUrlsViaKakao(query) {
  const restKey = String(process.env.KAKAO_REST_API_KEY || '').trim();
  if (!restKey) return [];
  const url = new URL('https://dapi.kakao.com/v2/search/web');
  url.search = new URLSearchParams({ query: 'site:instagram.com ' + query.slice(0, 100), size: '25', sort: 'accuracy' }).toString();
  const resp = await fetch(url, {
    headers: { Authorization: `KakaoAK ${restKey}` },
    signal: AbortSignal.timeout(4500)
  }).catch(() => null);
  if (!resp || !resp.ok) return [];
  const data = await resp.json().catch(() => null);
  return Array.isArray(data?.documents) ? data.documents.map((d) => String(d?.url || '')).filter(Boolean) : [];
}

async function searchPublicInstagram(query,industry,postsOnly=false) {
  const profiles=new Set(), posts=new Set();
  const collectUrl = (rawUrl) => {
    const m = /^https:\/\/(?:www\.)?instagram\.com\/([^"'?#\s<>]*)/i.exec(String(rawUrl || ''));
    if (!m) return;
    const path = m[1];
    const permalink = /^(?:[\w.]+\/)?(p|reels?)\/([\w-]{5,20})\/?$/i.exec(path);
    if (permalink) { posts.add('https://www.instagram.com/' + (permalink[1] === 'p' ? 'p' : 'reel') + '/' + permalink[2] + '/'); return; }
    const profile = /^([\w.]{1,30})(?:\/reels)?\/?$/i.exec(path);
    if (profile && !/^(p|reels?|explore|accounts|stories|about|developer|tv|directory)$/i.test(profile[1])) profiles.add(profile[1].toLowerCase());
  };

  // 1순위: 카카오 다음 웹 공식 API (차단 없음 · 빠름)
  const kakaoUrls = await discoverInstagramUrlsViaKakao(query);
  kakaoUrls.forEach(collectUrl);

  // 2순위: 후보가 부족하면 네이버 웹 검색으로 보강
  if (posts.size + profiles.size < 4) {
    try {
      const search=new URL('https://search.naver.com/search.naver');
      search.search=new URLSearchParams({where:'web',query:'site:instagram.com '+query.slice(0,120)});
      const response=await fetch(search,{redirect:'error',signal:AbortSignal.timeout(3500)});
      if (response.ok) {
        const html=await response.text();
        for (const match of html.matchAll(/href=["'](https:\/\/(?:www\.)?instagram\.com\/[^"'?#\s<>]*)/gi)) {
          collectUrl(match[1]);
        }
      }
    } catch (_) {
      if (!posts.size && !profiles.size) throw Error('discovery_unavailable');
    }
  }
  const fromProfiles=async handle=>{
    const data=(await readEmbed(handle+'/embed/')).context;
    if (data?.username?.toLowerCase()!==handle) return [];
    return (data.graphql_media||[]).slice(0,9).map(row=>toItem(row.shortcode_media)).filter(Boolean);
  };
  const groups=await Promise.allSettled([...Array.from(posts).slice(0,5).map(publicInstagramPost),...Array.from(profiles).slice(0,5).map(fromProfiles)]);
  if (groups.length && groups.every(v=>v.status==='rejected')) throw Error('instagram_unavailable');
  const unique=new Map();
  for (const group of groups) if(group.status==='fulfilled') for(const p of group.value) {
    if((!postsOnly || isPersonalFeedPost(p)) && domesticPost(p,industry,query) && findPosts([p],query,'all').length) unique.set(p.videoId,p);
  }
  const verified=await Promise.all([...unique.values()].slice(0,12).map(async candidate=>{
    const [detail]=await publicInstagramPost(candidate.url).catch(()=>[]);
    if (!detail) return null;
    const post={...detail,countryCode:detail.countryCode || candidate.countryCode,postedAt:detail.postedAt || candidate.postedAt};
    for (const key of ['likes','plays','comments']) post.stats[key] ??= candidate.stats[key];
    return domesticPost(post,industry,query) && findPosts([{...post,industry:industry==='all'?undefined:industry}],query,'all').length ? post : null;
  }));
  return findPosts(verified.filter(Boolean),query,'all');
}
module.exports={personalSources,coauthorHandles,isPersonalFeedPost,isEntertainmentPost,mediaKind,isFeedPost,popularitySources,searchPublicInstagram,readEmbed,accounts,sectors,publicInstagramPost,readAccount,findPosts,domesticPost,locationCountry,isPromotional};
