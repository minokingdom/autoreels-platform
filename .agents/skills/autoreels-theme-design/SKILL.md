---
name: autoreels-theme-design
description: 오토릴스메이커의 9대16 영상 테마를 만들거나 다듬을 때 사진 배치, 정보 위계, 자막 문구와 모션을 함께 검토한다. ‘전체 테마 손봐줘’ 같은 요청에도 사용한다.
---

# 오토릴스 테마 다듬기

먼저 저장소의 AGENTS.md와 docs/design-system.md를 읽고 실제 테마 ID, 그리는 함수, 미리보기 진입점을 찾는다. 같은 사진과 문구로 첫 컷, 전환 중간, 마지막 컷을 비교한다. 전체 대상이면 공통 함수와 별도 렌더러의 적용 범위를 구분한다.

| 관찰한 문제 | 적용할 판단 |
|---|---|
| 사진보다 장식이 먼저 보임 | Unslop 기준으로 반복 배지·무관한 색·홍보 문구를 걷어낸다. 디스크나 접히는 엽서처럼 원본을 알아보게 하는 모양은 살린다. |
| 미리보기 업종이 섞이거나 자막이 흐림 | UI UX Pro Max 기준으로 업종의 실제 사진을 한 이야기로 묶고, 글자와 실제 바탕의 대비를 확인한다. 비트에 움직이는 사진과 읽는 동안의 자막 기준선을 따로 본다. |
| 비교·단계·수치가 한눈에 안 읽힘 | Diagram Design의 정렬과 한 가지 강조색 원칙을 적용한다. 같은 역할의 값은 같은 축에 두고 사진형에는 도식을 덧붙이지 않는다. |
| 예시 자막이 테마 기능을 광고함 | Humanizer 기준으로 사진에 보이는 구체적인 대상이나 행동을 쓴다. 사실·수치·인용과 사용자가 입력한 대본은 보존한다. |

테마를 선택하는 것만으로 사진 카메라·색보정·자막 등장 방식·한글 글꼴이 적용되는지 본다. 편집 메뉴에 효과를 추가한 것만으로 테마 적용을 완료 처리하지 않는다. 같은 테마에서 무관한 전환을 컷마다 순환시키지 않는다. 역재생을 쓰는 테마는 실제 무음 영상 컷의 재생 위치가 줄어드는지 확인하고, 원음이 있는 영상과 자막의 시간 순서를 지킨다.

원본 URL로 새 스타일을 등록할 때는 기존 autoreels-reference-style의 원본 대조 절차를 함께 사용한다. 전체 테마 수정은 scripts/build-app.mjs로 빌드한 뒤 tests/smoke-render.mjs로 등록 디자인을 순회한다. 대표 테마는 같은 시각의 9대16 캔버스를 직접 확인한다. 프레임 렌더 검사와 실제 MP4 재생 검사를 구분해 보고한다.

네 스킬을 로컬에 모두 설치하지 않아도 위 작업을 수행할 수 있다. 세부 판단이 필요하면 해당 원문만 연다. [Unslop · Damir Sokolovsky](https://github.com/heydamir/unslop) · [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) · [Diagram Design](https://github.com/cathrynlavery/diagram-design) · [Humanizer](https://github.com/blader/humanizer)

## 선택한 컷에 실제 움직임이 필요할 때

사진 배치·사선 마스크·접히는 엽서는 기존 캔버스에서 구현한다. 김이 피어오르거나 천이 바람에 움직이는 등 피사체 자체의 움직임이 필요하면 MiniMax I2V를 검토한다. 자막 없는 첫 프레임을 준비하고 자막은 스튜디오가 최종 영상 위에 그리도록 한다.

제작 도구는 `scripts/minimax-i2v.mjs`다. 저장소 루트에서 아래처럼 한 컷을 준비한다. Node와 ffprobe가 필요하다.

```sh
node .agents/skills/autoreels-theme-design/scripts/minimax-i2v.mjs plan --image shot.jpg --prompt "[Static shot] Steam rises gently from the cup."
```

plan은 로컬에서 규격과 프롬프트만 확인한다. 실제 생성 비용이 허용된 경우에만 MINIMAX_API_KEY 환경변수로 같은 명령의 plan을 submit으로 바꾸고 응답의 task_id를 보관한다. 통신이 끊겼을 때 새 작업을 중복 제출하지 않는다. collect --task 작업번호 --out shot.mp4로 조회하고, 진행 중이면 같은 번호로 다시 조회한다. 받은 MP4를 스튜디오의 해당 컷 영상 소스로 넣고 원본 피사체, 9대16 크롭, 자막 기준선과 컷 끝을 확인한다. [MiniMax 이미지→영상 API](https://platform.minimax.io/docs/api-reference/video-generation-i2v)
