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

// 원본 표지와 지정한 본문 장을 직접 대조한 게시물만 등록합니다. 장 번호는 1부터 시작합니다.
const visualStudies = new Map([
  ['CpgwWZkPNdE', {author:'ees_ppt', slide:6, title:'글자 자체를 그림으로 쓰는 표지', note:'표지의 획이 아래로 녹아내립니다. 6장에서는 두 연도를 다른 굵기로 조판해 시간의 차이를 보여줍니다.'}],
  ['DgH6wKTGqSy', {author:'ppt_hunter', slide:5, title:'같은 내용을 좌우로 맞춘 비교판', note:'검은 표지에 녹색과 노란색 제목을 얹고, 본문은 흰 바탕으로 전환합니다. 5장은 같은 표를 좌우에 놓아 강조색의 차이가 보입니다.'}],
  ['DgJ3WksIKiC', {author:'again_gangneung', slide:5, title:'대표 사진과 작은 사진을 겹친 장소 카드', note:'표지는 음식 사진 하단에 흰색·노란색 제목을 모았습니다. 5장은 국수를 크게 채우고 오른쪽 아래에 매장 사진을 작게 겹칩니다.'}],
  ['DgE3ajuIExm', {author:'book_withppt', slide:2, title:'대각선 표지에서 두 줄 목록으로', note:'표지에서는 책 네 권을 기울이고 중앙에 검은 제목 띠를 놓았습니다. 2장부터는 왼쪽 책 표지와 오른쪽 소개문을 두 줄로 맞춥니다.'}],
  ['DgSMmu3mmca', {author:'gbb_mom', slide:2, title:'어두운 여백으로 책 한 권에 집중시키기', note:'따뜻한 조명 사진 아래에 흰 제목을 두고 권수만 주황색으로 강조합니다. 2장은 책 한 권을 위에 띄우고 제목과 짧은 소개를 가운데 정렬합니다.'}],
  ['CoT8fb7vl_t', {author:'ees_ppt', slide:4, title:'배경색을 바꿔 같은 로고 비교하기', note:'표지는 여섯 색을 두 줄로 정리합니다. 4장은 넓은 연파랑 여백 가운데 작은 버터색 로고만 남겨 두 색의 조합을 보여줍니다.'}],
  ['DgSG1o3n5lE', {author:'ppt_hunter', slide:4, title:'표지는 촘촘하게, 설명은 여백을 넓게', note:'검은 표지 아래에 입체 아이콘을 겹쳐 쌓았습니다. 4장은 흰 바탕 중앙에 도식 하나를 놓고 위에는 제목, 아래에는 설명을 둡니다.'}],
  ['DgYy5GrIwCy', {author:'hamgogo_travel', slide:2, title:'사진 속 빈자리를 제목 자리로', note:'표지에서는 소파 위 밝은 창가에 검은 제목을 올립니다. 2장에서도 화면 위쪽을 글에 내주고 아래쪽에 아이와 책을 배치합니다.'}],
]);

module.exports={reviewed,eligible,discoverSeries,visualStudies};
