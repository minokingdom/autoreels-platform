'use strict';

// 공개 프로필의 최근 게시물과 릴스에 실제로 표시되는 반응 수치만 보관한다.
const accounts = {
  "auto": [
    "bmw_korea",
    "hyundai",
    "kia.worldwide",
    "porsche.korea",
    "mercedesbenzkr"
  ],
  "restaurant": [
    "diningcode",
    "blueribbonsurvey",
    "siksinhot"
  ],
  "cafe": [
    "starbuckskorea",
    "ediya.coffee",
    "theventi_official",
    "paikscoffee_official"
  ],
  "beauty": [
    "oliveyoung_official",
    "jennyhousepr"
  ],
  "realestate": [
    "zigbang",
    "dabang_app"
  ],
  "academy": [
    "ebsstory",
    "megastudy_insta"
  ],
  "clinic": [
    "koreadca",
    "mayoclinic",
    "who"
  ],
  "fitness": [
    "gymshark",
    "andar_kr",
    "xexymix"
  ],
  "shop": [
    "musinsa.official",
    "29cm.official",
    "wconceptkorea"
  ],
  "interior": [
    "todayhouse",
    "ikeakr",
    "hanssem_official"
  ]
};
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
function toItem(post) {
  if (!post || !/^[\w-]{5,20}$/.test(post.shortcode || '')) return null;
  const caption = String(post.edge_media_to_caption?.edges?.[0]?.node?.text || '').replace(/[\u2800\u200b]/g,'').trim();
  const author = post.owner?.username || 'Instagram';
  return {
    videoId:post.shortcode, platform:'instagram', author, url:'https://www.instagram.com/' + (post.is_video?'reel':'p') + '/' + post.shortcode + '/',
    title:caption.split('\n').map(s=>s.trim()).find(Boolean)?.slice(0,90) || '@' + author + ' 게시물', fullCaption:caption.slice(0,600),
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
  const posts=profile.graphql_media.map(row=>toItem(row.shortcode_media)).filter(Boolean);
  await Promise.all(posts.map(async post => {
    if (post.url.includes('/reel/') && post.stats.plays===null) {
      const [detail]=await publicInstagramPost(post.url).catch(()=>[]);
      if (detail) post.stats=detail.stats;
    }
  }));
  return posts;
}
function findPosts(items, query, industry) {
  const words=query.normalize('NFKC').toLowerCase().replace(/[#@]/g,'').trim().split(/\s+/).filter(Boolean);
  return items.filter(p=>{
    if (industry && industry!=='all' && p.industry!==industry) return false;
    const text=[sectors[p.industry],p.author,p.fullCaption,p.title].join(' ').normalize('NFKC').toLowerCase();
    return words.every(w=>text.includes(w));
  });
}
module.exports={accounts,sectors,publicInstagramPost,readAccount,findPosts};
