'use strict';

const { readEmbed, readAccount, publicInstagramPost, domesticPost, isPersonalFeedPost } = require('./instagram-popular.cjs');

// 표지, 본문 두 장 이상, 마지막 장을 확인한 개인 창작자의 카드뉴스.
const reviewed = [
  ['DgJ3WksIKiC','again_gangneung','강릉 현지인이 고른 시내 골목 여행지 5곳',9],
  ['DgKuVeRkwCF','leeja5139','해변에서 숲길까지, 태안 여행지 5곳',10],
  ['DgNAzWuE6gW','hamgogo_travel','초등 남매와 여행 회비·용돈을 관리하는 방법',20],
  ['DgVOtiBIyB6','hamgogo_travel','두 아이를 키우며 13년 동안 지킨 가족 생활 습관',20],
  ['DgSMmu3mmca','gbb_mom','밤새 읽고 싶어지는 소설 5권',6],
  ['DgE3ajuIExm','book_withppt','긴 밤에 읽기 좋은 소설 네 권',3],
  ['DfzNtBRE13v','salrim_story','아욱 손질부터 시작하는 가을 아욱국',20],
  ['C5P_lg6R2X_','eoyeon_d','잘나가는 브랜드는 고객을 어떻게 주인공으로 만들까',7],
  ['C5GrX3qvbty','eoyeon_d','사례로 보는 2024 디자인 트렌드',8],
  ['CpgwWZkPNdE','ees_ppt','기온에 따라 녹는 글꼴로 보는 기후위기',10],
  ['CpMykTFPl0w','ees_ppt','구글·핀터레스트에서 원하는 분위기의 사진 찾기',10],
  ['ComTBh1v8zG','ees_ppt','PPT로 부드러운 그라데이션 배경 만들기',10],
  ['CoT8fb7vl_t','ees_ppt','버터색과 파란색을 조합하는 법',7],
  ['CeVxCWyvzHa','ees_ppt','처음 마케팅 공모전에 도전하는 사람을 위한 가이드',10],
  ['DgSG1o3n5lE','ppt_hunter','발표용 AI 이미지 여러 장을 한 번에 만드는 법',7],
  ['DgMJTh7CeIx','ppt_hunter','모션그래픽 레퍼런스와 프롬프트 찾는 법',8],
  ['DgH6wKTGqSy','ppt_hunter','전후 예시로 보는 PPT 디자인 기본기 7가지',9],
  ['DgE8BLMIRNm','ppt_hunter','클로드 코드 처음 설정하는 6단계',9]
];

function eligible(post) {
  return post?.mediaKind==='carousel' && post.slideCount>=3 && isPersonalFeedPost(post) && domesticPost(post) &&
    !/(?:프로필\s*링크|댓글.{0,15}(?:남겨\s*주|남기면|보내드)|공구|예약판매|#체험단)/u.test(post.fullCaption || '');
}

// 피피티사냥꾼의 설명 카드에는 흰 여백 안에 반전 제목 띠가 있다.
// 서로 다른 두 본문 장에서 확인한다. 표지나 캡션만으로 판정하지 않는다.
async function hasSeriesLayout(slide) {
  if (!slide) return false;
  const resource=slide.display_resources?.find(r=>r.config_width===320 && r.config_height>320);
  if (!resource) return false;
  const url=new URL(resource.src);
  if (url.protocol!=='https:' || !/\.(?:cdninstagram\.com|fbcdn\.net)$/i.test(url.hostname)) return false;
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(4500)});
  if(!response.ok) return false;
  const bytes=Buffer.from(await response.arrayBuffer());
  if(bytes.length<2 || bytes.length>500000 || bytes.readUInt16BE(0)!==0xffd8) return false;
  const {Resvg}=require('@resvg/resvg-js');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><image width="48" height="48" preserveAspectRatio="none" href="data:image/jpeg;base64,'+bytes.toString('base64')+'"/></svg>';
  const pixels=new Resvg(svg).render().pixels;
  function row(y,dark) {
    let count=0;
    for(let x=2;x<46;x++) {
      const i=4*(y*48+x);
      const brightness=(pixels[i]+pixels[i+1]+pixels[i+2])/3;
      if(dark ? brightness<90 : brightness>225) count++;
    }
    return count;
  }
  return row(1,false)>=40 && row(3,true)>=37 && row(4,true)>=10 && row(6,true)>=37 && row(7,false)>=38;
}

async function discoverSeries(skip) {
  const author='ppt_hunter';
  const recent=await readAccount(author,true);
  const candidates=recent.filter(p=>!skip.has(p.videoId) && p.author===author && p.mediaKind==='carousel' &&
    /(?:방법|꿀팁|단계|기본기|프롬프트|만드는\s*법|세팅법)/u.test(p.fullCaption));
  const rows=await Promise.allSettled(candidates.map(async p=>{
    const [detail]=await publicInstagramPost(p.url);
    if(!eligible(detail) || detail.author!==author) return null;
    const media=(await readEmbed('p/'+detail.videoId+'/embed/captioned/')).gql_data?.shortcode_media;
    const slides=media?.edge_sidecar_to_children?.edges;
    if(media?.shortcode!==detail.videoId || !slides || slides.length!==detail.slideCount) return null;
    const checks=await Promise.all([1,Math.max(2,Math.floor(slides.length/2))].map(i=>hasSeriesLayout(slides[i]?.node)));
    return checks.every(Boolean) ? {...detail,cardSlides:slides.length} : null;
  }));
  return rows.flatMap(row=>row.status==='fulfilled' && row.value ? [row.value] : []);
}

module.exports={reviewed,eligible,discoverSeries};
