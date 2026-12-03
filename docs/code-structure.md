# 화면 코드 구조 (2026-11-14 정리)

예전에는 화면 전체가 `public/index.html` 한 파일(약 1.8MB, 2만 6천 줄)에 들어 있었습니다.
지금은 HTML 뼈대만 `public/studio.html`(주소 `/studio`)에 두고, 스크립트와 CSS는 `public/assets/app/`로 나눴습니다.

| 파일 | 내용 |
|---|---|
| `00-wasm-core.js` | Rust/Wasm 코어 |
| `01-industries.js` | 이징 함수, 업종 설정(10개 업종 문구·프리셋) |
| `02-story-presets.js` | 색 테마, 스토리 아키타입 데이터 |
| `03-campaign-timing.js` | 카마스터별 변주, 영상 길이·컷 길이 |
| `04-audio-engine.js` | 배경음악, AI 성우(TTS), 효과음 |
| `assets/device-voice/` | 로그인 후 선택 설치하는 Supertonic 3 한국어 성우. 모델 파일은 브라우저 Cache Storage에 저장하며, 전용 워커가 컷별 PCM을 만들어 미리보기와 내보내기에 전달합니다. |
| `05-genre-engine.js` | 캔버스 준비, 장르 엔진 |
| `06-design-kit.js` | 디자인 스타일 목록, 디자인 키트, 분류 |
| `07-motion-styles.js` | 모션·인스타 감성 스타일 (`MOTION_ROWS`, `renderMotionFrame`) |
| `07-travel-masks.js` | 여행 레퍼런스의 화면 전환과 제목 렌더 |
| `07-reference-styles.js` | URL 분석 카탈로그 등록·선언형 스타일 렌더 |
| `08-cut-editor.js` | 컷 편집(스티커·필터·그리기) |
| `09-renderer.js` | 한 프레임 그리기(`renderHyperFramesComposition`), 재생 루프 |
| `08-web-photo.js` | 실사진 검색 · 원본 확인 · 선택한 컷에 적용 |
| `10-personal-voice.js` | 성우 선택창에서 본인 음성 녹음·등록·교체·미리듣기·삭제 |
| `10-studio-steps.js` | 오늘의 주제, 단계 진행, 쉬운 모드, 명함 |
| `11-script-presets.js` | AI 대본, 프리셋, 영상 저장, 내장 사진 |
| `12-account-billing-sns.js` | 관리자 모드, 로그인·가입, 구독 결제, 서버 모드, SNS 연결 |
| `app.css`, `readability.css` | 스타일 |

## 규칙
- 원본은 위 14개 파일이고, 배포·로컬 실행·테스트 때 `scripts/build-app.mjs`가 번호 순서대로 이어 붙여 `public/assets/app/app.js` 하나를 만듭니다. `index.html`은 이 `app.js` 하나만 불러옵니다. `app.js`는 자동 생성 파일이라 직접 고치거나 커밋하지 않습니다(.gitignore).
  - 따로따로 불러오면 파일 사이사이에 타이머·Promise가 먼저 실행되어 뒤 파일 함수를 부르다 멈춥니다(2026-11-14 디자인 썸네일이 비던 문제). 그래서 한 덩어리로 합칩니다.
  - 모든 파일이 전역 이름을 공유합니다. `type="module"`·`defer`로 바꾸지 마세요.
- 어떤 파일이 **불러오는 순간** 실행하는 코드에서 뒤 번호 파일의 함수·변수를 쓰면 안 됩니다. (버튼을 누른 뒤나 화면이 다 뜬 뒤 실행되는 코드는 괜찮습니다.)
- `/`의 랜딩은 `public/index.html` 별도 페이지입니다(제작 화면 코드를 받지 않음, AGENTS.md 참고). 루트의 `index.html` 복사본은 없앴습니다. Vercel은 `public/`만 배포합니다. 고칠 곳은 `public/` 아래뿐입니다.

## 검사
- `tests/smoke-render.mjs`: 실제 브라우저로 페이지를 열어 모든 디자인을 5개 업종 × 5개 시점으로 그려 보고, 버튼에 걸린 함수가 모두 있는지, 단계 탭이 열리는지 확인합니다. 오류가 하나라도 있으면 실패합니다.
  - 로컬: `npm i --no-save playwright@1.48.2 && npx playwright install chromium && node tests/smoke-render.mjs`
- GitHub Actions `smoke` 워크플로가 main에 올라올 때마다 같은 검사를 돌립니다.

- 모바일 쇼츠 제작 화면은 `public/assets/shorts/`에 있습니다. 주제 화면에서 열며, 전용 경로에만 브라우저 격리 헤더를 적용합니다. Whisper가 음성을 받아쓰고 MiniLM이 입력 주제와 실제 대사를 기기 안에서 비교합니다. 제목과 자막은 미리보기·MP4가 같은 함수로 그립니다. 저장 확인 시 기존 계정 API에 요청 ID만 보냅니다.
