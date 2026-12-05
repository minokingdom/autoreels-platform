// AutoReels — 10-studio-steps.js  (public/index.html 에서 나눔. 일반 <script> 로 순서대로 불러오며 전역 이름을 공유함)
    // 스튜디오 우측 단계 탭 전환 (대본 · 사진 · 사운드 · 명함 · 발행)
    // ==========================================================================
    // ★ 오늘의 주제: 처음에 막막하지 않게 "오늘 무엇을 올릴지"부터 고름
    //   - 요일·계절·시간대·다가오는 기념일(21일 안) + 그날 인기 키워드(/api/trends)를 AI에 넘겨 주제 6개를 받음
    //   - 같은 날·같은 업종은 브라우저에 저장해 다시 묻지 않음 ([다른 주제 보기]는 새로 받음)
    //   - AI가 실패하면 날짜로 만든 기본 주제를 보여 줌
    //   - 주제를 고르면 그 주제로 AI 대본 3안을 바로 만듦
    // ==========================================================================
    const AR_KO_WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
    function arNthWeekday(y, m, weekday, n) { // m: 0~11, n번째 weekday(0=일)
      const d = new Date(y, m, 1);
      const shift = (weekday - d.getDay() + 7) % 7;
      return new Date(y, m, 1 + shift + (n - 1) * 7);
    }
    function arUpcomingEvents(now) {
      const y = now.getFullYear();
      const fixed = [[0, 1, '새해'], [1, 14, '발렌타인데이'], [2, 1, '삼일절'], [2, 14, '화이트데이'], [4, 5, '어린이날'], [4, 8, '어버이날'],
        [4, 15, '스승의 날'], [5, 6, '현충일'], [7, 15, '광복절'], [9, 3, '개천절'], [9, 9, '한글날'], [9, 31, '핼러윈'], [10, 11, '빼빼로데이'],
        [11, 24, '크리스마스이브'], [11, 25, '크리스마스'], [11, 31, '연말']];
      const lunar = { 2026: [[1, 17, '설날'], [8, 25, '추석']], 2027: [[1, 7, '설날'], [8, 15, '추석']], 2028: [[0, 27, '설날'], [9, 3, '추석']] };
      const list = [];
      [y, y + 1].forEach((yy) => {
        fixed.forEach(([m, d, n]) => list.push([new Date(yy, m, d), n]));
        (lunar[yy] || []).forEach(([m, d, n]) => list.push([new Date(yy, m, d), n]));
        // 교육부 수능 시행일 발표(보도자료 100526, 103512, 106921). 미발표 연도는 추정하지 않습니다.
        const examDay = { 2026: 19, 2027: 18, 2028: 16 }[yy];
        if (examDay) list.push([new Date(yy, 10, examDay), '수능']);
        const thanksgiving = arNthWeekday(yy, 10, 4, 4);
        list.push([new Date(yy, 10, thanksgiving.getDate() + 1), '블랙프라이데이']);
      });
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return list
        .map(([d, n]) => ({ name: n, days: Math.round((d - today) / 86400000) }))
        .filter((e) => e.days >= 0 && e.days <= 21)
        .sort((a, b) => a.days - b.days)
        .map((e) => (e.days === 0 ? `오늘 ${e.name}` : `${e.name} D-${e.days}`));
    }
    function arDateContext() {
      const now = new Date();
      const m = now.getMonth() + 1;
      const h = now.getHours();
      return {
        dateKey: `${now.getFullYear()}-${String(m).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
        dateStr: `${m}월 ${now.getDate()}일`,
        weekday: AR_KO_WEEKDAYS[now.getDay()],
        weekend: now.getDay() === 0 || now.getDay() === 6,
        season: m >= 3 && m <= 5 ? '봄' : m >= 6 && m <= 8 ? '여름' : m >= 9 && m <= 11 ? '가을' : '겨울',
        timeOfDay: h < 11 ? '오전' : h < 14 ? '점심' : h < 18 ? '오후' : '저녁',
        events: arUpcomingEvents(now)
      };
    }
    function arFallbackTopics(dc) {
      return arStoreTopicIdeas(IND.key, IND.product || '상품', '', dc.dateKey);
    }
    let arTopicsLoading = 0;
    let arLastTopicProduct;
    function arTopicProductKey() {
      return JSON.stringify([IND.key, ...(arHasEnteredVehicle() ? [campaign.vehicle.trim(), campaign.discount, campaign.discountNum] : [])]);
    }
    // 주제는 한 화면에 5개씩만 (나머지는 다음 페이지)
    const AR_TOPICS_PER_PAGE = 5;
    let arTopicPage = 0;
    function arTopicGoPage(n) {
      const topics = window.__arTopics || [];
      const pages = Math.max(1, Math.ceil(topics.length / AR_TOPICS_PER_PAGE));
      arTopicPage = Math.max(0, Math.min(pages - 1, n));
      arRenderTopics(topics, null, true);
      const box = document.getElementById('topicCards');
      if (box && box.getBoundingClientRect().top < 120) window.scrollTo({ top: Math.max(0, box.getBoundingClientRect().top + window.scrollY - 170), behavior: 'smooth' });
    }
    function arPickFallbackTopicPhoto(indKey, idx) {
      const k = indKey && indKey !== 'undefined' ? indKey : 'auto';
      const slot = ((idx % 10) + 1);
      return `/assets/scenes/${k}/${slot}.jpg`;
    }
    async function arDownscaleSquareIcon(dataUrl) {
      return new Promise((resolve) => {
        const raw = new Image();
        raw.onload = () => {
          try {
            const size = 160;
            const sw = raw.naturalWidth || size;
            const sh = raw.naturalHeight || size;
            const crop = Math.min(sw, sh);
            const sx = Math.floor((sw - crop) / 2);
            const sy = Math.floor((sh - crop) / 2);
            const cv = document.createElement('canvas');
            cv.width = size;
            cv.height = size;
            cv.getContext('2d').drawImage(raw, sx, sy, crop, crop, 0, 0, size, size);
            resolve(cv.toDataURL('image/jpeg', 0.84));
          } catch (e) { resolve(dataUrl); }
        };
        raw.onerror = () => resolve(dataUrl);
        raw.src = dataUrl;
      });
    }
    let arTopicIconJob = 0;
    async function arHydrateTopicIcons(topics, cacheKey, serverUpdatedAt) {
      if (!arCanUseAi()) return;
      if (!Array.isArray(topics) || !topics.length || !window.location.protocol.startsWith('http')) return;
      const missing = topics.map((t, i) => ({ t, i })).filter(({ t }) => t && !t.iconUrl);
      if (!missing.length) return;
      const jobId = ++arTopicIconJob;
      try {
        const th = typeof arBuildThemeContextForImages === 'function' ? arBuildThemeContextForImages() : {};
        const pRes = await fetch('/api/generate-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'scene-prompts',
            isIcon: true,
            industry: IND.key,
            industryInfo: { name: IND.name },
            themeInfo: th,
            topicsList: missing.map(({ t }) => ({ title: t.title, why: t.why })),
            count: missing.length
          })
        });
        const pj = await pRes.json().catch(() => ({}));
        if (jobId !== arTopicIconJob || !pRes.ok || !pj.ok || !Array.isArray(pj.prompts)) return;

        // 현재 보이는 1페이지(처음 5개)부터 먼저 생성 후 나머지 병렬 생성
        const ordered = missing.map((m, k) => ({ ...m, prompt: pj.prompts[k] })).filter((x) => x.prompt);
        const runBatch = async (batch) => {
          await Promise.all(batch.map(async ({ t, i, prompt }) => {
            try {
              const ir = await fetch('/api/generate-script', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: 'scene-image', imagePrompt: prompt, index: i, aspectRatio: '1:1', industry: IND.key })
              });
              const ij = await ir.json().catch(() => ({}));
              if (jobId !== arTopicIconJob || !ir.ok || !ij.ok || !ij.image || !ij.image.dataUrl) return;
              const iconUrl = await arDownscaleSquareIcon(ij.image.dataUrl);
              if (jobId !== arTopicIconJob) return;
              t.iconUrl = iconUrl;
              const imgEl = document.querySelector(`#topicCards [data-topic-idx="${i}"] .bgm-cover img`);
              if (imgEl) imgEl.src = iconUrl;
              arSyncProductRows();
            } catch (e) {}
          }));
          if (jobId === arTopicIconJob && cacheKey) {
            try {
              localStorage.setItem(cacheKey, JSON.stringify({ topics, at: Date.now(), trendsAt: serverUpdatedAt || '' }));
            } catch (e) {}
          }
        };
        await runBatch(ordered.slice(0, 5));
        if (ordered.length > 5 && jobId === arTopicIconJob) await runBatch(ordered.slice(5));
      } catch (e) {}
    }

    function arRenderTopics(topics, statusText, keepPage, cacheInfo) {
      const box = document.getElementById('topicCards');
      if (!box) return;
      if (!keepPage) arTopicPage = 0;
      window.__arTopics = topics;
      const esc = (v) => String(v || '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
      const pages = Math.max(1, Math.ceil(topics.length / AR_TOPICS_PER_PAGE));
      const from = arTopicPage * AR_TOPICS_PER_PAGE;
      const pager = pages > 1 ? `
        <div class="topic-pager">
          <button type="button" onclick="arTopicGoPage(${arTopicPage - 1})" ${arTopicPage === 0 ? 'disabled' : ''}>← 이전</button>
          <span>${arTopicPage + 1} / ${pages}</span>
          <button type="button" onclick="arTopicGoPage(${arTopicPage + 1})" ${arTopicPage >= pages - 1 ? 'disabled' : ''}>다음 주제 →</button>
        </div>` : '';
      const curTopic = window.arTodayTopic && window.arTodayTopic.title;
      const indKey = typeof IND !== 'undefined' && IND.key ? IND.key : 'auto';
      box.innerHTML = topics.slice(from, from + AR_TOPICS_PER_PAGE).map((t, k) => ({ t, i: from + k })).map(({ t, i }) => {
        const fallback = indKey === 'personal' ? '' : `/assets/topics/${indKey}/${(i % 10) + 1}.jpg`;
        const imgSrc = t.iconUrl || fallback;
        const cover = imgSrc ? `<span class="bgm-cover overflow-hidden"><img src="${esc(imgSrc)}" data-fallback="${esc(fallback)}" alt="" loading="lazy" /></span>` : '';
        return `
        <button type="button" data-topic-idx="${i}" class="bgm-row topic-row ${curTopic === t.title ? 'on' : ''}">
          ${cover}
          <span class="bgm-row-txt"><strong>${esc(t.title)}</strong><small><b>${esc(t.why)}</b>${t.prompt && !t.filmingIdea ? ' · ' + esc(t.prompt) : ''}</small></span>
          <span class="bgm-row-state">${curTopic === t.title ? '✓' : '›'}</span>        </button>`;
      }).join('') + pager;
      box.querySelectorAll('img[data-fallback]').forEach(img => {
        img.addEventListener('error', () => {
          if (img.getAttribute('src') !== img.dataset.fallback) img.src = img.dataset.fallback;
        }, { once: true });
      });
      arSyncProductRows();
      const st = document.getElementById('topicStatus');
      if (st && statusText !== null) st.textContent = statusText || '';
      if (cacheInfo && cacheInfo.hydrate) {
        arHydrateTopicIcons(topics, cacheInfo.cacheKey, cacheInfo.serverUpdatedAt);
      }
    }
    function arStoreTopicOrder(topics, previous) {
      const first = topics.findIndex(t => t.title === previous[0]);
      const offset = first < 0 ? 0 : (first + AR_TOPICS_PER_PAGE) % topics.length;
      return topics.slice(offset).concat(topics.slice(0, offset));
    }
    function arStoreTopicIdeas(industry, subject, detail, dateKey) {
      const angles = {
        restaurant: ['첫입에 어떤 맛일까?', '음식이 상에 오르기 직전', '한 접시에 얼마나 담길까?'],
        cafe: ['처음 맛보면 어떤 느낌일까?', '주문하면 어떻게 나올까?', '테이블에서 본 실제 크기'],
        auto: ['운전석에 앉으면 보이는 것', '뒷자리에 직접 앉아보기', '트렁크 입구부터 안쪽까지'],
        beauty: ['상담할 때 보여줄 사진', '시작 전 원하는 느낌 전하기', '집에서 관리할 때 물어볼 점'],
        clinic: ['처음 내원할 때 챙길 것', '접수할 때 무엇을 물어볼까?', '상담 전에 적어둘 질문'],
        fitness: ['첫날 어떤 복장으로 갈까?', '첫 동작을 시작하는 장면', '내 수준을 어떻게 말할까?'],
        academy: ['첫 수업 전에 묻고 싶은 것', '한 문제를 함께 푸는 과정', '수업 자료 한 장 들여다보기'],
        interior: ['샘플을 빛에 비춰 보면?', '시공 전에 재어 볼 곳', '마감 가까이 들여다보기'],
        realestate: ['현장에서 먼저 확인할 곳', '방문 전에 준비할 질문', '현관에서 안쪽까지 걸어보기'],
        shop: ['손에 들면 어떤 크기일까?', '가까이서 보는 소재와 마감', '실제로 사용하는 한 장면']
      };
      const questions = [...(angles[industry] || []), '처음이라면 어디부터 볼까?', '사진 한 장에 담기 어려운 부분',
        '결정하기 전에 묻고 싶은 한 가지', '직접 볼 때 확인할 점', '손님 눈높이에서 본 첫 장면',
        '두 가지 선택지를 비교하는 법', '방문 전에 미리 알아둘 점'];
      const shots = ['손님이 가장 먼저 볼 부분을 가까이 담기', '준비하거나 설명하는 손동작 담기', '손님 자리에서 보이는 모습 담기',
        '처음 온 손님의 시선으로 시작하기', '사진에서 잘 안 보이는 곳을 가까이 찍기', '질문 하나에 짧게 답하기',
        '눈으로 확인할 부분을 짚어 주기', '입구에서부터 손님 시선 따라가기', '같은 기준으로 차이를 설명하기', '방문 전 알아둘 내용 하나 알려주기'];
      const cards = questions.map((question, i) => ({
        title: subject + ' · ' + question,
        filmingIdea: true,
        why: shots[i],
        prompt: subject + '에 대한 “' + question + '”에 답해주세요. ' + shots[i] + '.' +
          (i === 0 && detail ? ' 매장에서 입력한 정보: ' + detail : '')
      }));
      // 업종별 세 장을 먼저 보여 주고 나머지 촬영 주제도 날짜별로 순환합니다.
      const day = Math.floor(Date.parse(dateKey) / 86400000);
      const rotate = group => group.slice(day % group.length).concat(group.slice(0, day % group.length));
      const specificCount = angles[industry]?.length || 0;
      return (specificCount ? rotate(cards.slice(0, specificCount)) : []).concat(rotate(cards.slice(specificCount)));
    }
    async function arLoadSpecialtyTopics(force, dc, industry, specialty, job, product, detail) {
      const accountId = window.AR_SERVER?.me?.user?.id;
      const subject = product || specialty;
      const cacheKey = 'ar_store_ideas_v3_' + JSON.stringify([accountId, industry, specialty, product, detail, dc.dateKey]);
      const productKey = arTopicProductKey();
      const stillCurrent = () => job === arTopicsLoading && productKey === arTopicProductKey() && specialty === arIndustrySpecialty();
      const prevTitles = force ? (window.__arTopics || []).map(t => t.title).slice(0, 12) : [];
      const fallback = arStoreTopicOrder(arStoreTopicIdeas(industry, subject, detail, dc.dateKey), prevTitles);
      const status = subject + ' 추천 주제예요.';
      arRenderTopics(fallback, status);
      if (!accountId || !arCanUseAi()) return;
      let batch = null;
      if (specialty) try {
        const r = await fetch('/api/account?action=specialty-trends', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
        if (r.ok) {
          const data = await r.json();
          if (data.industry === industry && data.specialty === specialty) batch = data;
        }
      } catch (_) {}
      if (!stillCurrent()) return;
      const trendsAt = batch?.updatedAt || '';
      if (!force) {
        try {
          const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
          if (cached?.trendsAt === trendsAt && Array.isArray(cached.topics) && cached.topics.length) {
            arRenderTopics(cached.topics, status);
            return;
          }
        } catch (_) {}
        if (product && !specialty) return;
      }
      try {
        const r = await fetch('/api/generate-script', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'topics', industry, specialty, dateContext: dc, trends: batch?.keywords || [],
            industryInfo: { name: IND.name, role: IND.role, product: specialty, aiRole: IND.aiRole },
            confirmedProduct: product, productDetail: detail, excludeTitles: prevTitles
          })
        });
        if (!r.ok || !stillCurrent()) return;
        const data = await r.json();
        if (!stillCurrent() || !data.ok || !Array.isArray(data.topics) || !data.topics.length) return;
        try { localStorage.setItem(cacheKey, JSON.stringify({ topics: data.topics, trendsAt })); } catch (_) {}
        arRenderTopics(data.topics, status);
      } catch (_) {}
    }
    const AR_PERSONAL_TOPIC_IDEAS = {
      학생: ['시험 전 복습 루틴', '내가 정리한 공부 노트', '수업 끝나고 하는 일', '시간표 바뀐 날', '발표 준비 과정'],
      군인: ['공개 가능한 하루 루틴', '체력 관리 기록', '휴가 중 기억에 남은 일', '복무 중 배운 습관', '틈날 때 읽은 책'],
      야구선수: ['경기 전 몸 풀기', '타격 연습 한 장면', '글러브 챙기는 순서', '원정 경기 준비', '오늘 경기 돌아보기'],
      정치인: ['공개 일정 요약', '정책 용어 쉽게 설명', '공개 회의에서 나온 질문', '공개 자료 읽는 법', '지역 행사에서 들은 이야기']
    };
    function arPersonalTopics(role) {
      const common = ['기억에 남은 한 장면', '하루를 시작하는 습관', '이번 주에 배운 것', '준비 과정 기록', '요즘 바꾼 습관', '한 주 돌아보기', '자주 받는 질문'];
      const roleKey = role.replace(/\s/g, '');
      const roleIdeas = Object.hasOwn(AR_PERSONAL_TOPIC_IDEAS, roleKey) ? AR_PERSONAL_TOPIC_IDEAS[roleKey] : role ? [`${role}의 하루 기록`] : [];
      const ideas = [...roleIdeas, ...common];
      return ideas.slice(0, 10).map(title => ({
        title,
        why: role || '개인 기록',
        prompt: `${role ? role + '의 관점에서 ' : ''}${title}. 공개 가능한 실제 경험을 한 장면으로 소개하기.`
      }));
    }
    const arKstDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' });
    const arKstTime = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    let arKeywordDay = '';
    let arKeywordTimer;
    // Only match complete search phrases. A person's name in the national feed
    // carries no evidence of a connection to a particular business.
    const arIndustrySearchTerms = {
      restaurant: '외식|맛집|안주|맥주|생맥주|수제맥주|치킨|삼겹살|국밥|제철음식|호프집|맥주 안주',
      cafe: '커피|원두|라떼|카페|디저트|케이크|베이커리|크루아상|디카페인',
      auto: '자동차|전기차|하이브리드|중고차|전기차 보조금|자동차세',
      beauty: '미용실|네일아트|헤어스타일|염색|펌|피부관리',
      realestate: '부동산|전세|월세|청약|아파트 청약|전세대출',
      academy: '수능|대학수학능력시험|모의고사|대입|수시|정시|수능 등급컷',
      clinic: '예방접종|독감|독감 예방접종|건강검진|비염|알레르기',
      fitness: '헬스장|필라테스|웨이트 트레이닝|근력운동|요가',
      shop: '블랙프라이데이|쇼핑몰|온라인 쇼핑|코리아세일페스타',
      interior: '인테리어|리모델링|도배|바닥재|아파트 인테리어'
    };
    function arKeywordMatchText(value) {
      return String(value || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
    }
    function arDailyKeywordRow(list, term, detailText, publisher, url) {
      const rank = list.children.length + 1;
      const row = document.createElement('div');
      row.className = 'daily-keyword-row' + (rank > 8 ? ' is-extra' : '');
      const button = document.createElement('button');
      button.dataset.term = term;
      button.type = 'button';
      const num = document.createElement('em');
      num.className = 'dk-rank' + (rank <= 3 ? ' is-top' : '');
      num.setAttribute('aria-hidden', 'true');
      num.textContent = String(rank);
      const title = document.createElement('span');
      title.className = 'dk-term';
      title.textContent = term;
      const detail = document.createElement('small');
      detail.className = 'sr-only';
      detail.textContent = detailText;
      button.title = term + ' · ' + publisher + ' · ' + detailText;
      button.append(num, title, detail);
      button.addEventListener('click', () => {
        list.querySelectorAll('.daily-keyword-row.is-picked').forEach((el) => el.classList.remove('is-picked'));
        row.classList.add('is-picked');
        const input = document.getElementById('topicCustomInput');
        input.value = term;
        input.dataset.keyword = term;
        input.dataset.keywordSource = publisher + ' · ' + detailText;
        input.focus();
      });
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = '↗';
      link.title = publisher + ' 원문 보기 · ' + detailText;
      link.setAttribute('aria-label', term + ' 출처 · ' + publisher);
      row.append(button, link);
      list.append(row);
    }
    function arRenderDailyKeywordToggle(panel, list) {
      panel.querySelector('.daily-keyword-more')?.remove();
      list.classList.remove('is-expanded');
      const extraCount = list.querySelectorAll('.daily-keyword-row.is-extra').length;
      if (!extraCount) return;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'daily-keyword-more';
      toggle.textContent = `더보기 (+${extraCount}) ▾`;
      toggle.addEventListener('click', () => {
        const expanded = list.classList.toggle('is-expanded');
        toggle.textContent = expanded ? '접기 ▴' : `더보기 (+${extraCount}) ▾`;
      });
      panel.append(toggle);
    }
    async function arLoadDailyKeywords() {
      const panel = document.getElementById('dailyKeywords');
      const now = new Date();
      const day = arKstDay.format(now);
      const phrases = [arIndustrySpecialty(), campaign.vehicleEntered ? campaign.vehicle : '',
        ...(arIndustrySearchTerms[IND.key] || '').split('|')].map(arKeywordMatchText).filter(Boolean);
      const scope = JSON.stringify([day, Math.floor(now.getTime() / 3600000), IND.key, phrases]);
      if (!panel || arKeywordDay === scope) return;
      arKeywordDay = scope;
      const list = panel.querySelector('.daily-keyword-list');
      const heading = panel.querySelector('h3');
      const status = panel.querySelector('.daily-keyword-status');
      const yesterday = arKstDay.format(now.getTime() - 86400000);
      heading.textContent = '오늘의 키워드';
      list.replaceChildren();
      panel.querySelector('.daily-keyword-more')?.remove();
      status.textContent = '키워드를 불러오는 중…';
      clearTimeout(arKeywordTimer);
      arKeywordTimer = setTimeout(arLoadDailyKeywords, 3600000 - now.getTime() % 3600000 + 50);
      try {
        let data = null;
        try {
          const cachedKw = JSON.parse(localStorage.getItem('ar_daily_kw_v1') || 'null');
          if (cachedKw && cachedKw.at && (Date.now() - cachedKw.at) < 1800000 && cachedKw.data) {
            data = cachedKw.data;
          }
        } catch (e) {}
        if (!data) {
          const ctrl = new AbortController();
          const tmr = setTimeout(() => ctrl.abort(), 3000);
          const response = await fetch('/daily-keywords.json', { cache: 'default', signal: ctrl.signal });
          clearTimeout(tmr);
          if (!response.ok) throw new Error('키워드 수집 파일 없음');
          data = await response.json();
          try { localStorage.setItem('ar_daily_kw_v1', JSON.stringify({ at: Date.now(), data })); } catch (e) {}
        }
        if (arKeywordDay !== scope) return;
        const collected = Date.parse(data.collectedAt);
        if (data.source !== 'https://trends.google.com/trending/rss?geo=KR' || !Number.isFinite(collected) || collected > Date.now() ||
            ![day, yesterday].includes(arKstDay.format(collected)) || !Array.isArray(data.items)) {
          status.textContent = '아직 오늘 확인된 키워드가 없습니다.';
          arKeywordDay = '';
          return;
        }
        const feedDay = arKstDay.format(collected);
        const shown = new Set();
        const origins = { '교육부': 'https://www.moe.go.kr', '연합뉴스': 'https://www.yna.co.kr', SBS: 'https://news.sbs.co.kr' };
        // 매장·브랜드 홍보에 부적합한 정치·범죄·사건사고·논란 키워드 제외
        const unsafePromoRe = /특검|구속|검찰|검사|경찰|살인|폭행|성폭행|성추행|마약|탄핵|국회|선거|선관위|정당|대통령|피의자|피고인|재판|수사|기소|체포|부정행위|비리|뇌물|횡령|사기|실종|사망|추락|화재|참사|폭발|전쟁|미사일|북한|테러|석탄|사고|논란|고소|고발|징역|집행유예|압수수색|파면|위증|내란|계엄|파업|시위|청문회|국정감사|범죄|도박|음주운전|흉기|난동|희생|유족|피해자|사상자|부상자|숨진|숨져|피살|범행|학대|자살|투신|빈소|부고|별세|장례|영결|흉악|인질|납치|총기|총격|칼부림|묻지마/;
        // 홀로 쓰이면 뜻이 없는 단어(예: '내년')는 주제로 보여 주지 않음
        const vagueTermSet = new Set(['내년', '올해', '오늘', '내일', '어제', '이번', '지난', '최근', '다음', '지금', '관련', '정부', '국내', '해외', '발표', '예정', '속보', '단독', '종합', '이슈', '뉴스']);
        const isVagueTerm = (term) => {
          const t = String(term || '').trim();
          return t.length < 2 || vagueTermSet.has(t);
        };
        function showIssues(issues, issueDay) {
          for (const issue of Array.isArray(issues) ? issues : []) {
            if (issue?.day !== issueDay || typeof issue.term !== 'string' || !issue.term.trim() || shown.has(issue.term)) continue;
            if (unsafePromoRe.test(issue.term) || isVagueTerm(issue.term)) continue;
            if (!Object.hasOwn(origins, issue.publisher) || typeof issue.url !== 'string' ||
                !issue.url.startsWith(origins[issue.publisher] + '/')) continue;
            const schedule = issue.kind === '일정' && issue.publisher === '교육부';
            const published = Date.parse(issue.publishedAt);
            if (!schedule && (issue.kind !== '보도' || !Number.isFinite(published) ||
                published > collected || arKstDay.format(published) !== issueDay)) continue;
            const when = issueDay === day ? '오늘' : '어제';
            arDailyKeywordRow(list, issue.term, schedule ? when + ' 일정' : when + ' ' + arKstTime.format(published) + ' 보도', issue.publisher, issue.url);
            shown.add(issue.term);
          }
        }
        const todayTrends = (feedDay === day ? data.items : []).filter((item) => {
          const started = Date.parse(item?.startedAt);
          return typeof item?.term === 'string' && item.term.trim() && !unsafePromoRe.test(item.term) && !isVagueTerm(item.term) && Number.isFinite(started) &&
            started <= collected && arKstDay.format(started) === day;
        });
        function showTrends(items) {
          for (const item of items) {
            if (shown.has(item.term)) continue;
            arDailyKeywordRow(list, item.term, '급상승 시작 ' + arKstTime.format(Date.parse(item.startedAt)) + (item.traffic ? ' · 검색량 ' + item.traffic : ''), 'Google 트렌드', data.source);
            shown.add(item.term);
          }
        }
        const matchingTrends = todayTrends.filter((item) => phrases.includes(arKeywordMatchText(item.term)));
        showTrends(matchingTrends.length ? matchingTrends : todayTrends);
        if (feedDay === day) showIssues(data.issues, day);
        if (shown.size) {
          status.textContent = arKstTime.format(collected) + ' 기준 · Google 트렌드';
        } else {
          showIssues(feedDay === yesterday ? data.issues : data.previousIssues, yesterday);
          if (shown.size) heading.textContent = '최근 이슈 · ' + yesterday;
          status.textContent = shown.size ? '어제 이슈' : '아직 오늘 확인된 키워드가 없습니다.';
        }
        arRenderDailyKeywordToggle(panel, list);
      } catch {
        if (arKeywordDay === scope) {
          status.textContent = '키워드를 불러오지 못했습니다.';
          arKeywordDay = '';
        }
      }
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) arLoadDailyKeywords(); });
    async function arLoadTopics(force) {
      arLoadDailyKeywords();
      document.getElementById('storeTopicHeading').textContent = IND.key === 'personal' ? '내 추천 주제' : '우리 가게 추천 주제';
      const myJob = ++arTopicsLoading;
      arLastTopicProduct = arTopicProductKey();
      const dc = arDateContext();
      const line = document.getElementById('topicDateLine');
      if (line) line.textContent = `${dc.dateStr} ${dc.weekday} · ${dc.season}${dc.events.length ? ' · ' + dc.events.slice(0, 2).join(' · ') : ''}`;
      const specialty = arIndustrySpecialty();
      const currentTopic = window.arTodayTopic;
      if (currentTopic && (IND.key === 'personal' || currentTopic.industry === 'personal') &&
          (currentTopic.industry !== IND.key || currentTopic.specialty !== specialty)) {
        window.arTodayTopic = null;
        document.getElementById('todayTopicBadge')?.classList.add('hidden');
        const prompt = document.getElementById('aiPromptInput');
        if (prompt?.value === currentTopic.prompt) prompt.value = '';
      }
      if (IND.key === 'personal') {
        const topics = arPersonalTopics(specialty);
        const first = force ? topics.findIndex(t => t.title === window.__arTopics?.[0]?.title) : -1;
        const offset = first < 0 ? 0 : (first + 5) % topics.length;
        return arRenderTopics([...topics.slice(offset), ...topics.slice(0, offset)], `${specialty || '개인'} 추천 주제예요.`);
      }
      const product = arHasEnteredVehicle() ? campaign.vehicle.trim() : '';
      const detail = product ? [IND.key === 'auto' && campaign.discountNum > 0 ? '최대 ' + campaign.discountNum + '만원 할인' : '', campaign.discount].filter(Boolean).join(' · ') : '';
      if (specialty || product) return arLoadSpecialtyTopics(force, dc, IND.key, specialty, myJob, product, detail);
      const industry = IND.key;
      const prevTitles = force ? (window.__arTopics || []).map(t => t.title).slice(0, 12) : [];
      const cacheKey = `ar_topic_ideas_v5_${IND.key}_${dc.dateKey}`;
      // ★ 0ms 즉시 표시: 네트워크(trends-today.json / /api/trends) 대기 전에 로컬 캐시 또는 기본 주제를 즉시 렌더링
      if (!force) {
        try {
          const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
          if (cached && Array.isArray(cached.topics) && cached.topics.length) {
            arRenderTopics(arStoreTopicOrder(cached.topics, prevTitles), '오늘의 추천 주제예요.', false);
            return;
          }
        } catch (e) {}
        arRenderTopics(arStoreTopicOrder(arFallbackTopics(dc), prevTitles), '하나를 누르면 대본을 바로 만들어요.', false);
      }
      let pre = null;
      let trends = [];
      let ageDays = 99;
      if (window.location.protocol.startsWith('http')) {
        try {
          const preCtrl = new AbortController();
          const preTimer = setTimeout(() => preCtrl.abort(), 2500);
          pre = await fetch('/trends-today.json', { cache: 'default', signal: preCtrl.signal }).then((r) => (r.ok ? r.json() : null));
          clearTimeout(preTimer);
          const row = pre && pre.industries && pre.industries[IND.key];
          ageDays = pre && pre.date ? (Date.now() - Date.parse(pre.date)) / 86400000 : 99;
          if (row && Array.isArray(row.keywords) && ageDays < 3) trends = row.keywords.slice(0, 8);
        } catch (e) {}
      }
      const serverUpdatedAt = String((pre && pre.updatedAt) || '');
      if (myJob !== arTopicsLoading || industry !== IND.key || arIndustrySpecialty()) return;
      if (!force || !arCanUseAi()) {
        // 서버(trends-today.json)에 미리 제작된 주제·이미지가 있으면 최근 3일 이내 데이터는 추가 AI 대기 없이 즉시 표시
        const serverTopics = pre && pre.industries && pre.industries[IND.key] && Array.isArray(pre.industries[IND.key].topics)
          ? pre.industries[IND.key].topics
          : null;
        if (serverTopics?.length && ageDays < 4) {
          try { localStorage.setItem(cacheKey, JSON.stringify({ topics: serverTopics, at: Date.now(), trendsAt: serverUpdatedAt })); } catch (e) {}
          const status = arCanUseAi() ? '하나를 누르면 대본을 바로 만들어요.' : arAiAccessNotice();
          arRenderTopics(arStoreTopicOrder(serverTopics, prevTitles), status, false);
          return;
        }
      }
      if (!arCanUseAi()) {
        arRenderTopics(arStoreTopicOrder(arFallbackTopics(dc), prevTitles), '기본 추천 주제예요. ' + arAiAccessNotice());
        return;
      }
      // 초기 진입에서는 이미 기본 주제가 표시되어 있으므로, 강제 새로고침(↻ 다른 주제) 때만 로딩 문구 노출
      if (force) arRenderTopics(arStoreTopicOrder(arFallbackTopics(dc), prevTitles), '새 릴스 주제를 고르는 중…');
      if (!window.location.protocol.startsWith('http')) return;
      if (!trends.length) try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2000);
        const tr = await fetch(`/api/trends?industry=${encodeURIComponent(IND.key)}`, { signal: ctrl.signal }).then((r) => r.json());
        clearTimeout(timer);
        trends = (tr && Array.isArray(tr.items) ? tr.items : [])
          .map((it) => [String(it.title || (it.theme && it.theme.hookCaption) || '').replace(/#[^\s#]+/g, '').trim().slice(0, 50), (String(it.fullCaption || it.title || '').match(/#[가-힣a-zA-Z0-9_]+/g) || []).slice(0, 4).join(' ')].join(' ').trim())
          .filter(Boolean).slice(0, 8);
      } catch (e) {}
      if (myJob !== arTopicsLoading || industry !== IND.key || arIndustrySpecialty()) return;
      try {
        const d = typeof getSelectedDealer === 'function' ? getSelectedDealer() : null;
        const copy = d && typeof arDealerForCopy === 'function' ? arDealerForCopy(d) : null;
        const res = await fetch('/api/generate-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'topics',
            industry: IND.key,
            industryInfo: { name: IND.name, role: IND.role, product: IND.product, aiRole: IND.aiRole },
            dateContext: dc,
            trends,
            excludeTitles: prevTitles,
            refreshNonce: force ? Date.now() : 0,
            storeHint: copy ? [copy.name, copy.branch].filter(Boolean).join(' ') : ''
          })
        }).then((r) => r.json());
        if (myJob !== arTopicsLoading || industry !== IND.key || arIndustrySpecialty()) return;
        if (res && res.ok && Array.isArray(res.topics) && res.topics.length) {
          try { localStorage.setItem(cacheKey, JSON.stringify({ topics: res.topics, at: Date.now(), trendsAt: serverUpdatedAt })); } catch (e) {}
          arRenderTopics(res.topics, '하나를 누르면 대본을 바로 만들어요.', false);
          return;
        }
      } catch (e) {}
      if (myJob === arTopicsLoading) {
        const st = document.getElementById('topicStatus');
        if (st) st.textContent = 'AI 추천을 받지 못해 기본 주제를 보여 드려요. 잠시 뒤 [↻ 다른 주제]를 눌러 보세요.';
      }
    }
    // 주제 선택 → 대본 탭으로 이동해 그 주제로 AI 대본을 바로 만듦
    // ★ 내 상품 시트 (주제·대본 탭의 '내 상품' 한 줄) — 상품을 먼저 정해 두면 대본이 처음부터 맞게 나옴
    let arProductSnap = '';
    function arProductKey() {
      return ['inputVehicle', 'inputDiscountNum', 'inputDiscount'].map((id) => (document.getElementById(id) || {}).value || '').join('|');
    }
    function arProductPhoto(name) {
      const photos = campaign.uploadedPhotos || [];
      const photo = photos.find((p) => p && p.src);
      if (campaign.isUserCustomPhotos && photo) return photo.src;
      // 기본 업종 사진보다 상품명과 겹치는 주제 사진을 우선합니다.
      const words = String(name || '').split(/\s+/).filter((word) => word.length > 1);
      let best = null, bestScore = 0;
      for (const topic of (window.__arTopics || [])) {
        if (!topic.iconUrl) continue;
        const title = String(topic.title || '');
        const score = words.filter((word) => title.includes(word)).length;
        if (score > bestScore) { best = topic; bestScore = score; }
      }
      return (best && best.iconUrl) || (photo && photo.src) || arPickFallbackTopicPhoto(IND.key, 0);
    }
    function arSyncProductPreset() {
      if (IND.key === 'auto') return;
      const select = document.getElementById('presetSelect');
      const match = Object.entries(arPresetsForIndustry()).find(([, item]) =>
        item.vehicle === campaign.vehicle && (item.discountNum || 0) === campaign.discountNum && item.discount === campaign.discount
      );
      const key = match?.[0] || '';
      if (select.value !== key) {
        select.value = key;
        if (select.__igRow) arSyncIgSelects(select.parentElement);
      }
    }
    function arSyncProductRows() {
      if (arLastTopicProduct && arLastTopicProduct !== arTopicProductKey() && document.getElementById('productSheet')?.classList.contains('hidden')) {
        setTimeout(() => { if (arLastTopicProduct !== arTopicProductKey()) arLoadTopics(false); }, 0);
      }
      const personal = IND.key === 'personal';
      const custom = document.getElementById('topicCustomInput');
      if (custom) custom.placeholder = personal ? '오늘 올릴 내용 적기 (예: 경기 전 루틴)' : '오늘 올릴 내용 적기 (예: 신메뉴 출시, 오늘만 할인)';
      document.querySelectorAll('[data-business-product]').forEach(el => { el.hidden = personal; });
      const chip = document.getElementById('todayTopicChip');
      if (chip) chip.textContent = (window.arTodayTopic && window.arTodayTopic.title) || '고르기';
      if (personal) return;
      arSyncProductPreset();
      const confirmed = arHasEnteredVehicle();
      const name = confirmed ? campaign.vehicle.trim() : '상품 선택';
      const sub = confirmed ? String(campaign.discount || '').trim() : '';
      const num = confirmed ? Number(campaign.discountNum || 0) : 0;
      document.querySelectorAll('.ar-product-name').forEach((el) => { el.textContent = name; });
      document.querySelectorAll('.ar-product-sub').forEach((el) => { el.textContent = [num > 0 && typeof IND !== 'undefined' && IND.key === 'auto' ? `최대 ${num}만원 할인` : '', sub].filter(Boolean).join(' · ') || '무엇을 알릴지 정해 두면 대본에 들어가요'; });
      const photoSrc = arProductPhoto(name);
      document.querySelectorAll('.ar-product-photo').forEach((img) => {
        if (img.getAttribute('src') !== photoSrc) img.src = photoSrc;
        img.alt = name;
      });
    }
    document.addEventListener('change', (e) => {
      if (e.target && e.target.id === 'presetSelect') setTimeout(arSyncProductRows, 60);
    });
    function arOpenProductSheet() {
      const el = document.getElementById('productSheet');
      if (!el) return;
      arWatchEditSheet(el);
      if (!arHasEnteredVehicle()) {
        document.getElementById('inputVehicle').value = '';
        document.getElementById('inputDiscount').value = '';
        document.getElementById('inputDiscountNum').value = 0;
      }
      arProductSnap = arProductKey();
      el.classList.remove('hidden');
      el.style.display = 'flex';
      arSyncProductPreset();
      arSyncIgSelects(el);
    }
    function arCloseProductSheet() {
      const el = document.getElementById('productSheet');
      if (!el) return;
      el.classList.add('hidden');
      el.style.display = 'none';
      const changed = arProductKey() !== arProductSnap;
      if (!arHasEnteredVehicle() && !changed) {
        document.getElementById('inputVehicle').value = campaign.vehicle || '';
        document.getElementById('inputDiscount').value = campaign.discount || '';
        document.getElementById('inputDiscountNum').value = campaign.discountNum || 0;
      }
      arSyncProductRows();
      if (changed) {
        if (arHasEnteredVehicle()) saveAiScriptPrefs();
        arLoadTopics(false);
      }
    }
    document.getElementById('arProductCloseBtn').addEventListener('click', arCloseProductSheet);
    document.getElementById('arProductScriptBtn').addEventListener('click', () => {
      if (window.__arScriptGenerating) return;
      const input = document.getElementById('inputVehicle');
      if (!input.value.trim()) {
        input.focus();
        arToast(`${IND.product} 이름을 입력해 주세요.`);
        return;
      }
      campaign.vehicleEntered = true;
      arCloseProductSheet();
      if (!arRequireAiAccess()) return;
      arResumeAfterEditSheets = false;
      switchStudioTab('script', false, { replaceClosedOverlay: true });
      generateStoryboardFromPrompt({ useCurrentProduct: true });
    });

    window.arApplyTopicDuration = function arApplyTopicDuration(sec) {
      const val = Math.max(6, Math.min(90, Math.round(Number(sec) || 30)));
      if (typeof setVideoTotalDuration === 'function') setVideoTotalDuration(val);
      else if (typeof arSyncAllDurationControls === 'function') arSyncAllDurationControls(val);
    };
    function arReadTopicDurationSec() {
      const inp = document.getElementById('topicDurationInput');
      const typed = Math.round(Number(inp?.value));
      if (Number.isFinite(typed) && typed >= 6 && typed <= 90) {
        if (typeof setVideoTotalDuration === 'function' && typed !== Math.round(BASE_DURATION)) {
          setVideoTotalDuration(typed);
        }
        return typed;
      }
      return Math.round(BASE_DURATION || 30);
    }
    function arCutsForDuration(sec) {
      return sec >= 42 ? 8 : sec >= 24 ? 6 : sec >= 18 ? 5 : 4;
    }

    function arPickTopic(topic) {
      if (!topic || !topic.prompt || window.__arScriptGenerating) return;
      arReadTopicDurationSec();
      const promptEl = document.getElementById('aiPromptInput');
      if (promptEl) promptEl.value = topic.prompt;
      if (!arRequireAiAccess()) return;
      arSuspendScriptNarration();
      const picked = { ...topic, industry: IND.key, specialty: arIndustrySpecialty() };
      window.arTodayTopic = picked;
      setTimeout(arSyncProductRows, 0);
      setTimeout(() => window.scrollTo({ top: Math.max(0, (document.getElementById('studioTabBtn_script') || document.body).getBoundingClientRect().top + window.scrollY - 160), behavior: 'smooth' }), 60);
      const badge = document.getElementById('todayTopicBadge');
      if (badge) { badge.textContent = `오늘 주제: ${topic.title} — 이 주제로 대본을 만들고 있어요`; badge.classList.remove('hidden'); }
      // 주제(키워드)와 같은 분위기의 디자인으로 맞춤 — 대본·디자인이 한 흐름이 되게
      const ds = arDesignForTopic(topic);
      if (ds && typeof selectDesignStyle === 'function') selectDesignStyle(ds.id);
      const tail = ds ? ` · 디자인: ${ds.name}` : '';
      if (badge) badge.textContent = `오늘 주제: ${topic.title} — 이 주제로 대본을 만들고 있어요${tail}`;
      switchStudioTab('script');
      if (typeof generateStoryboardFromPrompt === 'function') {
        Promise.resolve(generateStoryboardFromPrompt()).finally(() => {
          if (badge && window.arTodayTopic === picked) badge.textContent = `오늘 주제: ${topic.title}${tail}`;
        });
      }
    }
    // 주제 문구·키워드의 분위기(특가·변신·계절·정보·유행·일상·럭셔리·카페·미식·뷰티·공간·후기)를 폭넓게 읽어 맞는 디자인을 섞어 고름
    const AR_TOPIC_MOODS = [
      { t: /블프|블랙\s*프라이|세일|할인|특가|혜택|이벤트|쿠폰|오픈|1\+1|%|가격|무료|최저가|프로모션/, d: /특가|세일|할인|혜택|이벤트|가격|SALE|ticket|band|impact|vivid|mo_number/i },
      { t: /수능|변신|비포|애프터|전후|before|after|달라|바뀐|새로워|시술|리모델링|시공/, d: /비포|애프터|변신|전후|before|after|split|wipe|compare/i },
      { t: /가을|겨울|봄|여름|날씨|비 오는|눈 오는|크리스마스|연말|새해|감성|따뜻|추위|쌀쌀|건조|선선|오후|햇살/, d: /감성|warm|sepia|film|polaroid|write|pen|손글씨|노트|편지|일기|필름|in_film|in_mood|in_letter|in_diary|cream/i },
      { t: /비법|방법|팁|관리|주의|체크|정리|가이드|이유|고르는|차이|알아|추천|비교|궁금/, d: /상담|정보|news|kicker|headline|카드뉴스|체크|신문|chalk|메뉴판|card_news|minimal|clean/i },
      { t: /인기|요즘|유행|트렌드|핫한|잘 나가|화제|난리|대란|품절|베스트|신상|신메뉴/, d: /인기|🔥|트렌드|브이로그|vlog|handheld|POV|재미|ig_|kinetic|dump/i },
      { t: /빠른|바쁜|퇴근|점심|출근|짬|시간 없|출고|후기|리뷰|방문|브이로그|일상|하루/, d: /브이로그|handheld|timestamp|vsub|타이포|zoom|주방|새벽|vlog|story|ig_/i },
      { t: /프리미엄|고급|럭셔리|하이엔드|시그니처|명품|전시장|야경|블랙|모던|클래식|에디토리얼/, d: /고급|에디토리얼|vogue|cinema|시네마|serif|명조|luxury|gold|금|매거진|magazine|noir|obsidian/i },
      { t: /카페|커피|라떼|에스프레소|디저트|베이커리|브런치|케이크|빵|티타임/, d: /감성|warm|cream|film|polaroid|linen|arch|cafe|카페|in_|손글씨|노트/i },
      { t: /맛집|고기|스테이크|오마카세|파스타|초밥|국밥|식당|음식|요리|셰프|안주|와인/, d: /주방|메뉴|식당|warm|film|vivid|impact|vlog|handheld|cinema|dining/i },
      { t: /헤어|네일|피부|리프팅|속눈썹|에스테틱|메이크업|뷰티|살롱|클리닉|시술/, d: /감성|깔끔|미니멀|minimal|glass|유리|serif|vogue|magazine|cream|soft|beauty/i },
      { t: /인테리어|공간|거실|주방|아파트|매물|전세|월세|분양|건축|조명|가구/, d: /미니멀|minimal|깔끔|전시|plaque|magazine|에디토리얼|arch|linen|clean|serif/i },
      { t: /운동|헬스|필라테스|다이어트|체형|근력|러닝|PT|바디|건강/, d: /키네틱|kinetic|impact|vivid|zoom|타이포|sport|bold|band|clean/i }
    ];
    // ★ 분위기·컨셉 추천 (인스타 템플릿 추천처럼): 지금 주제·대본 문구를 읽어 어울리는 스타일을 이유와 함께 고름
    const AR_TOPIC_MOOD_LABELS = ['특가 강조', '변신 전후', '계절 감성', '알려 주는 정보', '요즘 유행', '바쁜 일상', '프리미엄 무드', '카페 감성', '미식 무드', '뷰티 에디토리얼', '공간 미니멀', '다이내믹'];
    const AR_DESIGN_MOODS = [
      { id: 'soft', label: '감성', re: /감성|film|필름|sepia|손글씨|pen|gowun|maru|in_|polaroid|엽서|편지|일기|다이어리/i },
      { id: 'clean', label: '깔끔', re: /미니멀|minimal|깔끔|레터|letter|카드|glass|유리|화이트|white|plaque|전시/i },
      { id: 'trendy', label: '트렌디', re: /브이로그|vlog|ig_|스토리|키네틱|kinetic|pov|handheld|타임스탬프|timestamp|덤프|dump/i },
      { id: 'luxe', label: '고급', re: /고급|에디토리얼|vogue|cinema|시네마|serif|명조|luxury|gold|금|매거진|magazine/i },
      { id: 'warm', label: '따뜻', re: /warm|따뜻|크림|cream|오후|아치|arch|리넨|linen|햇살/i },
      { id: 'pop', label: '발랄', re: /바운스|bounce|pop|팝|bubble|말풍선|재미|jua|bagel|스티커|sticker|투표|poll/i }
    ];
    function arDesignHay(d) { return [d.id, d.name, d.label, d.cat, d.desc, d.outro, d.cap, d.layout, d.grade, d.font].filter(Boolean).join(' '); }
    function arDesignsForMood(moodId) {
      const m = AR_DESIGN_MOODS.find((x) => x.id === moodId);
      if (!m || typeof arVisibleDesigns !== 'function') return [];
      return arVisibleDesigns().filter((d) => m.re.test(arDesignHay(d)));
    }
    function arRecommendDesigns(limit = 6) {
      if (typeof arVisibleDesigns !== 'function') return [];
      const tp = window.arTodayTopic;
      // 고른 주제를 먼저(가중치 크게), 그다음 대본 문구
      const topicText = [tp && tp.title, tp && tp.why, tp && tp.prompt].filter(Boolean).join(' ');
      const capText = [campaign.hook, ...(campaign.cutCaptions || [])].filter(Boolean).join(' ');
      const all = AR_TOPIC_MOODS.map((m, i) => ({ m, label: AR_TOPIC_MOOD_LABELS[i] }));
      const moods = all.filter((x) => topicText && x.m.t.test(topicText)).map((x) => ({ ...x, w: 4 }))
        .concat(all.filter((x) => !(topicText && x.m.t.test(topicText)) && x.m.t.test(capText)).map((x) => ({ ...x, w: 2 })));
      const season = (typeof arDateContext === 'function' && arDateContext().season) || '';
      const cur = typeof getActiveDesign === 'function' ? getActiveDesign() : null;
      const scored = arVisibleDesigns().filter((d) => !cur || d.id !== cur.id).map((d) => {
        const hay = arDesignHay(d);
        let sc = 0, why = '';
        moods.forEach((x) => { if (x.m.d.test(hay)) { sc += x.w; if (!why) why = x.label === '계절 감성' && season ? `${season} 감성` : x.label; } });
        if (!why && /감성|warm|sepia|film/i.test(hay) && /가을|겨울/.test(season)) { sc += 1.2; why = `${season} 분위기`; }
        if (d.industry) { sc += 0.8; if (!why) why = '이 업종 전용'; }
        if (d.isTrend) { sc += 0.6; if (!why) why = '요즘 인기'; }
        // 매번 같은 줄이 되지 않게 살짝 섞음 (같은 점수 안에서 순서만 바뀜)
        return { d, sc: sc + Math.random() * 0.4, why: why || '새로운 느낌' };
      }).sort((a, b) => b.sc - a.sc);
      // 같은 묶음(분류)만 몰리지 않게 분류당 2개까지
      const perCat = {}, out = [];
      for (const r of scored) {
        const k = r.d.industry ? 'ind' : r.d.cat;
        if ((perCat[k] || 0) >= 2) continue;
        perCat[k] = (perCat[k] || 0) + 1;
        out.push(r);
        if (out.length >= limit) break;
      }
      return out;
    }
    function arDesignForTopic(topic) {
      if (typeof arVisibleDesigns !== 'function') return null;
      const vis = arVisibleDesigns();
      if (!vis.length) return null;
      const text = typeof topic === 'string'
        ? topic
        : [topic && topic.title, topic && topic.why, topic && topic.prompt].filter(Boolean).join(' ');
      const moods = text ? AR_TOPIC_MOODS.filter((m) => m.t.test(text)) : [];
      const season = (typeof arDateContext === 'function' && arDateContext().season) || '';
      const cur = typeof getActiveDesign === 'function' ? getActiveDesign() : null;
      const recent = new Set(Array.isArray(window.__arRecentDesignIds) ? window.__arRecentDesignIds : []);
      if (cur && cur.id) recent.add(cur.id);

      const scored = vis.map((d) => {
        const hay = arDesignHay(d);
        let sc = 0;
        moods.forEach((m, i) => {
          if (m.d.test(hay)) sc += (3.2 - Math.min(i, 3) * 0.45);
        });
        if (!moods.length && season && /가을|겨울/.test(season) && /감성|warm|sepia|film|cinema|serif/i.test(hay)) sc += 1.0;
        if (d.isProReels) sc += 1.3;
        if (d.industry) sc += 0.9;
        if (d.isTrend) sc += 0.5;
        if (recent.has(d.id)) sc -= 3.5; // 방금 썼던 스타일 반복 방지
        sc += Math.random() * 1.65;      // 매번 순차 반복되지 않도록 충분한 다양성 부여
        return { d, sc };
      }).sort((a, b) => b.sc - a.sc);

      const topK = scored.slice(0, Math.min(8, scored.length));
      const picked = topK[Math.floor(Math.random() * topK.length)]?.d || vis[Math.floor(Math.random() * vis.length)];
      if (picked && picked.id) {
        if (!Array.isArray(window.__arRecentDesignIds)) window.__arRecentDesignIds = [];
        window.__arRecentDesignIds.push(picked.id);
        if (window.__arRecentDesignIds.length > 8) window.__arRecentDesignIds.shift();
      }
      return picked;
    }
    function arScriptFallbackNotice(diag) {
      const tries = [...(diag.geminiTries || []), ...(diag.kieTries || [])];
      if (diag.openaiStatus || diag.openaiError || diag.exception) {
        tries.push({status:diag.openaiStatus, error:diag.openaiError || diag.exception});
      }
      let cause = 'AI에서 사용할 대본을 받지 못했습니다.';
      if (diag.reason && !diag.kieKey && !diag.openaiKey && !diag.geminiKey) cause = '서비스에 대본 생성 AI 연결이 설정되지 않았습니다.';
      else if (tries.length && tries.every(t => /시간 초과|시간 안에|timeout|timed out/i.test(t.error))) cause = '대본 생성 AI의 응답 시간이 초과됐습니다.';
      else if (tries.length && tries.every(t => t.status === 429)) cause = '대본 생성 AI의 요청 한도에 도달했습니다.';
      else if (tries.length && tries.every(t => [401,403].includes(t.status))) cause = '대본 생성 AI의 인증에 실패했습니다.';
      else if (tries.length && tries.every(t => t.status >= 500)) cause = '대본 생성 AI 서버에서 오류가 발생했습니다.';
      return cause + ' 기본 대본을 표시합니다.';
    }
    function arPickCustomTopic() {
      const el = document.getElementById('topicCustomInput');
      const v = (el && el.value || '').trim();
      if (!v) { if (el) el.focus(); return; }
      const daily = el.dataset.keyword === v;
      arPickTopic({ title: v.slice(0, 36), why: daily ? el.dataset.keywordSource : '직접 입력', origin: daily ? 'daily-keyword' : 'custom', prompt: v });
    }
    document.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-topic-idx]');
      if (!btn) return;
      const t = (window.__arTopics || [])[Number(btn.getAttribute('data-topic-idx'))];
      if (t) arPickTopic(t);
    });

    const STUDIO_TABS = ['topic', 'script', 'photo', 'sound', 'card', 'publish'];
    // ★ 성우 목소리는 단계를 순서대로 명함까지 마친 뒤 발행 단계에서 처음 들려줌
    //   그 전에는 성우 녹음을 받지도 틀지도 않음 (배경음악 미리 듣기는 가능)
    //   발행 단계에 들어오면 고른 배경음악 + 성우 목소리를 섞은 완성본을 처음부터 재생
    const arStepsVisited = new Set(['topic']);
    let arFinalAudioUnlocked = false;
    let arPreviewPausedForEdit = false;
    let arPendingPreviewPlay = null;
    let arEditSheetOpen = false;
    let arResumeAfterEditSheets = false;
    const arWatchedEditSheets = new Map();
    const arEditSheetObserver = new MutationObserver(arSyncEditSheetPlayback);
    function arSyncEditSheetPlayback() {
      const open = [...arWatchedEditSheets].some(([sheet, openClass]) =>
        sheet.isConnected && (openClass ? sheet.classList.contains(openClass) : !sheet.classList.contains('hidden')));
      if (open === arEditSheetOpen) return;
      arEditSheetOpen = open;
      if (open) {
        arResumeAfterEditSheets = isPlaying;
        if (!isPlaying) AudioEngine.onPlayStateChange(false);
        arPauseForStudioEdit();
      } else {
        const resume = arResumeAfterEditSheets;
        arResumeAfterEditSheets = false;
        if (resume && !isPlaying) togglePlayPause();
      }
    }
    function arWatchEditSheet(sheet, openClass = '') {
      if (!sheet || arWatchedEditSheets.has(sheet)) return;
      arWatchedEditSheets.set(sheet, openClass);
      arEditSheetObserver.observe(sheet, { attributes: true, attributeFilter: ['class'] });
      queueMicrotask(arSyncEditSheetPlayback);
    }
    // ★ 2026-11-17 사장님 요청: 성우 목소리를 첫 화면부터 바로 들려줌 (대본을 고른 직후에도 미리보기 재생 시 즉시 발화)
    //   크레딧 절약은 '소리를 켰을 때만 녹음'(prefetchTtsBuffers)으로, 이전 대본 목소리 섞임은 대본별 녹음(masterWantKey)으로 막음
    function arVoiceAllowed() { return !window.__arScriptGenerating && !(document.body.classList.contains('ar-meme-mode') && window.__arKeepMemeOrigAudio); }
    function arHasGenerationAccount() { return Boolean(window.AR_SERVER?.me?.user); }
    function arTrialIsActive(trial) {
      return trial.active && Date.parse(trial.endsAt) > Date.now();
    }
    function arCanUseAi() {
      const trial = window.AR_SERVER?.me?.usage?.trial;
      return arHasGenerationAccount() && (!trial || arTrialIsActive(trial));
    }
    function arAiAccessNotice() {
      return arHasGenerationAccount() ? '가입 후 14일 프로 체험이 끝났어요.' : 'AI 대본을 만들려면 로그인해 주세요.';
    }
    function arRequireAiAccess() {
      if (arCanUseAi()) return true;
      if (arHasGenerationAccount()) arToast(arAiAccessNotice());
      else openDealerAuthModal('generation');
      return false;
    }
    function arFirstMissingStep() {
      return ['topic', 'script', 'photo', 'sound', 'card'].find((k) => !arStepsVisited.has(k)) || null;
    }
    function arSetFinalPreviewStatus(text) {
      const el = document.getElementById('finalPreviewStatus');
      if (el) el.textContent = text;
    }
    let arPrevPublishVoice = '';
    function arSyncPublishVoiceToggle() {
      const cb = document.getElementById('arPublishVoiceOffToggle');
      if (cb && typeof AudioEngine !== 'undefined') {
        cb.checked = AudioEngine.ttsVoice === 'off';
      }
    }
    function arTogglePublishVoiceOff(off) {
      if (typeof AudioEngine === 'undefined') return;
      const sel = document.getElementById('ttsVoiceSelect');
      if (off) {
        if (AudioEngine.ttsVoice && AudioEngine.ttsVoice !== 'off') arPrevPublishVoice = AudioEngine.ttsVoice;
        AudioEngine.ttsVoice = 'off';
        AudioEngine.stopTts();
        if (sel) sel.value = 'off';
        if (typeof onTtsVoiceChange === 'function') {
          try { onTtsVoiceChange('off'); } catch (_) {}
        }
        arSetFinalPreviewStatus('성우 없이 배경음악(BGM)·자막만으로 제작합니다.');
      } else {
        const next = (arPrevPublishVoice && arPrevPublishVoice !== 'off')
          ? arPrevPublishVoice
          : (sel ? (Array.from(sel.options).find((o) => o.value && o.value !== 'off')?.value || 'off') : 'off');
        AudioEngine.ttsVoice = next;
        if (sel) sel.value = next;
        if (typeof onTtsVoiceChange === 'function') {
          try { onTtsVoiceChange(next); } catch (_) {}
        }
        arSetFinalPreviewStatus('성우 음성을 다시 켰습니다. [처음부터 다시 보기]나 [영상 만들기]를 눌러 주세요.');
      }
      arSyncPublishVoiceToggle();
    }
    window.arTogglePublishVoiceOff = arTogglePublishVoiceOff;

    // 발행 단계 진입: 완성본(배경음악 + 성우) 준비 후 처음부터 재생
    function arStartFinalPreview() {
      arFinalAudioUnlocked = true;
      arSyncPublishVoiceToggle();
      if (window.innerWidth < 1024) scrollToMainMonitor();
      if (!AudioEngine.enabled) toggleAudioMaster(true);
      if (AudioEngine.ttsVoice === 'off') {
        arSetFinalPreviewStatus('성우 없이 배경음악(BGM)·자막만으로 바로 저장·발행할 수 있습니다.');
        triggerFullAudioPreview();
        return;
      }
      arSetFinalPreviewStatus('완성본 준비 중… 성우가 대본을 한 번에 녹음하고 있어요 (10초 정도)');
      AudioEngine.stopTts();
      // 녹음이 끝나면 처음부터 배경음악과 함께 재생
      Promise.resolve(AudioEngine.scriptPending || AudioEngine.prefetchTtsBuffers(true)).then(() => {
        if (AudioEngine.ttsVoice === 'off' || arPreviewPausedForEdit || arPendingPreviewPlay || document.getElementById('studioPanel_publish').classList.contains('hidden')) return;
        triggerFullAudioPreview();
        arSetFinalPreviewStatus(AudioEngine.masterBuffer
          ? '완성본 재생 중 — 고른 배경음악과 성우 목소리가 함께 들어갑니다.'
          : '성우 녹음을 받지 못해 배경음악만 재생합니다. 잠시 뒤 [처음부터 다시 보기]를 눌러 주세요.');
      });
    }
    function arReplayFinalPreview() {
      if (arEditSheetOpen) return;
      arPreviewPausedForEdit = false;
      arPendingPreviewPlay = null;
      if (!arFinalAudioUnlocked) return arStartFinalPreview();
      if (window.innerWidth < 1024) scrollToMainMonitor();
      triggerFullAudioPreview();
    }
    function switchStudioTab(key) {
      if (key !== 'topic') arShowStudioServices(false);
      if (key !== 'sound' && document.querySelector('#arOptionSheet[data-source-select="ttsVoiceSelect"]:not(.hidden)')) arCloseOptionSheet();
      if (!STUDIO_TABS.includes(key)) return;
      const silentReview=AudioEngine.ttsVoice==='off' && storyDraft()?.approved && storyState().voiceSelection?.voice==='off';
      if (storyDraft() && key === 'photo' && !silentReview && !storyValidApproval()) {
        // 3 사진 탭으로 바로 이동하려는 소비자를 막지 않고, 현재 대본의 문구만 먼저 반영해 사진 편집을 자유롭게 허용
        try {
          const d = storyDraft();
          storySyncDraftPhotoSlots(d);
        } catch (_) {}
      }
      if (key === 'publish' && storyState().voiceSelection?.pending) {
        arToast('선택한 성우 음성을 적용하고 있어요. 잠시 후 다시 눌러 주세요.');
        return;
      }
      if (key === 'script' && document.body.classList.contains('ar-cut-editing')) closeCutEditor();
      if (key === 'script' && !storyDraft() && storySupported() && !window.__arScriptGenerating && campaign.ttsLines?.some(Boolean)) storyBegin();
      if (key !== 'script' && !storyState().voiceSelection?.pending) storyStop();
      storyRender();
      // 발행 단계는 명함까지 순서대로 마쳐야 열림
      if (key === 'publish' && !arFinalAudioUnlocked) {
        const missing = arFirstMissingStep();
        if (missing) {
          const names = { topic: '주제', script: '대본', photo: '사진', sound: '사운드', card: '엔딩' };
          if (typeof arToast === 'function') arToast(`${names[missing]} 단계부터 순서대로 마쳐 주세요. 엔딩까지 끝내면 완성본을 들려드려요.`);
          key = missing;
        }
      }
      const changed = document.getElementById(`studioTabBtn_${key}`)?.getAttribute('aria-selected') !== 'true';
      const leavingEnding = key !== 'card' && arEndingTabActive();
      if (leavingEnding) updateCurrentDealerFromPreview();
      arStepsVisited.add(key);
      if (key === 'sound') AudioEngine.loadVoiceList();
      if (key === 'card' && arEndingForm.parentElement.id === 'arEndingFormHome') {
        updateCurrentDealerFromPreview();
        arRenderCardShowToggles();
      }
      if (key === 'sound' && typeof renderBgmRecommendations === 'function') renderBgmRecommendations();
      setTimeout(() => arSyncIgSelects(document.getElementById('studioPanel_' + key)), 0);
      if (key === 'topic' || key === 'script') setTimeout(arSyncProductRows, 0);
      // 사진 탭의 컷 카드에 대본 탭에서 고친 문구를 반영
      if (key === 'photo' && typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
      STUDIO_TABS.forEach((k) => {
        const panel = document.getElementById(`studioPanel_${k}`);
        const btn = document.getElementById(`studioTabBtn_${k}`);
        const active = k === key;
        if (panel) panel.classList.toggle('hidden', !active);
        if (btn) btn.setAttribute('aria-selected', String(active));
      });
      // ★ 2026-11-17: 미리보기는 첫 단계(주제)부터 항상 보임 (예전: 사진 탭부터)
      const showPreview = true;
      const monCol = document.getElementById('mainMonitorColumn');
      const wfCol = document.getElementById('studioWorkflowColumn');
      if (monCol) monCol.classList.toggle('hidden', !showPreview);
      if (wfCol) {
        wfCol.className = showPreview ? 'lg:col-span-7 order-1 lg:order-2' : 'lg:col-span-12 order-1 lg:order-2';
      }
      if (typeof syncMobileDockVisibility === 'function') syncMobileDockVisibility();
      if (showPreview && window.__timelines && window.__timelines['main']) {
        window.__timelines['main'].seek(window.__timelines['main'].currentTime);
      }

      // 탭을 바꾸면 패널 맨 위가 보이도록 (모바일 시트 모드에서는 배경 스크롤 점프 방지)
      const bar = document.querySelector('.studio-tablist');
      if (bar && !arUsesWorkflowSheet() && bar.getBoundingClientRect().top < 0) {
        bar.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
      arUpdateEasyGuide(key);
      arUpdateMobileStepBar(key);
      arSetupSheetMode();
      if (changed && arUsesWorkflowSheet() && wfCol) wfCol.scrollTop = 0;
      if (key === 'publish') {
        if (typeof arRunReelsCritic === 'function') arRunReelsCritic();
        if (!arFinalAudioUnlocked) {
          if (arPreviewPausedForEdit) {
            arFinalAudioUnlocked = true;
            arSetFinalPreviewStatus('엔딩을 적용했어요. 재생을 누르면 멈춘 위치에서 이어집니다.');
          } else arStartFinalPreview();
        }
      }
    }

    // ==========================================================================
    // ★ 모바일 아래 고정 단계 바: 긴 화면 맨 끝까지 내려가지 않아도 [이전]·[다음]으로 이동
    // ==========================================================================
    const AR_STEP_NAMES = { topic: '주제', script: '대본', photo: '사진', sound: '사운드', card: '엔딩', publish: '발행' };
    function arEnsureMobileStepBar() {
      let bar = document.getElementById('mobileStepBar');
      if (bar) return bar;
      bar = document.createElement('nav');
      bar.id = 'mobileStepBar';
      bar.setAttribute('aria-label', '단계 이동');
      bar.innerHTML = `
        <button type="button" id="mobileStepPrev" class="msb-btn">←</button>
        <button type="button" id="mobileStepMid" class="msb-mid" aria-label="미리보기로 이동">
          <span id="mobileStepCount" class="msb-count"></span>
          <span id="mobileStepName" class="msb-name"></span>
        </button>
        <button type="button" id="mobileStepNext" class="msb-btn msb-next"></button>`;
      document.body.appendChild(bar);
      bar.querySelector('#mobileStepMid').setAttribute('aria-label', '영상 크게 보기');
      bar.querySelector('#mobileStepMid').onclick = () => {
        const mon = document.getElementById('mainMonitorColumn');
        // 가운데(단계 이름)를 누르면 영상을 그 자리에서 크게 보기 (주제·대본 단계는 맨 위로)
        if (mon && !mon.classList.contains('hidden')) arOpenPreviewPop();
        else window.scrollTo({ top: 0, behavior: 'smooth' });
      };
      return bar;
    }
    // ==========================================================================
    // ★ 휴대폰: 미리보기 위 고정 + 아래 바텀시트 (2026-11-17 사장님 요청)
    //   body.ar-sheet 일 때 CSS 가 미리보기를 위에, 단계 칸을 아래 시트(화면 약 절반)로 고정
    // ==========================================================================
    function arToggleSheet(force, cardNews = false) {
      const classes = document.body.classList;
      if (classes.contains('ar-cn-mode') !== cardNews) return;
      if (!arUsesWorkflowSheet()) {
        classes.remove('ar-sheet-min','ar-sheet-full');
        return;
      }
      const wasMin = classes.contains('ar-sheet-min');
      const wasFull = classes.contains('ar-sheet-full');
      const min = force === true || (force === undefined && wasFull);
      const full = force === 'full' || (force === undefined && !wasMin && !wasFull);
      const closing = !wasMin && min && arUsesWorkflowSheet();
      const savedEnding = !cardNews && closing && arEndingTabActive() && (updateCurrentDealerFromPreview() || arEndingSavedInSheet);
      classes.toggle('ar-sheet-min', min);
      classes.toggle('ar-sheet-full', full);
      if (closing) {
        document.getElementById(cardNews ? 'arCnWorkflowColumn' : 'studioWorkflowColumn').scrollTop = 0;
      }
      if (!cardNews && (wasMin || (full && !wasFull)) && arWorkflowSheetExpanded()) {
        if (wasMin) arEndingSavedInSheet = false;
        arPauseForStudioEdit();
      }
      const handle = document.getElementById(cardNews ? 'arCnSheetHandle' : 'arSheetHandle');
      if (handle) {
        handle.setAttribute('aria-expanded', String(!min));
        handle.setAttribute('aria-label', min ? '편집 시트 펼치기' : full ? '편집 시트 접기' : '편집 시트 전체화면으로 보기');
      }
      if (savedEnding && !arEditSheetOpen && !isPlaying) togglePlayPause();
    }
    function arBindSheetHandle(h, toggle) {
      // 탭은 세 높이를 순환하고, 드래그는 움직인 방향으로 한 단계 이동합니다.
      let y0 = null;
      h.addEventListener('pointerdown', (e) => {
        if (!e.isPrimary || e.button !== 0) return;
        y0 = e.clientY;
        h.setPointerCapture(e.pointerId);
      });
      h.addEventListener('pointercancel', () => { y0 = null; });
      h.addEventListener('pointerup', (e) => {
        if (!e.isPrimary || y0 == null) return;
        const dy = e.clientY - y0;
        y0 = null;
        if (Math.abs(dy) <= 8) toggle();
        else if (dy > 0) toggle(!document.body.classList.contains('ar-sheet-full'));
        else toggle(document.body.classList.contains('ar-sheet-min') ? false : 'full');
      });
      // 터치는 pointerup에서 처리하고 키보드·보조기기의 클릭도 지원합니다.
      h.addEventListener('click', (e) => { if (e.detail === 0) toggle(); });
    }
    const cardNewsHandle = document.getElementById('arCnSheetHandle');
    if (cardNewsHandle) arBindSheetHandle(cardNewsHandle, force => arToggleSheet(force, true));
    function arSetupSheetMode() {
      const wasOn = document.body.classList.contains('ar-sheet');
      const on = arUsesWorkflowSheet();
      document.body.classList.toggle('ar-sheet', on);
      arEnsureQuickBar();
      const editing = !document.getElementById('viewPreview')?.classList.contains('ar-service-home');
      document.body.classList.toggle('ar-work-docked', on && editing);
      if (wasOn !== on && document.getElementById('cutEditorPanel')) ensureCutEditorPanelDOM();
      if (!on) {
        document.body.classList.remove('ar-sheet-min', 'ar-sheet-full');
        return;
      }
      if (!wasOn && arWorkflowSheetExpanded()) {
        arPauseForStudioEdit();
        const play = document.getElementById('playPauseBtn');
        if (play) play.textContent = '▶️ 재생';
      }
      const bar = document.getElementById('mobileStepBar');
      if (bar && bar.offsetHeight) document.body.style.setProperty('--ar-msb', `${bar.offsetHeight}px`);
      const wf = document.getElementById('studioWorkflowColumn');
      if (wf && !document.getElementById('arSheetHandle')) {
        const h = document.createElement('button');
        h.type = 'button';
        h.id = 'arSheetHandle';
        h.setAttribute('aria-controls', 'studioWorkflowColumn');
        h.setAttribute('aria-label', '편집 시트 전체화면으로 보기');
        h.setAttribute('aria-expanded', 'true');
        h.innerHTML = '<span></span>';
        arBindSheetHandle(h, arToggleSheet);
        wf.insertBefore(h, wf.firstChild);
      }
    }
    window.addEventListener('resize', () => { try { arSetupSheetMode(); } catch (e) {} });

    // ★ 미리보기 옆 바로 누르는 버튼: 소리 · 섞기 · 성우 · 처음부터 (어느 단계에서든)
    const AR_QB_ICONS = {
      color: '<path d="M12 3C7 3 3 6.8 3 12a9 9 0 0 0 9 9h1a2 2 0 0 0 1.4-3.4 1.5 1.5 0 0 1 1.1-2.6H17a4 4 0 0 0 4-4c0-4.6-4.1-8-9-8Z"/><circle cx="7.5" cy="11" r=".8"/><circle cx="11" cy="7.5" r=".8"/><circle cx="16" cy="8.5" r=".8"/>',
      fx: '<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/>',
      bgm: '<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="18" cy="16" rx="3" ry="2.5"/>',
      sound: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M19 6a8 8 0 0 1 0 12"/>',
      mute: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M22 9l-6 6"/><path d="M16 9l6 6"/>',
      shuffle: '<path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/>',
      design: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
      shuffle: '<path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>',
      voice: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
      restart: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'
    };
    function arQbSvg(k) {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${AR_QB_ICONS[k]}</svg>`;
    }
    function arEnsureQuickBar() {
      const vp = document.querySelector('#mainMonitorColumn > .monitor-frame');
      if (!vp || document.getElementById('arQuickBar')) return;
      const qb = document.createElement('div');
      qb.id = 'arQuickBar';
      qb.setAttribute('role', 'group');
      qb.setAttribute('aria-label', '미리보기 바로 조작');
      qb.innerHTML = ['bgm', 'voice', 'shuffle', 'design', 'restart', 'settings'].map((k) => `<button type="button" class="aq-btn" data-qb="${k}"><span class="aq-dot">${arQbSvg(k)}</span><span class="aq-label"></span></button>`).join('');
      const colors = document.createElement('details');
      colors.id = 'arQuickColors';
      colors.innerHTML = `<summary class="aq-btn" aria-controls="previewColorShelf"><span class="aq-dot">${arQbSvg('color')}</span><span class="aq-label">색상</span></summary>`;
      qb.querySelector('[data-qb="design"]').after(colors);
      const colorToggle = colors.querySelector('summary');
      const shelf = document.createElement('div');
      shelf.id = 'previewColorShelf';
      shelf.hidden = true;
      shelf.innerHTML = '<button type="button" class="color-page" aria-label="이전 색상">‹</button><div id="designColorSwatches" role="group" aria-label="디자인 색상"></div><button type="button" class="color-page" aria-label="다음 색상">›</button>';
      document.getElementById('previewViewport').after(shelf);

      // ★ 1탭 색감 필터 · 비주얼 효과 바 (VLLO · InShot 스타일 · 전 컷 실시간 적용)
      const fxDetails = document.createElement('details');
      fxDetails.id = 'arQuickFx';
      fxDetails.innerHTML = `<summary class="aq-btn" aria-controls="previewFxShelf" aria-expanded="false"><span class="aq-dot">${arQbSvg('fx')}</span><span class="aq-label">필터·효과</span></summary>`;
      colors.after(fxDetails);
      const fxToggle = fxDetails.querySelector('summary');
      const fxShelf = document.createElement('div');
      fxShelf.id = 'previewFxShelf';
      fxShelf.hidden = true;
      fxShelf.setAttribute('role', 'region');
      fxShelf.setAttribute('aria-label', '필터·효과');
      document.body.appendChild(fxShelf);
      const viewport = document.getElementById('previewViewport');
      const placeFxShelf = () => {
        if (fxShelf.hidden) return;
        const frame = viewport.getBoundingClientRect();
        if (!frame.width || !frame.height) { fxDetails.open = false; return; }
        const width = fxShelf.offsetWidth, height = fxShelf.offsetHeight;
        const left = frame.left + (frame.width - width) / 2;
        fxShelf.style.left = Math.max(8, Math.min(left, document.documentElement.clientWidth - width - 8)) + 'px';
        fxShelf.style.top = Math.max(8, Math.min(frame.bottom + 6, window.innerHeight - height - 8)) + 'px';
      };

      const AR_FX_DECO_LIST = [
        { id: 'none', label: '없음' },
        { id: 'cineKeyLight', label: '키라이트' },
        { id: 'cineLeak', label: '라이트릭' },
        { id: 'cineBokeh', label: '소프트 보케' },
        { id: 'cineLetterbox', label: '레터박스' },
        { id: 'sparks', label: '스파클' },
        { id: 'petals', label: '꽃잎' },
        { id: 'snow', label: '눈 내림' },
        { id: 'prism', label: '프리즘' },
        { id: 'hearts', label: '하트' }
      ];
      const renderFxShelf = () => {
        const filters = (typeof CUT_FILTER_OPTIONS !== 'undefined' && Array.isArray(CUT_FILTER_OPTIONS)) ? CUT_FILTER_OPTIONS : [{ id: 'none', label: '원본', swatch: '#52525b' }];
        fxShelf.innerHTML =
          '<div class="fx-heading"><strong>필터·효과</strong><button type="button" data-fx-reset>초기화</button><button type="button" data-fx-close aria-label="필터·효과 닫기">닫기</button></div>' +
          '<div class="fx-options" role="group" aria-label="색감 필터">' +
          filters.map(f => `<button type="button" data-fx-filter="${f.id}">${f.label}</button>`).join('') + '</div>' +
          '<div class="fx-options" role="group" aria-label="비주얼 효과">' +
          AR_FX_DECO_LIST.map(d => `<button type="button" data-fx-deco="${d.id}">${d.label}</button>`).join('') + '</div>';
        fxShelf.querySelectorAll('[data-fx-filter]').forEach((button,i) => {
          button.style.setProperty('--fx-swatch', filters[i].swatch || '#71717a');
        });
        syncFxSelection();
      };
      const syncFxSelection = () => {
        for (const [selector, key, values] of [
          ['[data-fx-filter]', 'fxFilter', campaign.cutFilters],
          ['[data-fx-deco]', 'fxDeco', campaign.cutDecos]
        ]) {
          const total = getTargetCutCount();
          const selected = values?.[0] || 'none';
          const uniform = Array.from({length: total}, (_, i) => values?.[i] || 'none').every(v => v === selected);
          fxShelf.querySelectorAll(selector).forEach(button => {
            button.setAttribute('aria-pressed', String(uniform && button.dataset[key] === selected));
          });
        }
      };
      fxShelf.addEventListener('click', (ev) => {
        if (ev.target.closest('[data-fx-close]')) { fxDetails.open = false; fxToggle.focus({preventScroll: true}); return; }
        const resetBtn = ev.target.closest('[data-fx-reset]');
        const fltBtn = ev.target.closest('[data-fx-filter]');
        const decoBtn = ev.target.closest('[data-fx-deco]');
        const total = Math.max(10, typeof getTargetCutCount === 'function' ? getTargetCutCount() : 10);
        if (resetBtn) {
          campaign.cutFilters = Array.from({ length: total }, () => 'none');
          campaign.cutDecos = Array.from({ length: total }, () => 'none');
        } else if (fltBtn) {
          const fid = fltBtn.getAttribute('data-fx-filter');
          campaign.cutFilters = Array.from({ length: total }, () => fid);
        } else if (decoBtn) {
          const did = decoBtn.getAttribute('data-fx-deco');
          campaign.cutDecos = Array.from({ length: total }, () => did);
        } else return;
        syncFxSelection();
        if (window.__timelines && window.__timelines.main) {
          window.__timelines.main.seek(window.__timelines.main.currentTime || 0);
        }
      });

      const strip = shelf.querySelector('#designColorSwatches');
      const [prev, next] = shelf.querySelectorAll('.color-page');
      const syncPages = () => {
        prev.disabled = strip.scrollLeft <= 1;
        next.disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
      };
      prev.onclick = () => strip.scrollBy({left:-strip.clientWidth * 0.8, behavior:'smooth'});
      next.onclick = () => strip.scrollBy({left:strip.clientWidth * 0.8, behavior:'smooth'});
      strip.addEventListener('scroll', syncPages, {passive:true});
      new ResizeObserver(syncPages).observe(strip);
      colors.addEventListener('toggle', () => {
        shelf.hidden = !colors.open;
        if (colors.open) fxDetails.open = false;
        if (!colors.open) return;
        renderColorPalettePicker();
        const active = strip.querySelector('[aria-pressed="true"]');
        if (active) strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
        syncPages();
      });
      const fxResize = new ResizeObserver(placeFxShelf);
      fxDetails.addEventListener('toggle', () => {
        fxShelf.hidden = !fxDetails.open;
        fxToggle.setAttribute('aria-expanded', String(fxDetails.open));
        if (fxDetails.open) {
          colors.open = false;
          renderFxShelf();
          placeFxShelf();
          window.addEventListener('resize', placeFxShelf);
          window.addEventListener('scroll', placeFxShelf, true);
          fxResize.observe(viewport);
        } else {
          fxResize.disconnect();
          window.removeEventListener('resize', placeFxShelf);
          window.removeEventListener('scroll', placeFxShelf, true);
        }
      });
      document.addEventListener('pointerdown', (event) => {
        if (colors.open && !colors.contains(event.target) && !shelf.contains(event.target)) colors.open = false;
        if (fxDetails.open && !fxDetails.contains(event.target) && !fxShelf.contains(event.target)) fxDetails.open = false;
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && colors.open) {
          colors.open = false;
          colorToggle.focus({ preventScroll: true });
        }
        if (event.key === 'Escape' && fxDetails.open) {
          fxDetails.open = false;
          fxToggle.focus({ preventScroll: true });
        }
      });
      qb.addEventListener('click', (e) => {
        const b = e.target.closest('[data-qb]');
        if (!b) return;
        colors.open = false;
        fxDetails.open = false;
        e.stopPropagation();
        arQuickAction(b.getAttribute('data-qb'));
      });
      vp.appendChild(qb);
      arSyncQuickBar();
    }
    function arQuickRestart() {
      if (!window.__timelines || !window.__timelines.main) return;
      if (arEditSheetOpen) return;
      if (arEndingTabActive()) updateCurrentDealerFromPreview();
      arPreviewPausedForEdit = false;
      arPendingPreviewPlay = null;
      if (typeof AudioEngine !== 'undefined') AudioEngine.stopTts();
      isPlaying = true;
      const pp = document.getElementById('playPauseBtn');
      if (pp) pp.textContent = '⏸ 일시정지';
      window.__timelines.main.seek(0);
      if (typeof AudioEngine !== 'undefined' && AudioEngine.enabled && AudioEngine.masterBuffer) AudioEngine.playMasterAt(0);
    }
    function arQuickAction(k) {
      if (k === 'bgm') {
        const sel = document.getElementById('bgmStyleSelect');
        const current = arBgmPackId(sel.value);
        const tracks = arBgmOptions().filter(track => AR_LIBRARY_MUSIC.has(track.id) && track.id !== current);
        if (!tracks.length) return;
        const track = tracks[Math.floor(Math.random() * tracks.length)];
        sel.value = track.id;
        onAudioConfigChange({ autoPlay: AudioEngine.enabled && isPlaying });
        arToast('배경음악 · ' + track.name, true);
      }
      else if (k === 'design' && typeof openPresetDrawer === 'function') openPresetDrawer('right');
      else if (k === 'shuffle') randomizePreviewDesignOnly();
      else if (k === 'restart') arQuickRestart();
      else if (k === 'settings' && typeof openStudioSettingsModal === 'function') openStudioSettingsModal();
      else if (k === 'voice') {
        const sel = document.getElementById('ttsVoiceSelect');
        if (sel) arOpenOptionSheet(sel);
      }
      arSyncQuickBar();
    }
    function arSyncQuickBar() {
      const qb = document.getElementById('arQuickBar');
      if (!qb || typeof AudioEngine === 'undefined') return;
      const voiceOn = AudioEngine.ttsVoice !== 'off';
      const set = (k, label, icon, off) => {
        const b = qb.querySelector(`[data-qb="${k}"]`);
        if (!b) return;
        const l = b.querySelector('.aq-label');
        if (l.textContent !== label) l.textContent = label;
        if (b.getAttribute('data-icon') !== icon) { b.setAttribute('data-icon', icon); b.querySelector('.aq-dot').innerHTML = arQbSvg(icon); }
        b.classList.toggle('is-off', !!off);
        b.setAttribute('aria-label', label);
      };
      set('bgm', '랜덤 BGM', 'bgm', false);
      set('voice', '성우 선택', 'voice', !voiceOn);
      set('shuffle', '랜덤섞기', 'shuffle', false);
      set('design', '디자인', 'design', false);
      set('restart', '처음부터', 'restart', false);
      set('settings', '설정', 'settings', false);
    }

    function arUpdateMobileStepBar(key) {
      const bar = arEnsureMobileStepBar();
      const idx = STUDIO_TABS.indexOf(key);
      const prev = STUDIO_TABS[idx - 1];
      const next = STUDIO_TABS[idx + 1];
      const go = (k) => () => {
        switchStudioTab(k);
        // 바텀시트에서는 시트 안을 맨 위로 (미리보기는 그대로)
        if (document.body.classList.contains('ar-sheet')) {
          const wf = document.getElementById('studioWorkflowColumn');
          if (wf) wf.scrollTop = 0;
          if (document.body.classList.contains('ar-sheet-min')) arToggleSheet(false);
          return;
        }
        // 새 단계는 맨 위(안내 문구)부터 보이게
        const panel = document.getElementById(`studioPanel_${k}`);
        const top = panel ? panel.getBoundingClientRect().top + window.scrollY - 150 : 0;
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      };
      const pb = bar.querySelector('#mobileStepPrev');
      const nb = bar.querySelector('#mobileStepNext');
      pb.disabled = !prev;
      pb.textContent = prev ? `← ${AR_STEP_NAMES[prev]}` : '←';
      pb.onclick = prev ? go(prev) : null;
      nb.style.visibility = next ? 'visible' : 'hidden';
      nb.textContent = next ? `다음: ${AR_STEP_NAMES[next]} →` : '';
      // 주제 단계에서 주제를 고르지 않고 [다음]을 누르면 맨 위 추천 주제로 대본·디자인을 만듦
      nb.onclick = !next ? null : () => {
        if (key === 'topic' && !window.arTodayTopic && (window.__arTopics || []).length) {
          arPickTopic(window.__arTopics[0]);
          if (!document.body.classList.contains('ar-sheet')) {
            const panel = document.getElementById('studioPanel_script');
            const top = panel ? panel.getBoundingClientRect().top + window.scrollY - 150 : 0;
            window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
          }
          return;
        }
        go(next)();
      };
      bar.querySelector('#mobileStepCount').textContent = `${idx + 1} / ${STUDIO_TABS.length}`;
      bar.querySelector('#mobileStepName').textContent = AR_STEP_NAMES[key] || '';
    }

    // ==========================================================================
    // 단계별 제작 안내
    // ==========================================================================
    document.addEventListener('click', (event) => {
      const help = document.querySelector('#easyStepHelp[open]');
      if (help && !help.contains(event.target)) help.open = false;
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const help = document.querySelector('#easyStepHelp[open]');
      if (!help) return;
      help.open = false;
      if (help.contains(document.activeElement)) help.querySelector('summary').focus();
    });

    function arUpdateEasyGuide(key) {
      const steps = {
        topic: ['오늘의 주제', '오늘 올릴 주제를 골라 주세요. 고르면 그 주제로 AI가 대본 3안을 바로 만들어 드려요.'],
        script: ['대본 고르기', '목표 초를 고르고 원하는 내용과 말투를 적은 뒤 ‘대본 작성하기’를 누르면 대본 세 가지가 나와요. 하나를 고르면 컷별 자막과 성우 대사에 반영돼요.'],
        photo: ['사진 넣기', '사진이나 영상을 올리지 않으면 기본 사진을 사용해요. 주제와 테마에 맞는 이미지도 만들 수 있어요. 썸네일을 누르면 해당 장면으로 이동해 사진·영상, 구도와 카메라 움직임을 바꿀 수 있어요.'],
        sound: ['성우 · 배경음악', '성우 목소리와 배경음악을 골라 보세요. 현재 컷의 대사를 듣거나 영상 처음부터 들어볼 수 있어요.'],
        card: ['엔딩 꾸미기', '영상 마지막에 나올 가게 정보와 로고를 넣고, 보일 항목만 켜 두세요.'],
        publish: ['완성본 확인 · SNS에 올리기', '배경음악과 성우가 들어간 완성본을 확인하고, 올릴 곳을 켜고 [공유하기]를 누르세요.']
      };
      const idx = STUDIO_TABS.indexOf(key);
      const step = steps[key];
      if (idx < 0 || !step) return;
      document.getElementById('easyStepHelp').open = false;
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      set('easyStepCount', `${idx+1} / ${STUDIO_TABS.length}단계`);
      if(key==='photo') arUpdatePhotoSlotSummary();
      set('easyStepTitle', step[0]);
      set('easyStepText', step[1]);
      document.getElementById('soundStepActions').hidden = key !== 'sound';
      document.getElementById('photoStepTools').hidden = key !== 'photo';
    }

    // ★ 휴대폰의 기본 선택창(회색 안드로이드 목록) 대신 우리 디자인의 아래 시트로 고르기
    //   터치 화면에서만. 사진 고르기는 사진 미리보기 그리드로 보여 줌.
    function arIsTouchUi() {
      try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
    }
    function arSelectLabel(sel) {
      const box = sel.closest('.cut-ctl');
      const span = box && box.querySelector('span');
      if (span) return span.textContent.trim();
      if (sel.id) {
        const lb = document.querySelector(`label[for="${sel.id}"]`);
        if (lb) return lb.textContent.trim();
      }
      const prev = sel.previousElementSibling;
      if (prev && prev.tagName === 'LABEL') return prev.textContent.trim();
      return sel.getAttribute('title') || '선택';
    }
    function arShowVoiceChoices(el, sel) {
      const immediate=storySupported() && (Boolean(storyDraft()?.text.trim()) || (arHasGenerationAccount() && campaign.ttsLines?.some(line=>line?.trim())));
      el.innerHTML = `<div class="bgm-sheet" role="dialog" aria-modal="true" aria-label="성우 목소리">
        <div class="bgm-head"><strong>성우 목소리</strong>
          <div class="voice-head-actions">
            <label class="ig-switch voice-pro-toggle" hidden>
              <span>Pro</span>
              <input type="checkbox" role="switch" aria-controls="arProVoiceList" checked />
              <i aria-hidden="true"></i>
            </label>
            <button type="button" class="bgm-done">${immediate ? '닫기' : '적용'}</button>
          </div>
        </div>
        <fieldset class="voice-speed-setting"><legend>말하는 속도</legend><div class="voice-speed-options"></div></fieldset>
        <details class="personal-voice"><summary><span class="pv-mic" aria-hidden="true">${arQbSvg('voice')}</span>내 목소리 <span class="voice-pro-tag">Pro</span></summary></details>
        <div class="bgm-list"><div id="arProVoiceList"></div><div class="voice-standard-list"></div></div>
        <audio preload="none"></audio>
      </div>`;
      const list = el.querySelector('.bgm-list');
      const proList = el.querySelector('#arProVoiceList');
      const standardList = el.querySelector('.voice-standard-list');
      const proToggle = el.querySelector('.voice-pro-toggle input');
      const player = el.querySelector('audio');
      const speed = document.getElementById('ttsSpeedSelect');
      const speedOptions = el.querySelector('.voice-speed-options');
      let draftSpeed = String(AudioEngine.ttsSpeed || 1.1);
      for (const option of speed.options) {
        const label = document.createElement('label');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'voice-preview-speed';
        radio.value = option.value;
        radio.checked = radio.value === draftSpeed;
        const rate = document.createElement('b');
        rate.textContent = Number(option.value).toFixed(1) + '×';
        const caption = document.createElement('span');
        caption.textContent = option.textContent;
        label.append(radio, rate, caption);
        speedOptions.append(label);
      }
      // 예문은 1.1배로 합성한 파일이므로 미리듣기에서는 재생 속도만 조절합니다.
      const syncSampleSpeed = () => {
        player.defaultPlaybackRate = Number(draftSpeed) / 1.1;
        player.playbackRate = player.defaultPlaybackRate;
      };
      speedOptions.addEventListener('change', event => {
        draftSpeed = event.target.value;
        syncSampleSpeed();
      });
      syncSampleSpeed();
      let choice = sel.value;
      let hasChosen = false;
      let currentRow = null;
      function render() {
        proList.replaceChildren();
        standardList.replaceChildren();
        for (const opt of sel.options) {
          const locked = opt.dataset.proLocked === '1';
          if (opt.hidden || (opt.disabled && !locked) || opt.classList.contains('hidden')) continue;
          const isPro = opt.dataset.voiceTier === 'pro';
          const row = document.createElement('button');
          row.type = 'button';
          if (locked) row.dataset.previewOnly = '1';
          row.className = 'bgm-row' + (opt.value === choice ? ' on' : '');
          row.dataset.v = opt.value;
          if (locked) row.setAttribute('aria-label', opt.textContent + ' · Pro 미리듣기');
          else row.setAttribute('aria-pressed', String(opt.value === choice));
          const label = document.createElement('span');
          label.className = 'bgm-row-txt voice-choice-label';
          const name = document.createElement('strong');
          name.textContent = opt.textContent;
          label.append(name);
          if (isPro) {
            const tag = document.createElement('span');
            tag.className = 'voice-pro-tag';
            tag.textContent = 'Pro';
            label.append(tag);
          }
          const state = document.createElement('span');
          state.className = 'bgm-row-state';
          state.textContent = opt.value === 'off' ? '' : '▶';
          state.setAttribute('aria-hidden', 'true');
          row.append(label, state);
          (isPro ? proList : standardList).append(row);
        }
        proToggle.closest('label').hidden = !proList.childElementCount;
      }
      function stopSample() {
        player.pause();
        if (currentRow) currentRow.lastElementChild.textContent = '▶';
        currentRow = null;
      }
      proToggle.addEventListener('change', () => {
        if (!proToggle.checked && proList.contains(currentRow)) stopSample();
        proList.hidden = !proToggle.checked;
      });
      player.onended = stopSample;
      player.onerror = () => {
        if (!currentRow) return;
        stopSample();
        arToast('예문을 재생하지 못했습니다. 다시 눌러 주세요.');
      };
      list.onclick = (event) => {
        const row = event.target.closest('button[data-v]');
        if (!row) return;
        const wasPlaying = currentRow === row;
        stopSample();
        const voice = row.dataset.v;
        if (row.dataset.previewOnly !== '1') {
          if(immediate){
            speed.value=draftSpeed;
            sel.value=voice;
            arCloseOptionSheet();
            sel.dispatchEvent(new Event('change',{bubbles:true}));
            return;
          }
          choice = voice;
          hasChosen = true;
          for (const item of list.querySelectorAll('[aria-pressed]')) {
            item.classList.toggle('on', item === row);
            item.setAttribute('aria-pressed', String(item === row));
          }
        }
        if (voice === 'off' || wasPlaying) return;
        currentRow = row;
        const file = encodeURIComponent(voice);
        player.src = voice.startsWith('myvoice-') ? arPersonalPreviewUrl(voice)
          : AudioEngine.isGoogleVoice(voice) ? '/assets/voice-previews/' + file + '.mp3'
          : '/api/tts-voices?action=voice-preview&ref=' + file;
        row.lastElementChild.textContent = 'Ⅱ';
        player.play().catch(error => {
          if (currentRow !== row || error.name === 'AbortError') return;
          player.onerror();
        });
      };
      el.querySelector('.bgm-done').onclick = () => {
        arCloseOptionSheet();
        if (immediate || (choice === sel.value && Number(draftSpeed) === AudioEngine.ttsSpeed)) return;
        speed.value = draftSpeed;
        sel.value = choice;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      };
      el.releasePersonalVoice = arPersonalVoiceControls(el.querySelector('.personal-voice'), player, (id,previous) => {
        stopSample();
        AudioEngine.voiceListRevision++;
        AudioEngine.voiceListRequest = null;
        AudioEngine.voiceListLoaded = false;
        const wasSelected = AudioEngine.ttsVoice === previous;
        for (const opt of Array.from(sel.options)) if (opt.value.startsWith('myvoice-')) opt.remove();
        if (id) {
          const opt = new Option('내 목소리',id);
          opt.dataset.voiceTier = 'pro';
          sel.prepend(opt);
        }
        if (id || wasSelected) {
          sel.value = id || 'off';
          sel.dispatchEvent(new Event('change',{bubbles:true}));
        }
        choice = sel.value;
        hasChosen = true;
        render();
      });
      render();
      if (!AudioEngine.voiceListLoaded) {
        AudioEngine.loadVoiceList().then(() => {
          if (!list.isConnected || currentRow) return;
          if (!hasChosen) choice = sel.value;
          render();
        });
      }
    }
    function arCloseOptionSheet() {
      const el = document.getElementById('arOptionSheet');
      if (el) {
        el.releasePersonalVoice?.();
        el.releasePersonalVoice = null;
        const audio = el.querySelector('audio');
        if (audio) { audio.onerror = null; audio.pause(); audio.removeAttribute('src'); audio.load(); }
        el.classList.add('hidden');
        el.style.display = 'none';
        el.innerHTML = '';
      }
    }
    function arOpenOptionSheet(sel) {
      let el = document.getElementById('arOptionSheet');
      if (!el) {
        el = document.createElement('div');
        el.id = 'arOptionSheet';
        el.className = 'ar-modal hidden fixed inset-0 z-[95]';
        el.addEventListener('click', (e) => { if (e.target === el) arCloseOptionSheet(); });
        document.body.appendChild(el);
      }
      el.dataset.sourceSelect = sel.id;
      el.releasePersonalVoice?.();
      el.releasePersonalVoice = null;
      arWatchEditSheet(el);
      if (sel.id === 'ttsVoiceSelect') {
        arShowVoiceChoices(el, sel);
        el.classList.remove('hidden');
        el.style.display = 'flex';
        arSyncEditSheetPlayback();
        return;
      }
      const esc = (v) => String(v || '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
      const isPhoto = sel.getAttribute('data-sheet-kind') === 'photo';
      const photos = (typeof campaign !== 'undefined' && campaign.uploadedPhotos) || [];
      const opts = [...sel.options].filter((o) => !o.disabled && !o.hidden && !o.classList.contains('hidden'));
      const items = opts.map((o) => {
        const on = o.value === sel.value;
        const label = esc(o.textContent.trim().replace(/^\d+\.\s*/, isPhoto ? '' : '$&'));
        if (isPhoto) {
          const ph = photos[Number(o.value)];
          const src = ph ? (ph._dataUrl || ph.src || '') : '';
          return `<button type="button" class="aos-photo${on ? ' on' : ''}" data-v="${esc(o.value)}">${src ? `<img src="${esc(src)}" alt="" />` : '<span></span>'}<em>${label}</em></button>`;
        }
        return `<button type="button" class="aos-item${on ? ' on' : ''}" data-v="${esc(o.value)}"><span>${label}</span>${on ? '<b>✓</b>' : ''}</button>`;
      }).join('');
      el.innerHTML = `<div class="aos-card">
          <div class="aos-head"><strong>${esc(arSelectLabel(sel))}</strong><button type="button" class="ar-modal-x" aria-label="닫기">✕</button></div>
          <div class="${isPhoto ? 'aos-grid' : 'aos-list'}">${items}</div>
        </div>`;
      el.querySelector('.ar-modal-x').onclick = arCloseOptionSheet;
      el.querySelectorAll('[data-v]').forEach((b) => {
        b.onclick = () => {
          sel.value = b.getAttribute('data-v');
          arCloseOptionSheet();
          sel.dispatchEvent(new Event('input', { bubbles: true }));
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        };
      });
      el.classList.remove('hidden');
      el.style.display = 'flex';
      const cur = el.querySelector('.on');
      if (cur) cur.scrollIntoView({ block: 'center' });
    }
    // ★ 인스타 느낌으로: 제작 단계 안의 선택 상자를 "이름 · 지금 값 ›" 한 줄로 보여 주고, 누르면 아래 시트
    //   (컷 카드 안의 작은 선택칸·숨긴 선택칸은 그대로)
    function arIgSelectEligible(sel) {
      return sel && sel.tagName === 'SELECT' && !sel.multiple && !sel.hasAttribute('data-native') &&
        (sel.closest('.studio-panel') || sel.closest('#productSheet')) && !sel.closest('.cut-ctl') && !sel.classList.contains('hidden') &&
        sel.id !== 'bgmStyleSelect';
    }
    function arSyncIgSelects(root) {
      (root || document).querySelectorAll('.studio-panel select, #productSheet select').forEach((sel) => {
        let row = sel.__igRow;
        if (!row) {
          if (!arIgSelectEligible(sel)) return;
          row = document.createElement('button');
          row.type = 'button';
          row.className = 'ig-select-row';
          row.addEventListener('click', () => arOpenOptionSheet(sel));
          sel.insertAdjacentElement('afterend', row);
          sel.classList.add('ig-select-src');
          sel.__igRow = row;
          sel.addEventListener('change', () => arSyncIgSelects(sel.parentElement));
        }
        const o = sel.options[sel.selectedIndex];
        const txt = o ? o.textContent.trim() : '';
        row.innerHTML = `<span>${txt.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</span><b>›</b>`;
        row.disabled = sel.disabled;
      });
    }

    let arSelTouch = null; // 화면을 밀다가 선택칸 위에서 손을 떼도 열리지 않게, 손가락 이동 거리 확인
    document.addEventListener('touchstart', (e) => {
      const t = e.touches && e.touches[0];
      arSelTouch = t ? { x: t.clientX, y: t.clientY } : null;
    }, { capture: true, passive: true });
    ['mousedown', 'touchend'].forEach((type) => {
      document.addEventListener(type, (e) => {
        const sel = e.target && e.target.closest && e.target.closest('select');
        if (!sel || sel.disabled || sel.multiple || sel.hasAttribute('data-native') || !arIsTouchUi()) return;
        e.preventDefault();
        sel.blur();
        if (type === 'touchend') {
          const t = e.changedTouches && e.changedTouches[0];
          if (arSelTouch && t && Math.hypot(t.clientX - arSelTouch.x, t.clientY - arSelTouch.y) > 10) return;
          arOpenOptionSheet(sel);
        } else if (e.button === 0) arOpenOptionSheet(sel);
      }, { capture: true, passive: false });
    });
    // 키보드·접근성으로 열려고 할 때 대비: 포커스되면 기본 목록 대신 시트
    document.addEventListener('focusin', (e) => {
      const sel = e.target;
      if (!sel || sel.tagName !== 'SELECT' || sel.hasAttribute('data-native') || !arIsTouchUi()) return;
      sel.blur();
    });

    function switchMainTab(tab) {
      document.body.classList.remove('ar-cn-mode');
      document.getElementById('viewCardNews')?.classList.add('hidden');
      document.getElementById('viewPreview').classList.toggle('hidden', tab !== 'preview');
      document.getElementById('viewAdmin').classList.toggle('hidden', tab !== 'admin');
      document.getElementById('viewTech').classList.toggle('hidden', tab !== 'tech');
      if (tab === 'preview') document.getElementById('mobileLiveDock')?.classList.remove('hidden');

      const tabs = [
        { id: 'tabBtnPreview', key: 'preview' },
        { id: 'tabBtnAdmin', key: 'admin' },
        { id: 'tabBtnTech', key: 'tech' }
      ];
      tabs.forEach((t) => {
        const el = document.getElementById(t.id);
        if (t.key === tab) {
          el.className = 'whitespace-nowrap h-8 px-3.5 rounded-[6px] text-[13px] font-medium transition-colors bg-[#232325] text-[#ededed]';
        } else {
          el.className = 'whitespace-nowrap h-8 px-3.5 rounded-[6px] text-[13px] font-normal transition-colors text-[#85858b] hover:text-[#ededed]';
        }
      });

      syncPreviewPanel();
      syncTechPanel();
    }

    function selectDealer(id, goPreview = false) {
      selectedDealerId = id;
      renderQuickSelector();
      renderAdminDealerList();
      syncPreviewPanel();
      syncTechPanel();
      document.getElementById('publishLogBox').classList.add('hidden');
      window.__timelines['main'].seek(window.__timelines['main'].currentTime);
      if (goPreview) switchMainTab('preview');
    }

    function renderQuickSelector() {
      const container = document.getElementById('dealerQuickSelector');
      container.innerHTML = dealers
        .map((d) => {
          const active = d.id === selectedDealerId;
          return `<button onclick="selectDealer('${d.id}')" class="h-8 px-3 rounded-[8px] text-[12px] font-medium transition-colors border cursor-pointer flex items-center gap-2 ${
            active
              ? 'bg-[#232325] text-[#ededed] border-[rgba(237,237,237,0.22)]'
              : 'bg-[#141415] text-[#85858b] border-[var(--border)] hover:text-[#ededed]'
          }"><span class="w-1.5 h-1.5 rounded-full ${active ? 'bg-[#4cc38a]' : 'bg-[#85858b]'}"></span>${escapeHtmlInd(d.name)} ${escapeHtmlInd(d.title)} <span class="text-[#85858b] font-normal">${escapeHtmlInd(d.branch.split(' ')[0])}</span></button>`;
        })
        .join('');
    }

    function renderAdminDealerList() {
      const listEl = document.getElementById('adminDealerList');
      const statBadge = document.getElementById('statSummaryBadge');
      statBadge.textContent = `${dealers.length}명 구독 중 · 주간 ${(dealers.length * 50000).toLocaleString()}원`;

      listEl.innerHTML = dealers
        .map((d) => {
          const badgeHtml =
            d.status === 'PUBLISHED'
              ? `<span class="tag-chip px-2 py-0.5 text-[11px] text-[#4cc38a]">발행 완료</span>`
              : d.status === 'REVISION'
              ? `<span class="tag-chip px-2 py-0.5 text-[11px] text-[#d97706]">수정 요청</span>`
              : `<span class="tag-chip px-2 py-0.5 text-[11px] text-[#a1a1a6]">검수 대기</span>`;

          const vLabel = d.variation ? d.variation.label : '기본 변주';
          return `
            <div class="p-4 rounded-[12px] bg-[#141415] border border-[var(--border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div class="space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="w-2 h-2 rounded-full inline-block" style="background:${d.accentColor}"></span>
                  <span class="text-[14px] font-medium text-[#ededed]">${escapeHtmlInd(d.name)} ${escapeHtmlInd(d.title)}</span>
                  <span class="text-[12px] text-[#85858b]">${escapeHtmlInd(d.branch)}</span>
                  ${badgeHtml}
                  <span class="font-mono text-[11px] text-[#85858b]">${vLabel}</span>
                </div>
                <div class="text-[12px] font-mono text-[#85858b]">
                  ${escapeHtmlInd(d.phone)} · ${escapeHtmlInd(d.igUsername)} · ${escapeHtmlInd(d.licenseKey)}
                </div>
              </div>
              <button onclick="selectDealer('${d.id}', true)" class="btn-secondary h-8 px-3 text-[12px] cursor-pointer">
                스튜디오 열기
              </button>
            </div>
          `;
        })
        .join('');
    }

    function syncPreviewPanel() {
      const d = getSelectedDealer();
      const v = d.variation || VARIATION_RECIPES[0];
      document.getElementById('previewDealerHeader').textContent = '오늘의 릴스 만들기';
      arEndingTabDraft = null;
      arFillEndingForm(d);
      document.getElementById('igAccountBadge').textContent = window.AR_SERVER && AR_SERVER.mode ? ((AR_SNS_STATE && AR_SNS_STATE.targets.instagram.name) || '') : `${d.igUsername}`;
      document.getElementById('dlrCaptionTextarea').value = buildCaption(d);

      const hookInput = document.getElementById('inputHook');
      if (hookInput && document.activeElement !== hookInput) hookInput.value = v.hook || campaign.hook;
      const bulletsInput = document.getElementById('inputBullets');
      if (bulletsInput && v.bullets && document.activeElement !== bulletsInput) bulletsInput.value = v.bullets.join('\n');

      const totalCuts = getTargetCutCount();
      renderDynamicCutCardsUI(totalCuts);
      for (let i = 0; i < totalCuts; i++) {
        const cutEl = document.getElementById(`cutSub${i}`);
        if (cutEl && campaign.cutCaptions && campaign.cutCaptions[i] !== undefined) {
          cutEl.value = campaign.cutCaptions[i];
        }
        const ttsEl = document.getElementById(`cutTts${i}`);
        if (ttsEl) {
          ttsEl.value =
            (campaign.ttsLines && campaign.ttsLines[i]) ||
            (campaign.cutCaptions && campaign.cutCaptions[i]) ||
            '';
        }
      }

      syncScenePlanUI();
      syncDrmAndSnsUI();
      renderDealerVariationSummary();

      const statusContainer = document.getElementById('previewStatusBadge');
      if (d.status === 'PUBLISHED') {
        statusContainer.innerHTML = `<span class="tag-chip px-2.5 py-1 text-[12px] text-[#4cc38a]">발행 완료</span>`;
      } else if (d.status === 'REVISION') {
        statusContainer.innerHTML = `<span class="tag-chip px-2.5 py-1 text-[12px] text-[#d97706]">수정 요청됨</span>`;
      } else {
        statusContainer.innerHTML = '';
      }
    }

    function syncStudioSettingsModal() {
      const accEl = document.getElementById('settingsAccountSummary');
      const authBtn = document.getElementById('settingsAuthActionBtn');
      const serverMe = window.AR_SERVER && AR_SERVER.mode ? AR_SERVER.me : null;
      if (accEl) {
        const plan = serverMe?.subscription?.comp ? '무상 PRO' : serverMe?.entitlement?.trialPro ? '프로 체험' : serverMe?.entitlement?.pro ? 'PRO' : '무료 회원';
        accEl.textContent = serverMe?.user ? `${serverMe.user.name || '회원'} · ${plan}` : '체험 중';
      }
      if (authBtn) authBtn.textContent = serverMe?.user ? '계정 · 요금제' : '로그인 · 가입';
      document.getElementById('settingsPlanActionBtn').classList.toggle('hidden', Boolean(serverMe?.user));
      document.getElementById('settingsLegacyLicense')?.classList.toggle('hidden', Boolean(window.AR_SERVER?.mode && !isAdminMode));
      if (typeof arRenderCardShowToggles === 'function') arRenderCardShowToggles();
    }

    const arSettingsBusinessForm = document.getElementById('settingsBusinessProfile');
    function arSettingsBusinessChanged() {
      const select = document.getElementById('settingsIndustryInput');
      const input = document.getElementById('settingsSpecialtyInput');
      const save = document.getElementById('settingsBusinessSave');
      const pending = arSettingsBusinessForm.dataset.saving === 'true';
      save.disabled = pending || (select.value === IND.key && arNormalizeSpecialtyInput(input.value) === arIndustrySpecialty());
      select.disabled = pending;
      input.disabled = pending;
      arConfigureSpecialtyInput(input, select.value);
    }
    function arFillSettingsBusinessFields() {
      const select = document.getElementById('settingsIndustryInput');
      const input = document.getElementById('settingsSpecialtyInput');
      if (!select.options.length) {
        for (const ind of Object.values(AR_INDUSTRIES)) select.add(new Option(ind.icon + ' ' + ind.name, ind.key));
      }
      select.value = IND.key;
      input.value = arIndustrySpecialty();
      document.getElementById('settingsIndustrySummary').textContent = IND.key === 'personal' ? [IND.name, input.value].filter(Boolean).join(' · ') : input.value || IND.name;
      document.getElementById('settingsCardTitle').textContent = IND.key === 'personal' ? '엔딩 · 개인 프로필' : '엔딩 · 매장 정보';
      arSettingsBusinessChanged();
    }
    if (arSettingsBusinessForm) {
      const select = document.getElementById('settingsIndustryInput');
      const input = document.getElementById('settingsSpecialtyInput');
      const status = document.getElementById('settingsBusinessStatus');
      select.addEventListener('change', () => {
        input.value = select.value === IND.key ? arIndustrySpecialty() : '';
        status.textContent = '';
        arSettingsBusinessChanged();
      });
      input.addEventListener('input', () => {
        status.textContent = '';
        arSettingsBusinessChanged();
      });
      arSettingsBusinessForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (document.getElementById('settingsBusinessSave').disabled) return;
        arSettingsBusinessForm.dataset.saving = 'true';
        arSettingsBusinessChanged();
        status.textContent = '저장 중…';
        try {
          const result = await arSaveBusinessProfile(select.value, input.value, closeStudioSettingsModal);
          if (result.ok) arFillSettingsBusinessFields();
          status.textContent = result.ok ? '저장했습니다.' : (result.error || '');
        } finally {
          delete arSettingsBusinessForm.dataset.saving;
          arSettingsBusinessChanged();
        }
      });
    }

    function openStudioSettingsModal(focusSection) {
      syncStudioSettingsModal();
      const modal = document.getElementById('studioSettingsModal');
      if (!modal) return;
      arWatchEditSheet(modal);
      if (arSettingsBusinessForm && arSettingsBusinessForm.dataset.saving !== 'true') {
        arFillSettingsBusinessFields();
        document.getElementById('settingsBusinessStatus').textContent = '';
      }
      const endingHome = document.getElementById('settingsEndingFormHome');
      if (arEndingForm.parentElement !== endingHome) {
        arEndingTabDraft = { fields: arReadEndingInputs(), draft: { ...arEndingDraft, importing: false } };
        arEndingDraft = { ...arEndingTabDraft.draft };
        if (arEndingDraft.cardHide) arEndingDraft.cardHide = { ...arEndingDraft.cardHide };
        endingHome.append(arEndingForm);
        document.getElementById('arApplyEndingBtn').textContent = '엔딩 저장';
        arEndingStatus.textContent = '';
        arSyncEndingApplyButton();
      }
      modal.classList.remove('hidden');
      modal.firstElementChild.scrollTop = 0;
      document.getElementById('settingsBusinessDetails').open = false;
      if (focusSection === 'card') {
        const sec = document.getElementById('settingsCardSection');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    function closeStudioSettingsModal() {
      const modal = document.getElementById('studioSettingsModal');
      const endingHome = document.getElementById('arEndingFormHome');
      if (arEndingForm.parentElement !== endingHome) {
        endingHome.append(arEndingForm);
        document.getElementById('arApplyEndingBtn').textContent = '엔딩 적용';
        const savedDraft = arEndingTabDraft;
        arEndingTabDraft = null;
        arFillEndingForm(savedDraft?.fields || getSelectedDealer(), savedDraft?.draft);
      }
      if (modal) modal.classList.add('hidden');
    }
    document.getElementById('settingsPlanActionBtn').addEventListener('click', () => {
      closeStudioSettingsModal();
      openBillingCheckoutModal();
    });

    function evaluateDealerDrmStatus(d) {
      // 서버 모드에서는 로그인 세션과 서버 구독/무상 PRO 권한으로만 판정합니다.
      // (명함·매장 연락처 칸을 가게 전화번호로 바꾸거나 비워도 워터마크가 뜨지 않도록 함)
      if (window.AR_SERVER && AR_SERVER.mode) {
        const me = AR_SERVER.me;
        if (!me || !me.user || !me.entitlement || !me.entitlement.pro) return 0;
        const comp = me.subscription && me.subscription.comp === true;
        return comp || (me.entitlement.until && new Date(me.entitlement.until).getTime() > Date.now()) ? 1 : 0;
      }
      if (!d) return 0;
      const curP8 = extractPhoneLast8(d.phone);
      const regP8 = extractPhoneLast8(d.licensedPhone || d.phone);
      const sig = parseProvidedLicenseSig(d.licenseKey);
      const expiry = d.expiryYmd || 20261231;
      const today = 20261112;
      const domFlag = getCurrentDomainFlag();
      if (RustWasmCore && typeof RustWasmCore.verify_subscription_drm === 'function') {
        return RustWasmCore.verify_subscription_drm(curP8, regP8, sig, expiry, today, domFlag) >>> 0;
      }
      if (curP8 !== regP8) return 3;
      return sig > 0 ? 1 : 0;
    }

    function syncDrmAndSnsUI() {
      const d = getSelectedDealer();
      if (!d) return;

      const keyEl = document.getElementById('dlrLicenseKeyInput');
      if (keyEl) keyEl.value = d.licenseKey || '';
      const boundPhoneEl = document.getElementById('dlrLicensedPhoneView');
      if (boundPhoneEl) boundPhoneEl.value = d.licensedPhone || d.phone;
      const boundTextEl = document.getElementById('drmBoundPhoneText');
      if (boundTextEl) boundTextEl.textContent = d.licensedPhone || d.phone;
      const expEl = document.getElementById('dlrExpiryView');
      const comp = Boolean(window.AR_SERVER && AR_SERVER.mode && AR_SERVER.me && AR_SERVER.me.subscription && AR_SERVER.me.subscription.comp);
      if (expEl) {
        const ymdStr = String(d.expiryYmd || 20261231);
        expEl.value = ymdStr.length === 8
          ? `PRO 무제한 (${ymdStr.slice(0, 4)}-${ymdStr.slice(4, 6)}-${ymdStr.slice(6, 8)})`
          : 'PRO 무제한 구독';
        if (comp) expEl.value = '무상 PRO · 만료 없음';
        else if (window.AR_SERVER?.me?.entitlement?.trialPro) expEl.value = `프로 체험 · ${ymdStr.slice(0, 4)}-${ymdStr.slice(4, 6)}-${ymdStr.slice(6, 8)}까지`;
      }

      const hdrNameEl = document.getElementById('headerDealerNameText');
      if (hdrNameEl) hdrNameEl.textContent = `${d.name} ${d.title}`;
      const hdrPhoneEl = document.getElementById('headerDealerPhoneText');
      if (hdrPhoneEl) hdrPhoneEl.textContent = d.phone || '';
      syncStudioSettingsModal();

      const drmCode = evaluateDealerDrmStatus(d);
      const badgeEl = document.getElementById('drmStatusBadge');
      const hdrDotEl = document.getElementById('headerDrmDot');
      if (badgeEl) {
        if (drmCode === 1) {
          badgeEl.className = 'tag-chip px-2.5 py-1 text-[12px] font-medium text-[#4cc38a]';
          badgeEl.textContent = comp ? '무상 PRO (워터마크 제거)' : window.AR_SERVER?.me?.entitlement?.trialPro ? '프로 체험 중 (워터마크 제거)' : '정품 구독 인증됨 (워터마크 제거)';
          if (hdrDotEl) hdrDotEl.style.background = '#4cc38a';
        } else if (drmCode === 3) {
          badgeEl.className = 'tag-chip px-2.5 py-1 text-[12px] font-medium text-[#e5484d]';
          badgeEl.textContent = '타 카마스터 번호 도용 감지 · 공유 차단됨';
          if (hdrDotEl) hdrDotEl.style.background = '#e5484d';
        } else {
          badgeEl.className = 'tag-chip px-2.5 py-1 text-[12px] font-medium text-[#d97706]';
          badgeEl.textContent = '미구독 · 체험판 상태 (워터마크 표시)';
          if (hdrDotEl) hdrDotEl.style.background = '#d97706';
        }
      }
      syncStudioSettingsModal();

      // 회원의 발행 계정은 SNS API 응답으로만 표시한다. 딜러 프로필에는 명함용 계정명이 들어 있다.
      if (window.AR_SERVER?.mode) return;
      // 시연 모드 SNS 연결 상태
      const sns = d.snsAccounts || { ig: d.igUsername, yt: '', tt: '', fb: '' };
      ['ig', 'yt', 'tt', 'fb'].forEach((ch) => {
        const handleEl = document.getElementById(`snsHandle_${ch}`);
        const btnEl = document.getElementById(`snsStatusBtn_${ch}`);
        const chkEl = document.getElementById(`snsCheck${ch[0].toUpperCase()}${ch[1]}`);
        let val = (sns[ch] || '').trim();
        // 견본 계정(@sample_…, OO자동차 …)은 연결된 것으로 보이지 않게
        if (/^@sample_|OO자동차|^@hyundai_minjun|^@minjun_/.test(val)) val = '';
        if (handleEl) handleEl.textContent = val || '연결 안 됨';
        if (btnEl) {
          btnEl.textContent = val ? '바꾸기' : '연결하기';
          btnEl.className = val ? 'tag-chip is-on' : 'tag-chip';
        }
        if (chkEl) {
          chkEl.disabled = !val;
          if (!val) chkEl.checked = false;
        }
      });
    }

    function onDealerLicenseInput() {
      const d = getSelectedDealer();
      const val = document.getElementById('dlrLicenseKeyInput')?.value.trim() || '';
      d.licenseKey = val;
      syncDrmAndSnsUI();
      window.__timelines['main'].seek(window.__timelines['main'].currentTime);
    }

    function simulateDrmMode(mode) {
      const d = getSelectedDealer();
      if (mode === 'PRO') {
        d.phone = d.licensedPhone;
        d.expiryYmd = 20261231;
        d.licenseKey = formatWasmLicenseKey(d.licensedPhone, 20261231);
      } else if (mode === 'TRIAL') {
        d.phone = d.licensedPhone;
        d.licenseKey = 'AR-000000 (미결제/만료)';
      } else if (mode === 'TAMPER') {
        d.phone = '010-9999-8282';
        d.licenseKey = formatWasmLicenseKey(d.licensedPhone, 20261231);
      }
      document.getElementById('dlrInputPhone').value = d.phone;
      syncDrmAndSnsUI();
      window.__timelines['main'].seek(window.__timelines['main'].currentTime);
    }

    function openSnsConnectModal(focusKey) {
      if (window.AR_SERVER && AR_SERVER.mode) return arSnsConnectClick(focusKey);
      const d = getSelectedDealer();
      const sns = d.snsAccounts || { ig: d.igUsername, yt: '', tt: '', fb: '' };
      document.getElementById('snsModalHeaderTitle').textContent = `[${d.name} ${d.title}] 내 4대 SNS 계정 연결 설정`;
      document.getElementById('snsInput_ig').value = sns.ig || '';
      document.getElementById('snsInput_yt').value = sns.yt || '';
      document.getElementById('snsInput_tt').value = sns.tt || '';
      document.getElementById('snsInput_fb').value = sns.fb || '';
      const notice = document.getElementById('snsModalNotice');
      if (notice) notice.classList.add('hidden');
      const modal = document.getElementById('snsConnectModal');
      if (modal) modal.classList.remove('hidden');
      if (focusKey && document.getElementById(`snsInput_${focusKey}`)) {
        setTimeout(() => document.getElementById(`snsInput_${focusKey}`).focus(), 80);
      }
    }

    function closeSnsConnectModal() {
      const modal = document.getElementById('snsConnectModal');
      if (modal) modal.classList.add('hidden');
    }

    function quickOAuthSimulate(channel) {
      const d = getSelectedDealer();
      const slug = d.token.replace('tok_', '');
      const defaults = {
        ig: `@${slug}_official_motors`,
        yt: `@${slug}_shorts_tv`,
        tt: `@${slug}_car_master`,
        fb: `${d.branch} ${d.name} ${d.title} 공식페이지`
      };
      const inputEl = document.getElementById(`snsInput_${channel}`);
      if (inputEl && !inputEl.value.trim()) {
        inputEl.value = defaults[channel];
      }
      const notice = document.getElementById('snsModalNotice');
      if (notice) {
        notice.classList.remove('hidden');
        notice.textContent = `OAuth 인증 토큰이 연결되었습니다. 아래 [저장 완료]를 눌러 반영하세요.`;
      }
    }

    function saveDealerSnsAccounts() {
      const d = getSelectedDealer();
      d.snsAccounts = {
        ig: document.getElementById('snsInput_ig').value.trim(),
        yt: document.getElementById('snsInput_yt').value.trim(),
        tt: document.getElementById('snsInput_tt').value.trim(),
        fb: document.getElementById('snsInput_fb').value.trim()
      };
      if (d.snsAccounts.ig) d.igUsername = d.snsAccounts.ig;
      saveDealerProfileToLocal(d);
      syncDrmAndSnsUI();
      closeSnsConnectModal();
      window.__timelines['main'].seek(window.__timelines['main'].currentTime);
    }

    function saveDealerProfileToLocal(d) {
      try {
        localStorage.setItem(
          'autoreels_my_dealer_profile_' + d.id,
          JSON.stringify({
            name: d.name,
            title: d.title,
            phone: d.phone,
            branch: d.branch,
            promoTag: d.promoTag,
            snsAccounts: d.snsAccounts,
            cardHide: d.cardHide || {},
            endingFields: d._endingFields,
            endingIndustry: d._endingIndustry || arDealerCopyIndustry(d),
            avatar: d._customAvatar?.src || '',
            logo: d.logoImg?.src || ''
          })
        );
        const badge = document.getElementById('mobileSavedBadge');
        if (badge) {
          badge.textContent = `[${d.name} ${d.title}] 엔딩 정보가 이 기기에 자동 저장됨`;
        }
        return true;
      } catch (e) { return false; }
    }

    function loadSavedDealerProfile(d) {
      try {
        const saved = JSON.parse(localStorage.getItem('autoreels_my_dealer_profile_' + d.id));
        if (saved) {
          d._endingIndustry = saved.endingIndustry || arDealerCopyIndustry(saved);
          const explicit = {};
          for (const field of Object.values(AR_ENDING_INPUTS)) {
            if (typeof saved[field] !== 'string') continue;
            if (saved.endingFields ? Object.hasOwn(saved.endingFields, field) : saved[field] !== d[field]) {
              explicit[field] = saved[field];
            }
            d[field] = saved[field];
          }
          d._endingFields = explicit;
          if (saved.snsAccounts) d.snsAccounts = saved.snsAccounts;
          if (saved.cardHide && typeof saved.cardHide === 'object') d.cardHide = saved.cardHide;
        }
        // 예전 버전은 로고를 별도 키로 저장했습니다.
        const logo = saved?.logo ?? localStorage.getItem('autoreels_dealer_logo_' + d.id);
        if (logo?.startsWith('data:image/') && logo !== d.logoImg?.src) d.logoImg = arRestoreEndingImage(logo);
        if (saved?.logo === '') d.logoImg = null;
        const avatar = saved?.avatar;
        if (avatar?.startsWith('data:image/') && avatar !== d._customAvatar?.src) {
          d._customAvatar = d.avatarImg = arRestoreEndingImage(avatar);
        }
      } catch (e) {}
    }
    function arRestoreEndingImage(src) {
      const img = new Image();
      img.onload = () => window.__timelines?.main?.seek(window.__timelines.main.currentTime);
      img.src = src;
      return img;
    }
    function loadSavedDealerProfiles() {
      dealers.forEach(loadSavedDealerProfile);
    }

    const AR_ENDING_INPUTS = Object.freeze({
      dlrInputName: 'name', dlrInputTitle: 'title', dlrInputPhone: 'phone',
      dlrInputBranch: 'branch', dlrInputPromo: 'promoTag'
    });
    const arEndingForm = document.getElementById('arEndingForm');
    const arEndingStatus = document.getElementById('arEndingSaveStatus');
    let arEndingDraft = {};
    let arEndingTabDraft = null;
    let arEndingSavedInSheet = false;

    function arEndingTabActive() {
      return arEndingForm.parentElement.id === 'arEndingFormHome' &&
        !document.getElementById('studioPanel_card').classList.contains('hidden');
    }
    function arFillEndingForm(fields, draft = {}) {
      arEndingDraft = draft;
      for (const [id, key] of Object.entries(AR_ENDING_INPUTS)) document.getElementById(id).value = fields[key] ?? '';
      arEndingStatus.textContent = '';
      arSyncEndingApplyButton();
      arRenderCardShowToggles();
    }
    function arReadEndingInputs() {
      return Object.fromEntries(Object.entries(AR_ENDING_INPUTS).map(([id, key]) => [key, document.getElementById(id).value]));
    }
    function arSyncEndingApplyButton() {
      const dealer = getSelectedDealer();
      const fieldsChanged = Object.entries(arReadEndingInputs()).some(([key, value]) => value !== String(dealer[key] ?? ''));
      const draft = arEndingDraft;
      const visibilityChanged = draft.cardHide && AR_CARD_FIELDS.some(([key]) => arCardFieldShown(draft, key) !== arCardFieldShown(dealer, key));
      const changed = fieldsChanged || visibilityChanged || Boolean(draft.avatarImg) ||
        (Object.hasOwn(draft, 'logoImg') && Boolean(draft.logoImg || dealer.logoImg));
      document.getElementById('arApplyEndingBtn').disabled = !changed || Boolean(draft.importing);
      return changed;
    }
    function arEndingNarration() {
      return Array.from({ length: getTargetCutCount() + 1 }, (_, index) => AudioEngine.getCutNarration(index)).join('\n');
    }
    function arPauseForStudioEdit() {
      arPreviewPausedForEdit = true;
      arPendingPreviewPlay = null;
      if (isPlaying) togglePlayPause();
    }
    function arWaitForEditedPreview() {
      if (arPendingPreviewPlay) {
        arPendingPreviewPlay = null;
        arPreviewPausedForEdit = true;
        return true;
      }
      if (!arPreviewPausedForEdit) return false;
      if (arEndingTabActive()) updateCurrentDealerFromPreview();
      const needsVoice = AudioEngine.enabled && AudioEngine.ttsVoice !== 'off' && (AudioEngine.ttsDirty || !AudioEngine.masterBuffer);
      const pending = AudioEngine.scriptPending || (needsVoice ? AudioEngine.prefetchTtsBuffers(true) : null);
      arPreviewPausedForEdit = false;
      if (!pending) return false;
      arPendingPreviewPlay = pending;
      const resume = () => {
        if (arPendingPreviewPlay !== pending) return;
        arPendingPreviewPlay = null;
        if (!isPlaying) togglePlayPause();
      };
      pending.then(resume, resume);
      return true;
    }
    function arRefreshEnding(prevNarration, contactCopyChanged = false) {
      const d = getSelectedDealer();
      if (prevNarration !== arEndingNarration()) arResetAndRebuildNarration(true);
      if (contactCopyChanged) {
        saveAiScriptPrefs();
        renderScriptVariantPicker();
      }
      document.getElementById('dlrCaptionTextarea').value = buildCaption(d);
      syncDrmAndSnsUI();
      renderQuickSelector();
      renderAdminDealerList();
      renderDealerVariationSummary();
      syncTechPanel();
      window.__timelines['main'].seek(window.__timelines['main'].currentTime);
    }
    function updateCurrentDealerFromPreview() {
      if (arEndingDraft.importing) return false;
      const dealer = getSelectedDealer();
      const changed = arSyncEndingApplyButton();
      const previousIdentity = arDealerContactIdentity(dealer);
      const prevNarration = arEndingNarration();
      if (changed) {
        const fields = arReadEndingInputs();
        const { avatarImg, logoImg, cardHide } = arEndingDraft;
        const editedFields = Object.entries(fields).filter(([key, value]) => value !== String(dealer[key] ?? ''));
        const priorFields = arDealerCopyIndustry(dealer);
        const updates = { ...fields, _endingIndustry: IND.key, _endingFields: { ...(!priorFields || priorFields === IND.key ? dealer._endingFields : {}), ...Object.fromEntries(editedFields) } };
        if (cardHide) updates.cardHide = cardHide;
        if (logoImg !== undefined) updates.logoImg = logoImg;
        if (avatarImg) Object.assign(updates, { avatarImg, _customAvatar: avatarImg });
        if (!saveDealerProfileToLocal({ ...dealer, ...updates })) {
          arEndingStatus.textContent = '이 기기에 엔딩 정보를 저장하지 못했어요.';
          return false;
        }
        if (avatarImg) arReleasePhoto(dealer._customAvatar);
        Object.assign(dealer, updates);
        arEndingTabDraft = null;
        arFillEndingForm(dealer);
        arEndingSavedInSheet = arEndingTabActive() && arWorkflowSheetExpanded();
        if (arEndingForm.parentElement.id === 'settingsEndingFormHome') arResumeAfterEditSheets = true;
        arEndingStatus.textContent = '저장했습니다.';
      }
      const copyChanged = arSyncEndingContactCopy(previousIdentity);
      if (changed || copyChanged) arRefreshEnding(prevNarration, copyChanged);
      return changed;
    }
    document.addEventListener('input', (event) => {
      const editor = event.target.closest('#studioPanel_topic, #studioPanel_script, #studioPanel_photo, #studioPanel_sound, #arEndingForm');
      if (!editor || !event.target.matches('input, textarea, select')) return;
      arPauseForStudioEdit();
      if (Object.hasOwn(AR_ENDING_INPUTS, event.target.id)) {
        arEndingStatus.textContent = '';
        arSyncEndingApplyButton();
      }
    }, true);
    arEndingForm.addEventListener('submit', (event) => {
      event.preventDefault();
      updateCurrentDealerFromPreview();
    });

    const AR_CARD_FIELDS = [
      ['name', '이름'], ['title', '직함'], ['phone', '연락처'], ['branch', '매장명'],
      ['promoTag', '혜택 문구'], ['avatar', '프로필 사진'], ['logo', '로고']
    ];
    function arCardFieldShown(d, k) { return !d?.cardHide?.[k]; }
    function arRenderCardShowToggles() {
      const d = getSelectedDealer();
      const visibility = arEndingDraft.cardHide ? arEndingDraft : d;
      document.getElementById('cardShowToggles').innerHTML = AR_CARD_FIELDS
        .filter(([key]) => !(IND.key === 'auto' && key === 'phone'))
        .map(([key, label]) => `<label class="ig-switch-row"><span>${label}</span><input type="checkbox" data-ending-field="${key}" ${arCardFieldShown(visibility, key) ? 'checked' : ''} /><i></i></label>`).join('');
      const logo = Object.hasOwn(arEndingDraft, 'logoImg') ? arEndingDraft.logoImg : d.logoImg;
      const avatar = arEndingDraft.avatarImg || d._customAvatar;
      for (const [id, img] of [['dealerLogoPreview', logo], ['dealerAvatarPreview', avatar]]) {
        const preview = document.getElementById(id);
        preview.classList.toggle('hidden', !img);
        if (img) preview.src = img.src; else preview.removeAttribute('src');
      }
      document.getElementById('dealerLogoLabelText').textContent = logo ? '다른 로고로 바꾸기' : '가게·회사 로고 올리기';
      document.getElementById('dealerLogoClearBtn').classList.toggle('hidden', !logo);
    }
    function arSetEndingFieldVisibility(key, shown) {
      const hide = arEndingDraft.cardHide ||= { ...getSelectedDealer().cardHide };
      if (shown) delete hide[key]; else hide[key] = true;
    }
    async function arImportEndingImage(input, key) {
      const file = input.files[0];
      if (!file || arEndingDraft.importing) return;
      const draft = arEndingDraft;
      const options = { maxEdge: key === 'logo' ? 400 : 640, transparent: key === 'logo', dataUrl: true };
      arPauseForStudioEdit();
      draft.importing = true;
      input.value = '';
      arEndingStatus.textContent = '이미지를 불러오는 중…';
      arSyncEndingApplyButton();
      try {
        let image = await arImportPhoto(file, options);
        if (image.src.length > 420000) image = await arImportPhoto(file, { ...options, maxEdge: 256 });
        if (draft !== arEndingDraft) return;
        draft[key + 'Img'] = image;
        arSetEndingFieldVisibility(key, true);
        arRenderCardShowToggles();
        arEndingStatus.textContent = '';
      } catch (error) {
        if (draft === arEndingDraft) arEndingStatus.textContent = error.message;
      } finally {
        draft.importing = false;
        arSyncEndingApplyButton();
      }
    }
    arEndingForm.addEventListener('change', (event) => {
      const input = event.target;
      if (input.id === 'dealerFaceQuickInput') return arImportEndingImage(input, 'avatar');
      if (input.id === 'dealerLogoInput') return arImportEndingImage(input, 'logo');
      const key = input.dataset.endingField;
      if (!key) return;
      arSetEndingFieldVisibility(key, input.checked);
      arEndingStatus.textContent = '';
      arSyncEndingApplyButton();
    });
    document.getElementById('dealerLogoClearBtn').addEventListener('click', () => {
      if (arEndingDraft.importing) return;
      arPauseForStudioEdit();
      arEndingDraft.logoImg = null;
      arEndingStatus.textContent = '';
      arSyncEndingApplyButton();
      arRenderCardShowToggles();
    });

    function copyDealerCaption() {
      const d = getSelectedDealer();
      const text = document.getElementById('dlrCaptionTextarea')?.value || buildCaption(d);
      const btn = document.getElementById('copyCaptionBtn');
      const notice = document.getElementById('saveStatusNotice');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          if (btn) btn.textContent = '복사 완료';
          if (notice) {
            notice.textContent = '본문과 해시태그가 복사되었습니다. 업로드 시 붙여넣기 하세요.';
          }
          setTimeout(() => {
            if (btn) btn.textContent = '본문 복사';
          }, 2500);
        }).catch(() => {});
      }
    }

    function syncScenePlanUI() {
      const themeObj = DIRECTOR_THEMES[campaign.themeId] || DIRECTOR_THEMES.royal;
      const themeName = themeObj.name || themeObj.label || '로얄 골드';
      const totalCuts = getTargetCutCount();
      const badgeEl = document.getElementById('activeSceneRecipeBadge');
      if (badgeEl) {
        badgeEl.textContent = `테마: ${themeName} · ${totalCuts}컷 AI 위젯`;
      }
      if (Array.isArray(campaign.scenePlan)) {
        for (let i = 0; i < totalCuts; i++) {
          const cutBadge = document.getElementById(`cutWidgetBadge${i}`);
          const wKey = campaign.scenePlan[i]?.widget || WIDGET_POOL[i % WIDGET_POOL.length];
          // 실제로 그려지는 그래픽(직접 고른 것)만 이름 표시 — 그려지지 않는 기본값 이름은 띄우지 않음
          if (cutBadge && campaign.scenePlan[i]?._customWidget) {
            cutBadge.textContent = WIDGET_LABELS[wKey] || wKey;
          }
        }
      }
      if (typeof renderVisualStoryboardTrack === 'function') {
        renderVisualStoryboardTrack();
      }
    }

    function proceduralRestyleCurrentScene() {
      const themeKeys = Object.keys(DIRECTOR_THEMES);
      const positions = ['top', 'center', 'bottom'];
      const cameras = [0, 1, 2, 3];
      const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
      const totalCuts = getTargetCutCount();

      if (RustWasmCore && typeof RustWasmCore.compute_scene_slot === 'function') {
        const firstSlot = RustWasmCore.compute_scene_slot(seed, 0) >>> 0;
        const themeIdx = (firstSlot >>> 24) & 0xff;
        campaign.themeId = themeKeys[themeIdx % themeKeys.length] || themeKeys[0];

        campaign.scenePlan = arMergeScenePlanKeepCustomer(Array.from({ length: totalCuts }, (_, idx) => {
          const packed = RustWasmCore.compute_scene_slot(seed, idx) >>> 0;
          const wIdx = packed & 0xff;
          const pIdx = (packed >>> 8) & 0xff;
          const cIdx = (packed >>> 16) & 0xff;
          return {
            cut: idx + 1,
            widget: WIDGET_POOL[wIdx % WIDGET_POOL.length],
            pos: positions[pIdx % positions.length],
            cam: cameras[cIdx % cameras.length]
          };
        }));
      } else {
        const otherThemes = themeKeys.filter((k) => k !== campaign.themeId);
        campaign.themeId = otherThemes[Math.floor(Math.random() * otherThemes.length)] || themeKeys[0];
        const shuffled = [...WIDGET_POOL].sort(() => Math.random() - 0.5);
        campaign.scenePlan = arMergeScenePlanKeepCustomer(Array.from({ length: totalCuts }, (_, idx) => ({
          cut: idx + 1,
          widget: shuffled[idx % shuffled.length],
          pos: positions[(idx + Math.floor(Math.random() * 3)) % positions.length],
          cam: cameras[(idx + Math.floor(Math.random() * 4)) % cameras.length]
        })));
      }

      syncScenePlanUI();
      const mainDur = getMainDuration();
      window.__timelines['main'].seek((window.__timelines['main'].currentTime + mainDur / totalCuts) % mainDur);
    }

    let _arCutCaptionDebounce = null;
    function updateCustomCutCaptions(source) {
      campaign.noDefaultCaptions = false;
      campaign._userWroteScript = true;
      const totalCuts = getTargetCutCount();
      if (!Array.isArray(campaign.ttsLines)) campaign.ttsLines = [];
      for (let i = 0; i < totalCuts; i++) {
        const el = document.getElementById(`cutSub${i}`);
        // 대본 칸에서는 ' / ' 를 줄 나누기로 씀 (화면에서 직접 넣은 줄바꿈과 같은 뜻)
        if (el) campaign.cutCaptions[i] = el.value.replace(/\s+\/\s+/g, '\n').replace(/\n{2,}/g, '\n').trim();
        const ttsEl = document.getElementById(`cutTts${i}`);
        if (arActiveMemeDialogue()) {
          if (source && source === ttsEl) {
            campaign.cutCaptions[i] = ttsEl.value;
            if (el) el.value = ttsEl.value;
          }
          arSyncEditedMemeDialogue(i);
          if (ttsEl && ttsEl.value !== campaign.ttsLines[i]) ttsEl.value = campaign.ttsLines[i];
        } else if (ttsEl) campaign.ttsLines[i] = ttsEl.value;
      }
      clearTimeout(_arCutCaptionDebounce);
      _arCutCaptionDebounce = setTimeout(() => {
        if (typeof arResetAndRebuildNarration === 'function') {
          arResetAndRebuildNarration();
        } else {
          AudioEngine.masterBuffer = null;
          AudioEngine.masterDuration = 0;
          AudioEngine.ttsDirty = true;
        }
        if (typeof renderVisualStoryboardTrack === 'function') renderVisualStoryboardTrack();
        if (window.__timelines?.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      }, 200);
    }

    function saveAdminAiKeys() {
      try {
        const oa = document.getElementById('adminOpenAiKeyInput')?.value.trim() || '';
        const gm = document.getElementById('adminGeminiKeyInput')?.value.trim() || '';
        localStorage.setItem('autoreels_admin_openai_key', oa);
        localStorage.setItem('autoreels_admin_gemini_key', gm);
        const statusEl = document.getElementById('adminAiKeyStatus');
        const badgeEl = document.getElementById('aiEngineStatusBadge');
        if (oa) {
          if (statusEl) statusEl.textContent = '전용 AI 키가 연결되었습니다.';
          if (badgeEl) badgeEl.textContent = '';
        } else if (gm) {
          if (statusEl) statusEl.textContent = '전용 AI 키가 연결되었습니다.';
          if (badgeEl) badgeEl.textContent = '';
        } else {
          if (statusEl) statusEl.textContent = '현재 상태: 기본 AI 자동 연결됨';
          if (badgeEl) badgeEl.textContent = '';
        }
      } catch (e) {}
    }

    function loadAdminAiKeys() {
      try {
        const oa = localStorage.getItem('autoreels_admin_openai_key') || '';
        const gm = localStorage.getItem('autoreels_admin_gemini_key') || '';
        const oaEl = document.getElementById('adminOpenAiKeyInput');
        const gmEl = document.getElementById('adminGeminiKeyInput');
        if (oaEl) oaEl.value = oa;
        if (gmEl) gmEl.value = gm;
        saveAdminAiKeys();
      } catch (e) {}
    }

    // 클라이언트 측 차종/타겟 정밀 파서 (예: "30대 여성 , 그랜저" 입력 시 차종 즉시 변경 & 30대 연령 오인 방지)
    function arExplicitBmwName(text) {
      if (!/\bbmw\b|비엠더블유/i.test(text)) return '';
      const series = /(?<!\d)7\s*시리즈/.test(text) ? '7시리즈' : '';
      const model = text.match(/\b(?:x[135]\s*(?:xdrive\s*)?\d{2}e|[357]\d{2}e|xm)\b/i)?.[0];
      const hybrid = /하이브리드|플러그인|\bhybrid\b|\bphev\b/i.test(text);
      if (!series && !hybrid) return '';
      return ['BMW', model || series, hybrid ? '하이브리드' : ''].filter(Boolean).join(' ');
    }

    function parsePromptVehicleAndTargetClient(rawPrompt) {
      const text = String(rawPrompt || '').trim();
      const carMap = [
        { kw: ['그랜저', '그랜져', 'gn7'], vehicle: '디 올 뉴 그랜저 하이브리드', discountNum: 450, discount: '월 48만원대 · 캘리그라피 즉시배정' },
        { kw: ['싼타페', '산타페'], vehicle: '디 올 뉴 싼타페 하이브리드', discountNum: 420, discount: '월 44만원대 · 선점재고 즉시출고' },
        { kw: ['쏘렌토', '소렌토'], vehicle: '2026 쏘렌토 하이브리드', discountNum: 480, discount: '월 46만원대 · 3일 즉시출고' },
        { kw: ['카니발', '하이리무진'], vehicle: '더 뉴 카니발 하이브리드 9인승', discountNum: 390, discount: '월 52만원대 · 부가세 환급 가능' },
        { kw: ['스포티지'], vehicle: '더 뉴 스포티지 하이브리드', discountNum: 310, discount: '월 36만원대 · 사회초년생·여성 추천' },
        { kw: ['아반떼'], vehicle: '더 뉴 아반떼 CN7 인스퍼레이션', discountNum: 220, discount: '월 27만원대 · 첫차 베스트셀러' },
        { kw: ['캐스퍼'], vehicle: '캐스퍼 일렉트릭 인스퍼레이션', discountNum: 340, discount: '월 24만원대 · 보조금 추가지원' },
        { kw: ['코나'], vehicle: '디 올 뉴 코나 하이브리드', discountNum: 280, discount: '월 32만원대 · 여성 오너 선호 1위' },
        { kw: ['투싼'], vehicle: '더 뉴 투싼 하이브리드', discountNum: 330, discount: '월 37만원대 · 즉시출고 특판' },
        { kw: ['팰리세이드', '펠리세이드'], vehicle: '디 올 뉴 팰리세이드 하이브리드', discountNum: 510, discount: '월 56만원대 · 패밀리 플래그십' },
        { kw: ['gv80'], vehicle: '제네시스 GV80 페이스리프트', discountNum: 620, discount: '월 78만원대 · 법인·사업자 비용처리' },
        { kw: ['gv70'], vehicle: '제네시스 GV70 스포츠 패키지', discountNum: 540, discount: '월 64만원대 · 3040 워너비 SUV' },
        { kw: ['g80'], vehicle: '제네시스 더 뉴 G80', discountNum: 590, discount: '월 69만원대 · 프리미엄 세단 특판' },
        { kw: ['bmw', '520i', '5시리즈'], vehicle: 'BMW 520i M Sport 패키지', discountNum: 1150, discount: '월 59만원대 · 즉시출고 가능' },
        { kw: ['벤츠', 'e클래스'], vehicle: '벤츠 E200 아방가르드', discountNum: 1080, discount: '월 68만원대 · 공식 프로모션' },
        { kw: ['테슬라', '모델y'], vehicle: '테슬라 Model Y RWD', discountNum: 650, discount: '월 49만원대 · 전기차 보조금 확정' }
      ];
      const lower = text.toLowerCase();
      let matchedCar = null;
      for (const item of carMap) {
        if (item.kw.some((k) => lower.includes(k))) {
          matchedCar = item;
          break;
        }
      }
      const explicitBmw = arExplicitBmwName(text);
      if (explicitBmw) matchedCar = { vehicle: explicitBmw, discountNum: 0, discount: '상담 시 조건 안내' };
      const ageMatch = text.match(/(20대|30대|40대|50대|60대)\s*(여성|여자|남성|남자|주부|직장인| 워킹맘|대표님|사장님|부부)?/);
      const targetPersona = ageMatch ? ageMatch[0].trim() : text.includes('여성') ? '여성 오너 맞춤' : '';
      const cleanedForStock = text.replace(/(20|30|40|50|60)\s*대\s*(여성|여자|남성|남자|주부|직장인|워킹맘|초반|중반|후반)?/g, '');
      const stockMatch = cleanedForStock.match(/(?:재고|선점|물량|한정|딱)\s*(\d{1,2})\s*대|([1-9])\s*대\s*(?:남음|한정|즉시|출고)/);
      const stockNum = stockMatch ? (stockMatch[1] || stockMatch[2]) : '3';
      return { matchedCar, targetPersona, stockNum };
    }

    let arScriptGenerationId = 0;
    function arSuspendScriptNarration() {
      if (typeof AudioEngine === 'undefined') return;
      AudioEngine.stopTts();
      AudioEngine.masterWantKey = '';
      AudioEngine.masterKey = '';
      AudioEngine.masterBuffer = null;
      AudioEngine.masterCutBounds = null;
      AudioEngine.masterDuration = 0;
      AudioEngine.lastSpokenCut = -1;
      AudioEngine.scriptPending = null;
      if (AudioEngine.ttsPrefetchTimer) clearTimeout(AudioEngine.ttsPrefetchTimer);
      AudioEngine.ttsPrefetchTimer = null;
    }
    function arSetScriptGenerating(loading) {
      window.__arScriptGenerating = loading;
      if (loading) arSuspendScriptNarration();
      const panel = document.getElementById('studioPanel_script');
      if (panel) panel.setAttribute('aria-busy', loading ? 'true' : 'false');
      const status = document.getElementById('scriptGeneratingStatus');
      if (status) status.classList.toggle('hidden', !loading);
      ['scriptResultsPanel', 'scriptRewritePanel', 'scriptCutsPanel'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', loading);
      });
    }

    async function generateStoryboardFromPrompt({ useCurrentProduct = false, rewriteForDuration = false } = {}) {
      if (window.__arScriptGenerating) return;
      if (!arRequireAiAccess()) return;
      arPauseForStudioEdit();
      const generationId = ++arScriptGenerationId;
      const activity = arBeginGeneration('script', '대본 만드는 중…');
      let progressError = '';
      arSetScriptGenerating(true);
      const promptEl = document.getElementById('aiPromptInput');
      const excludeEl = document.getElementById('aiExcludeInput');
      const btnEl = document.getElementById('aiGenBtn');
      const noticeEl = document.getElementById('aiGenNotice');
      const rwBar = document.getElementById('scriptDurRewriteBar');
      if (rwBar) rwBar.classList.add('hidden');
      const raw = (promptEl?.value || '').trim();
      const excludeRaw = (excludeEl?.value || '').trim();
      const stripExcludedLocal = (txt) => {
        let out = typeof indWord === 'function' ? indWord(String(txt || '')) : String(txt || '');
        if (!excludeRaw) return out;
        const terms = excludeRaw.split(/[,，/\n]+/).map((s) => s.trim()).filter(Boolean);
        terms.forEach((term) => {
          const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          out = out.replace(new RegExp(esc, 'gi'), '');
        });
        return out.replace(/\s{2,}/g, ' ').trim();
      };
      const d = getSelectedDealer();
      const durInput = document.getElementById('storyDuration');
      if (durInput) {
        const typedDur = Math.round(Number(durInput.value));
        if (Number.isFinite(typedDur) && typedDur >= 6 && typedDur <= 90 && typedDur !== Math.round(BASE_DURATION)) {
          setVideoTotalDuration(typedDur);
        }
      }
      const requestedDuration = BASE_DURATION;
      const priorDraft = storyDraft();
      const totalCuts = requestedDuration >= 26 ? 10 : requestedDuration >= 18 ? 8 : requestedDuration >= 14 ? 6 : 4;
      let aiUsedFallback = false;

      // 대본 생성 중에는 배경음악을 임의로 켜지 않고 오디오 컨텍스트만 준비
      if (AudioEngine.enabled) AudioEngine.ensureContext();

      const industryAtRequest = IND.key;
      const specialtyAtRequest = arIndustrySpecialty();
      const personal = industryAtRequest === 'personal';
      const vehicleLocked = !personal && (useCurrentProduct || arHasEnteredVehicle());
      const productAtRequest = arProductKey();
      const staleProduct = () => industryAtRequest !== IND.key || specialtyAtRequest !== arIndustrySpecialty() ||
        (productAtRequest !== arProductKey() && (vehicleLocked || arHasEnteredVehicle()));
      // 직접 입력한 차종이 없을 때 주제에서 차종을 찾습니다.
      const parsedLocal = IND.key === 'auto' && !vehicleLocked ? parsePromptVehicleAndTargetClient(raw) : {};
      const includeProduct = industryAtRequest === 'auto' || vehicleLocked || !raw;
      const card = arDealerForCopy(d);
      if (!vehicleLocked) campaign.vehicleEntered = false;
      if (parsedLocal.matchedCar) {
        campaign.vehicle = parsedLocal.matchedCar.vehicle;
        campaign.discountNum = parsedLocal.matchedCar.discountNum;
        campaign.discount = parsedLocal.matchedCar.discount;
      }

      // 직접 키워드/프롬프트를 입력해 대본을 만들 때도 키워드 분위기에 맞는 디자인을 자동 매칭 (유지 잠금이 아닐 때)
      try {
        const keepLocked = typeof getShuffleIncludeCats === 'function' && getShuffleIncludeCats().includes('__keep__');
        if (!keepLocked && raw && (!window.arTodayTopic || window.arTodayTopic.prompt !== raw)) {
          const matchedDs = arDesignForTopic(raw);
          if (matchedDs && typeof selectDesignStyle === 'function') selectDesignStyle(matchedDs.id);
        }
      } catch (_) {}

      if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = `AI ${totalCuts}컷 영상·성우 생성 중...`;
      }
      if (noticeEl) {
        noticeEl.classList.remove('hidden');
        noticeEl.textContent = `[${raw || campaign.vehicle}] 맞춤 ${totalCuts}컷 대본을 만들고 있어요...`;
      }


      try {
        const adminOpenAiKey = localStorage.getItem('autoreels_admin_openai_key') || '';
        const adminGeminiKey = localStorage.getItem('autoreels_admin_gemini_key') || '';

        const response = await fetch('/api/generate-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: raw,
            exclude: excludeRaw,
            vehicle: includeProduct ? campaign.vehicle : '',
            vehicleLocked,
            discountNum: vehicleLocked ? campaign.discountNum : 0,
            discount: vehicleLocked ? campaign.discount : '',
            // 아직 바꾸지 않은 예시 매장 정보는 빼고 보냄 (자동차는 그대로)
            dealerIndustry: arDealerCopyIndustry(d),
            dealerName: card.name,
            dealerTitle: card.title,
            dealerBranch: card.branch,
            dealerPromo: card.promoTag,
            cutCount: totalCuts, targetSeconds: requestedDuration, sourceScript: rewriteForDuration ? priorDraft?.text : undefined,
            bullets: includeProduct ? campaign.bullets : [],
            // 오늘의 주제로 만든 대본이면 주제(계기·이유)를 같이 보내 "계기 → 손님 마음 → 우리 가게" 이야기로 이어지게 함
            topic: (window.arTodayTopic && raw === window.arTodayTopic.prompt) ? { title: window.arTodayTopic.title, why: window.arTodayTopic.why, prompt: raw, origin: window.arTodayTopic.origin } : null,
            industry: IND.key,
            specialty: arIndustrySpecialty(),
            industryInfo: IND.key === 'auto' ? null : { name: IND.name, role: IND.role, product: IND.product, cta: IND.cta, aiRole: IND.aiRole, caution: IND.caution, place: IND.place },
            adminOpenAiKey,
            adminGeminiKey
          })
        });

        const result = await response.json().catch(() => null);
        if (generationId !== arScriptGenerationId || staleProduct()) return;
        if (!result) throw Object.assign(new Error('대본 응답을 읽을 수 없습니다.'), {status:response.status});
        if (response.status === 401 && result.error === 'login_required') {
          noticeEl?.classList.add('hidden');
          openDealerAuthModal('generation');
          return;
        }
        if (['trial_expired', 'quota_exceeded', 'service_budget_exceeded'].includes(result.error)) {
          progressError = result.message || '대본 생성 한도에 도달했습니다.';
          if (noticeEl) noticeEl.textContent = result.message;
          return;
        }
        if (!response.ok || !result.ok || !result.data) {
          throw Object.assign(new Error(result.error || 'AI 서버 응답 오류'), {status:response.status});
        }

        if (BASE_DURATION !== requestedDuration) return;
        if (rewriteForDuration && priorDraft && result.aiFallback) throw new Error('기본 대본 응답');
        // 대본 3안 저장 (예전 서버 응답이면 data 1개만)
        const variants = Array.isArray(result.variants) && result.variants.length ? result.variants : [result.data];
        arScriptVariants.list = variants;
        arScriptVariants.index = 0;
        arScriptVariants.strip = stripExcludedLocal;
        arScriptVariants.keepProduct = vehicleLocked;
        if (rewriteForDuration && priorDraft) storySaveVersion(priorDraft);
        else storyState().versions = new Map();
        applyAiScriptToCampaign(variants[0], d, stripExcludedLocal, vehicleLocked);
        renderScriptVariantPicker();
        aiUsedFallback = Boolean(result.aiFallback);
        if (noticeEl) noticeEl.title = aiUsedFallback ? '기본 대본' : String(result.provider || '');
        if (aiUsedFallback) progressError = arScriptFallbackNotice(result.aiFallback);

      } catch (err) {
        if (generationId !== arScriptGenerationId || staleProduct()) return;
        const cause = err.status === 504 ? '대본 서버의 응답 시간이 초과됐습니다.'
          : err.status ? '대본 서버에서 사용할 응답을 받지 못했습니다.'
          : err instanceof TypeError ? '대본 생성 요청을 마치지 못했습니다. 네트워크 연결을 확인해 주세요.'
          : '대본을 적용하는 중 오류가 발생했습니다.';
        if (priorDraft) { progressError = cause + ' 기존 대본을 유지했어요.'; if (noticeEl) noticeEl.textContent = progressError; return; }
        progressError = cause + ' 기본 대본을 표시합니다.';
        arScriptVariants.list = [];
        renderScriptVariantPicker();
        if (IND.key !== 'auto') {
          const tp = window.arTodayTopic;
          const topicTitle = vehicleLocked ? campaign.vehicle : (tp && tp.title) ? String(tp.title).trim() : (raw ? raw.slice(0, 24) : personal ? '오늘의 기록' : '');
          if (topicTitle) {
            const topicWhy = (tp && tp.why) ? String(tp.why).trim() : '';
            const shortRaw = (raw || topicTitle).replace(/[.!?]+$/, '').trim();
            const c1 = topicTitle;
            const c2 = topicWhy ? topicWhy.slice(0, 26) : `${shortRaw.slice(0, 22)} 포인트`;
            const c3 = vehicleLocked ? (campaign.discount || '자세한 조건은 문의해 주세요.') : `${IND.name} 1:1 진행으로 깔끔하게`;
            const c4 = `${IND.cta || '상담 문의'} 바로 받아보세요`;
            const baseCaps = personal ? [topicTitle, '하루를 시작하며', '기억에 남은 장면', '오늘 느낀 점'] : [c1, c2, c3, c4];
            const baseTts = personal ? baseCaps : [
              `${topicTitle}, 고민되시죠?`,
              topicWhy ? `${topicWhy}.` : `${shortRaw}, 핵심만 짚어드릴게요.`,
              vehicleLocked ? c3 : `${IND.name}에서 딱 맞게 정리해 드립니다.`,
              `지금 편하게 ${IND.cta || '문의'} 남겨보세요.`
            ];
            const offlineAi = {
              vehicle: topicTitle,
              hook: topicTitle,
              discount: !personal && includeProduct ? campaign.discount || '' : '',
              cutCaptions: Array.from({ length: totalCuts }, (_, i) => baseCaps[i % baseCaps.length]),
              ttsLines: Array.from({ length: totalCuts }, (_, i) => baseTts[i % baseTts.length])
            };
            applyAiScriptToCampaign(offlineAi, d, stripExcludedLocal, vehicleLocked);
            arSetScriptGenerating(false);
            arFinishScriptApply(totalCuts);
            if (noticeEl) noticeEl.textContent = progressError;

            return;
          } else {
            if (campaign.presetKey && (AR_INDUSTRY_PRESETS[IND.key] || {})[campaign.presetKey]) applyIndustryPreset(campaign.presetKey);
            if (noticeEl) noticeEl.textContent = progressError;

            return;
          }
        }
        arFillAutoScriptOffline(parsedLocal, d);

      } finally {
        if (progressError) activity.fail(progressError);
        else activity.end();
        if (generationId === arScriptGenerationId) { arSetScriptGenerating(false); storyRender(); }
        if (btnEl && generationId === arScriptGenerationId) {
          btnEl.disabled = false;
          btnEl.textContent = '대본 작성하기';
        }
      }

      arFinishScriptApply(totalCuts);
      if (rewriteForDuration && priorDraft && storyDraft()) { storyDraft().versionGroup = priorDraft.versionGroup; saveAiScriptPrefs(); }
      if (progressError && noticeEl) noticeEl.textContent = progressError;
    }

    function arBuildThemeContextForImages() {
      const ds = typeof getActiveDesign === 'function' ? getActiveDesign() : null;
      const pal = typeof getActivePalette === 'function' ? getActivePalette() : null;
      const dirTheme = (typeof DIRECTOR_THEMES !== 'undefined' && campaign && campaign.themeId) ? DIRECTOR_THEMES[campaign.themeId] : null;
      return {
        designName: ds ? (ds.name || ds.label || ds.id || '') : '',
        designCat: ds ? (ds.cat || '') : '',
        designBg: ds ? (ds.bg || '') : '',
        designGrade: ds ? (ds.grade || '') : '',
        designLayout: ds ? (ds.layout || '') : '',
        accentColor: (pal && pal.accent) || (ds && ds.accent) || (dirTheme && dirTheme.accent) || '',
        themeName: dirTheme ? (dirTheme.name || dirTheme.label || '') : ''
      };
    }

    // 이 PC의 로컬 생성 모드. 다른 사용자에게 유료/로컬 설정을 강제로 바꾸지 않습니다.
    function arUseLocalSceneImages() {
      try {
        const requested = new URLSearchParams(location.search).get('localImages');
        if (requested === '1' || requested === '0') localStorage.setItem('autoreels_scene_image_provider', requested === '1' ? 'local' : 'gemini');
        return localStorage.getItem('autoreels_scene_image_provider') === 'local';
      } catch (_) { return false; }
    }

    // 업종 진입이 URL을 정리하기 전에 이 브라우저의 로컬 선택을 기억합니다.
    arUseLocalSceneImages();

    function arSceneImageContextKey() {
      return JSON.stringify([IND.key, window.arTodayTopic?.title || '', document.getElementById('aiPromptInput')?.value, campaign.vehicle, campaign.cutCaptions,
        campaign.designStyle, campaign.themeId, typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4]);
    }

    function arScenePromptWithVehicle(prompt, payload) {
      return payload.industry === 'auto' && payload.vehicle
        ? `Main subject and vehicle identity: ${payload.vehicle}. Depict this vehicle, no substitute makes or models. ${prompt}`
        : prompt;
    }

    async function arLocalSceneRequest(path, payload, timeoutMs) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch('http://127.0.0.1:8193' + path, {
          method: payload ? 'POST' : 'GET', signal: controller.signal,
          ...(payload ? { headers: { 'Content-Type': 'application/json', 'X-AutoReels-Local': '1' }, body: JSON.stringify(payload) } : {})
        });
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || '이미지 생성기가 아직 준비되지 않았어요. 생성기를 실행한 뒤 다시 눌러 주세요.');
        return data;
      } catch (error) {
        if (error.name === 'AbortError') throw new Error('이미지 생성 응답 시간이 초과됐어요. 진행 중인 작업이 끝난 뒤 다시 눌러 주세요.');
        if (error instanceof TypeError) throw new Error('이미지 생성기에 연결할 수 없어요. 생성기를 실행하고 브라우저 연결 권한을 확인해 주세요.');
        throw error;
      } finally { clearTimeout(timer); }
    }

    async function arApplyLocalSceneImages(payload, applySlotImage, stillCurrent, noticeEl) {
      const activity = arBeginGeneration('images', '컷 이미지 준비 중…');
      let progressError = '';
      let completed = 0;
      const update = (message) => {
        if (!stillCurrent()) return;
        if (noticeEl) { noticeEl.classList.remove('hidden'); noticeEl.textContent = message; }
        activity.update(message);
      };
      try {
        update('✨ 이미지 생성 준비 중...');
        const health = await arLocalSceneRequest('/health', null, 12000);
        if (health.service !== 'autoreels-local-images') throw new Error('이미지 생성기 연결을 확인해 주세요.');
        if (!stillCurrent()) return;
        update('✨ 주제에 맞는 장면 준비 중...');
        // 비밀키는 로컬 연결 서버에도 보내지 않습니다.
        const { adminGeminiKey, ...scenePayload } = payload;
        const total = Math.max(1, Math.min(10, Number(payload.totalCuts) || Number(payload.count) || 4));
        scenePayload.count = total;
        const planned = await arLocalSceneRequest('/scene', { ...scenePayload, mode: 'scene-prompts' }, 250000);
        if (!stillCurrent()) return;
        const prompts = Array.isArray(planned.prompts) ? planned.prompts : [];
        if (prompts.length !== total) throw new Error(`${total}컷에 맞는 장면 설명을 모두 만들지 못했어요. 다시 눌러 주세요.`);
        for (let index = 0; index < prompts.length; index++) {
          if (!stillCurrent()) return;
          update(`✨ 맞춤 이미지 ${index + 1}/${prompts.length} 생성 중...`);
          const result = await arLocalSceneRequest('/scene', { mode: 'scene-image', imagePrompt: arScenePromptWithVehicle(prompts[index], payload), index }, 250000);
          if (!stillCurrent()) return;
          if (!result.image?.dataUrl?.startsWith('data:image/')) throw new Error('이미지를 받지 못했어요.');
          const compact = await arDownscaleSceneDataUrl(result.image.dataUrl);
          if (!stillCurrent()) return;
          const applied = await new Promise(resolve => applySlotImage(index, compact, resolve));
          if (!stillCurrent()) return;
          if (!applied) throw new Error('생성된 이미지를 컷에 넣지 못했어요.');
          completed++;
        }
        if (stillCurrent()) {
          campaign.uploadedPhotos = campaign.uploadedPhotos.slice(0, total);
          if (typeof renderPhotoThumbnailsGrid === 'function') renderPhotoThumbnailsGrid();
          if (typeof window.arVaultSaveImages === 'function') window.arVaultSaveImages(campaign.uploadedPhotos, 'ai');
          if (typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
          if (noticeEl) noticeEl.textContent = `주제 [${payload.prompt}] · 이미지 ${completed}장이 각 컷에 적용되었습니다.`;
          if (typeof arToast === 'function') arToast(`이미지 ${completed}장이 각 컷에 적용됐어요`);
        }
      } catch (error) {
        if (!stillCurrent()) return;
        const message = `${completed ? completed + '장 적용 후 중단: ' : ''}${error.message || '이미지 생성에 실패했어요.'}`;
        progressError = message;
        if (noticeEl) { noticeEl.classList.remove('hidden'); noticeEl.textContent = message; }
        if (typeof arToast === 'function') arToast(message);
      } finally {
        if (progressError && stillCurrent()) activity.fail(progressError);
        else activity.end();
      }
    }

    function arSceneImageCount(total) {
      const me=window.AR_SERVER?.me;
      const tier=String(me?.entitlement?.tier || me?.subscription?.plan || '').toLowerCase();
      const full=tier==='pro' || me?.entitlement?.trialPro || me?.subscription?.comp || me?.user?.role==='admin';
      return Math.min(total, (arUseLocalSceneImages() || full) ? 10 : 4);
    }
    function arUpdatePhotoSlotSummary() {
      const total=getTargetCutCount(), unique=arSceneImageCount(total);
      const summary=document.getElementById('photoSlotSummary');
      if (summary) summary.textContent='사진 배치 '+total+'장 · '+(unique<total
        ? '맞춤 생성 시 '+unique+'장을 돌려 써요' : '맞춤 생성 시 '+unique+'장');
    }
    function arRegenerateThemeImages() {
      if (!arUseLocalSceneImages() && !arRequireAiAccess()) return;
      arPauseForStudioEdit();
      const totalCuts = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      const promptEl = document.getElementById('aiPromptInput');
      const rawPrompt = (promptEl && promptEl.value || '').trim();
      const selectedTopic = window.arTodayTopic;
      const tp = !rawPrompt || selectedTopic?.prompt === rawPrompt ? selectedTopic : null;
      const matchedBmw = IND.key === 'auto' && !arHasEnteredVehicle() ? arExplicitBmwName(rawPrompt) : '';
      const vehicle = matchedBmw || campaign.vehicle;
      const topicText = matchedBmw || tp?.title || rawPrompt || vehicle || IND.name;
      const imageContext = arSceneImageContextKey();
      campaign.isUserCustomPhotos = false;
      const btn = document.getElementById('regenTopicImgBtn');
      const idleLabel = btn?.textContent;
      const th = arBuildThemeContextForImages();
      if (btn) { btn.disabled = true; btn.textContent = '생성 중…'; }
      if (typeof arToast === 'function') arToast(`[${topicText}] · [${th.designName || '기본'} / ${th.themeName || '테마'}] 맞춤 이미지를 만들고 있어요`);
      const sceneImgCount = arSceneImageCount(totalCuts);
      arUpdatePhotoSlotSummary();
      return Promise.resolve(arApplyTopicSceneImages({
        prompt: rawPrompt || topicText,
        subjectLabel: topicText,
        vehicle,
        topic: tp || null,
        industry: IND.key,
        industryInfo: IND.key === 'auto' ? null : { name: IND.name },
        themeInfo: th,
        captions: Array.isArray(campaign.cutCaptions) ? campaign.cutCaptions : [],
        count: sceneImgCount,
        totalCuts,
        adminGeminiKey: localStorage.getItem('autoreels_admin_gemini_key') || ''
      })).finally(() => {
        if (btn) { btn.disabled = false; btn.textContent = idleLabel; }
        if (imageContext !== arSceneImageContextKey()) {
          const notice = document.getElementById('sceneImageNotice');
          notice.textContent = '주제나 대본이 바뀌어 이전 이미지 생성 결과의 적용을 중단했어요.';
        }
      });
    }
    if (typeof window !== 'undefined') window.arRegenerateThemeImages = arRegenerateThemeImages;

    async function arDownscaleSceneDataUrl(dataUrl) {
      return new Promise((resolve) => {
        const rawImg = new Image();
        rawImg.onload = () => {
          try {
            const w = Math.min(720, rawImg.naturalWidth || 720);
            const h = Math.round(w * ((rawImg.naturalHeight || 1280) / Math.max(1, rawImg.naturalWidth || 720)));
            const cv = document.createElement('canvas');
            cv.width = w;
            cv.height = h;
            cv.getContext('2d').drawImage(rawImg, 0, 0, w, h);
            resolve(cv.toDataURL('image/jpeg', 0.86));
          } catch (e) {
            resolve(dataUrl);
          }
        };
        rawImg.onerror = () => resolve(dataUrl);
        rawImg.src = dataUrl;
      });
    }

    async function arApplyTopicSceneImages(payload) {
      const genId = (arApplyTopicSceneImages._seq = (arApplyTopicSceneImages._seq || 0) + 1);
      const noticeEl = document.getElementById('sceneImageNotice');
      const label = payload.subjectLabel || payload.prompt;
      const localContext = arSceneImageContextKey();
      const stillCurrent = () => genId === arApplyTopicSceneImages._seq && !campaign.isUserCustomPhotos && localContext === arSceneImageContextKey();
      const applySlotImage = (slot, dataUrl, doneCb) => {
        const img = new Image();
        img._dataUrl = dataUrl;
        img._label = `${slot + 1}. ${label}`;
        img._sceneTitle = label;
        img.onload = () => {
          if (!stillCurrent()) { if (doneCb) doneCb(false); return; }
          if (!Array.isArray(campaign.uploadedPhotos)) campaign.uploadedPhotos = [];
          if (!Array.isArray(campaign.scenePlan)) campaign.scenePlan = [];
          arReleasePhoto(campaign.uploadedPhotos[slot]);
          campaign.uploadedPhotos[slot] = img;
          if (!campaign.scenePlan[slot]) campaign.scenePlan[slot] = {};
          campaign.scenePlan[slot].photoIdx = slot;
          if (typeof renderPhotoThumbnailsGrid === 'function') renderPhotoThumbnailsGrid();
          if (typeof window.arVaultSaveImages === 'function') window.arVaultSaveImages(campaign.uploadedPhotos, 'ai');
          if (typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
          if (typeof renderCutEditorPanel === 'function') renderCutEditorPanel();
          if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
          if (window.__timelines?.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
          if (doneCb) doneCb(true);
        };
        img.onerror = () => { if (doneCb) doneCb(false); };
        img.src = dataUrl;
      };

      if (arUseLocalSceneImages()) return arApplyLocalSceneImages(payload, applySlotImage, stillCurrent, noticeEl);

      const activity = arBeginGeneration('images', '컷 이미지 만드는 중…');
      let progressError = '';
      try {
        if (noticeEl) {
          noticeEl.classList.remove('hidden');
          noticeEl.textContent = `[${label}]에 맞는 이미지를 만드는 중이에요.`;
        }
        const promptRes = await fetch('/api/generate-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'scene-prompts', ...payload })
        });
        const pj = await promptRes.json().catch(() => ({}));
        if (!stillCurrent()) return;
        const prompts = Array.isArray(pj.prompts) ? pj.prompts : [];
        if (!promptRes.ok || !pj.ok || !prompts.length) {
          progressError = pj.message || '컷 이미지를 만들지 못했습니다.';
          if (noticeEl) {
            const reason = pj.error === 'quota_exceeded'
              ? '계정의 AI 생성 한도에 도달했어요. 내 계정에서 사용량을 확인해 주세요.'
              : pj.message || `[${label}]의 이미지 설명을 만들지 못했어요.`;
            noticeEl.textContent = `0/${payload.totalCuts}컷 교체 · 기존 사진을 유지했어요. ${reason}`;
          }
          return;
        }

        const totalCutsTarget = Math.max(prompts.length, Math.min(10, Number(payload.totalCuts) || prompts.length));
        let readyCount = 0;
        let failedCount = 0;
        let firstError = '';
        // 프로 플랜(최대 10장) 생성 시에도 API 한도/타임아웃 없이 안정적으로 생성되도록 최대 4장 동시 병렬 배치
        const CONCURRENCY = 4;
        let nextIdx = 0;
        const runWorker = async () => {
          while (nextIdx < prompts.length) {
            const idx = nextIdx++;
            const imagePrompt = prompts[idx];
            if (!stillCurrent()) return;
            try {
              const imgRes = await fetch('/api/generate-script', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: 'scene-image', imagePrompt: arScenePromptWithVehicle(imagePrompt, payload), index: idx, industry: payload.industry || IND.key })
              });
              const ij = await imgRes.json().catch(() => ({}));
              if (!stillCurrent()) return;
              if (!imgRes.ok || !ij.ok || !ij.image || !ij.image.dataUrl) { failedCount += 1; firstError = firstError || ij.message || ij.error || 'kie_image_failed'; continue; }
              const compactUrl = await arDownscaleSceneDataUrl(ij.image.dataUrl);
              if (!stillCurrent()) return;
              const applied = [];
              for (let slot = idx; slot < totalCutsTarget; slot += prompts.length) {
                applied.push(new Promise(resolve => applySlotImage(slot, compactUrl, resolve)));
              }
              const results = await Promise.all(applied);
              readyCount += results.filter(Boolean).length;
              activity.update(`컷 이미지 적용 중 · ${readyCount}/${totalCutsTarget}`);
              if (results.includes(false)) { failedCount += 1; firstError ||= 'kie_image_download_failed'; }
            } catch (e) { failedCount += 1; firstError = firstError || 'kie_image_failed'; }
          }
        };
        await Promise.all(Array.from({ length: Math.min(CONCURRENCY, prompts.length) }, () => runWorker()));
        if (!stillCurrent()) return;
        if (readyCount === totalCutsTarget) {
          const replaced = campaign.uploadedPhotos.splice(totalCutsTarget);
          replaced.forEach(arReleasePhoto);
          renderPhotoThumbnailsGrid();
          renderDynamicCutCardsUI();
          if (noticeEl) {
            noticeEl.textContent = prompts.length < totalCutsTarget
              ? `[${label}] 스탠다드 기준 ${prompts.length}장으로 ${readyCount}컷에 순환 적용했어요. (프로 요금제는 전 컷 최대 10장 전부 다른 이미지 생성)`
              : `[${label}] 전 컷 고유 이미지 ${prompts.length}장으로 ${readyCount}컷을 교체했어요.`;
          }
        } else if (failedCount && noticeEl) {
          progressError = `이미지 ${readyCount}/${totalCutsTarget}컷 적용 · 사진 단계에서 확인해 주세요.`;
          const messages = { missing_kie_key: 'KIE API 키가 설정되지 않았습니다.', kie_insufficient_credits: 'KIE 크레딧이 부족합니다.', kie_invalid_key: 'KIE API 키를 확인해 주세요.', kie_rate_limited: '요청이 많습니다. 잠시 후 다시 시도해 주세요.', kie_image_timeout: '이미지 생성이 지연되고 있습니다. 잠시 후 확인해 주세요.', kie_image_download_failed: '생성된 이미지를 받지 못했습니다.', kie_image_failed: 'KIE 이미지 생성에 실패했습니다.' };
          noticeEl.textContent = `${readyCount}/${totalCutsTarget}컷 교체 · 나머지 컷은 기존 사진을 유지했어요. ${messages[firstError] || firstError}`;
        }
      } catch (e) {
        if (noticeEl && stillCurrent()) noticeEl.textContent = '이미지 생성기에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.';
        progressError = '이미지 생성기에 연결하지 못했습니다.';
      } finally {
        if (progressError && stillCurrent()) activity.fail(progressError);
        else activity.end();
      }
    }

    // 작업별 직접 링크와 외부 서비스 인증 복귀는 해당 편집 화면을 유지한다.
    function arShowStudioServices(show) {
      const view = document.getElementById('viewPreview');
      view.classList.toggle('ar-service-home',show);
      document.body.classList.toggle('ar-work-docked', !show && arUsesWorkflowSheet());
      if (show) view.querySelector('#startAutoReels')?.focus({preventScroll:true});
    }
    (function initServiceMenu() {
      const view=document.getElementById('viewPreview');
      if(!view)return;
      const route=new URL(location.href);
      const special=Array.from(route.searchParams.keys()).some(k=>!['v','mobile','ind','utm_source','utm_medium','utm_campaign'].includes(k) && !(k==='from' && route.searchParams.get(k)==='shorts'));

      document.getElementById('studioCutEdit').addEventListener('click',()=>openCutEditor(window.__arPinnedCut >= 0 ? window.__arPinnedCut : getCutIndexAt(window.__timelines?.main?.currentTime || 0),'caption'));
      const openHome=!special && !route.hash && !/^\/admin/.test(route.pathname);
      view.classList.toggle('ar-service-home',openHome);
      document.getElementById('startAutoReels').addEventListener('click',()=>{
        document.body.classList.remove('ar-meme-mode');
        document.getElementById('arMemeShortsBox')?.classList.add('hidden');
        document.getElementById('arShoppingShortsBox')?.classList.add('hidden');
        const hTitle = document.getElementById('previewDealerHeader');
        if (hTitle) hTitle.textContent = '오늘의 릴스 만들기';
        arShowStudioServices(false);
        arSetupSheetMode();
        switchStudioTab('topic',true);
        if(typeof window.arNavPush==='function') window.arNavPush({mode:'reels',tab:'topic'});
        else history.pushState({...history.state,arReelsWorkspace:true},'');
        arToggleSheet(false);
        document.getElementById('studioWorkflowColumn').scrollTop=0;
        document.getElementById('studioTabBtn_topic')?.focus({preventScroll:true});
      });
      document.getElementById('showStudioServices').addEventListener('click',()=>{
        arShowStudioServices(true);
        if(typeof window.arNavPush==='function') window.arNavPush({mode:'home'});
        else history.pushState({...history.state,arReelsWorkspace:false},'');
      });
    })();

    // ===== 🛒 유튜브 쇼핑 · 쿠팡 파트너스 제휴 쇼츠 모듈 =====
    (function initShoppingShortsModule() {
      const SHOP_CATALOG = [
        { key: 'digital', label: '디지털·소형가전', picks: ['로보락 로봇청소기', '미닉스 음식물처리기', '무선 핸디 청소기', '미니 빔프로젝터', '노이즈캔슬링 이어폰'] },
        { key: 'kitchen', label: '주방·생활용품', picks: ['올스텐 에어프라이어', '자동 센서 휴지통', '캡슐 커피머신', '진공 쌀통', '접이식 건조대'] },
        { key: 'beauty', label: '뷰티·헤어기기', picks: ['다이슨 에어랩 스타일러', '고속 BLDC 드라이기', '홈케어 LED 마스크', '갈바닉 마사지기', '무선 고데기'] },
        { key: 'fitness', label: '홈트·건강', picks: ['가정용 워킹패드', '스마트 체성분 체중계', '마사지건 미니', '자동 혈압계', '접이식 스텝퍼'] },
        { key: 'car', label: '차량용품', picks: ['맥세이프 차량용 무선충전기', '차량용 무선 청소기', 'HUD 헤드업 디스플레이', '통풍 쿨시트 방석', '4K 블랙박스'] },
        { key: 'pet', label: '반려동물', picks: ['고양이 자동 화장실', '반려동물 자동 급식기', '강아지 털 드라이룸', '무선 반려동물 정수기', '슬개골 미끄럼방지 매트'] }
      ];
      let activeCat = SHOP_CATALOG[0].key;
      window.__arShoppingMeta = null;

      function renderCatalog() {
        const catRow = document.getElementById('arShopCatRow');
        const pickRow = document.getElementById('arShopPickRow');
        if (!catRow || !pickRow) return;
        catRow.replaceChildren();
        SHOP_CATALOG.forEach((cat) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ar-shop-chip' + (cat.key === activeCat ? ' is-active' : '');
          btn.textContent = cat.label;
          btn.onclick = () => { activeCat = cat.key; renderCatalog(); };
          catRow.append(btn);
        });
        const cur = SHOP_CATALOG.find((c) => c.key === activeCat) || SHOP_CATALOG[0];
        pickRow.replaceChildren();
        cur.picks.forEach((name) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ar-shop-pick';
          btn.textContent = '+ ' + name;
          btn.onclick = () => {
            const inp = document.getElementById('arShopProductInput');
            if (inp) { inp.value = name; inp.focus(); }
          };
          pickRow.append(btn);
        });
      }

      function renderResultMeta(meta) {
        window.__arShoppingMeta = meta;
        const box = document.getElementById('arShopResultBox');
        if (box) box.classList.toggle('hidden', !meta);
        if (!meta) return;
        const t = document.getElementById('arShopOutTitle');
        const c = document.getElementById('arShopOutComment');
        const d = document.getElementById('arShopOutDesc');
        if (t) t.textContent = meta.ytTitle || '';
        if (c) c.textContent = meta.pinnedComment || '';
        if (d) d.textContent = meta.ytDescription || '';

        const pubBox = document.getElementById('arShopPublishCopyBox');
        const pubSum = document.getElementById('arShopPubSummary');
        if (pubBox) pubBox.classList.remove('hidden');
        if (pubSum) pubSum.textContent = `제목: ${meta.ytTitle || ''}`;
      }

      window.arOpenShoppingShorts = function arOpenShoppingShorts() {
        document.body.classList.remove('ar-meme-mode', 'ar-anime-mode');
        document.body.classList.add('ar-shopping-mode');
        document.getElementById('arMemeShortsBox')?.classList.add('hidden');
        document.getElementById('arAnimeShortsBox')?.classList.add('hidden');
        const box = document.getElementById('arShoppingShortsBox');
        if (box) box.classList.remove('hidden');
        renderCatalog();
        const hTitle = document.getElementById('previewDealerHeader');
        if (hTitle) hTitle.textContent = '쇼핑 · 제휴 쇼츠 만들기';
        if (typeof arShowStudioServices === 'function') arShowStudioServices(false);
        if (typeof arSetupSheetMode === 'function') arSetupSheetMode();
        if (typeof switchStudioTab === 'function') switchStudioTab('topic', true);
        if (typeof arToggleSheet === 'function') arToggleSheet(false);
        const col = document.getElementById('studioWorkflowColumn');
        if (col) col.scrollTop = 0;
        setTimeout(() => document.getElementById('arShopProductInput')?.focus(), 120);
      };

      window.arCloseShoppingShorts = function arCloseShoppingShorts() {
        document.body.classList.remove('ar-shopping-mode');
        document.getElementById('arShoppingShortsBox')?.classList.add('hidden');
        const hTitle = document.getElementById('previewDealerHeader');
        if (hTitle) hTitle.textContent = '오늘의 릴스 만들기';
      };

      window.arCopyShopField = function arCopyShopField(field) {
        const meta = window.__arShoppingMeta;
        const val = meta && meta[field] ? String(meta[field]) : '';
        if (!val) return;
        const labels = { ytTitle: '쇼츠 제목', pinnedComment: '고정 댓글 문구', ytDescription: '설명란 + 제휴 고지' };
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(val)
            .then(() => { if (typeof arToast === 'function') arToast(`${labels[field] || '문구'}를 복사했습니다!`, true); })
            .catch(() => { if (typeof arToast === 'function') arToast('복사에 실패했습니다. 직접 선택해 복사해 주세요.'); });
        }
      };

      window.arSearchShopProductPhotos = function arSearchShopProductPhotos() {
        const q = String(window.__arShoppingMeta?.photoQuery || document.getElementById('arShopProductInput')?.value || '').trim();
        if (typeof arOpenWebPhotoSearch === 'function') {
          arOpenWebPhotoSearch(0, q);
        }
      };

      window.arGenerateShoppingShorts = async function arGenerateShoppingShorts() {
        const prodEl = document.getElementById('arShopProductInput');
        const hiEl = document.getElementById('arShopHighlightsInput');
        const ctaEl = document.getElementById('arShopCtaType');
        const langEl = document.getElementById('arShopLang');
        const btn = document.getElementById('arShopGenBtn');
        const statusEl = document.getElementById('arShopStatus');
        const product = String(prodEl?.value || '').trim();
        if (!product) {
          if (statusEl) statusEl.textContent = '먼저 상품명을 입력하거나 위 추천 상품을 눌러 주세요.';
          prodEl?.focus();
          return;
        }
        if (typeof arRequireAiAccess === 'function' && !arRequireAiAccess()) return;
        const catObj = SHOP_CATALOG.find((c) => c.key === activeCat) || SHOP_CATALOG[0];
        const targetDuration = arReadTopicDurationSec();
        const cutCount = arCutsForDuration(targetDuration);
        if (btn) { btn.disabled = true; btn.textContent = `${targetDuration}초 쇼핑 쇼츠 대본 만드는 중…`; }
        if (statusEl) statusEl.textContent = `[${product}] ${targetDuration}초(${cutCount}컷) 대본과 업로드 문구를 만들고 있어요…`;

        try {
          const resp = await fetch('/api/generate-script', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'shopping-shorts',
              product,
              category: catObj.label,
              highlights: String(hiEl?.value || '').trim(),
              ctaType: ctaEl?.value === 'comment' ? 'comment' : 'tag',
              lang: langEl?.value || 'ko',
              targetDuration,
              cutCount
            })
          });
          const json = await resp.json().catch(() => null);
          if (!resp.ok || !json?.ok || !json?.data) {
            throw new Error(json?.message || '대본을 만들지 못했어요. 다시 시도해 주세요.');
          }
          const d = json.data;
          campaign.vehicle = product;
          campaign.vehicleEntered = true;
          campaign.hook = d.cutCaptions[0] || product;
          campaign.cutCaptions = d.cutCaptions.slice();
          campaign.ttsLines = (Array.isArray(d.ttsLines) && d.ttsLines.length ? d.ttsLines : d.cutCaptions).slice();
          campaign.cutCountOverride = campaign.cutCaptions.length;
          const pInp = document.getElementById('aiPromptInput');
          if (pInp) pInp.value = product;

          if (typeof arFinishScriptApply === 'function') arFinishScriptApply(campaign.cutCaptions.length);
          renderResultMeta(d);
          if (statusEl) statusEl.textContent = `완성! 화면을 탭하면 바로 성우 음성을 들을 수 있고, 아래 버튼으로 상품 실사진을 채울 수 있어요.`;
          if (typeof arToast === 'function') arToast(`[${product}] 쇼핑 쇼츠 대본 + 고정 댓글 완성!`, true);
        } catch (err) {
          if (statusEl) statusEl.textContent = err.message || '생성에 실패했습니다. 다시 시도해 주세요.';
          if (typeof arToast === 'function') arToast(err.message || '생성에 실패했습니다.');
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '🛒 쇼핑 쇼츠 대본 + 고정 댓글 한 번에 만들기'; }
        }
      };

      // =========================================================================
      // ★ 유튜브 쇼츠 자동화 확장 4종 (쿠팡/쇼핑몰 링크 자동 사진 · 애니메이션 쇼츠 · 한/영/일 다국어 팩 · 전용 썸네일 PNG)
      // =========================================================================
      async function arApplyUrlPhotoToCut(cutIdx, photoUrl, title, needsProxy) {
        const dlUrl = needsProxy && typeof arPhotoProxyUrl === 'function' ? arPhotoProxyUrl(photoUrl) : photoUrl;
        const resp = await fetch(dlUrl, { credentials: needsProxy ? 'same-origin' : 'omit', signal: AbortSignal.timeout(18000) });
        if (!resp.ok) throw new Error('photo_fetch_failed');
        const blob = await resp.blob();
        const mime = String(blob.type || 'image/jpeg').toLowerCase();
        if (!/^image\/(?:jpeg|jpg|png|webp|gif)$/.test(mime)) throw new Error('invalid_mime');
        const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
        const file = new File([blob], `shop_cut_${cutIdx + 1}.${ext}`, { type: mime });
        if (typeof arReplaceCutMediaFile === 'function') {
          return await arReplaceCutMediaFile(cutIdx, file, null, { title: title || `상품 ${cutIdx + 1}컷`, current: () => true });
        }
        return false;
      }

      async function arApplyDataUrlToCut(cutIdx, dataUrl, title) {
        const resp = await fetch(dataUrl);
        const blob = await resp.blob();
        const mime = String(blob.type || 'image/png').toLowerCase();
        const ext = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : mime.includes('webp') ? 'webp' : 'png';
        const file = new File([blob], `anime_cut_${cutIdx + 1}.${ext}`, { type: mime });
        if (typeof arReplaceCutMediaFile === 'function') {
          return await arReplaceCutMediaFile(cutIdx, file, null, { title: title || `애니 ${cutIdx + 1}컷`, current: () => true });
        }
        return false;
      }

      async function arCompactRefDataUrl(dataUrl) {
        if (!dataUrl || !dataUrl.startsWith('data:image/')) return '';
        return await new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            try {
              const maxSide = 448;
              const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
              const w = Math.max(64, Math.round(img.width * scale));
              const h = Math.max(64, Math.round(img.height * scale));
              const c = document.createElement('canvas');
              c.width = w; c.height = h;
              c.getContext('2d').drawImage(img, 0, 0, w, h);
              resolve(c.toDataURL('image/jpeg', 0.8));
            } catch (_) { resolve(''); }
          };
          img.onerror = () => resolve('');
          img.src = dataUrl;
        });
      }

      // 2. 쿠팡 · 쇼핑몰 링크 붙여넣기 → 상품명/가격/실사진 컷 자동 채우기
      window.arPasteShopUrl = async function arPasteShopUrl() {
        const inp = document.getElementById('arShopUrlInput');
        if (!inp) return;
        try {
          const txt = await navigator.clipboard.readText();
          if (txt && txt.trim()) {
            inp.value = txt.trim();
            window.arAutoFillShopProductFromUrl();
            return;
          }
        } catch (_) {}
        inp.focus();
        if (typeof arToast === 'function') arToast('상품 페이지 링크를 입력 칸에 붙여넣어 주세요.');
      };

      window.arAutoFillShopProductFromUrl = async function arAutoFillShopProductFromUrl() {
        const urlEl = document.getElementById('arShopUrlInput');
        const prodEl = document.getElementById('arShopProductInput');
        const hiEl = document.getElementById('arShopHighlightsInput');
        const btn = document.getElementById('arShopUrlFillBtn');
        const st = document.getElementById('arShopUrlStatus');
        const rawUrl = String(urlEl?.value || '').trim();
        const fallbackQ = String(prodEl?.value || '').trim();
        if (!rawUrl && !fallbackQ) {
          if (st) { st.classList.remove('hidden'); st.textContent = '쿠팡/쇼핑몰 상품 링크 또는 아래 상품명을 입력해 주세요.'; }
          urlEl?.focus();
          return;
        }
        if (btn) { btn.disabled = true; btn.textContent = '가져오는 중…'; }
        if (st) { st.classList.remove('hidden'); st.textContent = '상품 정보와 고화질 사진을 불러오고 있어요…'; }
        try {
          const endpoint = rawUrl
            ? `/api/trends?productUrl=${encodeURIComponent(rawUrl)}&q=${encodeURIComponent(fallbackQ)}`
            : `/api/trends?webPhoto=1&q=${encodeURIComponent(fallbackQ)}&sort=sim&industry=shop`;
          const resp = await fetch(endpoint);
          const json = await resp.json().catch(() => null);
          const photos = Array.isArray(json?.photos) ? json.photos : (Array.isArray(json?.items) ? json.items : []);
          if (json?.title && prodEl && !prodEl.value.trim()) prodEl.value = json.title;
          if (json?.price && hiEl && !hiEl.value.includes(json.price)) {
            hiEl.value = hiEl.value.trim() ? `${json.price} · ${hiEl.value.trim()}` : json.price;
          }
          if (!photos.length) {
            throw new Error(json?.message || '상품 사진을 찾지 못했어요. 상품명을 입력한 뒤 다시 눌러 주세요.');
          }
          const targetCuts = Math.min(photos.length, Math.max(4, typeof getTargetCutCount === 'function' ? getTargetCutCount() : 6));
          let filled = 0;
          for (let i = 0; i < targetCuts; i++) {
            const ph = photos[i];
            if (!ph?.fullUrl && !ph?.thumbUrl) continue;
            if (st) st.textContent = `상품 사진 컷 채우는 중… (${i + 1}/${targetCuts})`;
            try {
              const ok = await arApplyUrlPhotoToCut(i, ph.fullUrl || ph.thumbUrl, ph.title || json?.title, ph.needsProxy !== false);
              if (ok) filled++;
            } catch (_) {
              if (ph.thumbUrl && ph.thumbUrl !== ph.fullUrl) {
                try {
                  const ok2 = await arApplyUrlPhotoToCut(i, ph.thumbUrl, ph.title || json?.title, ph.needsProxy !== false);
                  if (ok2) filled++;
                } catch (_) {}
              }
            }
          }
          if (filled > 0) {
            const note = json?.note ? ` (${json.note})` : '';
            if (st) st.textContent = `완료! 상품 사진 ${filled}장을 1~${filled}컷에 자동으로 채웠습니다.${note}`;
            if (typeof arToast === 'function') arToast(`상품 사진 ${filled}장 자동 배치 완료!`, true);
          } else {
            throw new Error('원본 서버에서 사진을 내려받지 못했어요. 아래 [🔍 상품 실사진 찾기]를 이용해 주세요.');
          }
        } catch (err) {
          if (st) st.textContent = err.message || '상품 사진을 불러오지 못했어요.';
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '사진 자동 채우기'; }
        }
      };

      // 1. 애니메이션 정보 쇼츠 전용 모드 (동일 캐릭터 화풍 일러스트 전체 컷 생성)
      const ANIME_TOPICS = [
        '백만장자 되는 습관 5가지',
        '잠 잘 오는 뇌과학 비법',
        '부자들이 절대 안 하는 말',
        '아침 5분 인생 바꾸는 루틴',
        '살 안 찌는 식사 순서',
        '구독자 0명에서 수익화하는 구조'
      ];
      window.__arAnimeState = { data: null, generated: {} };

      function renderAnimeTopicChips() {
        const wrap = document.getElementById('arAnimeTopicChips');
        if (!wrap || wrap.childElementCount) return;
        ANIME_TOPICS.forEach((t) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium bg-[#1e1b2e] border border-[#a78bfa]/30 text-[#e9d5ff] hover:bg-[#2d2648] cursor-pointer';
          b.textContent = t;
          b.onclick = () => {
            const inp = document.getElementById('arAnimeTopicInput');
            if (inp) { inp.value = t; inp.focus(); }
          };
          wrap.appendChild(b);
        });
      }

      function renderAnimeCutGrid() {
        const grid = document.getElementById('arAnimeCutGrid');
        const st = window.__arAnimeState;
        if (!grid || !st?.data) return;
        const prompts = st.data.sceneImagePrompts || [];
        const caps = st.data.cutCaptions || [];
        grid.innerHTML = prompts.map((_, idx) => {
          const imgUrl = st.generated[idx] || '';
          const cap = String(caps[idx] || `${idx + 1}컷`).replace(/</g, '&lt;');
          return `
            <div class="ar-anime-cut-card">
              <div class="ar-anime-cut-thumb cursor-pointer" id="arAnimeThumb_${idx}" onclick="if (typeof seekToTime === 'function' && typeof getCutStart === 'function') seekToTime(getCutStart(${idx}) + 0.12)" title="누르면 미리보기에서 ${idx + 1}컷 바로 보기">
                ${imgUrl ? `<img src="${imgUrl}" alt="${idx + 1}컷 일러스트" />` : `<span>${idx + 1}컷 대기</span>`}
              </div>
              <div class="text-[10.5px] text-[#e2e8f0] truncate">${idx + 1}. ${cap}</div>
              <button type="button" onclick="arRegenerateSingleAnimeCut(${idx})" class="ar-suite-btn-sm btn-secondary w-full text-[10.5px] cursor-pointer">${imgUrl ? '↻ 다시 그리기' : '이 컷 그리기'}</button>
            </div>`;
        }).join('');
      }

      document.getElementById('startAutoReels')?.addEventListener('click', () => {
        document.body.classList.remove('ar-anime-mode', 'ar-shopping-mode');
        document.getElementById('arAnimeShortsBox')?.classList.add('hidden');
        document.getElementById('arShoppingShortsBox')?.classList.add('hidden');
      });

      window.arOpenAnimeShorts = function arOpenAnimeShorts() {
        document.body.classList.remove('studio-home', 'ar-meme-mode', 'ar-shopping-mode');
        document.body.classList.add('ar-anime-mode');
        document.getElementById('arMemeShortsBox')?.classList.add('hidden');
        document.getElementById('arShoppingShortsBox')?.classList.add('hidden');
        const animeBox = document.getElementById('arAnimeShortsBox');
        if (animeBox) animeBox.classList.remove('hidden');
        renderAnimeTopicChips();
        const hTitle = document.getElementById('previewDealerHeader');
        if (hTitle) hTitle.textContent = '애니메이션 정보 쇼츠 만들기';
        if (typeof arShowStudioServices === 'function') arShowStudioServices(false);
        if (typeof arSetupSheetMode === 'function') arSetupSheetMode();
        if (typeof switchStudioTab === 'function') switchStudioTab('topic', true);
        if (typeof arToggleSheet === 'function') arToggleSheet(false);
        const col = document.getElementById('studioWorkflowColumn');
        if (col) col.scrollTop = 0;
        setTimeout(() => document.getElementById('arAnimeTopicInput')?.focus(), 120);
      };

      window.arCloseAnimeShorts = function arCloseAnimeShorts() {
        document.body.classList.remove('ar-anime-mode');
        document.getElementById('arAnimeShortsBox')?.classList.add('hidden');
        const hTitle = document.getElementById('previewDealerHeader');
        if (hTitle) hTitle.textContent = '오늘의 릴스 만들기';
      };

      function arRequireProForAnime(statusEl) {
        if (typeof arRequireAiAccess === 'function' && !arRequireAiAccess()) return false;
        const tier = (typeof AR_SERVER !== 'undefined' && AR_SERVER?.me?.entitlement?.tier) || '';
        if (tier !== 'pro' && !window.AR_SERVER?.me?.entitlement?.trialPro) {
          const msg = '애니메이션 · 고화질 캐릭터 일러스트는 프로(Pro) 플랜 전용 기능입니다.';
          if (statusEl) statusEl.textContent = msg;
          if (typeof arToast === 'function') arToast(msg);
          if (typeof openBillingCheckoutModal === 'function') openBillingCheckoutModal(false);
          return false;
        }
        return true;
      }

      window.arGenerateAnimeShorts = async function arGenerateAnimeShorts() {
        const topicEl = document.getElementById('arAnimeTopicInput');
        const langEl = document.getElementById('arAnimeLangSelect');
        const styleVal = document.getElementById('arPhotoAnimeStyle')?.value || 'cartoon_mascot';
        const charVal = String(document.getElementById('arPhotoAnimeChar')?.value || '').trim();
        const btn = document.getElementById('arAnimeScriptBtn');
        const st = document.getElementById('arAnimeStatus');
        const topic = String(topicEl?.value || '').trim();
        if (!topic) {
          if (st) st.textContent = '주제 키워드를 입력하거나 추천 주제를 눌러 주세요.';
          topicEl?.focus();
          return;
        }
        if (!arRequireProForAnime(st)) return;
        const targetDuration = arReadTopicDurationSec();
        const requestedCuts = arCutsForDuration(targetDuration);
        if (btn) { btn.disabled = true; btn.textContent = `${targetDuration}초(${requestedCuts}컷) 대본 만드는 중…`; }
        if (st) st.textContent = `[${topic}] ${targetDuration}초(${requestedCuts}컷) 대본을 만들고 있어요…`;
        try {
          const resp = await fetch('/api/generate-script', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'anime-shorts',
              topic,
              style: styleVal,
              character: charVal,
              lang: langEl?.value || 'ko',
              targetDuration,
              cutCount: requestedCuts
            })
          });
          const json = await resp.json().catch(() => null);
          if (!resp.ok || !json?.ok || !json?.data) {
            throw new Error(json?.message || '애니메이션 쇼츠 대본 생성에 실패했어요.');
          }
          const d = json.data;
          // 선택한 목표 초와 컷 수를 정확히 유지해 6컷이 3장으로 축약되지 않게 동기화
          const exactCuts = d.cutCaptions.length;
          if (typeof setVideoTotalDuration === 'function') {
            setVideoTotalDuration(targetDuration);
          }
          d._promptKey = JSON.stringify([d.cutCaptions, d.style || styleVal, charVal]);
          window.__arAnimeState = { data: d, generated: {}, refThumb: '', lastEngine: '', aborted: false };
          campaign.vehicle = topic;
          campaign.vehicleEntered = true;
          campaign.hook = d.cutCaptions[0] || topic;
          campaign.cutCaptions = d.cutCaptions.slice();
          campaign.ttsLines = (Array.isArray(d.ttsLines) && d.ttsLines.length ? d.ttsLines : d.cutCaptions).slice();
          campaign.cutCountOverride = exactCuts;
          const pInp = document.getElementById('aiPromptInput');
          if (pInp) pInp.value = topic;
          if (typeof arFinishScriptApply === 'function') arFinishScriptApply(exactCuts);
          if (typeof storyDraft === 'function' && storyDraft()) {
            const sd = storyDraft();
            sd.count = exactCuts;
            sd.manualCount = true;
            if (typeof storyRender === 'function') storyRender();
          }

          renderResultMeta(d);
          const thumbHeadline = document.getElementById('arThumbHeadlineInput');
          if (thumbHeadline && d.thumbnailHook) thumbHeadline.value = d.thumbnailHook;

          const sheetEl = document.getElementById('arAnimeCharSheetText');
          if (sheetEl) sheetEl.textContent = d.characterSheet || '';
          document.getElementById('arAnimeCharSheetRow')?.classList.toggle('hidden', !d.characterSheet);
          const panel = document.getElementById('arAnimeImagePanel');
          if (panel) panel.open = true;
          renderAnimeCutGrid();
          if (st) st.textContent = `${exactCuts}컷 대본 완성! 2 대본에서 확인한 뒤 3 사진에서 일러스트를 생성하세요.`;
          if (typeof arToast === 'function') arToast(`[${topic}] ${exactCuts}컷 대본 완성! 2 대본으로 이동합니다.`, true);
          // 자연스러운 1 주제 -> 2 대본 -> 3 사진 순서로 자동 이동
          if (typeof switchStudioTab === 'function') switchStudioTab('script');
        } catch (err) {
          if (st) st.textContent = err.message || '생성에 실패했습니다.';
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '✨ 대본 만들고 2 대본으로 이동 →'; }
        }
      };

      window.arOpenPhotoAnimePanel = function arOpenPhotoAnimePanel() {
        const panel = document.getElementById('arAnimeImagePanel');
        if (panel) {
          panel.open = true;
          panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };

      window.arGoToPhotoAnimeStep = function arGoToPhotoAnimeStep() {
        if (typeof switchStudioTab === 'function') switchStudioTab('photo');
        setTimeout(() => {
          if (typeof arOpenPhotoAnimePanel === 'function') arOpenPhotoAnimePanel();
        }, 120);
      };

      window.arStopAnimeGeneration = function arStopAnimeGeneration() {
        if (window.__arAnimeState) window.__arAnimeState.aborted = true;
        const st = document.getElementById('arPhotoAnimeStatus');
        if (st) st.textContent = '중지 요청됨 — 현재 컷 완료 후 멈춥니다.';
      };

      function arSetAnimeProgress(done, total, show) {
        const wrap = document.getElementById('arAnimeProgressWrap');
        const label = document.getElementById('arAnimeProgressLabel');
        const bar = document.getElementById('arAnimeProgressBar');
        if (wrap) wrap.classList.toggle('hidden', !show);
        if (!show) return;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        if (label) label.textContent = `이미지: ${done}/${total} (${pct}%)`;
        if (bar) bar.style.width = `${pct}%`;
      }

      async function arEnsureAnimePromptsForCurrentScript(statusEl) {
        const caps = Array.isArray(campaign?.cutCaptions) ? campaign.cutCaptions.map((s) => String(s || '').trim()).filter(Boolean) : [];
        const style = document.getElementById('arPhotoAnimeStyle')?.value || 'cartoon_mascot';
        const character = String(document.getElementById('arPhotoAnimeChar')?.value || '').trim();
        const topic = String(campaign?.vehicle || document.getElementById('aiPromptInput')?.value || document.getElementById('arAnimeTopicInput')?.value || caps[0] || '').trim();
        const curKey = JSON.stringify([caps, style, character]);
        const cur = window.__arAnimeState?.data;
        if (cur && cur._promptKey === curKey && Array.isArray(cur.sceneImagePrompts) && cur.sceneImagePrompts.length === caps.length) {
          return cur;
        }
        if (!caps.length && !topic) {
          throw new Error('먼저 1 주제와 2 대본에서 대본을 작성해 주세요.');
        }
        if (statusEl) statusEl.textContent = `현재 ${caps.length || 6}컷 대본에 맞춰 캐릭터(${character || '자동'})와 장면 프롬프트를 설계하고 있어요…`;
        const resp = await fetch('/api/generate-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'anime-prompts',
            topic,
            cutCaptions: caps,
            style,
            character,
            cutCount: caps.length || 6
          })
        });
        const json = await resp.json().catch(() => null);
        if (!resp.ok || !json?.ok || !json?.data?.sceneImagePrompts?.length) {
          throw new Error(json?.message || '장면 프롬프트 설계에 실패했어요.');
        }
        const merged = {
          ...(cur || {}),
          ...json.data,
          cutCaptions: caps.length ? caps : (cur?.cutCaptions || []),
          _promptKey: curKey
        };
        window.__arAnimeState = { data: merged, generated: {}, refThumb: '', lastEngine: '', aborted: false };
        const sheetEl = document.getElementById('arAnimeCharSheetText');
        if (sheetEl) sheetEl.textContent = merged.characterSheet || '';
        document.getElementById('arAnimeCharSheetRow')?.classList.toggle('hidden', !merged.characterSheet);
        renderAnimeCutGrid();
        return merged;
      }

      window.arRegenerateSingleAnimeCut = async function arRegenerateSingleAnimeCut(idx, refDataUrlOverride) {
        const data = window.__arAnimeState?.data;
        if (!data || !Array.isArray(data.sceneImagePrompts) || !data.sceneImagePrompts[idx]) return false;
        if (!arRequireProForAnime(document.getElementById('arPhotoAnimeStatus'))) return false;
        const qualityMode = document.getElementById('arPhotoAnimeQuality')?.value || 'kie_pro';
        const thumb = document.getElementById(`arAnimeThumb_${idx}`);
        if (thumb) thumb.innerHTML = '<span style="color:#c4b5fd">그리는 중…</span>';
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            let refData = refDataUrlOverride || '';
            if (!refData && idx > 0 && window.__arAnimeState.generated[0]) {
              if (!window.__arAnimeState.refThumb) {
                window.__arAnimeState.refThumb = await arCompactRefDataUrl(window.__arAnimeState.generated[0]);
              }
              refData = window.__arAnimeState.refThumb || '';
            }
            const resp = await fetch('/api/generate-script', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                mode: 'scene-image',
                styleMode: 'illustration',
                qualityMode,
                index: idx,
                imagePrompt: data.sceneImagePrompts[idx],
                referenceImageDataUrl: idx > 0 ? refData : '',
                skipTranslation: true,
                aspectRatio: '9:16',
                industry: typeof IND !== 'undefined' ? IND.key : 'other'
              })
            });
            const json = await resp.json().catch(() => null);
            const imgDataUrl = json?.image?.dataUrl;
            if (!resp.ok || !json?.ok || !imgDataUrl) {
              throw new Error(json?.error || '이미지 생성 실패');
            }
            const applied = await arApplyDataUrlToCut(idx, imgDataUrl, `${data.topic || '일러스트'} ${idx + 1}컷`);
            if (!applied) {
              if (thumb) thumb.textContent = '이미지 적용 실패';
              return false;
            }
            window.__arAnimeState.generated[idx] = imgDataUrl;
            if (json?.image?.engine) window.__arAnimeState.lastEngine = json.image.engine;
            if (idx === 0) {
              window.__arAnimeState.refThumb = await arCompactRefDataUrl(imgDataUrl);
            }
            renderAnimeCutGrid();
            return true;
          } catch (err) {
            if (attempt === 0) {
              if (thumb) thumb.innerHTML = '<span style="color:#fde047">재시도 중…</span>';
              await new Promise((r) => setTimeout(r, 1200));
            } else {
              if (thumb) thumb.innerHTML = '<span style="color:#fca5a5">실패 · 재시도</span>';
              return false;
            }
          }
        }
        return false;
      };

      window.arTestFirstAnimeCut = async function arTestFirstAnimeCut() {
        const testBtn = document.getElementById('arAnimeTestOneBtn');
        const st = document.getElementById('arPhotoAnimeStatus');
        if (!arRequireProForAnime(st)) return;
        const panel = document.getElementById('arAnimeImagePanel');
        if (panel) panel.open = true;
        if (testBtn) { testBtn.disabled = true; testBtn.textContent = '1컷 생성 중…'; }
        try {
          await arEnsureAnimePromptsForCurrentScript(st);
          if (st) st.textContent = '1컷 주인공 화질·성별·화풍을 먼저 테스트 생성하고 있어요…';
          const ok = await window.arRegenerateSingleAnimeCut(0);
          if (ok) {
            if (typeof seekToTime === 'function' && typeof getCutStart === 'function') seekToTime(getCutStart(0) + 0.12);
            const eng = window.__arAnimeState.lastEngine ? ` (${window.__arAnimeState.lastEngine})` : '';
            if (st) st.textContent = `1컷 테스트 완료${eng}! 미리보기 화질이 마음에 들면 [🎨 전체 컷 생성]을 누르세요.`;
            if (typeof arToast === 'function') arToast(`1컷 테스트 완료${eng}!`, true);
          } else {
            if (st) st.textContent = '1컷 생성에 실패했어요. 모델이나 설정을 확인 후 다시 눌러 주세요.';
          }
        } catch (err) {
          if (st) st.textContent = err.message || '1컷 테스트에 실패했어요.';
        } finally {
          if (testBtn) { testBtn.disabled = false; testBtn.textContent = '1컷만 먼저 테스트'; }
        }
      };

      window.arGenerateAllAnimeImages = async function arGenerateAllAnimeImages() {
        const btn = document.getElementById('arAnimeGenAllBtn');
        const testBtn = document.getElementById('arAnimeTestOneBtn');
        const st = document.getElementById('arPhotoAnimeStatus') || document.getElementById('arAnimeStatus');
        if (!arRequireProForAnime(st)) return;
        const panel = document.getElementById('arAnimeImagePanel');
        if (panel) panel.open = true;
        if (btn) { btn.disabled = true; btn.textContent = '프롬프트 준비 중…'; }
        if (testBtn) testBtn.disabled = true;
        let done = 0;
        let success = 0;
        try {
          const data = await arEnsureAnimePromptsForCurrentScript(st);
          window.__arAnimeState.aborted = false;
          const total = data.sceneImagePrompts.length;
          // 컷 수와 스토리 슬롯 수가 맞도록 한 번 더 보정
          if (typeof storyDraft === 'function' && storyDraft() && storyDraft().count !== total) {
            storyDraft().count = total;
            storyDraft().manualCount = true;
            if (typeof storyRender === 'function') storyRender();
          }
          arSetAnimeProgress(0, total, true);
          if (btn) btn.textContent = `생성 중 (0/${total})…`;

          // 1컷부터 N컷까지 순차 생성 (각 컷 실패 시 자동 1회 재시도 + 450ms 간격으로 레이트리밋 방지!)
          for (let idx = 0; idx < total; idx++) {
            if (window.__arAnimeState.aborted) break;
            // 이미 1컷 테스트로 방금 그려둔 게 있으면 재사용해 비용 절약
            if (idx === 0 && window.__arAnimeState.generated[0]) {
              done++; success++;
              arSetAnimeProgress(done, total, true);
              if (btn) btn.textContent = `생성 중 (${done}/${total})…`;
              continue;
            }
            if (st) st.textContent = idx === 0
              ? `1컷 주인공 기준 일러스트를 그리고 있어요… (0/${total})`
              : `1컷 캐릭터를 유지해 ${idx + 1}/${total}컷을 그리고 있어요…`;
            const refThumb = idx > 0 ? (window.__arAnimeState.refThumb || '') : '';
            const ok = await window.arRegenerateSingleAnimeCut(idx, refThumb);
            done++;
            if (ok) success++;
            arSetAnimeProgress(done, total, true);
            if (btn) btn.textContent = `생성 중 (${done}/${total})…`;
            if (idx < total - 1 && !window.__arAnimeState.aborted) {
              await new Promise((r) => setTimeout(r, 450));
            }
          }
          if (success > 0 && typeof seekToTime === 'function' && typeof getCutStart === 'function') {
            seekToTime(getCutStart(0) + 0.12);
          }
          const eng = window.__arAnimeState.lastEngine ? ` · 엔진: ${window.__arAnimeState.lastEngine}` : '';
          if (window.__arAnimeState.aborted) {
            if (st) st.textContent = `중지됨 (${success}/${total}컷 완료${eng}). 남은 컷은 아래 개별 버튼으로 이어서 그릴 수 있어요.`;
          } else {
            if (st) st.textContent = `완료! ${success}/${total}컷 캐릭터 일러스트가 미리보기와 각 컷에 적용됐습니다${eng}.`;
            if (typeof arToast === 'function') arToast(`캐릭터 일러스트 ${success}/${total}컷 적용 완료!`, true);
          }
        } catch (err) {
          if (st) st.textContent = err.message || '일러스트 생성에 실패했어요.';
          if (typeof arToast === 'function') arToast(err.message || '일러스트 생성에 실패했어요.');
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '🎨 전체 컷 생성'; }
          if (testBtn) testBtn.disabled = false;
        }
      };

      // 3. 한·영·일 3개국어 다국어 팩 (원클릭 일괄 변환 + 즉시 전환)
      window.__arMultilangPack = null;
      window.__arMultilangActive = 'ko';

      function syncMultilangButtons(activeLang) {
        document.querySelectorAll('[data-ml-lang],[data-pub-ml]').forEach((btn) => {
          const l = btn.getAttribute('data-ml-lang') || btn.getAttribute('data-pub-ml');
          btn.classList.toggle('is-active', l === activeLang);
        });
      }

      window.arBuildMultilangPack = async function arBuildMultilangPack() {
        const caps = Array.isArray(campaign?.cutCaptions) ? campaign.cutCaptions.filter((s) => String(s || '').trim()) : [];
        const st = document.getElementById('arMultilangStatus');
        const btn = document.getElementById('arMultilangBuildBtn');
        if (!caps.length) {
          if (st) st.textContent = '먼저 위에서 대본을 작성한 뒤 다국어 팩을 만들어 주세요.';
          return;
        }
        if (typeof arRequireAiAccess === 'function' && !arRequireAiAccess()) return;
        if (btn) { btn.disabled = true; btn.textContent = '한·영·일 변환 중…'; }
        if (st) st.textContent = '현재 대본과 업로드 문구를 한국어·영어·일본어 3개 버전으로 동시에 현지화하고 있어요…';
        try {
          const meta = window.__arShoppingMeta || {};
          const resp = await fetch('/api/generate-script', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'multilang-pack',
              cutCaptions: caps,
              ttsLines: Array.isArray(campaign?.ttsLines) && campaign.ttsLines.length ? campaign.ttsLines : caps,
              ytTitle: meta.ytTitle || campaign.hook || caps[0],
              ytDescription: meta.ytDescription || '',
              pinnedComment: meta.pinnedComment || '',
              thumbnailHook: document.getElementById('arThumbHeadlineInput')?.value || caps[0]
            })
          });
          const json = await resp.json().catch(() => null);
          if (!resp.ok || !json?.ok || !json?.pack) {
            throw new Error(json?.message || '다국어 팩을 만들지 못했어요.');
          }
          window.__arMultilangPack = json.pack;
          window.__arMultilangActive = 'ko';
          document.getElementById('arMultilangSwitchRow')?.classList.remove('hidden');
          document.getElementById('arPublishLangBar')?.classList.remove('hidden');
          syncMultilangButtons('ko');
          if (st) st.textContent = '완료! 아래 언어 버튼을 누르면 자막·성우 대사·업로드 제목/설명이 즉시 해당 언어로 바뀝니다.';
          if (typeof arToast === 'function') arToast('🇰🇷🇺🇸🇯🇵 한·영·일 다국어 팩 준비 완료!', true);
        } catch (err) {
          if (st) st.textContent = err.message || '다국어 팩 생성에 실패했습니다.';
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '한·영·일 다시 만들기'; }
        }
      };

      window.arSwitchMultilangPack = function arSwitchMultilangPack(lang) {
        const pack = window.__arMultilangPack;
        if (!pack || !pack[lang]) return;
        const item = pack[lang];
        window.__arMultilangActive = lang;
        syncMultilangButtons(lang);

        campaign.cutCaptions = item.cutCaptions.slice();
        campaign.ttsLines = item.ttsLines.slice();
        campaign.hook = item.cutCaptions[0] || campaign.hook;
        campaign.cutCountOverride = campaign.cutCaptions.length;

        // 업로드 문구 + 썸네일 문구 동시 갱신
        renderResultMeta({
          ytTitle: item.ytTitle,
          ytDescription: item.ytDescription,
          pinnedComment: item.pinnedComment,
          photoQuery: window.__arShoppingMeta?.photoQuery || campaign.vehicle || ''
        });
        const thumbHeadline = document.getElementById('arThumbHeadlineInput');
        if (thumbHeadline && item.thumbnailHook) thumbHeadline.value = item.thumbnailHook;

        if (typeof arFinishScriptApply === 'function') arFinishScriptApply(campaign.cutCaptions.length);
        if (typeof arResetAndRebuildNarration === 'function') arResetAndRebuildNarration();
        const names = { ko: '한국어', en: 'English', ja: '日本語' };
        const st = document.getElementById('arMultilangStatus');
        if (st) st.textContent = `현재 [${names[lang] || lang}] 버전이 적용 중입니다. 화면을 탭해 음성을 듣고, 6 발행에서 바로 저장하세요.`;
        if (typeof arToast === 'function') arToast(`[${names[lang] || lang}] 버전으로 전환했습니다!`, true);
      };

      // 4. 전용 썸네일 자동 생성 · 고화질 PNG 저장
      window.arSyncThumbnailPanel = function arSyncThumbnailPanel() {
        const sel = document.getElementById('arThumbCutSelect');
        if (sel) {
          const total = Math.max(1, typeof getTargetCutCount === 'function' ? getTargetCutCount() : (campaign?.cutCaptions?.length || 4));
          const prev = Number(sel.value) || 0;
          sel.replaceChildren();
          for (let i = 0; i < total; i++) {
            const cap = String(campaign?.cutCaptions?.[i] || '').replace(/\s+/g, ' ').trim().slice(0, 20);
            sel.add(new Option(`${i + 1}컷${cap ? ' · ' + cap : ''}`, String(i)));
          }
          sel.value = String(Math.min(prev, total - 1));
        }
        const hInp = document.getElementById('arThumbHeadlineInput');
        if (hInp && !hInp.value.trim()) {
          const seed = String(campaign?.cutCaptions?.[0] || campaign?.hook || campaign?.vehicle || '').trim();
          if (seed) hInp.value = seed.slice(0, 32);
        }
      };

      function arWrapThumbLines(ctx, text, maxWidth, maxLines) {
        const clean = String(text || '').replace(/\s+/g, ' ').trim();
        if (!clean) return [];
        const words = clean.split(' ');
        const lines = [];
        let cur = '';
        for (const w of words) {
          const test = cur ? cur + ' ' + w : w;
          if (ctx.measureText(test).width <= maxWidth) {
            cur = test;
          } else {
            if (cur) lines.push(cur);
            cur = w;
            if (lines.length >= maxLines - 1) break;
          }
        }
        if (cur && lines.length < maxLines) lines.push(cur);
        // 띄어쓰기가 없는 긴 한국어/일본어 문자열 보정
        if (lines.length === 1 && ctx.measureText(lines[0]).width > maxWidth) {
          const chars = Array.from(lines[0]);
          const splitLines = [];
          let buf = '';
          for (const ch of chars) {
            if (ctx.measureText(buf + ch).width > maxWidth && buf) {
              splitLines.push(buf);
              buf = ch;
              if (splitLines.length >= maxLines - 1) break;
            } else buf += ch;
          }
          if (buf) splitLines.push(buf);
          return splitLines.slice(0, maxLines);
        }
        return lines.slice(0, maxLines);
      }

      window.arRenderStudioThumbnail = function arRenderStudioThumbnail(shouldDownload = false) {
        window.arSyncThumbnailPanel();
        const ratio = document.getElementById('arThumbRatio')?.value === '16:9' ? '16:9' : '9:16';
        const cutIdx = Math.max(0, Number(document.getElementById('arThumbCutSelect')?.value) || 0);
        const headline = String(document.getElementById('arThumbHeadlineInput')?.value || campaign?.cutCaptions?.[cutIdx] || campaign?.hook || campaign?.vehicle || 'AUTOREELS').trim();
        const badge = String(document.getElementById('arThumbBadgeInput')?.value || '').trim();

        const W = ratio === '16:9' ? 1280 : 1080;
        const H = ratio === '16:9' ? 720 : 1920;
        const off = document.createElement('canvas');
        off.width = W;
        off.height = H;
        const ctx = off.getContext('2d');

        // 배경 베이스
        const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
        bgGrad.addColorStop(0, '#0f172a');
        bgGrad.addColorStop(1, '#09090b');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // 선택한 컷의 사진 또는 현재 프리뷰 캔버스 가져오기
        let srcMedia = null;
        try {
          const pIdx = campaign?.scenePlan?.[cutIdx]?.photoIdx ?? cutIdx;
          const photoObj = campaign?.uploadedPhotos?.[pIdx] || campaign?.uploadedPhotos?.[cutIdx] || campaign?.uploadedPhotos?.[0];
          if (photoObj && (photoObj.naturalWidth > 0 || photoObj.videoWidth > 0)) {
            srcMedia = photoObj;
          }
        } catch (_) {}
        if (!srcMedia && typeof canvas !== 'undefined' && canvas && canvas.width > 0) {
          srcMedia = canvas;
        }
        if (srcMedia) {
          const sw = srcMedia.naturalWidth || srcMedia.videoWidth || srcMedia.width;
          const sh = srcMedia.naturalHeight || srcMedia.videoHeight || srcMedia.height;
          if (sw > 0 && sh > 0) {
            const scale = Math.max(W / sw, H / sh);
            const dw = sw * scale;
            const dh = sh * scale;
            ctx.drawImage(srcMedia, (W - dw) / 2, (H - dh) / 2, dw, dh);
          }
        }

        // 시네마틱 하단/중앙 대비 그라데이션 오버레이
        const veil = ctx.createLinearGradient(0, H * 0.28, 0, H);
        veil.addColorStop(0, 'rgba(0,0,0,0.08)');
        veil.addColorStop(0.55, 'rgba(0,0,0,0.48)');
        veil.addColorStop(1, 'rgba(0,0,0,0.88)');
        ctx.fillStyle = veil;
        ctx.fillRect(0, 0, W, H);

        // 타이포그래피 설정
        const padX = Math.round(W * 0.08);
        const maxTextW = W - padX * 2;
        const fontSize = ratio === '16:9' ? 84 : 96;
        ctx.font = `900 ${fontSize}px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const lines = arWrapThumbLines(ctx, headline, maxTextW, 3);
        const lineH = Math.round(fontSize * 1.2);
        const blockH = lines.length * lineH;
        const centerY = ratio === '16:9' ? H * 0.62 : H * 0.66;
        const startY = centerY - blockH / 2 + lineH / 2;

        // 선택 상단 배지 (구형 iOS Safari 호환 라운드 사각형)
        if (badge) {
          ctx.save();
          const bFont = ratio === '16:9' ? 32 : 36;
          ctx.font = `800 ${bFont}px "Pretendard Variable", Pretendard, sans-serif`;
          const bw = Math.min(maxTextW, ctx.measureText(badge).width + 52);
          const bh = Math.round(bFont * 1.85);
          const bx = (W - bw) / 2;
          const by = startY - lineH * 0.72 - bh;
          const br = bh / 2;
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(bx, by, bw, bh, br);
          } else {
            ctx.moveTo(bx + br, by);
            ctx.arcTo(bx + bw, by, bx + bw, by + bh, br);
            ctx.arcTo(bx + bw, by + bh, bx, by + bh, br);
            ctx.arcTo(bx, by + bh, bx, by, br);
            ctx.arcTo(bx, by, bx + bw, by, br);
            ctx.closePath();
          }
          ctx.fill();
          ctx.fillStyle = '#111113';
          ctx.fillText(badge, W / 2, by + bh / 2 + 1);
          ctx.restore();
        }

        // 고대비 헤드라인 (강한 외곽선 + 첫 줄 강조색)
        lines.forEach((line, i) => {
          const y = startY + i * lineH;
          ctx.save();
          ctx.lineJoin = 'round';
          ctx.lineWidth = Math.round(fontSize * 0.16);
          ctx.strokeStyle = 'rgba(0,0,0,0.88)';
          ctx.shadowColor = 'rgba(0,0,0,0.65)';
          ctx.shadowBlur = 18;
          ctx.shadowOffsetY = 6;
          ctx.strokeText(line, W / 2, y);
          ctx.fillStyle = i === 0 && lines.length >= 2 ? '#fde047' : '#ffffff';
          ctx.fillText(line, W / 2, y);
          ctx.restore();
        });

        try {
          const dataUrl = off.toDataURL('image/png');
          const imgEl = document.getElementById('arThumbPreviewImg');
          const wrapEl = document.getElementById('arThumbPreviewWrap');
          if (imgEl && wrapEl) {
            imgEl.src = dataUrl;
            wrapEl.classList.remove('hidden');
          }
          if (shouldDownload) {
            const slug = String(campaign?.vehicle || headline || 'thumbnail').replace(/[^\w가-힣-]+/g, '_').slice(0, 28);
            const filename = `autoreels-thumb-${slug}-${ratio.replace(':', 'x')}.png`;
            const triggerBlobDownload = (blob) => {
              const objUrl = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.download = filename;
              a.href = objUrl;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
              if (typeof arToast === 'function') arToast(`썸네일(${ratio}) PNG를 저장했습니다!`, true);
            };
            if (typeof off.toBlob === 'function') {
              off.toBlob(async (blob) => {
                if (!blob) return;
                const isMobileUa = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
                try {
                  if (isMobileUa && navigator.share && typeof File === 'function') {
                    const file = new File([blob], filename, { type: 'image/png' });
                    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
                      await navigator.share({ files: [file], title: filename });
                      if (typeof arToast === 'function') arToast('썸네일을 기기에 저장·공유했습니다!', true);
                      return;
                    }
                  }
                } catch (shareErr) {
                  if (shareErr?.name === 'AbortError') return;
                }
                triggerBlobDownload(blob);
              }, 'image/png');
            } else {
              const a = document.createElement('a');
              a.download = filename;
              a.href = dataUrl;
              document.body.appendChild(a);
              a.click();
              a.remove();
              if (typeof arToast === 'function') arToast(`썸네일(${ratio}) PNG를 저장했습니다!`, true);
            }
          }
        } catch (err) {
          if (typeof arToast === 'function') arToast('썸네일 저장 중 오류가 발생했어요. 다른 컷 사진을 선택해 주세요.');
        }
      };

      // 발행 탭 열릴 때 썸네일 컷 목록 자동 동기화
      document.getElementById('studioTabBtn_publish')?.addEventListener('click', () => {
        setTimeout(() => { if (typeof arSyncThumbnailPanel === 'function') arSyncThumbnailPanel(); }, 80);
      });
    })();
