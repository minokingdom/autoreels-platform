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
const salesAccounts = new Set([
  'bmw_korea','hyundai_kor','kia.kor','porsche.korea','mercedesbenzkr','starbuckskorea','ediya.coffee','theventi_official','paikscoffee_official',
  'oliveyoung_official','jennyhousepr','zigbang','dabang_app','megastudy_insta','andar_kr','xexymix','musinsa.official','29cm.official','wconceptkorea','ikeakr','hanssem_official'
]);
function isPromotional(post) {
  if (post.is_paid_partnership || post.isPaidPartnership || post.is_sponsored || post.isSponsored || post.is_ad || post.isAd ||
      post.edge_media_to_sponsor_user?.edges?.length || post.sponsors?.length || post.paidPartnership) return true;
  const author = post.ownerUsername || post.owner?.username || post.author || '';
  if (salesAccounts.has(String(author).replace(/^@/,'').toLowerCase())) return true;
  const text = String(post.caption?.text || post.caption || post.edge_media_to_caption?.edges?.[0]?.node?.text || post.fullCaption || post.title || '')
    .normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g,'');
  if (/#\s*(?:광고|협찬|초대|제작지원|브랜드지원|제품제공|단순제공|원고료|체험단|공구|유료광고|이벤트|세일|ad(?:vert|s)?\b|sponsored\b|gifted\b|giveaway\b|event\b)/iu.test(text)) return true;
  return /유료\s*(?:광고|파트너십)|업체(?:로)?부터.{0,20}제공|(?:제품|상품|원고료|제작비|서비스)\s*(?:을|를)?\s*(?:무상으로\s*)?제공\s*받|협찬\s*(?:받|제공)|파트너스\s*활동|수수료를?\s*(?:제공|받)|광고주|paid\s+partnership|sponsored\s+by|affiliate\s+link|promo\s+code|브랜드\s*앰(?:버|배)서더|제작\s*지원|프로필\s*링크.{0,18}(?:구매|신청|예약)|광고\s*[|｜:：]|프로모션|공동\s*구매|할인\s*(?:코드|쿠폰|혜택|행사)|특가|경품|증정|무료\s*체험|사전\s*(?:예약|구매)|(?:구매|예약|주문|쇼핑)\s*(?:하기|링크|하세요)|신제품\s*출시|댓글\s*이벤트|(?:추첨|선착순).{0,35}(?:선물|드립|제공)|(?:세일|할인)\s*(?:기간|시작|중|혜택)|\d+\s*%\s*(?:할인|OFF)/iu.test(text);
}
const domesticIndustries = new Map(Object.entries(accounts).flatMap(([industry, handles]) => handles.map(handle => [handle, industry])));
const sectorTerms = {
  auto:'자동차 신차 중고차 차량 시승 출고 전기차', restaurant:'음식점 맛집 식당 외식 맛집추천', cafe:'카페 커피 라떼 바리스타 디저트카페',
  beauty:'뷰티 미용 화장품 스킨케어 메이크업 헤어 네일', realestate:'부동산 아파트 청약 분양 매물', academy:'학원 공부법 수능 내신 입시',
  clinic:'병원 진료 의사 치료 질병 건강정보', fitness:'헬스 운동 피트니스 필라테스 오운완', shop:'쇼핑 패션 소매 데일리룩 코디',
  interior:'인테리어 가구 리모델링 집꾸미기'
};
function domesticPost(post, industry = 'all') {
  const handle = String(post.author || '').replace(/^@/,'').trim().toLowerCase();
  const known = domesticIndustries.get(handle);
  const country = String(post.countryCode || '').trim().toUpperCase();
  if (country && !['KR','KOR','KOREA, REPUBLIC OF','REPUBLIC OF KOREA','SOUTH KOREA','대한민국'].includes(country)) return false;
  if (!known && !country) return false;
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
  if (known) return known === industry;
  const words = sectorTerms[industry];
  const text = (post.fullCaption || post.title || '').normalize('NFKC');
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
function toItem(post) {
  if (!post || isPromotional(post) || !/^[\w-]{5,20}$/.test(post.shortcode || '')) return null;
  const caption = String(post.edge_media_to_caption?.edges?.[0]?.node?.text || '').replace(/[\u2800\u200b]/g,'').trim();
  const author = post.owner?.username || 'Instagram';
  return {
    videoId:post.shortcode, platform:'instagram', author, url:'https://www.instagram.com/' + (post.is_video?'reel':'p') + '/' + post.shortcode + '/',
    title:caption.split('\n').map(s=>s.trim()).find(Boolean)?.slice(0,90) || '@' + author + ' 게시물', fullCaption:caption.slice(0,600),
    countryCode:locationCountry(post.location),
    postedAt:post.taken_at_timestamp ? new Date(post.taken_at_timestamp*1000).toISOString() : null,
    stats:{
      plays:post.like_and_view_counts_disabled ? null : count(post.video_view_count ?? post.video_play_count),
      likes:post.like_and_view_counts_disabled ? null : count(post.edge_media_preview_like?.count ?? post.edge_liked_by?.count),
      comments:post.comments_disabled ? null : count(post.edge_media_to_parent_comment?.count ?? post.edge_media_to_comment?.count)
    }
  };
}
async function publicInstagramPost(input) {
  let url;
  try { url=new URL(input); } catch { return []; }
  const path=/^\/(p|reels?|tv)\/([\w-]+)\/?$/.exec(url.pathname);
  if (!path || !['www.instagram.com','instagram.com'].includes(url.hostname)) return [];
  const context=await readEmbed((path[1]==='reels'?'reel':path[1])+'/'+path[2]+'/embed/captioned/');
  const item=toItem(context.gql_data?.shortcode_media);
  if (!item || item.videoId!==path[2]) return [];
  const labels=[['plays','조회'],['likes','좋아요'],['comments','댓글']].flatMap(([k,label])=>item.stats[k]===null?[]:[label+' '+item.stats[k].toLocaleString('ko-KR')]);
  return [{...item, views:labels.join(' · ') || '공개 지표 미제공'}];
}
async function readAccount(handle) {
  const profile=(await readEmbed(handle+'/embed/')).context;
  if (profile?.username?.toLowerCase() !== handle || !profile.graphql_media?.length) throw Error('profile_unavailable');
  const posts=profile.graphql_media.map(row=>toItem(row.shortcode_media)).filter(p=>p && domesticPost({...p,author:handle}));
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
function findPosts(items, query, industry) {
  const words=query.normalize('NFKC').toLowerCase().replace(/[#@]/g,'').trim().split(/\s+/).filter(Boolean);
  return items.filter(p=>{
    if (industry && industry!=='all' && p.industry!==industry) return false;
    const text=[sectors[p.industry],p.author,p.fullCaption,p.title].join(' ').normalize('NFKC').toLowerCase();
    return words.every(w=>text.includes(w));
  });
}
module.exports={readEmbed,accounts,sectors,publicInstagramPost,readAccount,findPosts,domesticPost,locationCountry,isPromotional};
