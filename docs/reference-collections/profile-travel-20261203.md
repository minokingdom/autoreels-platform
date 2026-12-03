# 인스타그램 여행 모션 수집

@rasooliarts 공개 프로필의 게시물 탭과 릴스 탭을 함께 확인했다. 같은 릴스는 게시물 ID로 합쳤다. 첫 행은 사용자가 별도로 지정한 @justcreate_1의 릴스다. 동일 계정을 다시 수집할 때 아래 원본과 기존 테마를 먼저 대조한다.

| 테마 | 관찰한 구성을 세로로 적용한 방식 | 원본 |
| --- | --- | --- |
| 여행 필름 오프닝 | 가느다란 가로 창이 열리고 여러 사진을 짧게 훑은 뒤 첫 문구가 화면 중앙에 남습니다. | [DgC3NGWOiS0](https://www.instagram.com/reel/DgC3NGWOiS0/) |
| 컬러 슬랫 | 색을 입힌 사선 띠들이 시차를 두고 열리며 한 장의 사진으로 이어집니다. | [DgSYvyGyxdJ](https://www.instagram.com/reel/DgSYvyGyxdJ/) · [DgFOLDYpNE1](https://www.instagram.com/reel/DgFOLDYpNE1/) |
| 회전 부채 | 화면 중앙의 한 점을 축으로 사진 조각이 회전하며 다음 장면을 펼칩니다. | [DgFqzJBq36U](https://www.instagram.com/reel/DgFqzJBq36U/) |
| 미러 셰브런 | 반사된 사진의 사선이 화살촉처럼 맞물렸다가 원래 구도로 펴집니다. | [DgImLlixGOs](https://www.instagram.com/reel/DgImLlixGOs/) |
| 원형 필름띠 | 원형 사진 창들이 줄지어 지나가고 가운데 창이 세로 화면을 채웁니다. | [DgMyuI2OXQZ](https://www.instagram.com/reel/DgMyuI2OXQZ/) |
| 다섯 개의 렌즈 | 다섯 원형 창에 서로 다른 사진이 나타나고 중앙의 사진이 세로로 열립니다. | [DgR74ivOOkY](https://www.instagram.com/reel/DgR74ivOOkY/) |
| 포커스 스택 | 부드럽게 흐린 배경 위로 선명한 사진 프레임이 겹쳐지며 화면을 채웁니다. | [DgZp90dSo3r](https://www.instagram.com/reel/DgZp90dSo3r/) |
| 한 글자 한 컷 | 작은 사진과 제목의 글자가 한 칸씩 켜진 뒤 전체 사진으로 전환됩니다. | [DNdK99Vuo5d](https://www.instagram.com/reel/DNdK99Vuo5d/) |
| 레터 트립 | 첫 문구의 글자 안에 사진이 비치고, 가로 사진 띠가 열리며 전체 장면으로 이어집니다. | [DM6-tjwKOck](https://www.instagram.com/reel/DM6-tjwKOck/) |

그 밖의 공개 게시물 중 DgccumWBek9, DgHRzUIh1Bc, DgFtxUZqxBc는 각각 네 컷 프리즘, 사선 풍경, 비트 마스크에 등록돼 있다. DKpgB6zqitt의 마름모 배열은 기존 시티 다이아 컷과 겹친다. 공동 게시물 DgcX93ASnUK와 DgXywM_SX5P는 피사체를 따로 오리거나 추적하는 편집 과정을 보여줘 사진만으로 재현 가능한 이번 테마에서 제외했다.

대사 자막은 나레이션 문장 시각에 맞춰 사진 전환·꾸밈이 끝난 뒤 하단에 고정해 그린다. 전환의 바탕은 직전 컷 사진을 직접 사용한다. 도입부의 시각 효과에 쓰는 제목은 프로젝트 훅이며 자막과 구분한다. 자막 편집에서 지정한 위치·크기와 명시적으로 고른 글자 애니메이션은 유지한다. 회귀 검사 명령은 node tests/travel-subtitle-browser.mjs 이다.
