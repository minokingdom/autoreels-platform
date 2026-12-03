// AutoReels — 08-cut-editor.js  (public/index.html 에서 나눔. 일반 <script> 로 순서대로 불러오며 전역 이름을 공유함)
    function renderMotionOutro(c, W, H, t, mainDuration, d, sp) {
      if (sp.insta) return renderInstaOutro(c, W, H, t, mainDuration, d, sp);
      const lt = t - mainDuration;
      const e = mClamp(lt / 1.2);
      mBg(c, W, H, sp, t);
      const fg = sp.light ? '#111111' : '#ffffff';
      // 돌아가는 도형 고리
      c.save();
      c.translate(W / 2, H * 0.3);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + t * 0.6;
        const r = 120 + Math.sin(t * 2 + i) * 6;
        c.globalAlpha = 0.85 * mEase((lt - i * 0.03) / 0.4);
        c.fillStyle = i % 3 === 0 ? sp.accent : i % 3 === 1 ? sp.accent2 : (sp.light ? '#11111133' : '#ffffff33');
        c.beginPath();
        if (i % 2) c.arc(Math.cos(a) * r, Math.sin(a) * r, 8, 0, Math.PI * 2);
        else c.rect(Math.cos(a) * r - 7, Math.sin(a) * r - 7, 14, 14);
        c.fill();
      }
      c.globalAlpha = 1;
      const s = gBack(mClamp(lt / 0.5));
      c.scale(s, s);
      c.beginPath();
      c.arc(0, 0, 74, 0, Math.PI * 2);
      c.fillStyle = sp.accent;
      c.fill();
      c.fillStyle = kTextOn(sp.accent);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = gFont(900, 60, GENRE_FONTS.sans);
      c.fillText(String((d && d.name) || '').slice(0, 1), 0, 4);
      c.restore();
      // 이름: 아래에서 위로 걷히며 나타남
      const ny = H * 0.53;
      c.save();
      c.beginPath();
      c.rect(0, ny - 50, W, 100);
      c.clip();
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = fg;
      const off = (1 - mEase((lt - 0.2) / 0.5)) * 90;
      gDrawLine(c, (d && d.name) || '', W / 2, ny + off, W - 60, 56, 30, GENRE_FONTS.sans, 900);
      c.restore();
      c.textAlign = 'center';
      c.globalAlpha = mEase((lt - 0.4) / 0.4);
      c.fillStyle = sp.accent;
      c.font = gFont(700, 18, GENRE_FONTS.sans);
      gDrawLine(c, `${(d && d.title) || ''}${d && d.branch ? ' · ' + d.branch : ''}`, W / 2, ny + 52, W - 60, 18, 12, GENRE_FONTS.sans, 700);
      c.fillStyle = sp.light ? '#333333' : '#d4d4d8';
      gDrawLine(c, arPriceLine(), W / 2, ny + 100, W - 80, 26, 14, GENRE_FONTS.sans, 800);
      // 매장 업종: 주소·전화번호 안내 (자동차 영업은 전화번호를 넣지 않음)
      if (typeof IND !== 'undefined' && IND.key !== 'auto') {
        const addr = String((d && d.branch) || '').trim();
        const phone = String((d && d.phone) || '').trim();
        c.globalAlpha = mEase((lt - 0.5) / 0.4);
        c.fillStyle = sp.light ? '#333333' : '#e4e4e7';
        if (addr) gDrawLine(c, `📍 ${addr}`, W / 2, ny + 140, W - 70, 17, 12, GENRE_FONTS.sans, 600);
        if (phone) { c.fillStyle = sp.accent; gDrawLine(c, `📞 예약·문의 ${phone}`, W / 2, ny + 172, W - 70, 22, 14, GENRE_FONTS.sans, 800); }
      }
      // 댓글 안내
      c.globalAlpha = mEase((lt - 0.6) / 0.4);
      c.save();
      c.translate(W / 2, H * 0.8);
      gRoundRect(c, -W * 0.36, -32, W * 0.72, 64, 32);
      c.fillStyle = sp.light ? '#111111' : '#ffffff';
      c.fill();
      c.fillStyle = sp.light ? '#ffffff' : '#111111';
      c.textBaseline = 'middle';
      gDrawLine(c, arCta(), 0, 2, W * 0.66, 24, 14, GENRE_FONTS.sans, 800);
      c.restore();
      c.globalAlpha = 1;
    }

    // 구도를 바꾼 컷을 그릴 때 쓸 키트 디자인: 같은 분류의 키트 디자인, 없으면 첫 키트 디자인 (글꼴은 미리 불러 둠)
    function arCutKitDesign(design) {
      const kits = DESIGN_STYLES.filter((x) => x.engine === 'kit');
      const kd = kits.find((x) => x.cat === design.cat) || kits[0];
      if (kd && !kd._fontsAsked && typeof kitEnsureFont === 'function') {
        kd._fontsAsked = true;
        Promise.all([kd.font, kd.sfont, 'brush'].filter(Boolean).map(kitEnsureFont)).then(() => {
          if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
        }).catch(() => {});
      }
      return kd;
    }
    // 컷별 꾸밈효과 + 인스타 스타일 글씨/스티커 오버레이 + 미리보기 컷 번호 고정
function arBindMotionPanel(host,index,item) {
  if(!host || !window.arMotionLibrary)return;
  const length=getCutLengths()[index] || 1;
  const get=()=>item ? item.cuts[index].motion : campaign.cutMotions?.[index];
  const write=value=>{if(item)item.cuts[index].motion=value;else (campaign.cutMotions||=[])[index]=value;};
  const select=document.createElement('select');select.setAttribute('aria-label','타임라인 모션');
  select.add(new Option('모션 없음',''));
  for(const [kind,name] of Object.entries(arMotionLibrary.names))select.add(new Option(name,kind));
  select.value=get()?.kind || '';
  const bars=document.createElement('div');
  const ranges={};
  for(const [key,label] of [['start','시작'],['duration','길이']]){
    const wrap=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
    input.type='range';input.step='.05';input.setAttribute('aria-label','모션 '+label);
    wrap.append(label,input,out);bars.append(wrap);ranges[key]={input,out};
    input.oninput=()=>{const v=get();if(!v)return;v[key]=input.valueAsNumber;sync();seek(v);};
  }
  function sync(){
    const v=get();bars.hidden=!v;if(!v)return;
    const min=Math.min(.1,length);v.duration=Math.max(min,Math.min(length,v.duration));
    v.start=Math.max(0,Math.min(length-v.duration,v.start));
    for(const key of ['start','duration']){
      const {input,out}=ranges[key];
      input.min=key==='start'?0:min;input.max=key==='start'?length-v.duration:length-v.start;
      input.value=v[key];out.textContent=v[key].toFixed(1)+'초';
    }
  }
  function seek(v){window.__timelines?.main?.seek(getCutStart(index)+(v?v.start+v.duration*.4:0));}
  select.onchange=()=>{const v=select.value?{kind:select.value,start:0,duration:Math.min(1.45,length)}:null;write(v);sync();seek(v);};
  host.className='ar-cut-motion';
  const title=document.createElement('strong');title.textContent='타임라인 모션';host.replaceChildren(title,select,bars);sync();
}

    const CUT_DECO_OPTIONS = [
      { id: 'none', label: '없음' },
      { id: 'cineKeyLight', label: '🎬 키라이트' },
      { id: 'cineBokeh', label: '✨ 시네마 보케' },
      { id: 'cineLeak', label: '🌅 필름 리크' },
      { id: 'cineLetterbox', label: '🎞️ 시네마스코프' },
      { id: 'sparkle', label: '✨ 반짝이' },
      { id: 'confetti', label: '🎉 콘페티' },
      { id: 'leak', label: '☀️ 빛 번짐' },
      { id: 'grain', label: '🎞️ 그레인' },
      { id: 'shapes', label: '🔷 모션 도형' },
      { id: 'camera', label: '📷 카메라' },
      { id: 'dots', label: '● 도트' },
      { id: 'snow', label: '❄️ 눈꽃' },
      { id: 'petals', label: '🌸 꽃잎' },
      { id: 'bubbles', label: '🫧 버블' },
      { id: 'bokeh', label: '🌟 보케' },
      { id: 'hearts', label: '💖 하트비' },
      { id: 'sparks', label: '🔥 스파크' },
      { id: 'scanline', label: '⚡ 스캔라인' },
      { id: 'prism', label: '🌈 프리즘' }
    ];
    // 사진 탭 '꾸밈' 목록에서도 같은 효과를 씀 (03-campaign-timing.js는 앞 번호 파일이라 window로 넘김)
    window.AR_CUT_DECO_OPTIONS = CUT_DECO_OPTIONS;
    const CUT_TEXT_FONTS = window.arCutPanel.fonts;
    window.__arFontPickerExpanded = window.__arFontPickerExpanded || {};
    function arRenderUnifiedFontPickerHtml(opts) {
      const items = opts.items || CUT_TEXT_FONTS;
      const pickerId = String(opts.pickerId || 'default');
      const expanded = Boolean(opts.expanded ?? window.__arFontPickerExpanded[pickerId]);
      const sampleRaw = String(opts.sampleText || '').replace(/\s+/g, ' ').trim();
      const sampleTxt = (sampleRaw ? sampleRaw.slice(0, 14) : (opts.fallbackText || '가나다 릴스 자막'));
      const escSample = typeof escapeCutHtml === 'function' ? escapeCutHtml(sampleTxt) : sampleTxt.replace(/[<>&"]/g, '');
      const titleLbl = opts.title || `글꼴 미리보기 (${items.length}종)`;
      const resetHtml = opts.resetExpr
        ? `<button type="button" onclick="${opts.resetExpr}" class="ar-font-reset">${opts.resetLabel || '기본 ↺'}</button>`
        : '';
      const cardsHtml = items.map((f) => {
        const fid = f.id || f.key || '';
        const fam = String(f.css || f.family || "'Pretendard Variable', sans-serif").replace(/"/g, "'");
        const fw = f.weight || f.w || 700;
        const szStyle = f.sz ? `font-size:${f.sz}px;` : '';
        const on = String(opts.activeId || '') === String(fid);
        const onClick = typeof opts.onSelectExpr === 'function' ? opts.onSelectExpr(fid) : '';
        const lbl = typeof escapeCutHtml === 'function' ? escapeCutHtml(f.label || f.name || fid) : (f.label || f.name || fid);
        return `<button type="button" data-font-id="${fid}" aria-pressed="${on ? 'true' : 'false'}" onclick="${onClick}" class="ar-font-card${on ? ' active' : ''}">`
          + `<span class="ar-font-sample" style="font-family:${fam};font-weight:${fw};${szStyle}">${escSample}</span>`
          + `<span class="ar-font-name">${lbl}</span>`
          + `</button>`;
      }).join('');
      return `
        <div class="ar-font-picker" data-picker-id="${pickerId}">
          <div class="ar-font-head">
            <div class="ar-font-head-l">
              <span class="ar-font-sec-lbl">${titleLbl}</span>
              ${opts.freeBadge ? '<span class="text-[10.5px] text-[#4ade80]">(상업용 무료)</span>' : ''}
            </div>
            <div class="ar-font-head-r">
              ${resetHtml}
              <button type="button" onclick="arToggleUnifiedFontGrid(this)" aria-label="글꼴 보기 방식 전환" class="ar-font-toggle">${expanded ? '☰' : '⊞'}</button>
            </div>
          </div>
          <div class="ar-font-carousel-wrap">
            <button type="button" onclick="arScrollUnifiedFontRow(this, -1)" class="ar-font-nav" style="${expanded ? 'display:none;' : ''}" aria-label="이전 폰트">‹</button>
            <div class="${expanded ? 'ar-font-grid' : 'ar-font-carousel'}">${cardsHtml}</div>
            <button type="button" onclick="arScrollUnifiedFontRow(this, 1)" class="ar-font-nav" style="${expanded ? 'display:none;' : ''}" aria-label="다음 폰트">›</button>
          </div>
        </div>
      `;
    }
    function arToggleUnifiedFontGrid(btn) {
      const picker = btn && btn.closest('.ar-font-picker');
      if (!picker) return;
      const pid = picker.dataset.pickerId || 'default';
      const list = picker.querySelector('.ar-font-carousel, .ar-font-grid');
      if (!list) return;
      const expanded = list.classList.contains('ar-font-carousel');
      window.__arFontPickerExpanded[pid] = expanded;
      list.className = expanded ? 'ar-font-grid' : 'ar-font-carousel';
      btn.textContent = expanded ? '☰' : '⊞';
      picker.querySelectorAll('.ar-font-nav').forEach((n) => { n.style.display = expanded ? 'none' : 'flex'; });
    }
    function arScrollUnifiedFontRow(btn, dir) {
      const picker = btn && btn.closest('.ar-font-picker');
      const list = picker && picker.querySelector('.ar-font-carousel');
      if (list) list.scrollBy({ left: dir * 284, behavior: 'smooth' });
    }
    window.arRenderUnifiedFontPickerHtml = arRenderUnifiedFontPickerHtml;
    window.arToggleUnifiedFontGrid = arToggleUnifiedFontGrid;
    window.arScrollUnifiedFontRow = arScrollUnifiedFontRow;
    const CUT_TEXT_STYLES = [
      { id: 'box', label: '박스' },
      { id: 'softbox', label: '반투명' },
      { id: 'outline', label: '외곽선' },
      { id: 'neon', label: '네온' },
      { id: 'highlight', label: '형광펜' },
      { id: 'clean', label: '기본' }
    ];
    const CUT_TEXT_ALIGNS = [
      { id: 'center', label: '중앙' },
      { id: 'left', label: '왼쪽' },
      { id: 'right', label: '오른쪽' }
    ];
    const CUT_TEXT_COLORS = ['#ffffff', '#09090b', '#facc15', '#fb7185', '#ef4444', '#f97316', '#38bdf8', '#3b82f6', '#34d399', '#a3e635', '#c084fc', '#f472b6'];
    const CUT_TEXT_BG_COLORS = [
      { id: 'none', label: '없음', css: 'transparent' },
      { id: 'rgba(10,10,14,0.72)', label: '반투명', css: 'rgba(10,10,14,0.78)' },
      { id: '#09090b', label: '검정', css: '#09090b' },
      { id: '#ffffff', label: '흰색', css: '#ffffff' },
      { id: '#facc15', label: '노랑', css: '#facc15' },
      { id: '#f97316', label: '주황', css: '#f97316' },
      { id: '#ef4444', label: '빨강', css: '#ef4444' },
      { id: '#fb7185', label: '분홍', css: '#fb7185' },
      { id: '#2563eb', label: '파랑', css: '#2563eb' },
      { id: '#10b981', label: '민트', css: '#10b981' },
      { id: '#9333ea', label: '보라', css: '#9333ea' }
    ];
    const CUT_STICKER_WIDGETS = [
      { key: 'loc', label: '📍 위치 태그', sub: 'SEOUL · HOT', bg: 'linear-gradient(90deg,#ec4899,#8b5cf6)' },
      { key: 'time', label: '🕒 시간 스탬프', sub: 'NOW · LIVE', bg: '#18181b' },
      { key: 'date', label: '📅 날짜 카드', sub: 'TODAY EDITION', bg: '#27272a' },
      { key: 'music', label: '🎵 뮤직 플레이어', sub: 'Now Playing', bg: '#0f172a' },
      { key: 'poll', label: '📊 투표 스티커', sub: '좋아요 | 궁금해요', bg: '#3f3f46' },
      { key: 'slider', label: '😍 만족 슬라이더', sub: '100% 추천', bg: '#7c2d12' },
      { key: 'tag', label: '🏷️ 특가 행택', sub: 'SPECIAL PRICE', bg: '#ca8a04' },
      { key: 'stars5', label: '★ 5.0 리뷰', sub: '★★★★★', bg: '#18181b' },
      { key: 'dm', label: '💬 DM 질문박스', sub: '편하게 문의', bg: '#312e81' },
      { key: 'follow', label: '🔔 팔로우 알림', sub: '+ FOLLOW', bg: '#be185d' },
      { key: 'dday', label: '🔥 타임세일', sub: 'TODAY ONLY', bg: '#991b1b' },
      { key: 'verified', label: '✅ 100% 정품', sub: 'VERIFIED', bg: '#065f46' },
      { key: 'rec', label: '● REC VLOG', sub: '4K · 60FPS', bg: '#7f1d1d' },
      { key: 'open', label: '☕ OPEN 사인', sub: 'WELCOME', bg: '#1e293b' },
      { key: 'gift', label: '🎁 선착순 혜택', sub: 'EVENT GIFT', bg: '#581c87' },
      { key: 'ready', label: '⚡ 즉시 가능', sub: 'FAST BOOKING', bg: '#0e7490' }
    ];
    const CUT_STICKER_FRAMES = [
      { key: 'viewfinder', label: '📷 뷰파인더', sub: 'REC ● 4K' },
      { key: 'film', label: '🎞️ 필름 프레임', sub: 'KODAK 400' },
      { key: 'polaroid', label: '🖼️ 폴라로이드', sub: 'MEMORIES' },
      { key: 'magazine', label: '📰 매거진 커버', sub: 'EDITION' },
      { key: 'cinema', label: '🎬 시네마 바', sub: '21:9 WIDE' },
      { key: 'sparkleBorder', label: '✨ 글리터 테두리', sub: 'GLOW' },
      { key: 'tape', label: '🏷️ 마스킹 테이프', sub: 'DIARY' },
      { key: 'noneFrame', label: '✕ 프레임 제거', sub: 'CLEAR' }
    ];
    const CUT_STICKER_DOODLES = [
      { key: 'sparkle3', label: '스파클', color: '#ffffff' },
      { key: 'sparkleGold', label: '골드빛', color: '#facc15' },
      { key: 'sparklePink', label: '핑크빛', color: '#fb7185' },
      { key: 'sparkleMint', label: '민트빛', color: '#34d399' },
      { key: 'arrow', label: '화살표', color: '#ffffff' },
      { key: 'arrowPink', label: '핑크화살', color: '#fb7185' },
      { key: 'arrowGold', label: '골드화살', color: '#facc15' },
      { key: 'doubleArrow', label: '더블화살', color: '#38bdf8' },
      { key: 'heart', label: '라인하트', color: '#fb7185' },
      { key: 'heartFill', label: '채움하트', color: '#ef4444' },
      { key: 'underline', label: '골드물결', color: '#facc15' },
      { key: 'underlineWhite', label: '화이트물결', color: '#ffffff' },
      { key: 'check', label: '체크도장', color: '#34d399' },
      { key: 'crown', label: '왕관', color: '#facc15' },
      { key: 'bang', label: '강조 !!', color: '#facc15' },
      { key: 'circleMark', label: '강조원', color: '#fb7185' }
    ];
    const CUT_STICKER_EMOJIS = [
      '✨', '🔥', '💖', '⭐', '🎉', '👑', '💯',
      '👇', '👉', '👆', '📌', '💎', '🌸', '🍀',
      '⚡', '💥', '🎯', '🎁', '☕', '🍰', '🚗',
      '💅', '🏋️', '🏠', '📸', '🎵', '🫶', '🥳',
      '🤍', '🖤', '💛', '🩵', '🩷', '🌟', '🫧',
      '🦋', '🌷', '🍓', '🥂', '🎬', '🛍️', '🏷️',
      '📍', '🕒', '🔔', '💬', '👍', '👏', '🙌',
      '😍', '🤩', '😎', '🥹', '🤍', '✅', '🚀'
    ];
    const CUT_STICKER_BADGES = [
      { text: 'NEW', bg: '#ef4444', fg: '#ffffff' },
      { text: 'BEST', bg: '#facc15', fg: '#09090b' },
      { text: 'HOT 🔥', bg: '#f97316', fg: '#ffffff' },
      { text: 'SALE', bg: '#ec4899', fg: '#ffffff' },
      { text: 'EVENT', bg: '#8b5cf6', fg: '#ffffff' },
      { text: '추천!', bg: '#38bdf8', fg: '#09090b' },
      { text: '예약중', bg: '#10b981', fg: '#09090b' },
      { text: '한정수량', bg: '#18181b', fg: '#fde047' },
      { text: '오늘만', bg: '#ffffff', fg: '#09090b' },
      { text: '무료배송', bg: '#2563eb', fg: '#ffffff' },
      { text: 'DM문의', bg: '#db2777', fg: '#ffffff' },
      { text: 'SOLD OUT', bg: '#27272a', fg: '#f87171' },
      { text: '1 + 1', bg: '#f43f5e', fg: '#ffffff' },
      { text: 'VIP', bg: '#18181b', fg: '#facc15' },
      { text: 'PICK ✨', bg: '#6366f1', fg: '#ffffff' },
      { text: '인기폭발', bg: '#ea580c', fg: '#ffffff' },
      { text: '마감임박', bg: '#dc2626', fg: '#ffffff' },
      { text: '할인특가', bg: '#eab308', fg: '#09090b' },
      { text: '오픈런', bg: '#0ea5e9', fg: '#ffffff' },
      { text: '재입고', bg: '#14b8a6', fg: '#09090b' },
      { text: '실물깡패', bg: '#ec4899', fg: '#ffffff' },
      { text: '단독특가', bg: '#7c3aed', fg: '#ffffff' },
      { text: '당일발송', bg: '#059669', fg: '#ffffff' },
      { text: '선착순', bg: '#f59e0b', fg: '#09090b' }
    ];
    const CUT_FILTER_OPTIONS = [
      { id: 'none', label: '원본', swatch: '#52525b', tint: '' },
      { id: 'warm', label: '따뜻한 카페', swatch: '#fdba74', tint: 'rgba(251,146,60,0.18)', mode: 'soft-light' },
      { id: 'clear', label: '맑은 뷰티', swatch: '#bae6fd', tint: 'rgba(224,242,254,0.14)', mode: 'screen' },
      { id: 'golden', label: '골든아워', swatch: '#f59e0b', tint: 'rgba(245,158,11,0.22)', mode: 'soft-light' },
      { id: 'vivid', label: '선명한 푸드', swatch: '#ec4899', tint: 'rgba(236,72,153,0.14)', mode: 'overlay' },
      { id: 'mood', label: '럭셔리 다크', swatch: '#09090b', tint: 'rgba(9,9,11,0.34)', mode: 'multiply' },
      { id: 'vintage', label: '35mm 필름', swatch: '#a16207', tint: 'rgba(161,98,7,0.22)', mode: 'overlay' },
      { id: 'mono', label: '모노크롬', swatch: '#a1a1aa', mono: true },
      { id: 'cinema', label: '시네마', swatch: '#166534', tint: 'rgba(20,83,45,0.2)', mode: 'overlay' },
      { id: 'cool', label: '서울 야경', swatch: '#38bdf8', tint: 'rgba(56,189,248,0.16)', mode: 'soft-light' },
      { id: 'pastel', label: '파스텔 크림', swatch: '#fde047', tint: 'rgba(253,224,71,0.14)', mode: 'screen' },
      { id: 'rose', label: '로즈 블러쉬', swatch: '#fb7185', tint: 'rgba(251,113,133,0.16)', mode: 'soft-light' },
      { id: 'emerald', label: '에메랄드', swatch: '#10b981', tint: 'rgba(16,185,129,0.15)', mode: 'soft-light' },
      { id: 'sepia', label: '세피아', swatch: '#92400e', tint: 'rgba(146,64,14,0.26)', mode: 'color' },
      { id: 'glow', label: '소프트 글로우', swatch: '#fef08a', tint: 'rgba(255,255,255,0.14)', mode: 'screen' },
      { id: 'contrast', label: '선명대비', swatch: '#27272a', tint: 'rgba(0,0,0,0.2)', mode: 'overlay' }
    ];
    const AR_ELEMENT_ANIMS = [
      { id: 'default',     label: '스타일 기본',     group: 'base' },
      { id: 'none',        label: '없음(고정)',      group: 'base' },
      { id: 'txSpring',    label: '✦ 스프링 팝',     group: 'in' },
      { id: 'txGlint',     label: '✦ 라이트 글린트', group: 'in' },
      { id: 'txShatter',   label: '✦ 글리치 분리',   group: 'in' },
      { id: 'txBlurReveal',label: '✦ 포커스 풀',     group: 'in' },
      { id: 'txWave',      label: '✦ 시네마 웨이브', group: 'loop' },
      { id: 'txNeonPulse', label: '✦ 네온 펄스',     group: 'loop' },
      { id: 'fadeIn',      label: '페이드인',        group: 'in' },
      { id: 'slideUp',     label: '위로 슬라이드',   group: 'in' },
      { id: 'slideDown',   label: '아래로 슬라이드', group: 'in' },
      { id: 'slideLeft',   label: '왼쪽 슬라이드',   group: 'in' },
      { id: 'slideRight',  label: '오른쪽 슬라이드', group: 'in' },
      { id: 'pop',         label: '팝(탄성)',        group: 'in' },
      { id: 'bounce',      label: '바운스',          group: 'in' },
      { id: 'zoomIn',      label: '줌인',            group: 'in' },
      { id: 'zoomOut',     label: '줌아웃',          group: 'in' },
      { id: 'blurIn',      label: '블러 인',         group: 'in' },
      { id: 'wipe',        label: '가로 와이프',     group: 'in' },
      { id: 'typewriter',  label: '타자기',          group: 'in' },
      { id: 'flip',        label: '플립 회전',       group: 'in' },
      { id: 'drop',        label: '드롭 낙하',       group: 'in' },
      { id: 'float',       label: '둥실둥실',        group: 'loop' },
      { id: 'pulse',       label: '두근두근',        group: 'loop' },
      { id: 'wiggle',      label: '흔들흔들',        group: 'loop' },
      { id: 'glow',        label: '글로우',          group: 'loop' }
    ];
    window.AR_ELEMENT_ANIMS = AR_ELEMENT_ANIMS;

    const CUT_OVERLAY_ANIMS = [
      { id: 'static',      label: '고정' },
      { id: 'txSpring',    label: '✦ 스프링 팝' },
      { id: 'txGlint',     label: '✦ 라이트 글린트' },
      { id: 'txShatter',   label: '✦ 글리치 분리' },
      { id: 'txBlurReveal',label: '✦ 포커스 풀' },
      { id: 'txWave',      label: '✦ 시네마 웨이브' },
      { id: 'txNeonPulse', label: '✦ 네온 펄스' },
      { id: 'pop',         label: '팝(탄성)' },
      { id: 'bounce',     label: '바운스' },
      { id: 'slideUp',    label: '위로 슬라이드' },
      { id: 'slideDown',  label: '아래로 슬라이드' },
      { id: 'slideLeft',  label: '왼쪽 슬라이드' },
      { id: 'slideRight', label: '오른쪽 슬라이드' },
      { id: 'fadeIn',     label: '페이드인' },
      { id: 'zoomIn',     label: '줌인' },
      { id: 'zoomOut',    label: '줌아웃' },
      { id: 'blurIn',     label: '블러 인' },
      { id: 'wipe',       label: '와이프' },
      { id: 'typewriter', label: '타자기' },
      { id: 'flip',       label: '플립' },
      { id: 'drop',       label: '드롭' },
      { id: 'float',      label: '둥실둥실' },
      { id: 'pulse',      label: '두근두근' },
      { id: 'wiggle',     label: '흔들흔들' },
      { id: 'glow',       label: '글로우' }
    ];

    const AR_ELEMENT_BOX_STYLES = [
      { id: 'default',        label: '스타일 기본' },
      { id: 'cinematicGlass', label: '🎬 시네마틱 글래스' },
      { id: 'editorialSerif', label: '✦ 에디토리얼' },
      { id: 'filmPlaque',     label: '🎞️ 필름 플라크' },
      { id: 'darkGlass',      label: '다크 글래스' },
      { id: 'whiteCard',    label: '화이트 카드' },
      { id: 'stickyNote',   label: '포스트잇 메모' },
      { id: 'speechBubble', label: '말풍선 카드' },
      { id: 'couponTicket', label: '쿠폰 티켓' },
      { id: 'solidBadge',   label: '컬러 배지' },
      { id: 'outlineBox',   label: '테두리 박스' },
      { id: 'softBox',      label: '반투명 박스' },
      { id: 'stampFrame',   label: '도장 프레임' },
      { id: 'neonGlow',     label: '네온 글로우' },
      { id: 'plain',        label: '배경 없음' }
    ];
    window.AR_ELEMENT_BOX_STYLES = AR_ELEMENT_BOX_STYLES;

    const AR_CUT_LAYOUT_OPTIONS = [
      { id: '',         label: '스타일 기본' },
      { id: 'full',     label: '풀화면' },
      { id: 'polaroid', label: '폴라로이드' },
      { id: 'arch',     label: '아치 윈도우' },
      { id: 'circle',   label: '스포트라이트' },
      { id: 'mat',      label: '갤러리 액자' },
      { id: 'split',    label: '상하 분할' },
      { id: 'duo',      label: '비교 분할' },
      { id: 'film',     label: '필름 스트립' }
    ];
    window.AR_CUT_LAYOUT_OPTIONS = AR_CUT_LAYOUT_OPTIONS;

    const AR_CUT_TRANSITIONS = [
      { id: 'default',        label: '스타일 기본' },
      { id: 'none',           label: '없음(컷)' },
      { id: 'morphIris',      label: '◎ 원테이크 원형 모핑' },
      { id: 'morphRibbon',    label: '〰 원테이크 리본 흐름' },
      { id: 'morphLiquid',    label: '💧 원테이크 물결 모핑' },
      { id: 'morphDoor',      label: '◫ 원테이크 슬릿 열림' },
      { id: 'morphOrbit',     label: '◐ 원테이크 궤도 회전' },
      { id: 'pingWipe',       label: '◎ 소나 핑 와이프' },
      { id: 'cineLightSweep', label: '✨ 시네마 빛 전환' },
      { id: 'crossfade',      label: '크로스페이드' },
      { id: 'pushLeft',      label: '왼쪽 밀기' },
      { id: 'pushRight',     label: '오른쪽 밀기' },
      { id: 'pushUp',        label: '위로 밀기' },
      { id: 'pushDown',      label: '아래로 밀기' },
      { id: 'zoomIn',        label: '줌인 전환' },
      { id: 'zoomOut',       label: '줌아웃 전환' },
      { id: 'circleWipe',    label: '서클 와이프' },
      { id: 'diamondWipe',   label: '다이아몬드' },
      { id: 'whiteFlash',    label: '화이트 플래시' },
      { id: 'blackDissolve', label: '블랙 디졸브' },
      { id: 'blinds',        label: '블라인드' },
      { id: 'spin',          label: '스핀 회전' },
      { id: 'glitch',        label: '글리치' }
    ];
    window.AR_CUT_TRANSITIONS = AR_CUT_TRANSITIONS;

    window.__arPinnedCut = -1;
    window.__arCutEditorTab = 'deco';
    window.__arCutTextFont = 'dohyeon';
    window.__arCutTextStyle = 'box';
    window.__arCutTextAlign = 'center';
    window.__arCutTextColor = '#ffffff';
    window.__arIgStickerTab = 'widget';
    window.__arIgSheetMode = 'sticker';
    window.__arSelectedOverlayIdx = -1;
    window.__arOverlayUndo = [];
    window.__arCutEditorOpen = false;
    window.__arInlineEditActive = false;
    window.__arActiveCutElKey = 'caption';
    window.__arDirectCanvasMode = true;
    window.__arActiveRenderCutIdx = -1;
    window.__arAnimPreviewTimer = null;

    // 컷별 요소(자막·상단배지·혜택문구·배경사진 구도) 오버라이드 상태 (새로고침 시 항상 초기화 — localStorage 미저장)
    let cutElementOverrides = [];
    window.cutElementOverrides = cutElementOverrides;

    function createDefaultCutElementOverride() {
      return {
        caption: { x: 0.5, y: 0.72, scale: 1, color: '', bgColor: '', font: '', boxStyle: 'default', anim: 'default', hidden: false, customPos: false },
        badge:   { text: '', x: 0.5, y: 0.08, scale: 1, color: '', bgColor: '', font: '', boxStyle: 'default', anim: 'default', hidden: false, customPos: false },
        price:   { text: '', x: 0.5, y: 0.56, scale: 1, color: '', bgColor: '', font: '', boxStyle: 'default', anim: 'default', hidden: false, customPos: false },
        chip:    { text: '', x: 0.36, y: 0.92, scale: 1, color: '', bgColor: '', font: '', boxStyle: 'default', anim: 'default', hidden: false, customPos: false },
        photo:   { scale: 1, panX: 0, panY: 0 }
      };
    }

    function getCutElementOverride(cutIdx) {
      if (typeof cutIdx !== 'number' || cutIdx < 0) return createDefaultCutElementOverride();
      if (!Array.isArray(cutElementOverrides)) cutElementOverrides = [];
      window.cutElementOverrides = cutElementOverrides;
      if (typeof campaign !== 'undefined') campaign.cutElementOverrides = cutElementOverrides;
      if (!cutElementOverrides[cutIdx] || typeof cutElementOverrides[cutIdx] !== 'object') {
        cutElementOverrides[cutIdx] = createDefaultCutElementOverride();
      } else {
        const def = createDefaultCutElementOverride();
        if (!cutElementOverrides[cutIdx].caption) cutElementOverrides[cutIdx].caption = def.caption;
        else cutElementOverrides[cutIdx].caption = Object.assign({}, def.caption, cutElementOverrides[cutIdx].caption);
        if (!cutElementOverrides[cutIdx].badge) cutElementOverrides[cutIdx].badge = def.badge;
        else cutElementOverrides[cutIdx].badge = Object.assign({}, def.badge, cutElementOverrides[cutIdx].badge);
        if (!cutElementOverrides[cutIdx].price) cutElementOverrides[cutIdx].price = def.price;
        else cutElementOverrides[cutIdx].price = Object.assign({}, def.price, cutElementOverrides[cutIdx].price);
        if (!cutElementOverrides[cutIdx].chip) cutElementOverrides[cutIdx].chip = def.chip;
        else cutElementOverrides[cutIdx].chip = Object.assign({}, def.chip, cutElementOverrides[cutIdx].chip);
        if (!cutElementOverrides[cutIdx].photo) cutElementOverrides[cutIdx].photo = def.photo;
        else cutElementOverrides[cutIdx].photo = Object.assign({}, def.photo, cutElementOverrides[cutIdx].photo);
      }
      return cutElementOverrides[cutIdx];
    }

    function isCutElementPropCustomized(obj) {
      if (!obj) return false;
      return !!(
        obj.hidden ||
        obj.customPos ||
        (obj.scale && Math.abs(obj.scale - 1) > 0.01) ||
        obj.color ||
        obj.bgColor ||
        obj.font ||
        (obj.boxStyle && obj.boxStyle !== 'default') ||
        (obj.anim && obj.anim !== 'default') ||
        !!obj.align
      );
    }

    function isCutElementModified(cutIdx, elKey) {
      if (typeof cutIdx !== 'number' || cutIdx < 0) return false;
      const ov = cutElementOverrides && cutElementOverrides[cutIdx];
      if (elKey === 'transition') {
        const tr = (campaign && campaign.cutTransitions && campaign.cutTransitions[cutIdx]) || 'default';
        return !!(tr && tr !== 'default');
      }
      if (!ov) {
        if (elKey === 'photo') {
          const flt = (campaign && campaign.cutFilters && campaign.cutFilters[cutIdx]) || 'none';
          return !!(flt && flt !== 'none');
        }
        if (elKey === 'deco') {
          const d = (campaign && campaign.cutDecos && campaign.cutDecos[cutIdx]) || 'none';
          const fr = (campaign && campaign.cutFrames && campaign.cutFrames[cutIdx]) || '';
          return !!((d && d !== 'none') || fr);
        }
        return false;
      }
      if (elKey === 'caption') {
        return isCutElementPropCustomized(ov.caption);
      }
      if (elKey === 'badge') {
        const b = ov.badge || {};
        return !!(b.text || isCutElementPropCustomized(b));
      }
      if (elKey === 'price') {
        const p = ov.price || {};
        return !!(p.text || isCutElementPropCustomized(p));
      }
      if (elKey === 'chip') {
        const ch = ov.chip || {};
        return !!(ch.text || isCutElementPropCustomized(ch));
      }
      if (elKey === 'photo') {
        const ph = ov.photo || {};
        const flt = (campaign.cutFilters && campaign.cutFilters[cutIdx]) || 'none';
        const cPlan = (campaign.scenePlan && campaign.scenePlan[cutIdx]) || {};
        return !!((ph.scale && Math.abs(ph.scale - 1) > 0.01) || (ph.panX && Math.abs(ph.panX) > 0.005) || (ph.panY && Math.abs(ph.panY) > 0.005) || (flt && flt !== 'none') || cPlan.customLayout);
      }
      if (elKey === 'deco') {
        const d = (campaign.cutDecos && campaign.cutDecos[cutIdx]) || 'none';
        const fr = (campaign.cutFrames && campaign.cutFrames[cutIdx]) || '';
        return !!((d && d !== 'none') || fr);
      }
      return false;
    }

    function hasAnyCutElementOverride(cutIdx) {
      return isCutElementModified(cutIdx, 'caption') ||
             isCutElementModified(cutIdx, 'badge') ||
             isCutElementModified(cutIdx, 'price') ||
             isCutElementModified(cutIdx, 'chip') ||
             isCutElementModified(cutIdx, 'photo') ||
             isCutElementModified(cutIdx, 'transition');
    }

    function loadCutDecos() {
      try {
        localStorage.removeItem('autoreels_cut_decos');
        localStorage.removeItem('autoreels_cut_overlays');
        localStorage.removeItem('autoreels_cut_filters');
        localStorage.removeItem('autoreels_cut_frames');
        localStorage.removeItem('autoreels_cut_strokes');
        localStorage.removeItem('autoreels_cut_element_overrides');
        localStorage.removeItem('autoreels_cut_transitions');
      } catch (e) {}
      campaign.cutDecos = [];
      campaign.cutOverlays = [];
      campaign.cutFilters = [];
      campaign.cutFrames = [];
      campaign.cutStrokes = [];
      campaign.cutTransitions = [];
      cutElementOverrides = [];
      window.cutElementOverrides = cutElementOverrides;
      campaign.cutElementOverrides = cutElementOverrides;
    }
    function saveCutDecos() {}
    function saveCutOverlays() {}
    function saveCutFilters() {}
    function saveCutFrames() {}
    function saveCutStrokes() {}
    function clearAllCutEdits() {
      campaign.cutDecos = [];
      campaign.cutOverlays = [];
      campaign.cutFilters = [];
      campaign.cutFrames = [];
      campaign.cutStrokes = [];
      campaign.cutTransitions = [];
      cutElementOverrides = [];
      window.cutElementOverrides = cutElementOverrides;
      campaign.cutElementOverrides = cutElementOverrides;
      window.__arPinnedCut = -1;
      window.__arPinnedCutIdx = -1;
      window.__arSelectedOverlayIdx = -1;
      window.__arOverlayUndo = [];
      window.__arCutEditorOpen = false;
      window.__arInlineEditActive = false;
      closeIgSheet();
      if (typeof closeIgDrawMode === 'function') closeIgDrawMode(true);
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
      if (typeof renderCutOverlayEditorLayer === 'function') renderCutOverlayEditorLayer();
      if (typeof renderIgEditorHud === 'function') renderIgEditorHud();
      if (typeof renderCutEditorPanel === 'function') renderCutEditorPanel();
      if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
    }

    window.__arPhotoStickerCache = window.__arPhotoStickerCache || {};
    function getPhotoStickerImg(src) {
      if (!src) return null;
      let img = window.__arPhotoStickerCache[src];
      if (!img) {
        img = new Image();
        img.onload = () => {
          if (window.__timelines && window.__timelines.main) {
            window.__timelines.main.seek(window.__timelines.main.currentTime);
          }
        };
        img.src = src;
        window.__arPhotoStickerCache[src] = img;
      }
      return img && img.complete && img.naturalWidth > 0 ? img : null;
    }

    function ensureActivePinCut() {
      if (typeof window.__arPinnedCut === 'number' && window.__arPinnedCut >= 0) return window.__arPinnedCut;
      return -1;
    }

    async function handleIgPhotoStickerUpload(event) {
      const file = event && event.target && event.target.files && event.target.files[0];
      if (event && event.target) event.target.value = '';
      if (!file) return;
      const cutIdx = ensureActivePinCut();
      if (cutIdx < 0) return;
      await arWithPhotoImport(event.target, async () => {
          const img = await arImportPhoto(file, { maxEdge: 480, transparent: true });
          const dataUrl = img.src;
          // 되돌리기 기록에서도 쓰므로 스티커 URL은 편집 중 유지한다.
          window.__arPhotoStickerCache[dataUrl] = img;
          pushCutOverlayUndo();
          if (!Array.isArray(campaign.cutOverlays)) campaign.cutOverlays = [];
          if (!Array.isArray(campaign.cutOverlays[cutIdx])) campaign.cutOverlays[cutIdx] = [];
          const list = campaign.cutOverlays[cutIdx];
          list.push({
            id: 'ov_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            type: 'sticker',
            style: 'photo',
            photoSrc: dataUrl,
            photoShape: 'round',
            aspect: img.naturalWidth / img.naturalHeight,
            x: 0.5,
            y: 0.5,
            scale: 1,
            rotation: 0
          });
          window.__arSelectedOverlayIdx = list.length - 1;
          closeIgSheet();
          if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
          renderPreviewCutPinBar();
          renderCutOverlayEditorLayer();
          renderIgEditorHud();
      });
    }

    const IG_DRAW_BRUSHES = [
      { id: 'pen', label: '펜' },
      { id: 'highlighter', label: '형광' },
      { id: 'neon', label: '네온' }
    ];
    const IG_DRAW_SIZES = [8, 16, 28, 42];
    window.__arDrawBrushIdx = 0;
    window.__arDrawSizeIdx = 1;
    window.__arDrawColor = '#ffffff';
    window.__arDrawActive = null;

    function openIgDrawMode() {
      const cutIdx = ensureActivePinCut();
      if (cutIdx < 0) return;
      closeIgSheet();
      const overlay = document.getElementById('igDrawOverlay');
      const pad = document.getElementById('igDrawPad');
      const colorBar = document.getElementById('igDrawColorBar');
      if (!overlay || !pad || !colorBar) return;
      arWatchEditSheet(overlay);
      overlay.classList.remove('hidden');
      overlay.classList.add('flex');
      const brushBtn = document.getElementById('igDrawBrushBtn');
      const sizeBtn = document.getElementById('igDrawSizeBtn');
      if (brushBtn) brushBtn.textContent = IG_DRAW_BRUSHES[window.__arDrawBrushIdx].label;
      if (sizeBtn) sizeBtn.textContent = '두께 ' + IG_DRAW_SIZES[window.__arDrawSizeIdx];
      colorBar.innerHTML = CUT_TEXT_COLORS.map(c =>
        `<button type="button" onclick="window.__arDrawColor='${c}';document.querySelectorAll('#igDrawColorBar button').forEach(b=>b.classList.remove('ring-2','ring-white'));this.classList.add('ring-2','ring-white');" class="w-6 h-6 rounded-full shrink-0 border border-white/40 ${window.__arDrawColor === c ? 'ring-2 ring-white' : ''}" style="background:${c};"></button>`
      ).join('');
      pad.onpointerdown = (ev) => {
        ev.preventDefault();
        const rect = pad.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const cIdx = ensureActivePinCut();
        if (cIdx < 0) return;
        if (!Array.isArray(campaign.cutStrokes)) campaign.cutStrokes = [];
        if (!Array.isArray(campaign.cutStrokes[cIdx])) campaign.cutStrokes[cIdx] = [];
        const pt = {
          x: Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height))
        };
        const stroke = {
          brush: IG_DRAW_BRUSHES[window.__arDrawBrushIdx].id,
          color: window.__arDrawColor,
          size: IG_DRAW_SIZES[window.__arDrawSizeIdx],
          points: [pt]
        };
        campaign.cutStrokes[cIdx].push(stroke);
        window.__arDrawActive = { cutIdx: cIdx, stroke, rect };
        try { pad.setPointerCapture(ev.pointerId); } catch (e) {}
        if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      };
      pad.onpointermove = (ev) => {
        if (!window.__arDrawActive) return;
        const { stroke, rect } = window.__arDrawActive;
        const pt = {
          x: Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height))
        };
        const last = stroke.points[stroke.points.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.003) {
          stroke.points.push(pt);
          if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
        }
      };
      pad.onpointerup = pad.onpointercancel = () => {
        if (!window.__arDrawActive) return;
        window.__arDrawActive = null;
        renderPreviewCutPinBar();
        renderIgEditorHud();
      };
    }

    function closeIgDrawMode(silent) {
      window.__arDrawActive = null;
      const overlay = document.getElementById('igDrawOverlay');
      if (overlay) {
        overlay.classList.add('hidden');
        overlay.classList.remove('flex');
      }
      if (!silent) {
        renderPreviewCutPinBar();
        renderIgEditorHud();
      }
    }

    function cycleIgDrawBrush() {
      window.__arDrawBrushIdx = (window.__arDrawBrushIdx + 1) % IG_DRAW_BRUSHES.length;
      const btn = document.getElementById('igDrawBrushBtn');
      if (btn) btn.textContent = IG_DRAW_BRUSHES[window.__arDrawBrushIdx].label;
    }

    function cycleIgDrawSize() {
      window.__arDrawSizeIdx = (window.__arDrawSizeIdx + 1) % IG_DRAW_SIZES.length;
      const btn = document.getElementById('igDrawSizeBtn');
      if (btn) btn.textContent = '두께 ' + IG_DRAW_SIZES[window.__arDrawSizeIdx];
    }

    function undoIgDrawStroke() {
      const cutIdx = ensureActivePinCut();
      if (cutIdx < 0 || !Array.isArray(campaign.cutStrokes) || !Array.isArray(campaign.cutStrokes[cutIdx])) return;
      campaign.cutStrokes[cutIdx].pop();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }

    function clearIgDrawStrokes() {
      const cutIdx = ensureActivePinCut();
      if (cutIdx < 0 || !Array.isArray(campaign.cutStrokes)) return;
      campaign.cutStrokes[cutIdx] = [];
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }

    function drawCutStrokesOverlay(ctx, w, h, cutIdx) {
      const strokes = Array.isArray(campaign.cutStrokes) && Array.isArray(campaign.cutStrokes[cutIdx]) ? campaign.cutStrokes[cutIdx] : [];
      if (!strokes.length) return;
      const scale = w / 1080;
      strokes.forEach(s => {
        if (!s || !Array.isArray(s.points) || !s.points.length) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const lw = (s.size || 16) * scale;
        ctx.lineWidth = lw;
        ctx.strokeStyle = s.color || '#ffffff';
        if (s.brush === 'highlighter') {
          ctx.globalAlpha = 0.45;
          ctx.lineCap = 'butt';
          ctx.lineWidth = lw * 1.45;
        } else if (s.brush === 'neon') {
          ctx.shadowColor = s.color || '#ffffff';
          ctx.shadowBlur = lw * 1.6;
          ctx.strokeStyle = '#ffffff';
        }
        ctx.beginPath();
        const pts = s.points;
        ctx.moveTo(pts[0].x * w, pts[0].y * h);
        if (pts.length === 1) {
          ctx.lineTo(pts[0].x * w + 0.1, pts[0].y * h + 0.1);
        } else {
          for (let i = 1; i < pts.length - 1; i++) {
            const mx = ((pts[i].x + pts[i + 1].x) / 2) * w;
            const my = ((pts[i].y + pts[i + 1].y) / 2) * h;
            ctx.quadraticCurveTo(pts[i].x * w, pts[i].y * h, mx, my);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last.x * w, last.y * h);
        }
        ctx.stroke();
        if (s.brush === 'neon') {
          ctx.shadowBlur = lw * 0.5;
          ctx.strokeStyle = s.color || '#ffffff';
          ctx.lineWidth = lw * 0.45;
          ctx.stroke();
        }
        ctx.restore();
      });
    }
    function setCutFrame(idx, frameKey) {
      if (!Array.isArray(campaign.cutFrames)) campaign.cutFrames = [];
      campaign.cutFrames[idx] = frameKey === 'noneFrame' ? '' : frameKey;
      saveCutFrames();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }
    function pushCutOverlayUndo() {
      try {
        window.__arOverlayUndo.push(JSON.stringify(campaign.cutOverlays || []));
        if (window.__arOverlayUndo.length > 20) window.__arOverlayUndo.shift();
      } catch (e) {}
    }
    function undoCutOverlay() {
      if (!window.__arOverlayUndo || !window.__arOverlayUndo.length) return;
      try {
        const prev = JSON.parse(window.__arOverlayUndo.pop());
        campaign.cutOverlays = Array.isArray(prev) ? prev : [];
        window.__arSelectedOverlayIdx = -1;
        saveCutOverlays();
        if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
        renderPreviewCutPinBar();
      } catch (e) {}
    }
    function getCutOverlayList(cutIdx) {
      if (!Array.isArray(campaign.cutOverlays)) campaign.cutOverlays = [];
      if (!Array.isArray(campaign.cutOverlays[cutIdx])) campaign.cutOverlays[cutIdx] = [];
      return campaign.cutOverlays[cutIdx];
    }

    function drawIgSparkleShape(c, x, y, r, col) {
      c.save();
      c.translate(x, y);
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(0, -r);
      c.quadraticCurveTo(0, 0, r, 0);
      c.quadraticCurveTo(0, 0, 0, r);
      c.quadraticCurveTo(0, 0, -r, 0);
      c.quadraticCurveTo(0, 0, 0, -r);
      c.closePath();
      c.fill();
      c.restore();
    }

    function drawIgWidgetSticker(c, item, sc) {
      const k = item.key || 'loc';
      const sub = item.sub || '';
      c.save();
      if (k === 'loc') {
        const txt = item.customText || `📍 ${(typeof IND !== 'undefined' && IND.place) ? IND.place : 'SEOUL HOTPLACE'}`;
        c.font = `800 ${Math.round(25 * sc)}px 'Pretendard', 'Noto Sans KR', sans-serif`;
        const bw = Math.max(210 * sc, c.measureText(txt).width + 44 * sc);
        const bh = 54 * sc;
        const grd = c.createLinearGradient(-bw / 2, 0, bw / 2, 0);
        grd.addColorStop(0, '#ec4899');
        grd.addColorStop(1, '#8b5cf6');
        c.shadowColor = 'rgba(0,0,0,0.35)';
        c.shadowBlur = 14;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, 14 * sc);
        c.fillStyle = '#ffffff';
        c.fill();
        c.shadowBlur = 0;
        c.fillStyle = grd;
        c.fillText(txt, 0, 2);
      } else if (k === 'time') {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
        const txt = `${days[now.getDay()]} · ${hh}:${mm}`;
        c.font = `700 ${Math.round(28 * sc)}px 'JetBrains Mono', monospace`;
        const bw = Math.max(195 * sc, c.measureText(txt).width + 40 * sc);
        const bh = 54 * sc;
        c.shadowColor = 'rgba(0,0,0,0.45)';
        c.shadowBlur = 14;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, 14 * sc);
        c.fillStyle = 'rgba(15,15,18,0.82)';
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.28)';
        c.lineWidth = 2;
        c.stroke();
        c.shadowBlur = 0;
        c.fillStyle = '#ffffff';
        c.fillText(txt, 0, 2);
      } else if (k === 'music') {
        const bw = 270 * sc, bh = 74 * sc;
        c.shadowColor = 'rgba(0,0,0,0.45)';
        c.shadowBlur = 16;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, 16 * sc);
        c.fillStyle = 'rgba(20,20,26,0.86)';
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.18)';
        c.lineWidth = 1.5;
        c.stroke();
        c.shadowBlur = 0;
        gRoundRect(c, -bw / 2 + 10 * sc, -24 * sc, 48 * sc, 48 * sc, 10 * sc);
        c.fillStyle = '#38bdf8';
        c.fill();
        c.fillStyle = '#09090b';
        c.font = `800 ${Math.round(22 * sc)}px sans-serif`;
        c.fillText('♫', -bw / 2 + 34 * sc, 1);
        c.textAlign = 'left';
        c.fillStyle = '#ffffff';
        c.font = `700 ${Math.round(18 * sc)}px 'Pretendard', sans-serif`;
        c.fillText((typeof IND !== 'undefined' && IND.label) ? `${IND.label} BGM` : 'AutoReelsMaker Mix', -bw / 2 + 70 * sc, -9 * sc);
        c.fillStyle = '#a1a1aa';
        c.font = `500 ${Math.round(14 * sc)}px 'Pretendard', sans-serif`;
        c.fillText('Now Playing · 0:12', -bw / 2 + 70 * sc, 13 * sc);
      } else if (k === 'poll') {
        const bw = 270 * sc, bh = 112 * sc;
        c.shadowColor = 'rgba(0,0,0,0.4)';
        c.shadowBlur = 16;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, 18 * sc);
        c.fillStyle = '#ffffff';
        c.fill();
        c.shadowBlur = 0;
        c.fillStyle = '#09090b';
        c.font = `800 ${Math.round(19 * sc)}px 'Pretendard', sans-serif`;
        c.fillText(item.customText || '지금 느낌 어때요?', 0, -28 * sc);
        gRoundRect(c, -bw / 2 + 14 * sc, -4 * sc, bw - 28 * sc, 36 * sc, 10 * sc);
        c.fillStyle = '#f4f4f5';
        c.fill();
        c.fillStyle = '#09090b';
        c.font = `700 ${Math.round(16 * sc)}px 'Pretendard', sans-serif`;
        c.fillText('🔥 완전 좋아요!   |   👀 궁금해요', 0, 14 * sc);
      } else if (k === 'slider') {
        const bw = 260 * sc, bh = 74 * sc;
        c.shadowColor = 'rgba(0,0,0,0.4)';
        c.shadowBlur = 14;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, 18 * sc);
        c.fillStyle = '#ffffff';
        c.fill();
        c.shadowBlur = 0;
        c.fillStyle = '#18181b';
        c.font = `800 ${Math.round(17 * sc)}px 'Pretendard', sans-serif`;
        c.fillText('만족도 100% 추천', 0, -14 * sc);
        gRoundRect(c, -bw / 2 + 22 * sc, 10 * sc, bw - 44 * sc, 10 * sc, 5 * sc);
        c.fillStyle = '#e4e4e7';
        c.fill();
        const grd = c.createLinearGradient(-bw / 2 + 22 * sc, 0, bw / 2 - 42 * sc, 0);
        grd.addColorStop(0, '#f43f5e');
        grd.addColorStop(1, '#facc15');
        gRoundRect(c, -bw / 2 + 22 * sc, 10 * sc, (bw - 44 * sc) * 0.82, 10 * sc, 5 * sc);
        c.fillStyle = grd;
        c.fill();
        c.font = `${Math.round(28 * sc)}px sans-serif`;
        c.fillText('😍', bw / 2 - 42 * sc, 14 * sc);
      } else if (k === 'tag') {
        const bw = 200 * sc, bh = 58 * sc;
        c.shadowColor = 'rgba(0,0,0,0.45)';
        c.shadowBlur = 14;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, 12 * sc);
        c.fillStyle = '#facc15';
        c.fill();
        c.shadowBlur = 0;
        c.beginPath();
        c.arc(-bw / 2 + 20 * sc, 0, 6 * sc, 0, Math.PI * 2);
        c.fillStyle = '#09090b';
        c.fill();
        c.fillStyle = '#09090b';
        c.font = `900 ${Math.round(23 * sc)}px 'Do Hyeon', 'Pretendard', sans-serif`;
        c.fillText(item.customText || arPriceTag() || 'SPECIAL PRICE', 10 * sc, 2);
      } else if (k === 'stars5') {
        const bw = 210 * sc, bh = 54 * sc;
        c.shadowColor = 'rgba(0,0,0,0.45)';
        c.shadowBlur = 12;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, bh / 2);
        c.fillStyle = 'rgba(15,15,18,0.86)';
        c.fill();
        c.strokeStyle = '#facc15';
        c.lineWidth = 2;
        c.stroke();
        c.shadowBlur = 0;
        c.fillStyle = '#facc15';
        c.font = `800 ${Math.round(24 * sc)}px sans-serif`;
        c.fillText('★★★★★', 0, 1);
      } else if (k === 'dm') {
        const bw = 250 * sc, bh = 78 * sc;
        c.shadowColor = 'rgba(0,0,0,0.45)';
        c.shadowBlur = 14;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, 16 * sc);
        c.fillStyle = 'rgba(255,255,255,0.95)';
        c.fill();
        c.shadowBlur = 0;
        c.fillStyle = '#18181b';
        c.font = `800 ${Math.round(18 * sc)}px 'Pretendard', sans-serif`;
        c.fillText(item.customText || '💬 편하게 DM 주세요!', 0, -10 * sc);
        c.fillStyle = '#71717a';
        c.font = `500 ${Math.round(14 * sc)}px 'Pretendard', sans-serif`;
        c.fillText('예약 · 가격 · 상담 환영', 0, 16 * sc);
      } else if (k === 'date' || k === 'follow' || k === 'dday' || k === 'verified' || k === 'rec' || k === 'open' || k === 'gift' || k === 'ready') {
        const cfg = {
          date: { text: 'NOV 14 · TODAY', bg: '#ffffff', fg: '#09090b', bd: 'rgba(255,255,255,0.4)' },
          follow: { text: '🔔 팔로우 + 알림설정', bg: '#db2777', fg: '#ffffff', bd: '#f472b6' },
          dday: { text: '🔥 TODAY ONLY 특가', bg: '#dc2626', fg: '#ffffff', bd: '#fca5a5' },
          verified: { text: '✅ 100% 정품 인증', bg: '#059669', fg: '#ffffff', bd: '#6ee7b7' },
          rec: { text: '● REC  4K VLOG', bg: 'rgba(15,15,18,0.85)', fg: '#f87171', bd: 'rgba(248,113,113,0.6)' },
          open: { text: '☕ OPEN · 영업중', bg: '#1e293b', fg: '#38bdf8', bd: '#38bdf8' },
          gift: { text: '🎁 선착순 사은품', bg: '#7c3aed', fg: '#ffffff', bd: '#c4b5fd' },
          ready: { text: '⚡ 당일 즉시 가능', bg: '#0891b2', fg: '#ffffff', bd: '#67e8f9' }
        }[k];
        const txt = item.customText || cfg.text;
        c.font = `800 ${Math.round(21 * sc)}px 'Pretendard', 'Noto Sans KR', sans-serif`;
        const bw = Math.max(190 * sc, c.measureText(txt).width + 40 * sc);
        const bh = 52 * sc;
        c.shadowColor = 'rgba(0,0,0,0.42)';
        c.shadowBlur = 14;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, 14 * sc);
        c.fillStyle = cfg.bg;
        c.fill();
        c.strokeStyle = cfg.bd;
        c.lineWidth = 2;
        c.stroke();
        c.shadowBlur = 0;
        c.fillStyle = cfg.fg;
        c.fillText(txt, 0, 2);
      } else if (k === 'sparkle3' || k === 'sparkleGold' || k === 'sparklePink' || k === 'sparkleMint') {
        const col = item.color || (k === 'sparkleGold' ? '#facc15' : k === 'sparklePink' ? '#fb7185' : k === 'sparkleMint' ? '#34d399' : '#ffffff');
        c.shadowColor = col;
        c.shadowBlur = 16;
        drawIgSparkleShape(c, 0, 0, 28 * sc, col);
        drawIgSparkleShape(c, -30 * sc, -22 * sc, 13 * sc, col);
        drawIgSparkleShape(c, 28 * sc, 22 * sc, 16 * sc, col);
      } else if (k === 'arrow' || k === 'arrowPink' || k === 'arrowGold' || k === 'doubleArrow') {
        const col = item.color || (k === 'arrowPink' ? '#fb7185' : k === 'arrowGold' ? '#facc15' : k === 'doubleArrow' ? '#38bdf8' : '#ffffff');
        c.strokeStyle = col;
        c.lineWidth = 6 * sc;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.shadowColor = 'rgba(0,0,0,0.5)';
        c.shadowBlur = 8;
        c.beginPath();
        c.moveTo(-42 * sc, -26 * sc);
        c.quadraticCurveTo(-8 * sc, 24 * sc, 36 * sc, 12 * sc);
        c.stroke();
        c.beginPath();
        c.moveTo(16 * sc, -4 * sc);
        c.lineTo(38 * sc, 12 * sc);
        c.lineTo(20 * sc, 30 * sc);
        c.stroke();
        if (k === 'doubleArrow') {
          c.beginPath();
          c.moveTo(2 * sc, -10 * sc);
          c.lineTo(20 * sc, 4 * sc);
          c.lineTo(4 * sc, 20 * sc);
          c.stroke();
        }
      } else if (k === 'heart' || k === 'heartFill') {
        const col = item.color || (k === 'heartFill' ? '#ef4444' : '#fb7185');
        c.strokeStyle = col;
        c.fillStyle = col;
        c.lineWidth = 5 * sc;
        c.lineCap = 'round';
        c.shadowColor = col;
        c.shadowBlur = 12;
        c.beginPath();
        c.moveTo(0, 28 * sc);
        c.bezierCurveTo(-48 * sc, -4 * sc, -30 * sc, -42 * sc, 0, -14 * sc);
        c.bezierCurveTo(30 * sc, -42 * sc, 48 * sc, -4 * sc, 0, 28 * sc);
        if (k === 'heartFill') c.fill();
        else c.stroke();
      } else if (k === 'underline' || k === 'underlineWhite') {
        const col = item.color || (k === 'underlineWhite' ? '#ffffff' : '#facc15');
        c.strokeStyle = col;
        c.lineWidth = 6 * sc;
        c.lineCap = 'round';
        c.beginPath();
        for (let x = -72 * sc; x <= 72 * sc; x += 6 * sc) {
          const y = Math.sin(x / (12 * sc)) * 7 * sc;
          if (x === -72 * sc) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
      } else if (k === 'bang') {
        const col = item.color || '#facc15';
        c.fillStyle = col;
        c.shadowColor = 'rgba(0,0,0,0.5)';
        c.shadowBlur = 10;
        c.font = `800 ${Math.round(58 * sc)}px 'Paperlogy', sans-serif`;
        c.fillText('!!', 0, 4);
      } else if (k === 'circleMark') {
        const col = item.color || '#fb7185';
        c.strokeStyle = col;
        c.lineWidth = 6 * sc;
        c.lineCap = 'round';
        c.beginPath();
        c.ellipse(0, 0, 56 * sc, 30 * sc, -0.1, 0, Math.PI * 1.88);
        c.stroke();
      } else if (k === 'check') {
        const col = item.color || '#34d399';
        c.strokeStyle = col;
        c.lineWidth = 5 * sc;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.beginPath();
        c.arc(0, 0, 32 * sc, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.moveTo(-14 * sc, 2 * sc);
        c.lineTo(-3 * sc, 14 * sc);
        c.lineTo(18 * sc, -12 * sc);
        c.stroke();
      } else if (k === 'crown') {
        const col = item.color || '#facc15';
        c.fillStyle = col;
        c.shadowColor = 'rgba(0,0,0,0.45)';
        c.shadowBlur = 10;
        c.beginPath();
        c.moveTo(-34 * sc, 18 * sc);
        c.lineTo(-38 * sc, -18 * sc);
        c.lineTo(-14 * sc, 0);
        c.lineTo(0, -26 * sc);
        c.lineTo(14 * sc, 0);
        c.lineTo(38 * sc, -18 * sc);
        c.lineTo(34 * sc, 18 * sc);
        c.closePath();
        c.fill();
      }
      c.restore();
    }

    function computeArElementAnimState(animId, localT) {
      const a = animId || 'default';
      const lt = typeof localT === 'number' ? Math.max(0, localT) : 0.6;
      const st = {
        alpha: 1,
        dx: 0,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rot: 0,
        blur: 0,
        wipeRatio: 1,
        charRatio: 1,
        glowBoost: 0
      };
      if (a === 'none' || a === 'static') return st;
      if (a === 'default') {
        const p = Math.min(1, Math.max(0.2, lt / 0.42));
        st.alpha = p;
        st.dy = (1 - p) * 14;
        return st;
      }
      if (a === 'fadeIn') {
        const p = Math.min(1, lt / 0.48);
        st.alpha = p * p * (3 - 2 * p);
      } else if (a === 'slideUp' || a === 'slide') {
        const p = 1 - Math.pow(1 - Math.min(1, lt / 0.45), 3);
        st.dy = (1 - p) * 68;
        st.alpha = Math.min(1, p * 1.35);
      } else if (a === 'slideDown') {
        const p = 1 - Math.pow(1 - Math.min(1, lt / 0.45), 3);
        st.dy = -(1 - p) * 68;
        st.alpha = Math.min(1, p * 1.35);
      } else if (a === 'slideLeft') {
        const p = 1 - Math.pow(1 - Math.min(1, lt / 0.45), 3);
        st.dx = (1 - p) * 96;
        st.alpha = Math.min(1, p * 1.35);
      } else if (a === 'slideRight') {
        const p = 1 - Math.pow(1 - Math.min(1, lt / 0.45), 3);
        st.dx = -(1 - p) * 96;
        st.alpha = Math.min(1, p * 1.35);
      } else if (a === 'pop') {
        if (lt < 0.42) {
          const p = lt / 0.42;
          const s = 0.35 + 0.65 * (1 + Math.sin(p * Math.PI * 1.15) * 0.22) * Math.min(1, p * 1.25);
          st.scaleX = s;
          st.scaleY = s;
          st.alpha = Math.min(1, p * 2.2);
        }
      } else if (a === 'bounce') {
        if (lt < 0.58) {
          const p = lt / 0.58;
          const decay = Math.pow(1 - p, 1.8);
          st.dy = -Math.abs(Math.cos(p * Math.PI * 2.5)) * 64 * decay;
          st.alpha = Math.min(1, p * 2.5);
        }
      } else if (a === 'zoomIn') {
        const p = 1 - Math.pow(1 - Math.min(1, lt / 0.45), 3);
        const s = 0.25 + 0.75 * p;
        st.scaleX = s;
        st.scaleY = s;
        st.alpha = p;
      } else if (a === 'zoomOut') {
        const p = 1 - Math.pow(1 - Math.min(1, lt / 0.45), 3);
        const s = 1.65 - 0.65 * p;
        st.scaleX = s;
        st.scaleY = s;
        st.alpha = p;
      } else if (a === 'blurIn') {
        const p = Math.min(1, lt / 0.48);
        st.alpha = p;
        st.blur = (1 - p) * 10;
        const s = 1.08 - 0.08 * p;
        st.scaleX = s;
        st.scaleY = s;
      } else if (a === 'wipe') {
        const p = 1 - Math.pow(1 - Math.min(1, lt / 0.52), 2.6);
        st.wipeRatio = Math.max(0.02, p);
      } else if (a === 'typewriter') {
        const p = Math.min(1, lt / 0.68);
        st.charRatio = Math.max(0.05, p);
      } else if (a === 'flip') {
        const p = 1 - Math.pow(1 - Math.min(1, lt / 0.48), 3);
        st.scaleY = Math.max(0.08, p);
        st.rot = (1 - p) * -0.18;
        st.alpha = Math.min(1, p * 1.6);
      } else if (a === 'drop') {
        if (lt < 0.46) {
          const p = lt / 0.46;
          const ease = p < 0.7 ? (p / 0.7) * (p / 0.7) : 1 - Math.sin(((p - 0.7) / 0.3) * Math.PI) * 0.12;
          st.dy = -(1 - ease) * 140;
          st.alpha = Math.min(1, p * 2.4);
        }
      } else if (a === 'float') {
        st.dy = Math.sin(lt * 4.2) * 8;
      } else if (a === 'pulse') {
        const s = 1 + Math.sin(lt * 6.2) * 0.065;
        st.scaleX = s;
        st.scaleY = s;
      } else if (a === 'wiggle') {
        st.rot = Math.sin(lt * 9.5) * 0.065;
      } else if (a === 'glow') {
        st.glowBoost = 0.5 + 0.5 * Math.sin(lt * 5.6);
      } else if (a === 'txSpring') {
        // script-to-motion TypeFX.m.spring: closed-form damped harmonic spring
        const dur = 0.72;
        if (lt < dur) {
          const p = Math.max(0, lt / dur);
          const k = 1 - Math.exp(-6.5 * p) * Math.cos(p * Math.PI * 3.2);
          st.scaleX = 0.72 + 0.28 * k;
          st.scaleY = 0.72 + 0.28 * k;
          st.dy = (1 - k) * 34;
          st.alpha = Math.min(1, p * 4.5);
        }
      } else if (a === 'txGlint') {
        // script-to-motion FXKit.glintOver: settle + diagonal specular light sweep
        const p = Math.min(1, lt / 0.42);
        const ease = 1 - Math.pow(1 - p, 3);
        st.alpha = ease;
        st.dy = (1 - ease) * 18;
        if (lt >= 0.25 && lt <= 1.25) {
          st.glintPhase = (lt - 0.25) / 1.0;
        }
      } else if (a === 'txShatter') {
        // script-to-motion TypeFX shatter/glitch assemble
        const dur = 0.48;
        if (lt < dur) {
          const rem = 1 - lt / dur;
          const jitter = Math.sin(lt * 72) * rem * rem;
          st.dx = jitter * 22;
          st.dy = Math.cos(lt * 54) * rem * rem * 8;
          st.rot = jitter * 0.035;
          st.alpha = Math.min(1, lt * 5);
        }
      } else if (a === 'txBlurReveal') {
        // script-to-motion cinematic focus pull
        const p = Math.min(1, lt / 0.55);
        const ease = p * p * (3 - 2 * p);
        st.alpha = ease;
        st.blur = (1 - ease) * 14;
        const s = 1.14 - 0.14 * ease;
        st.scaleX = s;
        st.scaleY = s;
      } else if (a === 'txWave') {
        // script-to-motion continuous wave breath
        st.dy = Math.sin(lt * 3.4) * 6;
        st.rot = Math.sin(lt * 2.1) * 0.018;
        const s = 1 + Math.sin(lt * 3.4 + 1.2) * 0.025;
        st.scaleX = s;
        st.scaleY = s;
      } else if (a === 'txNeonPulse') {
        st.glowBoost = 0.65 + 0.45 * Math.sin(lt * 4.8);
      }
      return st;
    }

    function drawSingleCutOverlayItem(c, W, H, item, localT) {
      if (!item) return;
      const anim = item.anim || 'static';
      const ast = computeArElementAnimState(anim, localT);
      const px = (typeof item.x === 'number' ? item.x : 0.5) * W + ast.dx;
      const py = (typeof item.y === 'number' ? item.y : 0.5) * H + ast.dy;
      const baseSc = Math.max(0.4, Math.min(3.0, Number(item.scale) || 1));
      const sc = baseSc * ast.scaleX;
      const rot = ((Number(item.rot) || 0) * Math.PI) / 180 + ast.rot;
      const itemAlpha = (typeof item.alpha === 'number' ? item.alpha : 1) * ast.alpha;
      c.save();
      c.globalAlpha *= Math.max(0, Math.min(1, itemAlpha));
      if (ast.blur > 0.3 && typeof c.filter === 'string') {
        c.filter = `blur(${ast.blur.toFixed(1)}px)`;
      }
      c.translate(px, py);
      c.rotate(rot);
      if (Math.abs(ast.scaleY - ast.scaleX) > 0.01) {
        c.scale(1, ast.scaleY / Math.max(0.05, ast.scaleX));
      }
      if (ast.wipeRatio < 0.999) {
        c.beginPath();
        c.rect(-W, -H, W * 2 * ast.wipeRatio, H * 2);
        c.clip();
      }
      c.textAlign = 'center';
      c.textBaseline = 'middle';

      if (item.type === 'sticker') {
        if (item.style === 'photo' && item.photoSrc) {
          const img = getPhotoStickerImg(item.photoSrc);
          const shape = item.photoShape || 'round';
          const base = 280 * sc;
          const asp = Number(item.aspect) || 1;
          const pw = asp >= 1 ? base : base * asp;
          const ph = asp >= 1 ? base / asp : base;
          if (img) {
            c.save();
            c.shadowColor = 'rgba(0,0,0,0.42)';
            c.shadowBlur = 18 * sc;
            c.shadowOffsetY = 6 * sc;
            if (shape === 'polaroid') {
              const pad = 14 * sc;
              const bot = 42 * sc;
              gRoundRect(c, -pw / 2 - pad, -ph / 2 - pad, pw + pad * 2, ph + pad + bot, 8 * sc);
              c.fillStyle = '#ffffff';
              c.fill();
              c.shadowBlur = 0;
              c.shadowOffsetY = 0;
              c.drawImage(img, -pw / 2, -ph / 2, pw, ph);
            } else if (shape === 'circle') {
              const d = Math.min(pw, ph);
              c.beginPath();
              c.arc(0, 0, d / 2, 0, Math.PI * 2);
              c.fillStyle = '#ffffff';
              c.fill();
              c.shadowBlur = 0;
              c.shadowOffsetY = 0;
              c.save();
              c.beginPath();
              c.arc(0, 0, d / 2, 0, Math.PI * 2);
              c.clip();
              c.drawImage(img, -pw / 2, -ph / 2, pw, ph);
              c.restore();
              c.beginPath();
              c.arc(0, 0, d / 2, 0, Math.PI * 2);
              c.lineWidth = 4 * sc;
              c.strokeStyle = 'rgba(255,255,255,0.9)';
              c.stroke();
            } else {
              const rad = shape === 'round' ? 24 * sc : 4 * sc;
              gRoundRect(c, -pw / 2, -ph / 2, pw, ph, rad);
              c.fillStyle = 'rgba(255,255,255,0.12)';
              c.fill();
              c.shadowBlur = 0;
              c.shadowOffsetY = 0;
              c.save();
              gRoundRect(c, -pw / 2, -ph / 2, pw, ph, rad);
              c.clip();
              c.drawImage(img, -pw / 2, -ph / 2, pw, ph);
              c.restore();
              gRoundRect(c, -pw / 2, -ph / 2, pw, ph, rad);
              c.lineWidth = 3 * sc;
              c.strokeStyle = 'rgba(255,255,255,0.85)';
              c.stroke();
            }
            c.restore();
          }
        } else if (item.variant === 'widget' || item.variant === 'doodle') {
          drawIgWidgetSticker(c, item, sc);
        } else if (item.variant === 'badge') {
          const fs = Math.round(30 * sc);
          c.font = `800 ${fs}px 'Pretendard', 'Noto Sans KR', sans-serif`;
          const rawTxt = String(item.text || 'NEW');
          const txt = ast.charRatio < 0.999 ? rawTxt.slice(0, Math.max(1, Math.ceil(rawTxt.length * ast.charRatio))) : rawTxt;
          const tw = c.measureText(rawTxt).width;
          const padX = Math.round(22 * sc);
          const bh = Math.round(52 * sc);
          const bw = tw + padX * 2;
          c.shadowColor = ast.glowBoost > 0 ? (item.bg || '#ef4444') : 'rgba(0,0,0,0.45)';
          c.shadowBlur = ast.glowBoost > 0 ? 16 + ast.glowBoost * 18 : 14;
          c.shadowOffsetY = 4;
          gRoundRect(c, -bw / 2, -bh / 2, bw, bh, bh / 2);
          c.fillStyle = item.bg || '#ef4444';
          c.fill();
          c.shadowBlur = 0;
          c.shadowOffsetY = 0;
          c.fillStyle = item.fg || '#ffffff';
          c.fillText(txt, 0, 2);
        } else {
          const fs = Math.round(84 * sc);
          c.font = `${fs}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
          c.shadowColor = 'rgba(0,0,0,0.35)';
          c.shadowBlur = 12 + ast.glowBoost * 16;
          c.fillText(String(item.text || '✨'), 0, 0);
        }
      } else if (item.type === 'text') {
        const rawTxt = String(item.text || '').trim();
        const txt = ast.charRatio < 0.999 ? rawTxt.slice(0, Math.max(1, Math.ceil(rawTxt.length * ast.charRatio))) : rawTxt;
        if (txt) {
          const st = item.style || 'box';
          const col = item.color || '#ffffff';
          const bgCol = typeof item.bgColor === 'string' ? item.bgColor : '';
          const align = item.align || 'center';
          const fontObj = CUT_TEXT_FONTS.find((f) => f.id === (item.font || 'dohyeon')) || CUT_TEXT_FONTS[0];
          const fs = Math.round(44 * sc * (fontObj.id === 'pen' || fontObj.id === 'brush' || fontObj.id === 'script' ? 1.2 : 1));
          c.font = `${fontObj.weight} ${fs}px ${fontObj.css}`;
          c.textAlign = align;
          const fullLines = rawTxt.split('\n');
          const lines = txt.split('\n');
          const lineH = Math.round(fs * 1.28);
          const maxW = Math.max(...fullLines.map((l) => c.measureText(l).width), 40);
          const totalH = fullLines.length * lineH;
          const xOff = align === 'left' ? -maxW / 2 : align === 'right' ? maxW / 2 : 0;
          const isLightBg = col === '#ffffff' || col === '#facc15' || col === '#38bdf8' || col === '#34d399' || col === '#a3e635';
          const hasExplicitBg = Boolean(bgCol && bgCol !== 'none');
          const explicitNoBg = bgCol === 'none';

          if (!explicitNoBg && (hasExplicitBg || st === 'box' || st === 'softbox' || st === 'darkGlass' || st === 'solidBadge' || st === 'outlineBox' || st === 'softBox') && st !== 'highlight' && st !== 'neon' && st !== 'neonGlow') {
            const padX = Math.round(22 * sc);
            const padY = Math.round(12 * sc);
            const bw = maxW + padX * 2;
            const bh = totalH + padY * 2;
            c.save();
            if (st === 'softbox' || st === 'softBox') c.globalAlpha *= 0.72;
            c.shadowColor = ast.glowBoost > 0 ? col : 'rgba(0,0,0,0.35)';
            c.shadowBlur = 14 + ast.glowBoost * 18;
            gRoundRect(c, -bw / 2, -bh / 2, bw, bh, Math.round(16 * sc));
            c.fillStyle = hasExplicitBg
              ? bgCol
              : (st === 'darkGlass' ? 'rgba(10,10,14,0.84)' : st === 'outlineBox' ? 'rgba(10,10,14,0.68)' : col);
            c.fill();
            if (st === 'outlineBox' || st === 'darkGlass') {
              c.strokeStyle = col;
              c.lineWidth = st === 'outlineBox' ? 2.5 : 1.5;
              c.stroke();
            }
            c.restore();
            c.fillStyle = hasExplicitBg
              ? col
              : ((st === 'darkGlass' || st === 'outlineBox') ? col : (isLightBg ? '#09090b' : '#ffffff'));
          } else if (st === 'highlight' && !explicitNoBg) {
            const hlFill = hasExplicitBg ? bgCol : col;
            lines.forEach((line, li) => {
              const ly = (li - (fullLines.length - 1) / 2) * lineH;
              const lw = c.measureText(line).width + 20 * sc;
              const bx = align === 'left' ? -maxW / 2 - 10 * sc : align === 'right' ? maxW / 2 - lw + 10 * sc : -lw / 2;
              c.save();
              c.globalAlpha *= 0.85;
              c.fillStyle = hlFill;
              gRoundRect(c, bx, ly - lineH * 0.42, lw, lineH * 0.86, 8 * sc);
              c.fill();
              c.restore();
            });
            c.fillStyle = hasExplicitBg ? col : (isLightBg ? '#09090b' : '#ffffff');
          } else if (st === 'neon' || st === 'neonGlow') {
            c.shadowColor = hasExplicitBg ? bgCol : col;
            c.shadowBlur = 26 + ast.glowBoost * 18;
            c.fillStyle = hasExplicitBg ? col : '#ffffff';
          } else if (st === 'outline') {
            c.lineWidth = Math.max(3, Math.round(fs * 0.09));
            c.strokeStyle = col === '#09090b' ? '#ffffff' : '#09090b';
            c.lineJoin = 'round';
            lines.forEach((line, li) => {
              const ly = (li - (fullLines.length - 1) / 2) * lineH;
              c.strokeText(line, xOff, ly);
            });
            c.fillStyle = col;
          } else {
            c.shadowColor = 'rgba(0,0,0,0.82)';
            c.shadowBlur = 14 + ast.glowBoost * 16;
            c.shadowOffsetY = 3;
            c.fillStyle = col;
          }
          lines.forEach((line, li) => {
            const ly = (li - (fullLines.length - 1) / 2) * lineH;
            c.fillText(line, xOff, ly);
          });
        }
      }
      c.restore();
    }

    function drawExtraCutDeco(c, W, H, t, decoKey) {
      c.save();
      if (decoKey === 'snow' || decoKey === 'petals' || decoKey === 'bubbles' || decoKey === 'hearts' || decoKey === 'sparks') {
        const count = 22;
        for (let i = 0; i < count; i++) {
          const seed = i * 1.37 + 0.5;
          const x = ((Math.sin(seed * 12.9898) * 43758.5453) % 1 + 1) % 1 * W + Math.sin(t * 1.8 + i) * 18;
          const speed = decoKey === 'sparks' ? -0.32 : decoKey === 'bubbles' ? -0.18 : 0.22;
          const base = ((i * 0.13 + t * speed) % 1 + 1) % 1;
          const y = base * H;
          const r = 4 + (i % 5) * 2.6;
          c.save();
          c.translate(x, y);
          if (decoKey === 'snow') {
            c.fillStyle = `rgba(255,255,255,${0.55 + (i % 3) * 0.15})`;
            c.beginPath(); c.arc(0, 0, r * 0.6, 0, Math.PI * 2); c.fill();
          } else if (decoKey === 'petals') {
            c.rotate(t * 1.4 + i);
            c.fillStyle = `rgba(251,182,206,${0.65 + (i % 3) * 0.1})`;
            c.beginPath(); c.ellipse(0, 0, r * 1.1, r * 0.55, 0, 0, Math.PI * 2); c.fill();
          } else if (decoKey === 'bubbles') {
            c.strokeStyle = 'rgba(186,230,253,0.7)';
            c.lineWidth = 1.6;
            c.beginPath(); c.arc(0, 0, r * 1.3, 0, Math.PI * 2); c.stroke();
          } else if (decoKey === 'hearts') {
            c.font = `${Math.round(r * 2.2)}px sans-serif`;
            c.fillStyle = 'rgba(251,113,133,0.85)';
            c.fillText('❤', 0, 0);
          } else if (decoKey === 'sparks') {
            c.fillStyle = i % 2 === 0 ? 'rgba(251,146,60,0.9)' : 'rgba(250,204,21,0.9)';
            c.beginPath(); c.arc(0, 0, r * 0.45, 0, Math.PI * 2); c.fill();
          }
          c.restore();
        }
      } else if (decoKey === 'bokeh') {
        for (let i = 0; i < 12; i++) {
          const x = ((i * 0.23 + 0.1) % 0.9 + 0.05) * W + Math.sin(t + i) * 14;
          const y = ((i * 0.37 + 0.15) % 0.85 + 0.07) * H + Math.cos(t * 0.8 + i) * 14;
          const r = 24 + (i % 4) * 16;
          c.fillStyle = i % 2 === 0 ? 'rgba(253,224,71,0.12)' : 'rgba(255,255,255,0.11)';
          c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
        }
      } else if (decoKey === 'scanline') {
        c.fillStyle = 'rgba(255,255,255,0.06)';
        for (let y = 0; y < H; y += 6) c.fillRect(0, y, W, 2);
      } else if (decoKey === 'prism') {
        const grd = c.createLinearGradient(0, 0, W, H);
        grd.addColorStop(0, 'rgba(244,63,94,0.16)');
        grd.addColorStop(0.5, 'rgba(56,189,248,0.12)');
        grd.addColorStop(1, 'rgba(250,204,21,0.16)');
        c.globalCompositeOperation = 'screen';
        c.fillStyle = grd;
        c.fillRect(0, 0, W, H);
      } else if (decoKey === 'cineKeyLight') {
        // script-to-motion cinematic-look: motivated upper-right key light + depth vignette
        const lx = W * 0.82 + Math.sin(t * 0.55) * 28;
        const ly = H * 0.12 + Math.cos(t * 0.45) * 18;
        const keyGrad = c.createRadialGradient(lx, ly, 16, lx, ly, W * 1.15);
        keyGrad.addColorStop(0, 'rgba(255, 240, 210, 0.28)');
        keyGrad.addColorStop(0.38, 'rgba(255, 215, 165, 0.11)');
        keyGrad.addColorStop(1, 'rgba(8, 10, 16, 0.46)');
        c.fillStyle = keyGrad;
        c.fillRect(0, 0, W, H);
        const vig = c.createRadialGradient(W * 0.5, H * 0.48, W * 0.34, W * 0.5, H * 0.5, H * 0.74);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(0,0,0,0.42)');
        c.fillStyle = vig;
        c.fillRect(0, 0, W, H);
      } else if (decoKey === 'cineBokeh') {
        // script-to-motion FXKit deterministic out-of-focus bokeh orbs
        c.globalCompositeOperation = 'screen';
        for (let i = 0; i < 16; i++) {
          const seed = i * 2.17 + 0.31;
          const bx = (((Math.sin(seed * 19.31) * 43758.54) % 1 + 1) % 1) * W + Math.sin(t * 0.7 + i) * 22;
          const by = (((Math.cos(seed * 31.17) * 23421.63) % 1 + 1) % 1) * H + Math.cos(t * 0.55 + i * 1.3) * 18;
          const br = 18 + (i % 5) * 14;
          const g = c.createRadialGradient(bx, by, br * 0.1, bx, by, br);
          const col = i % 3 === 0 ? '255,214,140' : i % 3 === 1 ? '140,220,255' : '255,255,255';
          g.addColorStop(0, `rgba(${col},0.22)`);
          g.addColorStop(0.65, `rgba(${col},0.08)`);
          g.addColorStop(1, `rgba(${col},0)`);
          c.fillStyle = g;
          c.beginPath(); c.arc(bx, by, br, 0, Math.PI * 2); c.fill();
        }
      } else if (decoKey === 'cineLeak') {
        // script-to-motion FXKit warm film light leak sweep
        c.globalCompositeOperation = 'screen';
        const sx = W * (0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.9)));
        const sy = H * 0.18;
        const lk = c.createRadialGradient(sx, sy, 10, sx, sy, W * 0.9);
        lk.addColorStop(0, 'rgba(255, 136, 68, 0.34)');
        lk.addColorStop(0.45, 'rgba(255, 86, 110, 0.14)');
        lk.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = lk;
        c.fillRect(0, 0, W, H);
      } else if (decoKey === 'cineLetterbox') {
        // script-to-motion 2.35:1 cinemascope bars + subtle film grade
        c.fillStyle = 'rgba(0, 0, 0, 0.94)';
        c.fillRect(0, 0, W, 86);
        c.fillRect(0, H - 86, W, 86);
        c.strokeStyle = 'rgba(255,255,255,0.14)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(0, 86.5); c.lineTo(W, 86.5);
        c.moveTo(0, H - 86.5); c.lineTo(W, H - 86.5);
        c.stroke();
      }
      c.restore();
    }

    function drawCutFrameOverlay(c, W, H, fk, t) {
      if (!fk) return;
      c.save();
      if (fk === 'viewfinder') {
        c.strokeStyle = 'rgba(255,255,255,0.85)';
        c.lineWidth = 4;
        const m = 24, len = 36;
        [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, y, dx, dy]) => {
          c.beginPath(); c.moveTo(x + dx * len, y); c.lineTo(x, y); c.lineTo(x, y + dy * len); c.stroke();
        });
        c.fillStyle = Math.floor(t * 2) % 2 === 0 ? '#ef4444' : 'rgba(239,68,68,0.4)';
        c.beginPath(); c.arc(m + 20, m + 24, 7, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ffffff';
        c.font = `700 16px 'JetBrains Mono', monospace`;
        c.textAlign = 'left';
        c.fillText('REC  4K · 60FPS', m + 36, m + 29);
      } else if (fk === 'film') {
        c.fillStyle = 'rgba(10,10,12,0.92)';
        c.fillRect(0, 0, 32, H);
        c.fillRect(W - 32, 0, 32, H);
        c.fillStyle = 'rgba(255,255,255,0.22)';
        for (let y = 18; y < H; y += 38) {
          gRoundRect(c, 8, y, 16, 20, 3); c.fill();
          gRoundRect(c, W - 24, y, 16, 20, 3); c.fill();
        }
      } else if (fk === 'polaroid') {
        c.strokeStyle = '#ffffff';
        c.lineWidth = 28;
        c.strokeRect(14, 14, W - 28, H - 28);
        c.fillStyle = '#ffffff';
        c.fillRect(0, H - 110, W, 110);
        c.fillStyle = '#18181b';
        c.font = `400 28px 'Nanum Pen Script', cursive`;
        c.textAlign = 'center';
        c.fillText((typeof IND !== 'undefined' && IND.place) ? IND.place : 'Special Moment', W / 2, H - 48);
      } else if (fk === 'magazine') {
        c.fillStyle = 'rgba(255,255,255,0.92)';
        c.font = `900 54px 'Noto Serif KR', serif`;
        c.textAlign = 'center';
        c.fillText('EDITION', W / 2, 74);
        c.strokeStyle = 'rgba(255,255,255,0.6)';
        c.lineWidth = 2;
        c.strokeRect(20, 20, W - 40, H - 40);
      } else if (fk === 'cinema') {
        c.fillStyle = '#000000';
        c.fillRect(0, 0, W, 92);
        c.fillRect(0, H - 92, W, 92);
      } else if (fk === 'sparkleBorder') {
        c.strokeStyle = 'rgba(253,224,71,0.55)';
        c.lineWidth = 3;
        gRoundRect(c, 20, 20, W - 40, H - 40, 22);
        c.stroke();
        drawIgSparkleShape(c, 34, 34, 18, '#fde047');
        drawIgSparkleShape(c, W - 34, H - 34, 18, '#fde047');
      } else if (fk === 'tape') {
        c.fillStyle = 'rgba(253,224,71,0.45)';
        [ [36, 36, -0.4], [W - 36, 36, 0.4], [36, H - 36, 0.4], [W - 36, H - 36, -0.4] ].forEach(([x, y, a]) => {
          c.save(); c.translate(x, y); c.rotate(a); c.fillRect(-34, -10, 68, 20); c.restore();
        });
      }
      c.restore();
    }

    function resolveArFontSpec(fontId, defaultWeight, baseSize, sc) {
      if (!fontId) {
        return {
          css: "'Pretendard Variable', 'Pretendard', 'Noto Sans KR', sans-serif",
          weight: defaultWeight || 800,
          fs: Math.round(baseSize * sc)
        };
      }
      const fObj = CUT_TEXT_FONTS.find((f) => f.id === fontId);
      if (!fObj) {
        return {
          css: "'Pretendard Variable', 'Pretendard', 'Noto Sans KR', sans-serif",
          weight: defaultWeight || 800,
          fs: Math.round(baseSize * sc)
        };
      }
      const boost = (fObj.id === 'pen' || fObj.id === 'brush' || fObj.id === 'script') ? 1.18 : 1;
      return {
        css: fObj.css,
        weight: fObj.weight || defaultWeight || 800,
        fs: Math.round(baseSize * sc * boost)
      };
    }

    function drawStyledArBoxAndText(c, W, H, opts) {
      const {
        lines,
        rawText,
        cx,
        cy,
        sc,
        fontSpec,
        boxStyle,
        textColor,
        bgColor,
        defaultBoxStyle,
        pillRadius,
        padXBase,
        padYBase,
        ast
      } = opts;
      if (!lines || !lines.length) return;
      const st = (!boxStyle || boxStyle === 'default') ? (defaultBoxStyle || 'darkGlass') : boxStyle;
      c.save();
      c.globalAlpha *= Math.max(0, Math.min(1, ast.alpha));
      if (ast.blur > 0.3 && typeof c.filter === 'string') {
        c.filter = `blur(${ast.blur.toFixed(1)}px)`;
      }
      c.translate(cx + ast.dx, cy + ast.dy);
      if (ast.rot) c.rotate(ast.rot);
      if (Math.abs(ast.scaleX - 1) > 0.005 || Math.abs(ast.scaleY - 1) > 0.005) {
        c.scale(ast.scaleX, ast.scaleY);
      }

      c.font = `${fontSpec.weight} ${fontSpec.fs}px ${fontSpec.css}`;
      const lh = Math.round(fontSpec.fs * 1.3);
      const maxW = Math.max(...lines.map((l) => c.measureText(l).width), 48);
      const bw = Math.min(W - 28, maxW + Math.round((padXBase || 36) * sc));
      const bh = lines.length * lh + Math.round((padYBase || 22) * sc);
      const rad = pillRadius ? bh / 2 : Math.round(16 * sc);

      if (ast.wipeRatio < 0.999) {
        c.beginPath();
        c.rect(-bw / 2 - 20, -bh / 2 - 20, (bw + 40) * ast.wipeRatio, bh + 40);
        c.clip();
      }

      const mainCol = textColor || '#ffffff';
      const fillBg = bgColor || mainCol;
      const isLightFill = fillBg === '#ffffff' || fillBg === '#facc15' || fillBg === '#38bdf8' || fillBg === '#34d399' || fillBg === '#a3e635';

      let fg = mainCol;
      if (st === 'solidBadge') {
        c.shadowColor = ast.glowBoost > 0 ? fillBg : 'rgba(0,0,0,0.45)';
        c.shadowBlur = 14 + ast.glowBoost * 18;
        c.shadowOffsetY = 4;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, rad);
        c.fillStyle = fillBg;
        c.fill();
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        fg = bgColor ? mainCol : (isLightFill ? '#09090b' : '#ffffff');
      } else if (st === 'darkGlass') {
        c.shadowColor = ast.glowBoost > 0 ? mainCol : 'rgba(0,0,0,0.52)';
        c.shadowBlur = 16 + ast.glowBoost * 18;
        c.shadowOffsetY = 4;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, rad);
        c.fillStyle = bgColor || 'rgba(10, 10, 14, 0.84)';
        c.fill();
        c.strokeStyle = mainCol === '#ffffff' ? 'rgba(255,255,255,0.28)' : mainCol;
        c.lineWidth = 1.6;
        c.stroke();
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        fg = mainCol;
      } else if (st === 'outlineBox') {
        c.shadowColor = ast.glowBoost > 0 ? mainCol : 'rgba(0,0,0,0.5)';
        c.shadowBlur = 14 + ast.glowBoost * 18;
        c.shadowOffsetY = 3;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, rad);
        c.fillStyle = bgColor || 'rgba(10, 10, 14, 0.55)';
        c.fill();
        c.strokeStyle = mainCol;
        c.lineWidth = 2.6;
        c.stroke();
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        fg = mainCol;
      } else if (st === 'softBox') {
        c.save();
        c.globalAlpha *= 0.72;
        c.shadowColor = 'rgba(0,0,0,0.35)';
        c.shadowBlur = 12;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, rad);
        c.fillStyle = fillBg;
        c.fill();
        c.restore();
        fg = bgColor ? mainCol : (isLightFill ? '#09090b' : '#ffffff');
      } else if (st === 'whiteCard') {
        c.shadowColor = 'rgba(0,0,0,0.32)';
        c.shadowBlur = 18;
        c.shadowOffsetY = 6;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, rad);
        c.fillStyle = bgColor || 'rgba(255, 255, 255, 0.95)';
        c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.08)';
        c.lineWidth = 1.2;
        c.stroke();
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        fg = textColor && textColor !== '#ffffff' ? textColor : '#111827';
      } else if (st === 'stickyNote') {
        c.save();
        c.rotate(-0.025);
        c.shadowColor = 'rgba(0,0,0,0.32)';
        c.shadowBlur = 18;
        c.shadowOffsetY = 6;
        c.fillStyle = bgColor || '#fef08a';
        c.fillRect(-bw / 2, -bh / 2, bw, bh);
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        c.fillStyle = 'rgba(255,255,255,0.65)';
        c.fillRect(-38 * sc, -bh / 2 - 9 * sc, 76 * sc, 18 * sc);
        c.restore();
        fg = textColor && textColor !== '#ffffff' ? textColor : '#1f2937';
      } else if (st === 'speechBubble') {
        c.shadowColor = 'rgba(0,0,0,0.35)';
        c.shadowBlur = 16;
        c.shadowOffsetY = 5;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, Math.round(22 * sc));
        c.fillStyle = bgColor || '#ffffff';
        c.fill();
        c.beginPath();
        c.moveTo(-bw * 0.18, bh / 2 - 2);
        c.lineTo(-bw * 0.24, bh / 2 + 16 * sc);
        c.lineTo(-bw * 0.06, bh / 2 - 2);
        c.closePath();
        c.fill();
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        fg = textColor && textColor !== '#ffffff' ? textColor : '#111827';
      } else if (st === 'couponTicket') {
        c.shadowColor = 'rgba(0,0,0,0.35)';
        c.shadowBlur = 16;
        c.shadowOffsetY = 5;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, Math.round(10 * sc));
        c.fillStyle = bgColor || '#fffdf7';
        c.fill();
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        c.strokeStyle = mainCol === '#ffffff' ? '#f97316' : mainCol;
        c.lineWidth = 2;
        c.setLineDash([6, 4]);
        c.strokeRect(-bw / 2 + 7, -bh / 2 + 7, bw - 14, bh - 14);
        c.setLineDash([]);
        fg = textColor && textColor !== '#ffffff' ? textColor : '#111827';
      } else if (st === 'stampFrame') {
        const stCol = mainCol === '#ffffff' ? '#ef4444' : mainCol;
        c.fillStyle = bgColor || 'rgba(255,255,255,0.92)';
        c.fillRect(-bw / 2, -bh / 2, bw, bh);
        c.strokeStyle = stCol;
        c.lineWidth = 4.5;
        c.strokeRect(-bw / 2 + 5, -bh / 2 + 5, bw - 10, bh - 10);
        c.lineWidth = 1.5;
        c.strokeRect(-bw / 2 + 11, -bh / 2 + 11, bw - 22, bh - 22);
        fg = stCol;
      } else if (st === 'neonGlow') {
        c.shadowColor = bgColor || mainCol;
        c.shadowBlur = 24 + ast.glowBoost * 20;
        c.shadowOffsetY = 0;
        fg = '#ffffff';
      } else if (st === 'cinematicGlass') {
        // script-to-motion cinematic-look: directional key-light rim + deep translucent glass
        c.shadowColor = 'rgba(0,0,0,0.62)';
        c.shadowBlur = 24 + ast.glowBoost * 16;
        c.shadowOffsetY = 8;
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, rad);
        const cg = c.createLinearGradient(-bw / 2, -bh / 2, bw / 2, bh / 2);
        cg.addColorStop(0, 'rgba(28, 32, 42, 0.86)');
        cg.addColorStop(1, 'rgba(10, 12, 18, 0.90)');
        c.fillStyle = bgColor || cg;
        c.fill();
        const rim = c.createLinearGradient(-bw / 2, -bh / 2, bw / 2, bh / 2);
        rim.addColorStop(0, 'rgba(255,255,255,0.68)');
        rim.addColorStop(0.45, 'rgba(255,255,255,0.16)');
        rim.addColorStop(1, 'rgba(255,255,255,0.06)');
        c.strokeStyle = rim;
        c.lineWidth = 1.8;
        c.stroke();
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        fg = mainCol;
      } else if (st === 'editorialSerif') {
        // script-to-motion editorial kinetic type: no heavy card, crisp left accent bar + deep contrast shadow
        c.fillStyle = mainCol === '#ffffff' ? '#facc15' : mainCol;
        gRoundRect(c, -bw / 2, -bh / 2 + 6, 5 * sc, bh - 12, 3);
        c.fill();
        c.shadowColor = 'rgba(0,0,0,0.88)';
        c.shadowBlur = 18;
        c.shadowOffsetY = 4;
        fg = mainCol;
      } else if (st === 'filmPlaque') {
        // script-to-motion world-material plaque: double hairline bezel + corner ticks
        c.shadowColor = 'rgba(0,0,0,0.65)';
        c.shadowBlur = 20;
        c.shadowOffsetY = 6;
        c.fillStyle = bgColor || 'rgba(12, 13, 18, 0.88)';
        c.fillRect(-bw / 2, -bh / 2, bw, bh);
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        c.strokeStyle = 'rgba(255,255,255,0.34)';
        c.lineWidth = 1.2;
        c.strokeRect(-bw / 2 + 4, -bh / 2 + 4, bw - 8, bh - 8);
        c.strokeStyle = mainCol === '#ffffff' ? '#fbbf24' : mainCol;
        c.lineWidth = 2.2;
        const tLen = 11 * sc;
        [[-bw / 2, -bh / 2, 1, 1], [bw / 2, -bh / 2, -1, 1], [-bw / 2, bh / 2, 1, -1], [bw / 2, bh / 2, -1, -1]].forEach(([x0, y0, dx0, dy0]) => {
          c.beginPath();
          c.moveTo(x0 + dx0 * tLen, y0);
          c.lineTo(x0, y0);
          c.lineTo(x0, y0 + dy0 * tLen);
          c.stroke();
        });
        fg = mainCol;
      } else {
        // 'plain' (배경 없음)
        c.shadowColor = 'rgba(0,0,0,0.85)';
        c.shadowBlur = 14 + ast.glowBoost * 16;
        c.shadowOffsetY = 3;
        fg = mainCol;
      }

      c.fillStyle = fg;
      const textAlign = opts.align === 'left' || opts.align === 'right' ? opts.align : 'center';
      c.textAlign = textAlign;
      c.textBaseline = 'middle';
      const padInner = Math.round((padXBase || 36) * sc * 0.45);
      const drawX = textAlign === 'left' ? (-bw / 2 + padInner) : textAlign === 'right' ? (bw / 2 - padInner) : 0;

      let totalChars = rawText ? rawText.length : lines.join(' ').length;
      let budget = ast.charRatio < 0.999 ? Math.max(1, Math.ceil(totalChars * ast.charRatio)) : 99999;
      lines.forEach((ln, li) => {
        if (budget <= 0) return;
        const drawLn = budget >= ln.length ? ln : ln.slice(0, budget);
        budget -= ln.length + 1;
        const ly = (li - (lines.length - 1) / 2) * lh;
        c.fillText(drawLn, drawX, ly + 1, bw - 20);
      });
      if (typeof ast.glintPhase === 'number' && ast.glintPhase >= 0 && ast.glintPhase <= 1) {
        c.save();
        gRoundRect(c, -bw / 2, -bh / 2, bw, bh, rad);
        c.clip();
        const gx = -bw * 0.75 + bw * 1.5 * ast.glintPhase;
        const gl = c.createLinearGradient(gx - 38, -bh / 2, gx + 38, bh / 2);
        gl.addColorStop(0, 'rgba(255,255,255,0)');
        gl.addColorStop(0.5, 'rgba(255,255,255,0.42)');
        gl.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = gl;
        c.fillRect(-bw / 2, -bh / 2, bw, bh);
        c.restore();
      }
      c.restore();
      return { cx: cx + ast.dx, cy: cy + ast.dy, w: bw, h: bh };
    }

    function getDefaultCutElPos(elKey) {
      const ds = typeof getActiveDesign === 'function' ? getActiveDesign() : null;
      if (elKey === 'badge') {
        if (ds && ds.engine === 'motion') return { x: 0.5, y: 0.065, w: 220, h: 48 };
        if (ds && ds.genre === 'sale') return { x: 0.24, y: 0.055, w: 200, h: 48 };
        return { x: 0.5, y: 0.08, w: 220, h: 50 };
      }
      if (elKey === 'price') {
        if (ds && ds.genre === 'sale' && !ds.high) return { x: 0.5, y: 0.79, w: 340, h: 68 };
        return { x: 0.5, y: 0.56, w: 340, h: 64 };
      }
      if (elKey === 'chip') {
        return { x: 0.36, y: 0.92, w: 300, h: 54 };
      }
      if (elKey === 'caption') {
        if (ds && ds.engine === 'motion') return { x: 0.5, y: 0.74, w: 492, h: 112 };
        if (ds && ds.genre === 'sale') return { x: 0.5, y: ds.high ? 0.312 : 0.583, w: 492, h: 108 };
        return { x: 0.5, y: 0.72, w: 468, h: 108 };
      }
      return { x: 0.5, y: 0.5, w: 240, h: 80 };
    }

    function drawCutElementOverridesOverlay(c, W, H, cutIdx, localT, design, V) {
      if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
      if (!window.__arLastRenderedBoxes[cutIdx]) window.__arLastRenderedBoxes[cutIdx] = {};
      const handled = (window.__arNativeElementHandled && window.__arNativeElementHandled[cutIdx]) || {};
      const ov = cutElementOverrides && cutElementOverrides[cutIdx];
      if (!ov) return;
      const accent = (V && V.accent) || '#facc15';

      // 1) 상단 라벨/배지 커스텀 렌더 (네이티브 훅이 직접 처리하지 않은 경우 또는 커스텀 박스 디자인 선택 시)
      const b = ov.badge;
      if (b && !b.hidden && !handled.badge) {
        const hasCustomBadgeStyle = isCutElementPropCustomized(b) || !!b.text;
        if (hasCustomBadgeStyle) {
          const detectedLbl = window.__arLastDetectedBadgeText && window.__arLastDetectedBadgeText[cutIdx];
          const bText = String(b.text || detectedLbl || (design && design.label) || (V && V.label) || `${cutIdx + 1} CUT`).trim();
          if (bText) {
            const sc = Math.max(0.5, Math.min(2.2, Number(b.scale) || 1));
            const prevBox = window.__arLastRenderedBoxes[cutIdx].badge;
            const defB = getDefaultCutElPos('badge');
            const bx = b.customPos && typeof b.x === 'number' ? b.x * W : (prevBox ? prevBox.cx : defB.x * W);
            const by = b.customPos && typeof b.y === 'number' ? b.y * H : (prevBox ? prevBox.cy : defB.y * H);
            const fontSpec = resolveArFontSpec(b.font, 800, 18, sc);
            const ast = computeArElementAnimState(b.anim || 'default', localT);
            const rBox = drawStyledArBoxAndText(c, W, H, {
              lines: [bText],
              rawText: bText,
              cx: bx,
              cy: by,
              sc,
              fontSpec,
              boxStyle: b.boxStyle || 'default',
              textColor: b.color || accent,
              bgColor: b.bgColor || '',
              align: b.align || 'center',
              defaultBoxStyle: 'solidBadge',
              pillRadius: true,
              padXBase: 32,
              padYBase: 14,
              ast
            });
            if (rBox) window.__arLastRenderedBoxes[cutIdx].badge = rBox;
          }
        }
      }

      // 2) 혜택/서브 문구 커스텀 렌더
      const p = ov.price;
      if (p && !p.hidden && !handled.price) {
        const hasCustomPrice = isCutElementPropCustomized(p) || !!p.text;
        if (hasCustomPrice) {
          const pText = String(p.text || (typeof arPriceTag === 'function' ? arPriceTag() : '') || (campaign && campaign.discount) || '').trim();
          if (pText) {
            const sc = Math.max(0.5, Math.min(2.2, Number(p.scale) || 1));
            const prevBox = window.__arLastRenderedBoxes[cutIdx].price;
            const defP = getDefaultCutElPos('price');
            const px = p.customPos && typeof p.x === 'number' ? p.x * W : (prevBox ? prevBox.cx : defP.x * W);
            const py = p.customPos && typeof p.y === 'number' ? p.y * H : (prevBox ? prevBox.cy : defP.y * H);
            const fontSpec = resolveArFontSpec(p.font, 900, 26, sc);
            const ast = computeArElementAnimState(p.anim || 'default', localT);
            const rBox = drawStyledArBoxAndText(c, W, H, {
              lines: [pText],
              rawText: pText,
              cx: px,
              cy: py,
              sc,
              fontSpec,
              boxStyle: p.boxStyle || 'default',
              textColor: p.color || accent,
              bgColor: p.bgColor || '',
              align: p.align || 'center',
              defaultBoxStyle: 'outlineBox',
              pillRadius: false,
              padXBase: 40,
              padYBase: 18,
              ast
            });
            if (rBox) window.__arLastRenderedBoxes[cutIdx].price = rBox;
          }
        }
      }

      // 3) 하단 프로필·상호 칩 커스텀 렌더
      const ch = ov.chip;
      if (ch && !ch.hidden && !handled.chip) {
        const hasCustomChip = isCutElementPropCustomized(ch) || !!ch.text;
        if (hasCustomChip) {
          const dObj = typeof getActiveDealer === 'function' ? getActiveDealer() : {};
          const defChipTxt = `${dObj.name || ''} ${dObj.title || dObj.branch || ''}`.trim() || '매장 안내';
          const cText = String(ch.text || defChipTxt).trim();
          if (cText) {
            const sc = Math.max(0.5, Math.min(2.2, Number(ch.scale) || 1));
            const prevBox = window.__arLastRenderedBoxes[cutIdx].chip;
            const defCh = getDefaultCutElPos('chip');
            const chx = ch.customPos && typeof ch.x === 'number' ? ch.x * W : (prevBox ? prevBox.cx : defCh.x * W);
            const chy = ch.customPos && typeof ch.y === 'number' ? ch.y * H : (prevBox ? prevBox.cy : defCh.y * H);
            const fontSpec = resolveArFontSpec(ch.font, 800, 17, sc);
            const ast = computeArElementAnimState(ch.anim || 'default', localT);
            const rBox = drawStyledArBoxAndText(c, W, H, {
              lines: [cText],
              rawText: cText,
              cx: chx,
              cy: chy,
              sc,
              fontSpec,
              boxStyle: ch.boxStyle || 'default',
              textColor: ch.color || '#ffffff',
              bgColor: ch.bgColor || '',
              align: ch.align || 'center',
              defaultBoxStyle: 'darkGlass',
              pillRadius: true,
              padXBase: 36,
              padYBase: 16,
              ast
            });
            if (rBox) window.__arLastRenderedBoxes[cutIdx].chip = rBox;
          }
        }
      }

      // 4) 메인 컷 자막 커스텀 렌더 (네이티브 훅이 직접 처리하지 않은 경우 또는 커스텀 박스 디자인 선택 시)
      const cap = ov.caption;
      if (cap && !cap.hidden && !handled.caption) {
        const hasCustomCap = isCutElementPropCustomized(cap);
        if (hasCustomCap) {
          const raw = (campaign && campaign.cutCaptions && campaign.cutCaptions[cutIdx]) || (campaign && campaign.hook) || '';
          const clean = typeof gCleanCaption === 'function' ? gCleanCaption(raw) : String(raw || '').trim();
          if (clean) {
            const sc = Math.max(0.5, Math.min(2.2, Number(cap.scale) || 1));
            const prevBox = window.__arLastRenderedBoxes[cutIdx].caption;
            const defC = getDefaultCutElPos('caption');
            const cx = cap.customPos && typeof cap.x === 'number' ? cap.x * W : (prevBox ? prevBox.cx : defC.x * W);
            const cy = cap.customPos && typeof cap.y === 'number' ? cap.y * H : (prevBox ? prevBox.cy : defC.y * H);
            const fontSpec = resolveArFontSpec(cap.font, 800, 34, sc);
            const defaultAnim = AR_TRAVEL_MASK_LAYOUTS.has(design?.referenceStyle?.layout) ? 'static' : 'default';
            const ast = computeArElementAnimState(!cap.anim || cap.anim==='default' ? defaultAnim : cap.anim, localT);
            c.save();
            const wrapped = gWrap(c, clean, W - 84, 3, fontSpec.fs, Math.round(fontSpec.fs * .8), fontSpec.css, fontSpec.weight);
            c.restore();
            fontSpec.fs = wrapped.size;
            const finalLines = wrapped.lines;
            const rBox = drawStyledArBoxAndText(c, W, H, {
              lines: finalLines,
              rawText: finalLines.join(' '),
              cx,
              cy,
              sc,
              fontSpec,
              boxStyle: cap.boxStyle || 'default',
              textColor: cap.color || '#ffffff',
              bgColor: cap.bgColor || '',
              align: cap.align || 'center',
              defaultBoxStyle: cap.bgColor ? 'darkGlass' : 'none',
              pillRadius: false,
              padXBase: 44,
              padYBase: 28,
              ast
            });
            if (rBox) window.__arLastRenderedBoxes[cutIdx].caption = rBox;
          }
        }
      }
    }

    function getCutElementHitBox(cutIdx, elKey, W, H) {
      const ov = getCutElementOverride(cutIdx);
      if (elKey && elKey.startsWith('overlay:')) {
        const ii = Number(elKey.split(':')[1]);
        const list = getCutOverlayList(cutIdx);
        const it = list[ii];
        if (!it) return null;
        const sc = Math.max(0.5, Math.min(2.4, Number(it.scale) || 1));
        const bw = (it.type === 'sticker' && it.variant !== 'badge' ? 110 : 250) * sc;
        const bh = (it.type === 'sticker' && it.variant !== 'badge' ? 110 : 84) * sc;
        return {
          key: elKey,
          label: it.type === 'text' ? `텍스트: ${String(it.text || '').slice(0, 10)}` : `스티커 #${ii + 1}`,
          cx: (typeof it.x === 'number' ? it.x : 0.5) * W,
          cy: (typeof it.y === 'number' ? it.y : 0.5) * H,
          w: bw,
          h: bh,
          rot: ((Number(it.rot) || 0) * Math.PI) / 180,
          color: '#60a5fa'
        };
      }
      if (elKey === 'caption' || elKey === 'badge' || elKey === 'price' || elKey === 'chip') {
        const elObj = ov[elKey] || {};
        const sc = Math.max(0.6, Math.min(2.0, Number(elObj.scale) || 1));
        const rendered = window.__arLastRenderedBoxes && window.__arLastRenderedBoxes[cutIdx] && window.__arLastRenderedBoxes[cutIdx][elKey];
        const def = getDefaultCutElPos(elKey);
        const labelMap = {
          caption: elObj.hidden ? '컷 자막 (숨김)' : '💬 컷 자막·카드',
          badge: elObj.hidden ? '상단 배지 (숨김)' : '🏷️ 상단 라벨·배지',
          price: elObj.hidden ? '혜택 배지 (숨김)' : '💰 혜택·강조 배지',
          chip: elObj.hidden ? '하단 프로필 (숨김)' : '🪪 하단 프로필·상호'
        };
        const cx = rendered ? rendered.cx : ((elObj.customPos && typeof elObj.x === 'number' ? elObj.x : def.x) * W);
        const cy = rendered ? rendered.cy : ((elObj.customPos && typeof elObj.y === 'number' ? elObj.y : def.y) * H);
        const bw = rendered ? rendered.w : Math.min(W - 36, def.w * sc);
        const bh = rendered ? rendered.h : (def.h * sc);
        return {
          key: elKey,
          label: labelMap[elKey],
          cx,
          cy,
          w: bw,
          h: bh,
          rot: 0,
          color: '#4cc38a'
        };
      }
      if (elKey === 'photo') {
        const ph = ov.photo || {};
        return {
          key: 'photo',
          label: `🖼️ 배경 구도 (${Math.round((ph.scale || 1) * 100)}%)`,
          cx: W / 2,
          cy: H / 2,
          w: W - 28,
          h: H - 28,
          rot: 0,
          color: '#60a5fa'
        };
      }
      return null;
    }

    function drawCutElementSelectionBox(c, W, H, cutIdx) {
      if (window.__exportingVideo) return;
      if (window.__arPinnedCut !== cutIdx) return;
      if (!window.__arCutEditorOpen && !window.__arInlineEditActive && !window.__arDirectCanvasMode && window.__arSelectedOverlayIdx < 0) return;

      let activeKey = window.__arActiveCutElKey || '';
      if (window.__arSelectedOverlayIdx >= 0) {
        activeKey = `overlay:${window.__arSelectedOverlayIdx}`;
      }
      if (!activeKey) return;
      const box = getCutElementHitBox(cutIdx, activeKey, W, H);
      if (!box) return;

      c.save();
      c.translate(box.cx, box.cy);
      if (box.rot) c.rotate(box.rot);

      const hw = box.w / 2;
      const hh = box.h / 2;
      const col = box.color || '#4cc38a';

      // 선택 영역 테두리
      c.strokeStyle = col;
      c.lineWidth = 2;
      c.setLineDash([7, 5]);
      gRoundRect(c, -hw, -hh, box.w, box.h, 12);
      c.stroke();
      c.setLineDash([]);

      // 모서리 핸들 4개
      const corners = [
        [-hw, -hh],
        [hw, -hh],
        [-hw, hh],
        [hw, hh]
      ];
      corners.forEach(([kx, ky]) => {
        c.fillStyle = '#ffffff';
        c.strokeStyle = col;
        c.lineWidth = 2;
        c.beginPath();
        c.rect(kx - 5, ky - 5, 10, 10);
        c.fill();
        c.stroke();
      });

      // 상단 라벨 필은 DOM 편집 버튼(renderCutOverlayEditorLayer)과 겹치지 않도록 캔버스에 중복 그리지 않음
      c.restore();
    }

    function drawCustomCutDecoOverlay(c, W, H, t, mainDuration, totalCuts, cutDur, design, V) {
      if (t >= mainDuration) return;
      const cutIdx = Math.min(totalCuts - 1, Math.floor(t / cutDur));
      drawCutVisualDecorations(c,W,H,t,cutIdx,design,V);
      drawCutForeground(c,W,H,cutIdx,t-cutIdx*cutDur,design,V);
    }
    function drawCutVisualDecorations(c,W,H,t,cutIdx,design,V) {
      const filterId = (campaign.cutFilters && campaign.cutFilters[cutIdx]) || 'none';
      if (filterId && filterId !== 'none') {
        const fObj = CUT_FILTER_OPTIONS.find((f) => f.id === filterId);
        if (fObj) {
          c.save();
          if (fObj.mono) {
            c.globalCompositeOperation = 'saturation';
            c.fillStyle = '#000000';
            c.fillRect(0, 0, W, H);
          } else if (fObj.tint) {
            c.globalCompositeOperation = fObj.mode || 'overlay';
            c.fillStyle = fObj.tint;
            c.fillRect(0, 0, W, H);
          }
          c.restore();
        }
      }
      const frameKey = (campaign.cutFrames && campaign.cutFrames[cutIdx]) || '';
      if (frameKey) drawCutFrameOverlay(c, W, H, frameKey, t);
      const decoKey = (campaign.cutDecos && campaign.cutDecos[cutIdx]) || '';
      if (decoKey && decoKey !== 'none') {
        const extraKeys = ['cineKeyLight', 'cineBokeh', 'cineLeak', 'cineLetterbox', 'snow', 'petals', 'bubbles', 'bokeh', 'hearts', 'sparks', 'scanline', 'prism'];
        if (extraKeys.includes(decoKey)) {
          drawExtraCutDeco(c, W, H, t, decoKey);
        } else if (typeof kitDeco === 'function') {
          const specLike = { deco: decoKey, label: (design && design.label) || '' };
          const KLike = { hl: (V && V.accent) || '#facc15', light: !!(design && design.light), bgAccent: false };
          c.save();
          kitDeco(c, W, H, t, specLike, V || { accent: '#facc15' }, KLike, 'under');
          kitDeco(c, W, H, t, specLike, V || { accent: '#facc15' }, KLike, 'over');
          c.restore();
        }
      }
    }
    function drawCutForeground(c,W,H,cutIdx,localT,design,V) {
      drawCutElementOverridesOverlay(c, W, H, cutIdx, localT, design, V);
      const overlays = (campaign.cutOverlays && campaign.cutOverlays[cutIdx]) || [];
      const animPreview = window.__arAnimPreviewTarget && window.__arAnimPreviewTarget.cutIdx === cutIdx ? window.__arAnimPreviewTarget : null;
      if (Array.isArray(overlays) && overlays.length) {
        overlays.forEach((item, ii) => {
          const itemT = (animPreview && animPreview.key === `overlay:${ii}`) ? animPreview.elapsed : localT;
          drawSingleCutOverlayItem(c, W, H, item, itemT);
        });
      }
      if (typeof drawCutStrokesOverlay === 'function') drawCutStrokesOverlay(c, W, H, cutIdx);
      drawCutElementSelectionBox(c, W, H, cutIdx);
    }

    // 좌우 스와이프 줄: 손가락은 기본 가로 스크롤, PC 는 마우스로 끌기 + 세로 휠을 가로로. 끄는 중에는 버튼 클릭 무시
    function arUpdateSwipeFade(row) {
      const max = row.scrollWidth - row.clientWidth;
      row.classList.toggle('fade-l', max > 2 && row.scrollLeft > 2);
      row.classList.toggle('fade-r', max > 2 && row.scrollLeft < max - 2);
    }
    function arInitSwipeRow(row) {
      if (!row || row.dataset.swipeReady) return;
      row.dataset.swipeReady = '1';
      let startX = 0, startLeft = 0, down = false, moved = false;
      row.addEventListener('scroll', () => arUpdateSwipeFade(row), { passive: true });
      window.addEventListener('resize', () => arUpdateSwipeFade(row));
      row.addEventListener('wheel', (e) => {
        if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        row.scrollLeft += e.deltaY;
        e.preventDefault();
      }, { passive: false });
      row.addEventListener('pointerdown', (e) => {
        if (row.dataset.reorderBound && e.target.closest('button')) return;
        if (e.pointerType !== 'mouse' || e.button !== 0) return; // 손가락은 브라우저 기본 스크롤
        down = true; moved = false; startX = e.clientX; startLeft = row.scrollLeft;
      });
      window.addEventListener('pointermove', (e) => {
        if (!down) return;
        const dx = e.clientX - startX;
        if (!moved && Math.abs(dx) > 6) { moved = true; row.classList.add('is-dragging'); }
        if (moved) row.scrollLeft = startLeft - dx;
      });
      window.addEventListener('pointerup', () => {
        if (!down) return;
        down = false;
        row.classList.remove('is-dragging');
        if (moved) setTimeout(() => { moved = false; }, 0);
      });
      // 끌기로 끝난 경우 버튼이 눌리지 않게
      row.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
    }

    function renderPreviewCutPinBar() {
      const bar = document.getElementById('previewCutPinBar');
      if (!bar) return;
      const n = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      const decos = Array.isArray(campaign.cutDecos) ? campaign.cutDecos : [];
      const ovs = Array.isArray(campaign.cutOverlays) ? campaign.cutOverlays : [];
      const flts = Array.isArray(campaign.cutFilters) ? campaign.cutFilters : [];
      const frms = Array.isArray(campaign.cutFrames) ? campaign.cutFrames : [];
      const stks = Array.isArray(campaign.cutStrokes) ? campaign.cutStrokes : [];
      let anyEdited = false;
      bar.innerHTML = Array.from({ length: n }, (_, i) => {
        const pinned = window.__arPinnedCut === i;
        const hasDeco = (decos[i] && decos[i] !== 'none') || (flts[i] && flts[i] !== 'none') || !!frms[i] || (Array.isArray(ovs[i]) && ovs[i].length > 0) || (Array.isArray(stks[i]) && stks[i].length > 0) || hasAnyCutElementOverride(i);
        if (hasDeco) anyEdited = true;
        return `<button type="button" onclick="togglePinPreviewCut(${i})" class="h-7 min-w-[32px] px-2 shrink-0 rounded-[8px] text-[12px] font-semibold border cursor-pointer transition ${pinned ? 'bg-white border-white text-[#09090b]' : hasDeco ? 'bg-[#facc15]/15 border-[#facc15]/60 text-[#fde047]' : 'bg-white/5 border-white/10 text-[#a1a1a6] hover:text-white'}" title="${i + 1}번 컷 요소별 편집">${i + 1}${hasDeco ? '✦' : ''}</button>`;
      }).join('');
      const clearBtn = document.getElementById('clearAllCutEditsBtn');
      if (clearBtn) clearBtn.classList.toggle('hidden', !anyEdited);
      if (!bar.dataset.reorderBound) {
        bar.dataset.reorderBound = '1';
        arBindCutReorder(bar, 'button', (from, to) => arMoveCutTo(from, to, Boolean(window.__arCutEditorOpen)));
      }
      arInitSwipeRow(bar);
      if (typeof window.__arPinnedCut === 'number' && bar.children[window.__arPinnedCut]) {
        const b = bar.children[window.__arPinnedCut];
        const left = b.offsetLeft - bar.offsetLeft, right = left + b.offsetWidth;
        if (left < bar.scrollLeft || right > bar.scrollLeft + bar.clientWidth) bar.scrollTo({ left: Math.max(0, left - 16), behavior: 'smooth' });
      }
      arUpdateSwipeFade(bar);
      renderIgEditorHud();
      renderCutOverlayEditorLayer();
      if (typeof renderCutEditorPanel === 'function') renderCutEditorPanel();
      if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
    }

    function renderIgEditorHud() {
      const hud = document.getElementById('igEditorHud');
      const badge = document.getElementById('igCutBadge');
      const undoBtn = document.getElementById('igUndoBtn');
      const selBar = document.getElementById('igSelectedBar');
      const slider = document.getElementById('igSelectedScaleSlider');
      const alphaBtn = document.getElementById('igSelectedAlphaBtn');
      const animBtn = document.getElementById('igSelectedAnimBtn');
      const editBtn = document.getElementById('igSelectedEditBtn');
      const presetHandle = document.getElementById('presetHandle');
      if (!hud) return;
      const cutIdx = window.__arPinnedCut;
      const active = typeof cutIdx === 'number' && cutIdx >= 0;
      hud.classList.toggle('hidden', !active);
      document.body.classList.toggle('ar-cut-editing', active);
      if (presetHandle) presetHandle.classList.toggle('hidden', active);
      if (!active) {
        closeIgSheet();
        closeIgTextCompose(false);
        closeIgDrawMode(true);
        return;
      }
      if (badge) badge.textContent = `${cutIdx + 1}컷 편집`;
      if (undoBtn) undoBtn.disabled = !window.__arOverlayUndo || window.__arOverlayUndo.length === 0;
      const toolRow = document.getElementById('igToolRow');
      if (toolRow) {
        arInitSwipeRow(toolRow);
        arUpdateSwipeFade(toolRow);
      }
      const list = getCutOverlayList(cutIdx);
      const selIdx = window.__arSelectedOverlayIdx;
      const selItem = selIdx >= 0 ? list[selIdx] : null;
      const sheetOpen = !!(window.__arInlineEditActive || window.__arCutEditorOpen);
      if (selBar) selBar.classList.toggle('hidden', !selItem || sheetOpen);
      if (selItem) {
        if (slider) slider.value = Number(selItem.scale) || 1;
        if (alphaBtn) alphaBtn.textContent = `${Math.round((typeof selItem.alpha === 'number' ? selItem.alpha : 1) * 100)}%`;
        if (animBtn) {
          const aObj = CUT_OVERLAY_ANIMS.find((a) => a.id === (selItem.anim || 'static')) || CUT_OVERLAY_ANIMS[0];
          animBtn.textContent = `${aObj.label} ▾`;
        }
        const canEdit = selItem.type === 'text' || selItem.style === 'photo' || (selItem.type === 'sticker' && selItem.variant === 'widget' && ['loc', 'poll', 'tag', 'dm'].includes(selItem.key));
        if (editBtn) editBtn.classList.toggle('hidden', !canEdit);
      }
    }

    function openSelectedOverlayBottomSheet() {
      const cutIdx = window.__arPinnedCut;
      const selIdx = window.__arSelectedOverlayIdx;
      if (typeof cutIdx !== 'number' || cutIdx < 0 || selIdx < 0) return;
      if (typeof openInlineQuickEdit === 'function') {
        openInlineQuickEdit(cutIdx, `overlay:${selIdx}`);
      }
    }
    window.openSelectedOverlayBottomSheet = openSelectedOverlayBottomSheet;

    function renderIgStickerSheetBody() {
      const body = document.getElementById('igSheetContent');
      if (!body) return;
      const cutIdx = window.__arPinnedCut;
      const stTab = window.__arIgStickerTab || 'widget';
      const tabsHtml = `<div class="grid grid-cols-5 gap-1 bg-black/40 p-0.5 rounded-[10px] border border-white/10 text-[11px]">
        ${[
          { id: 'widget', label: '위젯' },
          { id: 'frame', label: '프레임' },
          { id: 'doodle', label: '두들' },
          { id: 'badge', label: '배지' },
          { id: 'emoji', label: '이모지' }
        ].map((t) => `<button type="button" onclick="window.__arIgStickerTab='${t.id}';renderIgStickerSheetBody()" class="py-1 rounded-[8px] font-semibold cursor-pointer transition ${stTab === t.id ? 'bg-white text-[#09090b]' : 'text-white/65 hover:text-white'}">${t.label}</button>`).join('')}
      </div>`;
      let inner = '';
      if (stTab === 'widget') {
        inner = `<button type="button" onclick="document.getElementById('igPhotoStickerInput').click()" class="w-full mb-2 py-2 px-3 rounded-[12px] bg-white/12 hover:bg-white/20 border border-dashed border-white/30 text-[12px] font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition">📷 내 사진 스티커 올리기 <span class="text-[10px] font-normal text-white/65">(갤러리 사진)</span></button><div class="grid grid-cols-2 gap-1.5">${CUT_STICKER_WIDGETS.map((w) =>
          `<button type="button" onclick="addCutStickerOverlay('widget','${w.key}');closeIgSheet()" class="p-2 rounded-[12px] border border-white/15 text-left cursor-pointer active:scale-95 transition shadow" style="background:${w.bg || 'rgba(255,255,255,0.08)'}">
            <div class="text-[12px] font-bold text-white">${w.label}</div>
            <div class="text-[10px] text-white/75 truncate">${w.sub}</div>
          </button>`
        ).join('')}</div>`;
      } else if (stTab === 'frame') {
        const curFr = (campaign.cutFrames && campaign.cutFrames[cutIdx]) || '';
        inner = `<div class="grid grid-cols-2 gap-1.5">${CUT_STICKER_FRAMES.map((fr) => {
          const on = curFr === fr.key;
          return `<button type="button" onclick="setCutFrame(${cutIdx}, '${fr.key}');closeIgSheet()" class="p-2 rounded-[12px] border text-left cursor-pointer active:scale-95 transition ${on ? 'bg-white text-[#09090b] border-white' : 'bg-white/8 hover:bg-white/15 border-white/10 text-white'}">
            <div class="text-[12px] font-bold">${fr.label}</div>
            <div class="text-[10px] opacity-65 truncate">${fr.sub}</div>
          </button>`;
        }).join('')}</div>`;
      } else if (stTab === 'doodle') {
        inner = `<div class="grid grid-cols-4 gap-1.5">${CUT_STICKER_DOODLES.map((d, di) =>
          `<button type="button" onclick="addCutStickerOverlay('doodle', ${di});closeIgSheet()" class="py-2 px-1 rounded-[12px] bg-white/8 hover:bg-white/15 border border-white/10 flex flex-col items-center gap-0.5 cursor-pointer active:scale-95 transition">
            <span class="w-4 h-4 rounded-full border border-white/30" style="background:${d.color}"></span>
            <span class="text-[10px] font-semibold text-white">${d.label}</span>
          </button>`
        ).join('')}</div>`;
      } else if (stTab === 'badge') {
        inner = `<div class="flex flex-wrap gap-1.5 pt-0.5">${CUT_STICKER_BADGES.map((b, bi) =>
          `<button type="button" onclick="addCutStickerOverlay('badge', ${bi});closeIgSheet()" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer active:scale-95 transition" style="background:${b.bg};color:${b.fg}">${b.text}</button>`
        ).join('')}</div>`;
      } else {
        inner = `<div class="grid grid-cols-7 gap-1.5">${CUT_STICKER_EMOJIS.map((em) =>
          `<button type="button" onclick="addCutStickerOverlay('emoji','${em}');closeIgSheet()" class="h-9 rounded-[10px] bg-white/5 hover:bg-white/15 text-[18px] flex items-center justify-center cursor-pointer active:scale-90 transition">${em}</button>`
        ).join('')}</div>`;
      }
      body.innerHTML = tabsHtml + inner;
    }

    function openIgSheet(mode) {
      const cutIdx = window.__arPinnedCut;
      if (cutIdx < 0) return;
      const back = document.getElementById('igSheetBackdrop');
      const title = document.getElementById('igSheetTitle');
      const body = document.getElementById('igSheetContent');
      const applyAll = document.getElementById('igSheetApplyAllBtn');
      if (!back || !body) return;
      arWatchEditSheet(back);
      if (window.__arInlineEditActive) closeInlineQuickEdit();
      window.__arIgSheetMode = mode;
      back.classList.remove('hidden');
      if (mode === 'deco') {
        if (title) title.textContent = `${cutIdx + 1}컷 꾸밈효과 (16종)`;
        if (applyAll) applyAll.classList.remove('hidden');
        const cur = (campaign.cutDecos && campaign.cutDecos[cutIdx]) || 'none';
        body.innerHTML = `<div class="grid grid-cols-4 gap-1.5">${CUT_DECO_OPTIONS.map((o) => {
          const on = cur === o.id;
          return `<button type="button" onclick="setCutDeco(${cutIdx}, '${o.id}');closeIgSheet()" class="py-2 px-1 rounded-[10px] text-[11px] border cursor-pointer transition ${on ? 'bg-white text-[#09090b] border-white font-bold' : 'bg-white/5 border-white/10 text-[#e4e4e7] hover:bg-white/10'}">${o.label}</button>`;
        }).join('')}</div>`;
      } else if (mode === 'filter') {
        if (title) title.textContent = `${cutIdx + 1}컷 색감 필터 (16종)`;
        if (applyAll) applyAll.classList.remove('hidden');
        const curF = (campaign.cutFilters && campaign.cutFilters[cutIdx]) || 'none';
        body.innerHTML = `<div class="grid grid-cols-4 gap-1.5">${CUT_FILTER_OPTIONS.map((f) => {
          const on = curF === f.id;
          return `<button type="button" onclick="setCutFilter(${cutIdx}, '${f.id}');closeIgSheet()" class="py-2 px-1 rounded-[10px] text-[11px] border flex flex-col items-center gap-1 cursor-pointer transition ${on ? 'bg-white text-[#09090b] border-white font-bold' : 'bg-white/5 border-white/10 text-[#e4e4e7] hover:bg-white/10'}">
            <span class="w-4 h-4 rounded-full border border-white/30" style="background:${f.swatch || '#52525b'}"></span>
            <span>${f.label}</span>
          </button>`;
        }).join('')}</div>`;
      } else {
        if (title) title.textContent = '스티커 · 프레임';
        if (applyAll) applyAll.classList.add('hidden');
        renderIgStickerSheetBody();
      }
    }
    function setCutFilter(idx, filterId) {
      if (!Array.isArray(campaign.cutFilters)) campaign.cutFilters = [];
      campaign.cutFilters[idx] = filterId;
      saveCutFilters();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }
    function closeIgSheet() {
      const back = document.getElementById('igSheetBackdrop');
      if (back) back.classList.add('hidden');
    }

    window.__arEditingOverlayIdx = -1;
    function renderIgComposeFontBar() {
      const fBar = document.getElementById('igComposeFontBar');
      if (!fBar) return;
      fBar.innerHTML = CUT_TEXT_FONTS.map((f) => {
        const on = (window.__arCutTextFont || 'dohyeon') === f.id;
        return `<button type="button" onclick="window.__arCutTextFont='${f.id}';previewIgComposeStyle();renderIgComposeFontBar()" style="font-family:${f.css};font-weight:${f.weight};" class="px-2.5 py-1 rounded-full text-[11px] shrink-0 border cursor-pointer transition ${on ? 'bg-white text-[#09090b] border-white' : 'bg-black/45 text-white/85 border-white/20 hover:border-white/50'}">${f.label}</button>`;
      }).join('');
    }
    function openIgTextCompose(editIdx) {
      const cutIdx = window.__arPinnedCut;
      if (typeof cutIdx !== 'number' || cutIdx < 0) return;
      closeIgSheet();
      const ov = document.getElementById('igTextComposeOverlay');
      const ta = document.getElementById('igComposeTextarea');
      if (!ov || !ta) return;
      arWatchEditSheet(ov);
      window.__arEditingOverlayIdx = typeof editIdx === 'number' ? editIdx : -1;
      if (window.__arEditingOverlayIdx >= 0) {
        const it = getCutOverlayList(cutIdx)[window.__arEditingOverlayIdx];
        if (it && it.type === 'text') {
          ta.value = it.text || '';
          window.__arCutTextFont = it.font || 'dohyeon';
          window.__arCutTextStyle = it.style || 'box';
          window.__arCutTextAlign = it.align || 'center';
          window.__arCutTextColor = it.color || '#ffffff';
          window.__arCutTextBg = typeof it.bgColor === 'string' && it.bgColor ? it.bgColor : 'rgba(10,10,14,0.72)';
          window.__arCutTextScale = Number(it.scale) || 1.0;
        }
      } else {
        ta.value = '';
        if (!window.__arCutTextColor) window.__arCutTextColor = '#ffffff';
        if (!window.__arCutTextBg) window.__arCutTextBg = 'rgba(10,10,14,0.72)';
        window.__arCutTextScale = 1.0;
      }
      const scIn = document.getElementById('igComposeScale');
      if (scIn) scIn.value = String(window.__arCutTextScale || 1.0);
      renderIgComposeFontBar();
      openIgTextComposeColors();
      ov.classList.remove('hidden');
      previewIgComposeStyle();
      setTimeout(() => ta.focus(), 30);
    }
    function openIgTextComposeColors() {
      const colBar = document.getElementById('igComposeColorBar');
      if (colBar) {
        colBar.innerHTML = `<span class="text-[10px] font-bold text-white/70 shrink-0 mr-0.5">글자</span>` + CUT_TEXT_COLORS.map((col) => {
          const on = (window.__arCutTextColor || '#ffffff') === col;
          return `<button type="button" onclick="window.__arCutTextColor='${col}';previewIgComposeStyle();openIgTextComposeColors()" class="w-5 h-5 rounded-full shrink-0 border-2 cursor-pointer transition ${on ? 'scale-120 border-white' : 'border-white/40'}" style="background:${col}"></button>`;
        }).join('');
      }
      const bgBar = document.getElementById('igComposeBgBar');
      if (bgBar) {
        const curBg = window.__arCutTextBg || 'rgba(10,10,14,0.72)';
        bgBar.innerHTML = `<span class="text-[10px] font-bold text-white/70 shrink-0 mr-0.5">배경</span>` + CUT_TEXT_BG_COLORS.map((bg) => {
          const on = curBg === bg.id;
          const inner = bg.id === 'none' ? '<span style="font-size:10px;color:#f87171;font-weight:800;">✕</span>' : '';
          return `<button type="button" title="배경: ${bg.label}" onclick="window.__arCutTextBg='${bg.id}';previewIgComposeStyle();openIgTextComposeColors()" class="w-5 h-5 rounded-full shrink-0 border-2 cursor-pointer transition flex items-center justify-center ${on ? 'scale-120 border-white' : 'border-white/40'}" style="background:${bg.id === 'none' ? '#18181b' : bg.css}">${inner}</button>`;
        }).join('');
      }
    }
    function cycleIgComposeStyle() {
      const ids = CUT_TEXT_STYLES.map((s) => s.id);
      const cur = ids.indexOf(window.__arCutTextStyle || 'box');
      window.__arCutTextStyle = ids[(cur + 1) % ids.length];
      previewIgComposeStyle();
    }
    function cycleIgComposeAlign() {
      const ids = CUT_TEXT_ALIGNS.map((a) => a.id);
      const cur = ids.indexOf(window.__arCutTextAlign || 'center');
      window.__arCutTextAlign = ids[(cur + 1) % ids.length];
      previewIgComposeStyle();
    }
    function previewIgComposeStyle() {
      const ta = document.getElementById('igComposeTextarea');
      const btn = document.getElementById('igComposeStyleBtn');
      const alignBtn = document.getElementById('igComposeAlignBtn');
      const scVal = document.getElementById('igComposeScaleVal');
      const st = window.__arCutTextStyle || 'box';
      const align = window.__arCutTextAlign || 'center';
      const col = window.__arCutTextColor || '#ffffff';
      const bg = window.__arCutTextBg || 'rgba(10,10,14,0.72)';
      const sc = Math.max(0.5, Math.min(2.2, Number(window.__arCutTextScale) || 1.0));
      const fontObj = CUT_TEXT_FONTS.find((f) => f.id === (window.__arCutTextFont || 'dohyeon')) || CUT_TEXT_FONTS[0];
      const stObj = CUT_TEXT_STYLES.find((s) => s.id === st) || CUT_TEXT_STYLES[0];
      const alObj = CUT_TEXT_ALIGNS.find((a) => a.id === align) || CUT_TEXT_ALIGNS[0];
      if (btn) btn.textContent = stObj.label;
      if (alignBtn) alignBtn.textContent = alObj.label;
      if (scVal) scVal.textContent = `${Math.round(sc * 100)}%`;
      if (!ta) return;
      ta.style.fontFamily = fontObj.css;
      ta.style.fontWeight = String(fontObj.weight);
      ta.style.fontSize = `${Math.round(22 * sc)}px`;
      ta.style.textAlign = align;
      if (bg !== 'none' && st !== 'neon' && st !== 'outline') {
        ta.style.backgroundColor = bg;
        ta.style.color = col;
        ta.style.padding = '8px 14px';
        ta.style.borderRadius = '12px';
        ta.style.textShadow = 'none';
        ta.style.webkitTextStroke = '0px transparent';
      } else if (st === 'neon') {
        ta.style.backgroundColor = 'transparent';
        ta.style.color = col;
        ta.style.padding = '4px';
        ta.style.textShadow = `0 0 12px ${col}, 0 0 22px ${col}`;
        ta.style.webkitTextStroke = '0px transparent';
      } else if (st === 'outline') {
        ta.style.backgroundColor = 'transparent';
        ta.style.color = col;
        ta.style.padding = '4px';
        ta.style.textShadow = 'none';
        ta.style.webkitTextStroke = `1.5px ${col === '#09090b' ? '#ffffff' : '#09090b'}`;
      } else {
        ta.style.backgroundColor = 'transparent';
        ta.style.color = col;
        ta.style.padding = '4px';
        ta.style.textShadow = '0 2px 10px rgba(0,0,0,0.85)';
        ta.style.webkitTextStroke = '0px transparent';
      }
    }
    function closeIgTextCompose(commit) {
      const ov = document.getElementById('igTextComposeOverlay');
      const ta = document.getElementById('igComposeTextarea');
      if (ov) ov.classList.add('hidden');
      const cutIdx = window.__arPinnedCut;
      if (!commit || typeof cutIdx !== 'number' || cutIdx < 0 || !ta) return;
      const txt = ta.value.trim();
      if (!txt) return;
      pushCutOverlayUndo();
      const list = getCutOverlayList(cutIdx);
      const chosenBg = window.__arCutTextBg || 'rgba(10,10,14,0.72)';
      const chosenSc = Math.max(0.45, Math.min(2.5, Number(window.__arCutTextScale) || 1.0));
      if (window.__arEditingOverlayIdx >= 0 && list[window.__arEditingOverlayIdx]) {
        const it = list[window.__arEditingOverlayIdx];
        it.text = txt;
        it.font = window.__arCutTextFont || 'dohyeon';
        it.style = window.__arCutTextStyle || 'box';
        it.align = window.__arCutTextAlign || 'center';
        it.color = window.__arCutTextColor || '#ffffff';
        it.bgColor = chosenBg;
        it.scale = chosenSc;
        window.__arSelectedOverlayIdx = window.__arEditingOverlayIdx;
      } else {
        const offset = (list.length % 4) * 0.06;
        list.push({
          type: 'text',
          text: txt,
          font: window.__arCutTextFont || 'dohyeon',
          style: window.__arCutTextStyle || 'box',
          align: window.__arCutTextAlign || 'center',
          color: window.__arCutTextColor || '#ffffff',
          bgColor: chosenBg,
          x: 0.5,
          y: Math.min(0.8, 0.38 + offset),
          scale: chosenSc,
          rot: 0
        });
        window.__arSelectedOverlayIdx = list.length - 1;
      }
      const selIdx = window.__arSelectedOverlayIdx;
      window.__arEditingOverlayIdx = -1;
      saveCutOverlays();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      // 글자 추가/수정 직후 폰트·크기·글자색·배경색 편집 모드를 바로 열어 즉시 꾸밀 수 있게 함!
      if (typeof openCutEditor === 'function') {
        openCutEditor(cutIdx, `overlay:${selIdx}`);
      } else {
        renderPreviewCutPinBar();
      }
    }

    function addCutStickerOverlay(variant, val) {
      const idx = window.__arPinnedCut;
      if (idx < 0) return;
      pushCutOverlayUndo();
      const list = getCutOverlayList(idx);
      const offset = ((list.length % 5) - 2) * 0.04;
      if (variant === 'widget') {
        list.push({ type: 'sticker', variant: 'widget', key: String(val || 'loc'), x: 0.5, y: 0.35 + offset, scale: 1.0, rot: 0 });
      } else if (variant === 'doodle') {
        const d = CUT_STICKER_DOODLES[Number(val)] || CUT_STICKER_DOODLES[0];
        list.push({ type: 'sticker', variant: 'doodle', key: d.key, color: d.color, x: 0.5 + offset, y: 0.45 + offset, scale: 1.0, rot: 0 });
      } else if (variant === 'badge') {
        const b = CUT_STICKER_BADGES[Number(val)] || CUT_STICKER_BADGES[0];
        list.push({ type: 'sticker', variant: 'badge', text: b.text, bg: b.bg, fg: b.fg, x: 0.5 + offset, y: 0.28 + Math.abs(offset), scale: 1.0, rot: -6 });
      } else {
        list.push({ type: 'sticker', variant: 'emoji', text: String(val || '✨'), x: 0.5 + offset, y: 0.45 + offset, scale: 1.0, rot: 0 });
      }
      window.__arSelectedOverlayIdx = list.length - 1;
      saveCutOverlays();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }

    function setSelectedOverlayScale(val) {
      const idx = window.__arPinnedCut;
      const ii = window.__arSelectedOverlayIdx;
      if (idx < 0 || ii < 0) return;
      const it = getCutOverlayList(idx)[ii];
      if (!it) return;
      it.scale = Math.max(0.45, Math.min(2.5, Number(val) || 1));
      saveCutOverlays();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderCutOverlayEditorLayer();
    }
    function nudgeSelectedOverlayRot(dRot) {
      const idx = window.__arPinnedCut;
      const ii = window.__arSelectedOverlayIdx;
      if (idx < 0 || ii < 0) return;
      const it = getCutOverlayList(idx)[ii];
      if (!it) return;
      it.rot = Math.max(-45, Math.min(45, (it.rot || 0) + dRot));
      saveCutOverlays();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderCutOverlayEditorLayer();
    }
    function resetSelectedOverlayRot() {
      const idx = window.__arPinnedCut, ii = window.__arSelectedOverlayIdx;
      if (idx < 0 || ii < 0) return;
      const it = getCutOverlayList(idx)[ii];
      if (!it) return;
      it.rot = 0;
      saveCutOverlays();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderCutOverlayEditorLayer();
    }
    function cycleSelectedOverlayAlpha() {
      const idx = window.__arPinnedCut, ii = window.__arSelectedOverlayIdx;
      if (idx < 0 || ii < 0) return;
      const it = getCutOverlayList(idx)[ii];
      if (!it) return;
      const steps = [1, 0.72, 0.45];
      const cur = typeof it.alpha === 'number' ? it.alpha : 1;
      const next = steps.find((s) => s < cur - 0.05) || 1;
      it.alpha = next;
      saveCutOverlays();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderIgEditorHud();
    }
    function cycleSelectedOverlayAnim() {
      const idx = window.__arPinnedCut, ii = window.__arSelectedOverlayIdx;
      if (idx < 0 || ii < 0) return;
      const it = getCutOverlayList(idx)[ii];
      if (!it) return;
      const ids = CUT_OVERLAY_ANIMS.map((a) => a.id);
      const cur = ids.indexOf(it.anim || 'static');
      it.anim = ids[(cur + 1) % ids.length];
      saveCutOverlays();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderIgEditorHud();
    }
    function duplicateSelectedOverlay() {
      const idx = window.__arPinnedCut, ii = window.__arSelectedOverlayIdx;
      if (idx < 0 || ii < 0) return;
      const list = getCutOverlayList(idx);
      const it = list[ii];
      if (!it) return;
      pushCutOverlayUndo();
      const clone = JSON.parse(JSON.stringify(it));
      clone.x = Math.min(0.88, (clone.x ?? 0.5) + 0.05);
      clone.y = Math.min(0.88, (clone.y ?? 0.5) + 0.05);
      list.push(clone);
      window.__arSelectedOverlayIdx = list.length - 1;
      saveCutOverlays();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }
    function copySelectedOverlayToAllCuts() {
      const idx = window.__arPinnedCut, ii = window.__arSelectedOverlayIdx;
      if (idx < 0 || ii < 0) return;
      const it = getCutOverlayList(idx)[ii];
      if (!it) return;
      pushCutOverlayUndo();
      const n = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      for (let k = 0; k < n; k++) {
        if (k === idx) continue;
        getCutOverlayList(k).push(JSON.parse(JSON.stringify(it)));
      }
      saveCutOverlays();
      renderPreviewCutPinBar();
      if (typeof arToast === 'function') arToast('📌 선택한 요소를 모든 컷에 복사했습니다');
    }
    function editSelectedOverlayItem() {
      const idx = window.__arPinnedCut, ii = window.__arSelectedOverlayIdx;
      if (idx < 0 || ii < 0) return;
      const it = getCutOverlayList(idx)[ii];
      if (!it) return;
      if (it.type === 'text') {
        openIgTextCompose(ii);
      } else if (it.type === 'sticker' && it.style === 'photo') {
        const shapes = ['round', 'circle', 'polaroid', 'rect'];
        const nextShape = shapes[(shapes.indexOf(it.photoShape || 'round') + 1) % shapes.length];
        pushCutOverlayUndo();
        it.photoShape = nextShape;
        saveCutOverlays();
        if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      } else if (it.type === 'sticker' && it.variant === 'widget') {
        const next = prompt('위젯 문구 수정', it.customText || '');
        if (next !== null) {
          pushCutOverlayUndo();
          it.customText = next.trim();
          saveCutOverlays();
          if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
        }
      }
    }
    function removeSelectedOverlay() {
      const idx = window.__arPinnedCut;
      const ii = window.__arSelectedOverlayIdx;
      if (idx < 0 || ii < 0) return;
      pushCutOverlayUndo();
      getCutOverlayList(idx).splice(ii, 1);
      window.__arSelectedOverlayIdx = -1;
      saveCutOverlays();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }

    function renderCutOverlayEditorLayer() {
      const layer = document.getElementById('cutOverlayEditorLayer');
      const vp = document.getElementById('previewViewport');
      const rCanvas = document.getElementById('reelCanvas');
      if (!layer) return;
      const cutIdx = window.__arPinnedCut;
      const isEditing = typeof cutIdx === 'number' && cutIdx >= 0;
      const directMode = isEditing && (window.__arDirectCanvasMode || window.__arCutEditorOpen || window.__arInlineEditActive);

      if (vp) {
        vp.classList.toggle('ar-el-canvas-mode', !!directMode);
        vp.classList.toggle('ar-inline-edit-active', !!(isEditing && window.__arInlineEditActive));
      }
      if (rCanvas) rCanvas.classList.toggle('ar-el-canvas-interactive', !!directMode);

      if (!isEditing) {
        layer.classList.add('hidden');
        layer.classList.remove('pointer-events-auto');
        layer.classList.add('pointer-events-none');
        layer.innerHTML = '';
        return;
      }

      const list = getCutOverlayList(cutIdx);
      const ov = getCutElementOverride(cutIdx);
      const activeKey = window.__arSelectedOverlayIdx >= 0
        ? `overlay:${window.__arSelectedOverlayIdx}`
        : (window.__arActiveCutElKey || '');

      if (!list.length && !directMode) {
        layer.classList.add('hidden');
        layer.innerHTML = '';
        return;
      }
      layer.classList.remove('hidden', 'pointer-events-none');
      layer.classList.add('pointer-events-auto');

      // 실제 이 테마·컷에서 화면에 그려진 기본 요소만 클릭/드래그 히트박스 생성 (빈 화면에 가짜 점선 박스 금지)
      const renderedMap = (window.__arLastRenderedBoxes && window.__arLastRenderedBoxes[cutIdx]) || {};
      const baseBoxes = directMode ? ['badge', 'price', 'chip', 'caption']
        .filter((key) => {
          const elOv = ov && ov[key];
          if (elOv && elOv.hidden) return false;
          return !!renderedMap[key];
        })
        .map((key) => {
          const hb = getCutElementHitBox(cutIdx, key, 540, 960);
          const titleMap = {
            badge: '🏷️ 상단 라벨/배지 (클릭하여 선택 · 드래그하여 이동 · 더블클릭 편집)',
            price: '💰 혜택/강조 배지 (클릭하여 선택 · 드래그하여 이동 · 더블클릭 편집)',
            chip: '🪪 하단 프로필·상호 (클릭하여 선택 · 드래그하여 이동 · 더블클릭 편집)',
            caption: '💬 컷 자막·카드 (클릭하여 선택 · 드래그하여 이동 · 더블클릭 편집)'
          };
          return {
            key,
            x: hb ? hb.cx / 540 : 0.5,
            y: hb ? hb.cy / 960 : 0.5,
            wPct: hb ? (hb.w / 540) * 100 : 40,
            hPct: hb ? (hb.h / 960) * 100 : 10,
            title: titleMap[key]
          };
        }) : [];

      if (typeof window.arQuickDeleteOverlay !== 'function') {
        window.arQuickDeleteOverlay = function (cIdx, oIdx) {
          pushCutOverlayUndo();
          const arr = getCutOverlayList(cIdx);
          if (oIdx >= 0 && oIdx < arr.length) arr.splice(oIdx, 1);
          window.__arSelectedOverlayIdx = -1;
          window.__arActiveCutElKey = 'caption';
          saveCutOverlays();
          if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
          renderPreviewCutPinBar();
          if (typeof arToast === 'function') arToast('요소를 삭제했습니다.', true);
        };
      }
      if (!window.__arCutKeyDeleteBound) {
        window.__arCutKeyDeleteBound = true;
        window.addEventListener('keydown', (ev) => {
          if (ev.key !== 'Delete' && ev.key !== 'Backspace') return;
          if (window.__arPinnedCut < 0) return;
          const ae = document.activeElement;
          if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
          if (window.__arSelectedOverlayIdx >= 0) {
            ev.preventDefault();
            window.arQuickDeleteOverlay(window.__arPinnedCut, window.__arSelectedOverlayIdx);
          } else if (window.__arActiveCutElKey && window.__arActiveCutElKey !== 'photo' && !String(window.__arActiveCutElKey).startsWith('overlay:')) {
            ev.preventDefault();
            updateCutElementOverride(window.__arPinnedCut, window.__arActiveCutElKey, 'hidden', true, true);
            if (typeof arToast === 'function') arToast('요소를 숨겼습니다.', true);
          }
        });
      }

      const stopEv = 'event.stopPropagation()';
      const baseBoxesHtml = baseBoxes.map((b) => {
        const isSel = activeKey === b.key;
        const leftPct = (b.x * 100).toFixed(2);
        const topPct = (b.y * 100).toFixed(2);
        const wPct = Math.max(12, Math.min(96, b.wPct)).toFixed(2);
        const hPct = Math.max(4, Math.min(40, b.hPct)).toFixed(2);
        const labelShort = b.key === 'caption' ? '컷 자막' : b.key === 'badge' ? '상단 라벨' : b.key === 'price' ? '혜택 배지' : '프로필';
        return `
          <div data-el-key="${b.key}"
               title="${b.title}"
               ondblclick="event.stopPropagation();openCanvasDirectTextEdit(${cutIdx}, '${b.key}')"
               style="left:${leftPct}%;top:${topPct}%;width:${wPct}%;height:${hPct}%;transform:translate(-50%,-50%);touch-action:none;"
               class="absolute cursor-move rounded-[10px] ${isSel ? 'active' : 'hover:ring-1 hover:ring-white/55 hover:bg-white/5'}">
            ${isSel ? `
              <div onmousedown="${stopEv}" ontouchstart="${stopEv}" onpointerdown="${stopEv}"
                   style="position:absolute;left:50%;top:-34px;transform:translateX(-50%);white-space:nowrap;z-index:25;"
                   class="inline-flex items-center gap-1">
                <button type="button"
                        onclick="event.stopPropagation();openCanvasDirectTextEdit(${cutIdx}, '${b.key}')"
                        class="h-6 px-2.5 rounded-full bg-[#f4f0e8] text-[#080808] text-[10.5px] font-bold shadow-lg cursor-pointer hover:bg-white">
                  ${labelShort} 수정
                </button>
                <button type="button"
                        onclick="event.stopPropagation();openCutEditor(${cutIdx}, '${b.key}')"
                        class="h-6 px-2.5 rounded-full bg-[#18181b]/90 text-white border border-white/25 text-[10.5px] font-semibold shadow-lg cursor-pointer hover:bg-black">
                  스타일
                </button>
              </div>
              <button type="button"
                      aria-label="${labelShort} 삭제"
                      title="삭제(숨김)"
                      onmousedown="${stopEv}" ontouchstart="${stopEv}" onpointerdown="${stopEv}"
                      onclick="event.stopPropagation();updateCutElementOverride(${cutIdx}, '${b.key}', 'hidden', true, true);if(typeof arToast==='function')arToast('요소를 삭제(숨김)했습니다.', true);"
                      style="position:absolute;right:-11px;top:-11px;width:24px;height:24px;z-index:26;"
                      class="rounded-full bg-[#e5484d] text-white text-[14px] font-bold leading-none flex items-center justify-center shadow-lg border border-white/80 cursor-pointer hover:scale-110 transition-transform">
                ×
              </button>
            ` : ''}
          </div>
        `;
      }).join('');

      const inlineBadgeHtml = window.__arInlineEditActive
        ? `<div class="ar-inline-edit-badge pointer-events-none">⚡ ${cutIdx + 1}컷 빠른 편집 · 빈 곳 탭하면 닫힘</div>`
        : '';

      const hintHtml = '';

      layer.innerHTML = `
        <div id="cutSnapV" class="hidden absolute top-0 bottom-0 left-1/2 w-[1px] bg-[#38bdf8]/80 pointer-events-none"></div>
        <div id="cutSnapH" class="hidden absolute left-0 right-0 top-1/2 h-[1px] bg-[#38bdf8]/80 pointer-events-none"></div>
        ${inlineBadgeHtml}
        ${hintHtml}
        ${baseBoxesHtml}
      ` + list.map((it, ii) => {
        const sel = window.__arSelectedOverlayIdx === ii || activeKey === `overlay:${ii}`;
        const leftPct = ((typeof it.x === 'number' ? it.x : 0.5) * 100).toFixed(2);
        const topPct = ((typeof it.y === 'number' ? it.y : 0.5) * 100).toFixed(2);
        const sc = Number(it.scale) || 1;
        const boxW = Math.round((it.type === 'sticker' && it.variant !== 'badge' && it.variant !== 'widget' ? 62 : 144) * Math.min(1.8, Math.max(0.7, sc)));
        const boxH = Math.round((it.type === 'sticker' && it.variant !== 'badge' && it.variant !== 'widget' ? 62 : 44) * Math.min(1.8, Math.max(0.7, sc)));
        return `
          <div data-ov-idx="${ii}"
               ondblclick="event.stopPropagation();if(${it.type === 'text' ? 'true' : 'false'})openCanvasDirectTextEdit(${cutIdx}, 'overlay:${ii}')"
               style="left:${leftPct}%;top:${topPct}%;width:${boxW}px;height:${boxH}px;transform:translate(-50%,-50%) rotate(${it.rot || 0}deg);touch-action:none;"
               class="absolute cursor-move rounded-[10px] ${sel ? 'active ring-1 ring-white/90 bg-white/5' : ''}">
            ${sel && it.type === 'text' ? `
              <button type="button"
                      onmousedown="${stopEv}" ontouchstart="${stopEv}" onpointerdown="${stopEv}"
                      onclick="event.stopPropagation();openCanvasDirectTextEdit(${cutIdx}, 'overlay:${ii}')"
                      style="position:absolute;left:50%;top:-30px;transform:translateX(-50%);white-space:nowrap;z-index:25;"
                      class="h-6 px-2.5 rounded-full bg-[#f4f0e8] text-[#080808] text-[10.5px] font-bold shadow-lg cursor-pointer hover:bg-white">
                글자 수정
              </button>
            ` : ''}
            ${sel ? `
              <button type="button"
                      aria-label="요소 삭제"
                      title="삭제"
                      onmousedown="${stopEv}" ontouchstart="${stopEv}" onpointerdown="${stopEv}"
                      onclick="event.stopPropagation();window.arQuickDeleteOverlay(${cutIdx}, ${ii})"
                      style="position:absolute;right:-11px;top:-11px;width:24px;height:24px;z-index:26;"
                      class="rounded-full bg-[#e5484d] text-white text-[14px] font-bold leading-none flex items-center justify-center shadow-lg border border-white/80 cursor-pointer hover:scale-110 transition-transform">
                ×
              </button>
            ` : ''}
          </div>
        `;
      }).join('');

      if (!layer._boundDrag) {
        layer._boundDrag = true;
        let dragIdx = -1, dragElKey = '', startX = 0, startY = 0, origX = 0.5, origY = 0.5, moved = false, overTrash = false;
        let wasAlreadySelected = false, tappedEmptyBg = false;
        const onStart = (ev) => {
          if (typeof closeCanvasDirectTextEdit === 'function') closeCanvasDirectTextEdit(true);
          const card = ev.target.closest('[data-ov-idx]');
          const elCard = ev.target.closest('[data-el-key]');
          const pt = ev.touches ? ev.touches[0] : ev;
          startX = pt.clientX;
          startY = pt.clientY;
          moved = false;
          overTrash = false;
          wasAlreadySelected = false;
          tappedEmptyBg = false;

          if (card) {
            ev.preventDefault();
            dragIdx = Number(card.getAttribute('data-ov-idx'));
            dragElKey = '';
            wasAlreadySelected = (window.__arSelectedOverlayIdx === dragIdx);
            window.__arSelectedOverlayIdx = dragIdx;
            window.__arActiveCutElKey = `overlay:${dragIdx}`;
            const it = getCutOverlayList(window.__arPinnedCut)[dragIdx];
            origX = it ? (it.x ?? 0.5) : 0.5;
            origY = it ? (it.y ?? 0.5) : 0.5;
            if (rCanvas) rCanvas.classList.add('ar-el-canvas-dragging');
            renderIgEditorHud();
            renderCutEditorPanel();
            if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
            if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
            return;
          }

          if (elCard && (window.__arDirectCanvasMode || window.__arCutEditorOpen || window.__arInlineEditActive)) {
            ev.preventDefault();
            dragIdx = -1;
            const hitKey = elCard.getAttribute('data-el-key') || 'caption';
            wasAlreadySelected = (window.__arSelectedOverlayIdx < 0 && window.__arActiveCutElKey === hitKey);
            dragElKey = hitKey;
            window.__arSelectedOverlayIdx = -1;
            window.__arActiveCutElKey = dragElKey;
            const curOv = getCutElementOverride(window.__arPinnedCut);
            const targetObj = curOv[dragElKey] || {};
            const hb = getCutElementHitBox(window.__arPinnedCut, dragElKey, 540, 960);
            origX = (targetObj.customPos && typeof targetObj.x === 'number') ? targetObj.x : (hb ? hb.cx / 540 : 0.5);
            origY = (targetObj.customPos && typeof targetObj.y === 'number') ? targetObj.y : (hb ? hb.cy / 960 : 0.72);
            if (rCanvas) rCanvas.classList.add('ar-el-canvas-dragging');
            renderIgEditorHud();
            renderCutEditorPanel();
            if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
            if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
            return;
          }

          // 빈 캔버스 영역을 탭하거나 드래그할 때
          if (window.__arPinnedCut >= 0 && (window.__arDirectCanvasMode || window.__arCutEditorOpen || window.__arInlineEditActive)) {
            ev.preventDefault();
            tappedEmptyBg = true;
            dragIdx = -1;
            window.__arSelectedOverlayIdx = -1;
            const curKey = window.__arActiveCutElKey || '';
            dragElKey = 'photo';
            window.__arActiveCutElKey = '';
            const curOv = getCutElementOverride(window.__arPinnedCut);
            if (dragElKey === 'photo') {
              origX = Number(curOv.photo.panX) || 0;
              origY = Number(curOv.photo.panY) || 0;
            } else {
              const tObj = curOv[dragElKey] || {};
              const hb2 = getCutElementHitBox(window.__arPinnedCut, dragElKey, 540, 960);
              origX = (tObj.customPos && typeof tObj.x === 'number') ? tObj.x : (hb2 ? hb2.cx / 540 : 0.5);
              origY = (tObj.customPos && typeof tObj.y === 'number') ? tObj.y : (hb2 ? hb2.cy / 960 : 0.72);
            }
            if (rCanvas) rCanvas.classList.add('ar-el-canvas-dragging');
            renderIgEditorHud();
            renderCutEditorPanel();
            if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
            if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
          } else if (window.__arSelectedOverlayIdx >= 0) {
            window.__arSelectedOverlayIdx = -1;
            renderIgEditorHud();
            renderCutOverlayEditorLayer();
            renderCutEditorPanel();
            if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
          }
        };

        const onMove = (ev) => {
          if ((dragIdx < 0 && !dragElKey) || window.__arPinnedCut < 0) return;
          const rect = layer.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const pt = ev.touches ? ev.touches[0] : ev;
          if (!pt) return;
          if (Math.hypot(pt.clientX - startX, pt.clientY - startY) > 4) moved = true;
          const dx = (pt.clientX - startX) / rect.width;
          const dy = (pt.clientY - startY) / rect.height;
          const isOverTrashHit = (p, cx, cy, trashEl) => {
            if (!moved) return false;
            if (trashEl && !trashEl.classList.contains('hidden')) {
              const tr = trashEl.getBoundingClientRect();
              const pad = 30;
              if (p.clientX >= tr.left - pad && p.clientX <= tr.right + pad &&
                  p.clientY >= tr.top - pad && p.clientY <= tr.bottom + pad) {
                return true;
              }
            }
            return cy > 0.82 && Math.abs(cx - 0.5) < 0.24;
          };

          if (dragElKey) {
            const curOv = getCutElementOverride(window.__arPinnedCut);
            const snapV = document.getElementById('cutSnapV');
            const snapH = document.getElementById('cutSnapH');
            if (dragElKey === 'photo') {
              curOv.photo.panX = Math.max(-0.5, Math.min(0.5, Number((origX + dx).toFixed(3))));
              curOv.photo.panY = Math.max(-0.5, Math.min(0.5, Number((origY + dy).toFixed(3))));
            } else if (curOv[dragElKey]) {
              let nx = Math.max(0.06, Math.min(0.94, origX + dx));
              let ny = Math.max(0.05, Math.min(0.94, origY + dy));
              const trash = document.getElementById('igTrashZone');
              const topBar = document.getElementById('igTopBar');
              const inlineBar = document.getElementById('arInlineEditBar');
              if (moved) {
                if (topBar) topBar.classList.add('opacity-0');
                if (inlineBar) { inlineBar.style.opacity = '0'; inlineBar.style.pointerEvents = 'none'; }
                if (trash) trash.classList.remove('hidden');
              }
              overTrash = isOverTrashHit(pt, nx, ny, trash);
              if (trash) {
                trash.style.transform = overTrash ? 'translateX(-50%) scale(1.16)' : 'translateX(-50%) scale(1)';
                trash.style.backgroundColor = overTrash ? 'rgba(229,72,77,0.94)' : 'rgba(0,0,0,0.82)';
                trash.style.borderColor = overTrash ? '#ffffff' : 'rgba(255,255,255,0.4)';
              }
              const nearV = !overTrash && Math.abs(nx - 0.5) < 0.025;
              const nearH = !overTrash && Math.abs(ny - 0.5) < 0.025;
              if (nearV) nx = 0.5;
              if (nearH) ny = 0.5;
              if (snapV) snapV.classList.toggle('hidden', !nearV);
              if (snapH) snapH.classList.toggle('hidden', !nearH);
              curOv[dragElKey].x = Number(nx.toFixed(3));
              curOv[dragElKey].y = Number(ny.toFixed(3));
              curOv[dragElKey].customPos = true;
              const boxEl = layer.querySelector(`[data-el-key="${dragElKey}"]`);
              if (boxEl) {
                boxEl.style.left = `${(nx * 100).toFixed(2)}%`;
                boxEl.style.top = `${(ny * 100).toFixed(2)}%`;
              }
            }
            if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
            syncCutInspectorLiveValues(window.__arPinnedCut, dragElKey);
            return;
          }

          let nx = Math.max(0.06, Math.min(0.94, origX + dx));
          let ny = Math.max(0.06, Math.min(0.94, origY + dy));
          const snapV = document.getElementById('cutSnapV');
          const snapH = document.getElementById('cutSnapH');
          const trash = document.getElementById('igTrashZone');
          const topBar = document.getElementById('igTopBar');
          const selBar = document.getElementById('igSelectedBar');
          const inlineBar = document.getElementById('arInlineEditBar');
          if (moved) {
            if (topBar) topBar.classList.add('opacity-0');
            if (inlineBar) { inlineBar.style.opacity = '0'; inlineBar.style.pointerEvents = 'none'; }
            if (selBar) selBar.classList.add('hidden');
            if (trash) trash.classList.remove('hidden');
          }
          overTrash = isOverTrashHit(pt, nx, ny, trash);
          if (trash) {
            trash.style.transform = overTrash ? 'translateX(-50%) scale(1.16)' : 'translateX(-50%) scale(1)';
            trash.style.backgroundColor = overTrash ? 'rgba(229,72,77,0.94)' : 'rgba(0,0,0,0.82)';
            trash.style.borderColor = overTrash ? '#ffffff' : 'rgba(255,255,255,0.4)';
          }
          const nearV = !overTrash && Math.abs(nx - 0.5) < 0.025;
          const nearH = !overTrash && Math.abs(ny - 0.5) < 0.025;
          if (nearV) nx = 0.5;
          if (nearH) ny = 0.5;
          if (snapV) snapV.classList.toggle('hidden', !nearV);
          if (snapH) snapH.classList.toggle('hidden', !nearH);
          const it = getCutOverlayList(window.__arPinnedCut)[dragIdx];
          if (it) {
            it.x = Number(nx.toFixed(3));
            it.y = Number(ny.toFixed(3));
            const card = layer.querySelector(`[data-ov-idx="${dragIdx}"]`);
            if (card) { card.style.left = `${(nx * 100).toFixed(2)}%`; card.style.top = `${(ny * 100).toFixed(2)}%`; }
            if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
            syncCutInspectorLiveValues(window.__arPinnedCut, `overlay:${dragIdx}`);
          }
        };

        const onEnd = () => {
          if (rCanvas) rCanvas.classList.remove('ar-el-canvas-dragging');
          const wasMoved = moved;
          const wasAlready = wasAlreadySelected;
          const wasEmptyTap = tappedEmptyBg;
          wasAlreadySelected = false;
          tappedEmptyBg = false;

          if (dragElKey) {
            const finishedKey = dragElKey;
            const wasTrash = overTrash;
            dragElKey = '';
            overTrash = false;
            const snapV = document.getElementById('cutSnapV');
            const snapH = document.getElementById('cutSnapH');
            const trash = document.getElementById('igTrashZone');
            const topBar = document.getElementById('igTopBar');
            const inlineBar = document.getElementById('arInlineEditBar');
            if (snapV) snapV.classList.add('hidden');
            if (snapH) snapH.classList.add('hidden');
            if (trash) trash.classList.add('hidden');
            if (topBar) topBar.classList.remove('opacity-0');
            if (inlineBar) { inlineBar.style.opacity = ''; inlineBar.style.pointerEvents = ''; }
            if (wasTrash && finishedKey !== 'photo') {
              updateCutElementOverride(window.__arPinnedCut, finishedKey, 'hidden', true, true);
              if (typeof arToast === 'function') arToast('요소를 삭제(숨김)했습니다.', true);
              return;
            }
            renderPreviewCutPinBar();

            if (!wasMoved && wasEmptyTap) {
              if (window.__arInlineEditActive) closeInlineQuickEdit();
              if (window.__arCutEditorOpen) closeCutEditor();
              return;
            }
            if (!wasMoved && wasAlready && finishedKey !== 'photo' && typeof openCanvasDirectTextEdit === 'function') {
              openCanvasDirectTextEdit(window.__arPinnedCut, finishedKey);
            }
            return;
          }
          if (dragIdx >= 0) {
            const wasTrash = overTrash;
            const finishedIdx = dragIdx;
            dragIdx = -1;
            overTrash = false;
            const snapV = document.getElementById('cutSnapV');
            const snapH = document.getElementById('cutSnapH');
            const trash = document.getElementById('igTrashZone');
            const topBar = document.getElementById('igTopBar');
            const inlineBar = document.getElementById('arInlineEditBar');
            if (snapV) snapV.classList.add('hidden');
            if (snapH) snapH.classList.add('hidden');
            if (trash) trash.classList.add('hidden');
            if (topBar) topBar.classList.remove('opacity-0');
            if (inlineBar) { inlineBar.style.opacity = ''; inlineBar.style.pointerEvents = ''; }
            if (wasTrash) {
              pushCutOverlayUndo();
              getCutOverlayList(window.__arPinnedCut).splice(finishedIdx, 1);
              window.__arSelectedOverlayIdx = -1;
              window.__arActiveCutElKey = 'caption';
              if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
              if (typeof arToast === 'function') arToast('요소를 삭제했습니다.', true);
            } else if (!wasMoved && wasAlready && typeof openCanvasDirectTextEdit === 'function') {
              const it = getCutOverlayList(window.__arPinnedCut)[finishedIdx];
              if (it && it.type === 'text') {
                saveCutOverlays();
                renderPreviewCutPinBar();
                openCanvasDirectTextEdit(window.__arPinnedCut, `overlay:${finishedIdx}`);
                return;
              }
            }
            saveCutOverlays();
            renderPreviewCutPinBar();
          }
        };
        layer.addEventListener('mousedown', onStart);
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onEnd);
        layer.addEventListener('touchstart', onStart, { passive: false });
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd);
        window.addEventListener('touchcancel', onEnd);
        window.addEventListener('pointercancel', onEnd);
        window.addEventListener('blur', onEnd);
      }
    }

    function togglePinPreviewCut(idx) {
      if (typeof idx !== 'number' || idx < 0) {
        window.__arPinnedCut = -1;
        window.__arSelectedOverlayIdx = -1;
        window.__arActiveCutElKey = '';
        window.__arCutEditorOpen = false;
        window.__arInlineEditActive = false;
        renderPreviewCutPinBar();
        if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
        return;
      }
      if (window.__arPinnedCut === idx) {
        window.__arPinnedCut = -1;
        window.__arSelectedOverlayIdx = -1;
        window.__arActiveCutElKey = '';
        window.__arCutEditorOpen = false;
        window.__arInlineEditActive = false;
        isPlaying = !arEditSheetOpen;
        const ppBtn = document.getElementById('playPauseBtn');
        if (ppBtn) ppBtn.textContent = isPlaying ? '⏸ 일시정지' : '▶️ 재생';
        if (typeof updatePlayPauseUI === 'function') updatePlayPauseUI();
      } else {
        openCutEditor(idx, 'caption');
        return;
      }
      renderPreviewCutPinBar();
    }

    // ============================================================================
    // ★ 애니메이션 & 컷 전환 라이브 미리보기 및 전환 설정
    // ============================================================================
    function previewCutElementAnimation(cutIdx, targetKey) {
      if (typeof cutIdx !== 'number' || cutIdx < 0) return;
      if (window.__arAnimPreviewTimer) {
        cancelAnimationFrame(window.__arAnimPreviewTimer);
        window.__arAnimPreviewTimer = null;
      }
      const n = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      const mainDur = getMainDuration();
      const cutDur = mainDur / n;
      const startT = cutIdx * cutDur;
      const dur = Math.min(0.85, cutDur * 0.72);
      const t0 = performance.now();

      // 특정 요소(스티커 등) 애니메이션 미리보기일 때는 배경/다른 요소를 고정하고 해당 요소의 localT만 0→dur로 재생
      if (targetKey && String(targetKey).startsWith('overlay:')) {
        const curT = (window.__timelines && window.__timelines.main) ? window.__timelines.main.currentTime : (startT + Math.min(0.65, cutDur * 0.45));
        const stayT = (curT >= startT + 0.35 && curT < startT + cutDur) ? curT : (startT + Math.min(0.65, cutDur * 0.45));
        const step = (now) => {
          const elapsed = (now - t0) / 1000;
          const lt = Math.min(dur, elapsed);
          window.__arAnimPreviewTarget = { cutIdx, key: targetKey, elapsed: lt };
          if (window.__timelines && window.__timelines.main) {
            window.__timelines.main.seek(stayT);
          }
          if (elapsed < dur) {
            window.__arAnimPreviewTimer = requestAnimationFrame(step);
          } else {
            window.__arAnimPreviewTarget = null;
            window.__arAnimPreviewTimer = null;
            if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(stayT);
          }
        };
        window.__arAnimPreviewTimer = requestAnimationFrame(step);
        return;
      }

      window.__arAnimPreviewTarget = null;
      const step = (now) => {
        const elapsed = (now - t0) / 1000;
        const lt = Math.min(dur, elapsed);
        if (window.__timelines && window.__timelines.main) {
          window.__timelines.main.seek(startT + lt);
        }
        if (elapsed < dur) {
          window.__arAnimPreviewTimer = requestAnimationFrame(step);
        } else {
          window.__arAnimPreviewTimer = null;
        }
      };
      window.__arAnimPreviewTimer = requestAnimationFrame(step);
    }

    function setCutTransition(cutIdx, transId) {
      if (typeof cutIdx !== 'number' || cutIdx < 0) return;
      if (!Array.isArray(campaign.cutTransitions)) campaign.cutTransitions = [];
      campaign.cutTransitions[cutIdx] = transId || 'default';
      renderPreviewCutPinBar();
      if (transId && transId !== 'default' && transId !== 'none') {
        previewCutElementAnimation(cutIdx);
      } else if (window.__timelines && window.__timelines.main) {
        window.__timelines.main.seek(window.__timelines.main.currentTime);
      }
    }

    function applyCutTransitionToAll(transId) {
      const n = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      const val = transId || ((campaign.cutTransitions && campaign.cutTransitions[window.__arPinnedCut]) || 'default');
      campaign.cutTransitions = Array.from({ length: n }, () => val);
      renderPreviewCutPinBar();
      if (typeof arToast === 'function') arToast('🎞 선택한 전환 효과를 모든 컷에 적용했습니다');
    }

    // ============================================================================
    // ★ 프리뷰 캔버스 길게 누르기 (~380ms, 이동 < 8px) → 인라인 빠른 편집 바 (#arInlineEditBar)
    // ============================================================================
    function hitTestCutCanvasElement(cutIdx, nx, ny) {
      const list = getCutOverlayList(cutIdx);
      for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i];
        if (!it) continue;
        const ix = typeof it.x === 'number' ? it.x : 0.5;
        const iy = typeof it.y === 'number' ? it.y : 0.5;
        const sc = Math.max(0.6, Math.min(2.2, Number(it.scale) || 1));
        const hw = (it.type === 'sticker' && it.variant !== 'badge' ? 0.14 : 0.28) * sc;
        const hh = (it.type === 'sticker' && it.variant !== 'badge' ? 0.08 : 0.07) * sc;
        if (Math.abs(nx - ix) <= hw && Math.abs(ny - iy) <= hh) {
          return `overlay:${i}`;
        }
      }
      for (const elKey of ['badge', 'price', 'chip', 'caption']) {
        const hb = getCutElementHitBox(cutIdx, elKey, 540, 960);
        if (hb) {
          const hx = hb.cx / 540;
          const hy = hb.cy / 960;
          const hw = Math.max(0.14, (hb.w / 540) * 0.55);
          const hh = Math.max(0.05, (hb.h / 960) * 0.6);
          if (Math.abs(nx - hx) <= hw && Math.abs(ny - hy) <= hh) return elKey;
        }
      }

      if (ny < 0.16) return 'badge';
      if (ny > 0.87) return 'chip';
      if (ny > 0.62) return 'caption';
      if (ny >= 0.48 && ny <= 0.62) return 'price';
      return 'caption';
    }

    function ensureInlineQuickEditBarDOM() {
      let bar = document.getElementById('arInlineEditBar');
      const vp = document.getElementById('previewViewport');
      if (bar) {
        if (vp && bar.parentElement !== vp) {
          vp.appendChild(bar);
        }
        return bar;
      }
      if (!vp) return null;
      bar = document.createElement('section');
      bar.id = 'arInlineEditBar';
      bar.className = 'ar-inline-edit-bar ar-preview-floating-sheet hidden';
      bar.setAttribute('aria-label', '프리뷰 인라인 빠른 편집 바텀시트');
      bar.addEventListener('mousedown', (ev) => ev.stopPropagation());
      bar.addEventListener('touchstart', (ev) => ev.stopPropagation(), { passive: true });
      // 상단 손잡이/헤더를 아래로 스와이프하면 시트 닫기
      let dragStartY = null;
      bar.addEventListener('pointerdown', (ev) => {
        if (ev.target.closest('.ar-sheet-grabber, .ar-inline-head')) {
          dragStartY = ev.clientY;
        } else {
          dragStartY = null;
        }
      });
      bar.addEventListener('pointerup', (ev) => {
        if (dragStartY !== null && ev.clientY - dragStartY > 36) {
          closeInlineQuickEdit();
        }
        dragStartY = null;
      });
      if (!window.__arOutsideCloseInlineBound) {
        window.__arOutsideCloseInlineBound = true;
        document.addEventListener('pointerdown', (ev) => {
          if (!window.__arInlineEditActive) return;
          if (ev.target.closest('#arInlineEditBar, #cutEditorPanel, #cutPhotoReplaceModal, #arCanvasInlineInputWrap, #previewViewport')) return;
          closeInlineQuickEdit();
        });
      }
      vp.appendChild(bar);
      return bar;
    }

    function openInlineQuickEdit(cutIdx, elKey) {
      if (typeof closePresetDrawer === 'function') closePresetDrawer();
      const n = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      let targetIdx = typeof cutIdx === 'number' && cutIdx >= 0 ? Math.min(n - 1, cutIdx) : window.__arPinnedCut;
      if (typeof targetIdx !== 'number' || targetIdx < 0) {
        const mainDur = getMainDuration();
        const curT = (window.__timelines && window.__timelines.main) ? window.__timelines.main.currentTime : 0;
        const cutDur = mainDur / n;
        targetIdx = curT < mainDur ? Math.min(n - 1, Math.max(0, Math.floor(curT / cutDur))) : 0;
      }
      window.__arPinnedCut = targetIdx;
      window.__arInlineEditActive = true;
      arPauseForStudioEdit();
      window.__arDirectCanvasMode = true;
      if (elKey) {
        window.__arActiveCutElKey = elKey;
        if (elKey.startsWith('overlay:')) {
          window.__arSelectedOverlayIdx = Number(elKey.split(':')[1]);
        } else {
          window.__arSelectedOverlayIdx = -1;
        }
      } else if (!window.__arActiveCutElKey) {
        window.__arActiveCutElKey = 'caption';
      }

      isPlaying = false;
      const ppBtn = document.getElementById('playPauseBtn');
      if (ppBtn) ppBtn.textContent = '▶️ 재생';
      if (typeof updatePlayPauseUI === 'function') updatePlayPauseUI();

      const mainDur = getMainDuration();
      const cutDur = mainDur / n;
      const curT = (window.__timelines && window.__timelines.main) ? window.__timelines.main.currentTime : 0;
      if (curT < targetIdx * cutDur || curT >= (targetIdx + 1) * cutDur) {
        const seekT = targetIdx * cutDur + Math.min(0.55, cutDur * 0.35);
        if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(seekT);
      } else if (window.__timelines && window.__timelines.main) {
        window.__timelines.main.seek(curT);
      }
      renderPreviewCutPinBar();
      arWatchEditSheet(document.getElementById('arInlineEditBar'));
    }

    function closeInlineQuickEdit() {
      window.__arInlineEditActive = false;
      const vp = document.getElementById('previewViewport');
      if (vp) vp.classList.remove('ar-inline-edit-active', 'ar-longpress-holding');
      const bar = document.getElementById('arInlineEditBar');
      if (bar) bar.classList.add('hidden');
      renderCutOverlayEditorLayer();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
    }

    function renderInlineQuickEditBar() {
      const bar = ensureInlineQuickEditBarDOM();
      const vp = document.getElementById('previewViewport');
      if (!bar) return;
      const cutIdx = window.__arPinnedCut;
      if (!window.__arInlineEditActive || typeof cutIdx !== 'number' || cutIdx < 0) {
        bar.classList.add('hidden');
        bar.innerHTML = '';
        if (vp) vp.classList.remove('ar-inline-edit-active');
        syncPreviewViewportFocusShift();
        return;
      }
      bar.classList.remove('hidden');
      if (vp) vp.classList.add('ar-inline-edit-active');

      const ov = getCutElementOverride(cutIdx);
      const overlays = getCutOverlayList(cutIdx);
      const design = typeof getActiveDesign === 'function' ? getActiveDesign() : {};
      let activeKey = window.__arActiveCutElKey || 'caption';
      if (window.__arSelectedOverlayIdx >= 0 && overlays[window.__arSelectedOverlayIdx]) {
        activeKey = `overlay:${window.__arSelectedOverlayIdx}`;
        window.__arActiveCutElKey = activeKey;
      } else if (activeKey.startsWith('overlay:')) {
        const chk = Number(activeKey.split(':')[1]);
        if (!overlays[chk]) {
          activeKey = 'caption';
          window.__arActiveCutElKey = 'caption';
        }
      }
      syncPreviewViewportFocusShift();

      const pills = [
        { key: 'caption',    label: '💬 자막·카드' },
        { key: 'badge',      label: '🏷️ 상단라벨' },
        { key: 'price',      label: '💰 혜택배지' },
        { key: 'chip',       label: '🪪 하단프로필' },
        { key: 'photo',      label: '🖼️ 배경·구도' },
        { key: 'transition', label: '🎞 컷 전환' }
      ];
      overlays.forEach((it, ii) => {
        pills.push({
          key: `overlay:${ii}`,
          label: it.type === 'text' ? `🔤 ${String(it.text || '텍스트').slice(0, 6)}` : `⭐ #${ii + 1}`
        });
      });

      const pillsHtml = pills.map((p) => {
        const on = activeKey === p.key;
        return `<button type="button" onclick="selectCutEditorElement('${p.key}')" class="ar-el-pill ${on ? 'active' : ''}">${escapeCutHtml(p.label)}</button>`;
      }).join('');

      let bodyHtml = '';
      if (activeKey === 'caption' || activeKey === 'badge' || activeKey === 'price' || activeKey === 'chip') {
        const tObj = ov[activeKey] || {};
        const detectedBadge = (window.__arLastDetectedBadgeText && window.__arLastDetectedBadgeText[cutIdx]) || (design && design.label) || '상단 배지';
        const dObj = typeof getActiveDealer === 'function' ? getActiveDealer() : {};
        const defChip = `${dObj.name || ''} ${dObj.title || dObj.branch || ''}`.trim() || '매장 안내';
        const curText = activeKey === 'caption'
          ? ((campaign.cutCaptions && campaign.cutCaptions[cutIdx]) || '')
          : (tObj.text || '');
        const placeholderTxt = activeKey === 'caption'
          ? `${cutIdx + 1}컷 자막 입력`
          : activeKey === 'badge'
            ? `기본: ${detectedBadge}`
            : activeKey === 'chip'
              ? `기본: ${defChip}`
              : `기본: ${(typeof arPriceTag === 'function' ? arPriceTag() : '') || (campaign && campaign.discount) || '혜택 문구'}`;
        const textHandler = activeKey === 'caption'
          ? `updateCutCaptionDirect(${cutIdx}, this.value)`
          : `updateCutElementOverride(${cutIdx}, '${activeKey}', 'text', this.value, false)`;

        bodyHtml = `
          <div class="ar-el-row">
            <button type="button" onclick="openCanvasDirectTextEdit(${cutIdx}, '${activeKey}')"
                    class="ar-el-badge blue" style="padding:5px 10px;font-weight:800;white-space:nowrap;">✏️ 문구 수정</button>
            <span class="ar-el-label ml-1">크기</span>
            <input type="range" min="0.6" max="1.9" step="0.05" value="${Number(tObj.scale) || 1}"
                   oninput="if(this.nextElementSibling)this.nextElementSibling.textContent=Math.round(this.value*100)+'%';updateCutElementOverride(${cutIdx}, '${activeKey}', 'scale', this.value, false)"
                   class="flex-1 min-w-0" />
            <span class="ar-el-val">${Math.round((Number(tObj.scale) || 1) * 100)}%</span>
            <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${activeKey}', 'hidden', ${!tObj.hidden}, true)"
                    class="ar-el-badge ${tObj.hidden ? 'muted' : ''}">${tObj.hidden ? '🙈 숨김' : '👁 표시'}</button>
            <button type="button" onclick="resetCutElementOverride(${cutIdx}, '${activeKey}')" class="ar-el-badge muted">초기화</button>
          </div>
          <div class="ar-inline-scroll-row ar-inline-font-bar">
            <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${activeKey}', 'font', '', true)"
                    class="ar-inline-font-chip ${!tObj.font ? 'active' : ''}">기본 폰트</button>
            ${CUT_TEXT_FONTS.map((f) => `
              <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${activeKey}', 'font', '${f.id}', true)"
                      style="font-family:${f.css};font-weight:${f.weight};"
                      class="ar-inline-font-chip ${tObj.font === f.id ? 'active' : ''}">${f.label}</button>
            `).join('')}
          </div>
          <div class="ar-inline-scroll-row ar-inline-style-bar">
            ${AR_ELEMENT_BOX_STYLES.map((bs) => `
              <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${activeKey}', 'boxStyle', '${bs.id}', true)"
                      class="ar-inline-style-chip ${(tObj.boxStyle || 'default') === bs.id ? 'active' : ''}">${bs.label}</button>
            `).join('')}
          </div>
          <div class="ar-inline-scroll-row ar-inline-anim-bar">
            ${AR_ELEMENT_ANIMS.map((an) => `
              <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${activeKey}', 'anim', '${an.id}', true);previewCutElementAnimation(${cutIdx})"
                      class="ar-inline-anim-chip ${(tObj.anim || 'default') === an.id ? 'active' : ''}">${an.label}</button>
            `).join('')}
          </div>
          <div class="ar-inline-scroll-row ar-inline-color-bar">
            <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${activeKey}', 'align', 'left', true);updateCutElementOverride(${cutIdx}, '${activeKey}', 'x', 0.28, true)"
                    class="ar-inline-style-chip ${tObj.align === 'left' ? 'active' : ''}">◀ 좌정렬</button>
            <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${activeKey}', 'align', 'center', true);updateCutElementOverride(${cutIdx}, '${activeKey}', 'x', 0.5, true)"
                    class="ar-inline-style-chip ${!tObj.align || tObj.align === 'center' ? 'active' : ''}">◆ 중앙</button>
            <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${activeKey}', 'align', 'right', true);updateCutElementOverride(${cutIdx}, '${activeKey}', 'x', 0.72, true)"
                    class="ar-inline-style-chip ${tObj.align === 'right' ? 'active' : ''}">▶ 우정렬</button>
            <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${activeKey}', 'color', '', true)"
                    class="ar-inline-style-chip ${!tObj.color ? 'active' : ''}">기본색</button>
            ${CUT_TEXT_COLORS.map((col) => `
              <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${activeKey}', 'color', '${col}', true)"
                      class="ar-inline-color-swatch ${tObj.color === col ? 'active' : ''}"
                      style="background:${col}"></button>
            `).join('')}
          </div>
        `;
      } else if (activeKey.startsWith('overlay:')) {
        const ii = Number(activeKey.split(':')[1]);
        const it = overlays[ii];
        if (it) {
          const isText = it.type === 'text';
          const isWidget = it.type === 'sticker' && it.variant === 'widget';
          const isPhotoSticker = it.type === 'sticker' && it.style === 'photo';
          const curAlpha = typeof it.alpha === 'number' ? it.alpha : 1;
          const nextAlpha = curAlpha > 0.85 ? 0.75 : curAlpha > 0.6 ? 0.5 : 1;
          const shapeLabels = [
            { id: 'round', label: '둥근' },
            { id: 'circle', label: '원형' },
            { id: 'polaroid', label: '폴라로이드' },
            { id: 'rect', label: '사각' }
          ];
          bodyHtml = `
            <div class="ar-el-row">
              ${(isText || isWidget) ? `
                <button type="button" onclick="openCanvasDirectTextEdit(${cutIdx}, 'overlay:${ii}')"
                        class="ar-el-badge blue" style="padding:5px 10px;font-weight:800;white-space:nowrap;">✏️ 문구 수정</button>
              ` : `<span class="text-[11.5px] font-bold text-white/85 shrink-0">${isPhotoSticker ? '📷 사진 스티커' : escapeCutHtml(it.text || it.key || '스티커')}</span>`}
              <span class="ar-el-label ml-1">크기</span>
              <input type="range" min="0.45" max="2.5" step="0.05" value="${Number(it.scale) || 1}"
                     oninput="if(this.nextElementSibling)this.nextElementSibling.textContent=Math.round(this.value*100)+'%';updateSelectedOverlayProp(${cutIdx}, ${ii}, 'scale', this.value, false)"
                     class="flex-1 min-w-0" />
              <span class="ar-el-val">${Math.round((Number(it.scale) || 1) * 100)}%</span>
              <button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'alpha', ${nextAlpha}, true)"
                      class="ar-el-badge muted" title="투명도 전환">${Math.round(curAlpha * 100)}%</button>
              <button type="button" onclick="removeSelectedOverlay()" class="ar-el-badge" style="color:#f87171;" title="삭제">🗑</button>
            </div>
            <div class="ar-el-row">
              <span class="ar-el-label">회전·정렬</span>
              <div class="flex items-center gap-1 flex-1 overflow-x-auto no-scrollbar">
                <button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'rot', ${Math.max(-45, (Number(it.rot) || 0) - 10)}, true)" class="ar-el-badge muted">↺ -10°</button>
                <button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'rot', ${Math.min(45, (Number(it.rot) || 0) + 10)}, true)" class="ar-el-badge muted">↻ +10°</button>
                <button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'rot', 0, true)" class="ar-el-badge muted">${Math.round(Number(it.rot) || 0)}°</button>
                <button type="button" onclick="duplicateSelectedOverlay()" class="ar-el-badge muted ml-auto">복제</button>
                <button type="button" onclick="copySelectedOverlayToAllCuts()" class="ar-el-badge muted">전체컷</button>
              </div>
            </div>
            ${isPhotoSticker ? `
              <div class="ar-inline-scroll-row ar-inline-style-bar">
                ${shapeLabels.map((sh) => `
                  <button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'photoShape', '${sh.id}', true)"
                          class="ar-inline-style-chip ${(it.photoShape || 'round') === sh.id ? 'active' : ''}">${sh.label}</button>
                `).join('')}
              </div>
            ` : ''}
            ${isText ? `
              <div class="ar-inline-scroll-row ar-inline-font-bar">
                ${CUT_TEXT_FONTS.map((f) => `
                  <button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'font', '${f.id}', true)"
                          style="font-family:${f.css};font-weight:${f.weight};"
                          class="ar-inline-font-chip ${(it.font || 'dohyeon') === f.id ? 'active' : ''}">${f.label}</button>
                `).join('')}
              </div>
              <div class="ar-inline-scroll-row ar-inline-style-bar">
                ${AR_ELEMENT_BOX_STYLES.filter((b) => b.id !== 'default').map((bs) => `
                  <button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'style', '${bs.id}', true)"
                          class="ar-inline-style-chip ${(it.style || 'box') === bs.id ? 'active' : ''}">${bs.label}</button>
                `).join('')}
              </div>
            ` : ''}
            <div class="ar-inline-scroll-row ar-inline-anim-bar">
              ${CUT_OVERLAY_ANIMS.map((an) => {
                const curA = it.anim || 'static';
                const on = (an.id === 'static' && (curA === 'static' || curA === 'none')) || curA === an.id;
                return `<button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'anim', '${an.id}', true);previewCutElementAnimation(${cutIdx}, 'overlay:${ii}')"
                                class="ar-inline-anim-chip ${on ? 'active' : ''}">${an.label}</button>`;
              }).join('')}
            </div>
            ${isText ? `
              <div class="ar-inline-scroll-row ar-inline-color-bar">
                <span class="text-[10px] font-bold text-white/65 shrink-0 mr-0.5">글자</span>
                ${CUT_TEXT_COLORS.map((col) => `
                  <button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'color', '${col}', true)"
                          class="ar-inline-color-swatch ${(it.color || '#ffffff') === col ? 'active' : ''}"
                          style="background:${col}"></button>
                `).join('')}
              </div>
              <div class="ar-inline-scroll-row ar-inline-color-bar">
                <span class="text-[10px] font-bold text-white/65 shrink-0 mr-0.5">배경</span>
                ${CUT_TEXT_BG_COLORS.map((bg) => {
                  const curBg = typeof it.bgColor === 'string' && it.bgColor ? it.bgColor : 'none';
                  const inner = bg.id === 'none' ? '<span style="font-size:10px;color:#f87171;font-weight:800;">✕</span>' : '';
                  return `<button type="button" title="배경: ${bg.label}" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'bgColor', '${bg.id}', true)"
                                  class="ar-inline-color-swatch ${curBg === bg.id ? 'active' : ''}"
                                  style="background:${bg.id === 'none' ? '#18181b' : bg.css};display:inline-flex;align-items:center;justify-content:center;">${inner}</button>`;
                }).join('')}
              </div>
            ` : ''}
          `;
        }
      } else if (activeKey === 'transition') {
        const curTr = (campaign.cutTransitions && campaign.cutTransitions[cutIdx]) || 'default';
        bodyHtml = `
          <div class="ar-inline-scroll-row ar-inline-anim-bar">
            ${AR_CUT_TRANSITIONS.map((tr) => `
              <button type="button" onclick="setCutTransition(${cutIdx}, '${tr.id}')"
                      class="ar-inline-anim-chip ${curTr === tr.id ? 'active' : ''}">${tr.label}</button>
            `).join('')}
          </div>
          <div class="ar-el-row">
            <span class="text-[11px] text-white/65 flex-1">이 컷 시작 전환 효과 (16종)</span>
            <button type="button" onclick="applyCutTransitionToAll('${curTr}')" class="ar-el-badge blue">전체 컷에 동일 적용</button>
          </div>
        `;
      } else {
        // photo
        const ph = ov.photo;
        const curFilter = (campaign.cutFilters && campaign.cutFilters[cutIdx]) || 'none';
        const curEnt = (ph.entrance !== undefined && ph.entrance !== null && ph.entrance !== '') ? ph.entrance : 'auto';
        const curCam = ph.cam || 'auto';
        const entModes = (typeof AR_PHOTO_ENTRANCE_MODES !== 'undefined') ? AR_PHOTO_ENTRANCE_MODES : [];
        const camModes = (typeof AR_CAMERA_MOTION_MODES !== 'undefined') ? AR_CAMERA_MOTION_MODES : [];
        bodyHtml = `
          <div class="ar-el-row">
            <span class="ar-el-label">확대</span>
            <input type="range" min="0.8" max="2.4" step="0.05" value="${Number(ph.scale) || 1}"
                   oninput="updateCutElementOverride(${cutIdx}, 'photo', 'scale', this.value, false)" class="flex-1" />
            ${arCollageCanEditSlots(cutIdx) ? `<button type="button" onclick="closeInlineQuickEdit();arOpenPhotoCollageModal(${cutIdx});" class="ar-el-badge blue">🧩 칸별 사진 맞추기</button>` : ''}
            <button type="button" onclick="openCutPhotoReplaceModal(${cutIdx})" class="ar-el-badge blue">📷 이 컷 사진 교체</button>
            <button type="button" onclick="resetCutElementOverride(${cutIdx}, 'photo')" class="ar-el-badge muted">↺</button>
          </div>
          ${entModes.length ? `
            <div class="ar-inline-scroll-row ar-inline-anim-bar">
              ${entModes.map((m) => `
                <button type="button" onclick="setCutPhotoMotion(${cutIdx}, 'entrance', '${m.id}')"
                        class="ar-inline-anim-chip ${String(curEnt) === String(m.id) ? 'active' : ''}">${m.label}</button>
              `).join('')}
            </div>
          ` : ''}
          ${camModes.length ? `
            <div class="ar-inline-scroll-row ar-inline-style-bar">
              ${camModes.map((cm) => `
                <button type="button" onclick="setCutPhotoMotion(${cutIdx}, 'cam', '${cm.id}')"
                        class="ar-inline-style-chip ${curCam === cm.id ? 'active' : ''}">${cm.label}</button>
              `).join('')}
            </div>
          ` : ''}
          <div class="ar-inline-scroll-row ar-inline-style-bar">
            ${CUT_FILTER_OPTIONS.map((f) => `
              <button type="button" onclick="setCutFilter(${cutIdx}, '${f.id}')"
                      class="ar-inline-style-chip ${curFilter === f.id ? 'active' : ''}">${f.label}</button>
            `).join('')}
          </div>
        `;
      }

      bar.innerHTML = `
        <div class="ar-sheet-grabber"></div>
        <div class="ar-inline-head">
          <div class="ar-inline-title">
            <span>⚡ ${cutIdx + 1}컷 빠른 편집</span>
          </div>
          <div class="flex items-center gap-1">
            <button type="button" onclick="openCutEditor(${cutIdx}, '${activeKey}')" class="ar-el-badge muted">🎛️ 상세 시트</button>
            <button type="button" onclick="closeInlineQuickEdit()" class="ar-el-badge blue">완료 ✓</button>
          </div>
        </div>
        <div class="ar-inline-scroll-row">
          ${pillsHtml}
        </div>
        ${bodyHtml}
      `;
    }

    (function bindPreviewLongPressQuickEdit() {
      if (window.__arLongPressBound) return;
      window.__arLongPressBound = true;
      let timer = null;
      let startX = 0;
      let startY = 0;
      let ringEl = null;

      const clearPress = () => {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        const vp = document.getElementById('previewViewport');
        if (vp) vp.classList.remove('ar-longpress-holding');
        if (ringEl && ringEl.parentNode) {
          ringEl.parentNode.removeChild(ringEl);
        }
        ringEl = null;
      };

      const enterCutEdit = () => {
        const timeline = window.__timelines.main;
        const now = timeline.currentTime;
        const target = window.__arPinnedCut >= 0 ? window.__arPinnedCut : now < getMainDuration() ? getCutIndexAt(now) : 0;
        const time = now < getMainDuration() && getCutIndexAt(now) === target ? now : getCutStart(target);
        window.__arPinnedCut = target;
        window.__arDirectCanvasMode = true;
        isPlaying = false;
        timeline.seek(time);
        if (document.body.classList.contains('ar-work-docked')) {
          openCutEditor(target, 'caption');
          return;
        }
        if (typeof closePresetDrawer === 'function') closePresetDrawer();
        window.__arInlineEditActive = false;
        window.__arCutEditorOpen = false;
        window.__arSelectedOverlayIdx = -1;
        window.__arActiveCutElKey = '';
        const ppBtn = document.getElementById('playPauseBtn');
        if (ppBtn) ppBtn.textContent = '▶️ 재생';
        if (typeof updatePlayPauseUI === 'function') updatePlayPauseUI();
        renderPreviewCutPinBar();
        if (typeof arToast === 'function') arToast(`${target + 1}컷 편집 모드 · 요소를 클릭해 수정하거나 상단에서 추가하세요`, true);
      };
      const previewEditEntryEl = document.getElementById('previewEditEntry');
      const dismissLongPressTip = (immediate = false) => {
        if (!previewEditEntryEl || previewEditEntryEl.classList.contains('ar-tip-dismissed')) return;
        try { localStorage.setItem('ar_longpress_tip_seen', '1'); } catch (_) {}
        if (immediate) {
          previewEditEntryEl.classList.add('ar-tip-dismissed');
          return;
        }
        previewEditEntryEl.classList.add('ar-tip-fading');
        setTimeout(() => previewEditEntryEl.classList.add('ar-tip-dismissed'), 420);
      };
      if (previewEditEntryEl) {
        let seenTip = false;
        try { seenTip = localStorage.getItem('ar_longpress_tip_seen') === '1'; } catch (_) {}
        if (seenTip) {
          previewEditEntryEl.classList.add('ar-tip-dismissed');
        } else {
          // 첫 방문 시 미리보기 진입 후 3.5초만 은은하게 보여 주고 자동으로 사라짐
          let tipScheduled = false;
          const scheduleFadeWhenVisible = () => {
            if (tipScheduled || previewEditEntryEl.classList.contains('ar-tip-dismissed')) return;
            const rect = previewEditEntryEl.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              tipScheduled = true;
              setTimeout(() => dismissLongPressTip(false), 3500);
            } else {
              setTimeout(scheduleFadeWhenVisible, 600);
            }
          };
          setTimeout(scheduleFadeWhenVisible, 500);
        }
        previewEditEntryEl.addEventListener('click', event => {
          event.stopPropagation();
          dismissLongPressTip(true);
          enterCutEdit();
        });
      }

      const onPointerDown = (ev) => {
        if (ev.button && ev.button !== 0) return;
        const vp = document.getElementById('previewViewport');
        if (!vp || !vp.contains(ev.target)) return;
        // HUD 버튼, 인풋, 드로잉 캔버스 위는 제외
        if (ev.target.closest('button, input, textarea, select, #igEditorHud, #igSheetBackdrop, #igTextComposeOverlay, #igDrawOverlay, #presetHandle, #arInlineEditBar, #cutEditorPanel, #cutPhotoReplaceModal')) {
          return;
        }
        const pt = ev.touches ? ev.touches[0] : ev;
        startX = pt.clientX;
        startY = pt.clientY;
        clearPress();

        const rect = vp.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const relX = pt.clientX - rect.left;
        const relY = pt.clientY - rect.top;

        vp.classList.add('ar-longpress-holding');
        ringEl = document.createElement('div');
        ringEl.className = 'ar-longpress-ring pointer-events-none';
        ringEl.style.left = `${relX}px`;
        ringEl.style.top = `${relY}px`;
        ringEl.innerHTML = `<div class="ar-longpress-ripple"></div>`;
        vp.appendChild(ringEl);

        timer = setTimeout(() => {
          timer = null;
          vp.classList.remove('ar-longpress-holding');
          if (ringEl && ringEl.parentNode) ringEl.parentNode.removeChild(ringEl);
          ringEl = null;

          dismissLongPressTip(true);
          enterCutEdit();
        }, 380);
      };

      const onPointerMove = (ev) => {
        if (!timer) return;
        const pt = ev.touches ? ev.touches[0] : ev;
        if (Math.hypot(pt.clientX - startX, pt.clientY - startY) > 8) {
          clearPress();
        }
      };

      window.addEventListener('mousedown', onPointerDown, true);
      window.addEventListener('mousemove', onPointerMove, true);
      window.addEventListener('mouseup', clearPress, true);
      window.addEventListener('touchstart', onPointerDown, { capture: true, passive: true });
      window.addEventListener('touchmove', onPointerMove, { capture: true, passive: true });
      window.addEventListener('touchend', clearPress, true);
      window.addEventListener('touchcancel', clearPress, true);
    })();

    // ============================================================================
    // ★ 컷 편집 — 미리보기 창 위/밑에서 올라오는 바텀시트 모달 (#cutEditorPanel & #cutPhotoReplaceModal)
    // ============================================================================
    function ensureCutEditorPanelDOM() {
      let panel = document.getElementById('cutEditorPanel');
      const vp = document.getElementById('previewViewport');
      // 편집창은 영상을 덮지 않도록 영상 틀 바로 아래에 둠 (인스타 편집처럼 화면은 깨끗하게)
      const dock = document.body.classList.contains('ar-work-docked') && document.getElementById('studioWorkflowColumn');
      const place=el=>{
        if (dock || !vp) (dock || document.body).append(el);
        else vp.insertAdjacentElement('afterend',el);
      };
      if (panel) {
        if (dock ? panel.parentElement !== dock : vp && panel.previousElementSibling !== vp) place(panel);
        panel.className = panel.classList.contains('hidden')
          ? 'hidden ar-preview-sheet-backdrop'
          : 'ar-preview-sheet-backdrop';
        return panel;
      }
      panel = document.createElement('div');
      panel.id = 'cutEditorPanel';
      panel.className = 'hidden ar-preview-sheet-backdrop';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'false');
      panel.setAttribute('aria-label', '컷 요소별 편집 시트');
      panel.addEventListener('click', (ev) => {
        if (ev.target === panel) closeCutEditor();
      });
      panel.addEventListener('mousedown', (ev) => ev.stopPropagation());
      panel.addEventListener('touchstart', (ev) => ev.stopPropagation(), { passive: true });
      place(panel);
      arWatchEditSheet(panel);
      return panel;
    }

    function openCutEditor(cutIdx, elKey) {
      arShowStudioServices(false);
      arPauseForStudioEdit();
      if (typeof closePresetDrawer === 'function') closePresetDrawer();
      const n = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      const targetIdx = typeof cutIdx === 'number' && cutIdx >= 0 ? Math.min(n - 1, cutIdx) : (window.__arPinnedCut >= 0 ? window.__arPinnedCut : 0);
      window.__arInlineEditActive = false;
      const inlineBar = document.getElementById('arInlineEditBar');
      if (inlineBar) inlineBar.classList.add('hidden');
      const vpEl = document.getElementById('previewViewport');
      if (vpEl) vpEl.classList.remove('ar-inline-edit-active', 'ar-longpress-holding');
      if (!window.__arCutEditorOpen && arUsesWorkflowSheet()) arToggleSheet(false);
      window.__arCutEditorOpen = true;
      if (elKey) {
        window.__arActiveCutElKey = elKey;
        if (elKey.startsWith('overlay:')) {
          window.__arSelectedOverlayIdx = Number(elKey.split(':')[1]);
        } else {
          window.__arSelectedOverlayIdx = -1;
        }
      } else if (!window.__arActiveCutElKey) {
        window.__arActiveCutElKey = 'caption';
      }
      if (window.__arPinnedCut !== targetIdx) {
        window.__arPinnedCut = targetIdx;
        isPlaying = false;
        const ppBtn = document.getElementById('playPauseBtn');
        if (ppBtn) ppBtn.textContent = '▶️ 재생';
        if (typeof updatePlayPauseUI === 'function') updatePlayPauseUI();
        const mainDur = getMainDuration();
        const cutDur = mainDur / n;
        const seekT = targetIdx * cutDur + Math.min(0.55, cutDur * 0.35);
        if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(seekT);
      } else if (window.__timelines && window.__timelines.main) {
        window.__timelines.main.seek(window.__timelines.main.currentTime);
      }
      renderPreviewCutPinBar();
    }

    function syncPreviewViewportFocusShift() {
      const canvas = document.getElementById('reelCanvas');
      const overlayLayer = document.getElementById('cutOverlayEditorLayer');
      if (!canvas) return;
      // 캔버스를 위로 밀어 올려 잘리는 현상을 막기 위해 항상 원위치 유지
      canvas.style.transition = '';
      canvas.style.transform = '';
      if (overlayLayer) {
        overlayLayer.style.transition = '';
        overlayLayer.style.transform = '';
      }
    }

    function closeCutEditor() {
      window.__arCutEditorOpen = false;
      const panel = document.getElementById('cutEditorPanel');
      if (panel) panel.classList.add('hidden');
      if(document.body.classList.contains('ar-work-docked'))togglePinPreviewCut(-1);
      syncPreviewViewportFocusShift();
      renderCutOverlayEditorLayer();
    }

    function selectCutEditorElement(elKey) {
      const cutIdx = window.__arPinnedCut;
      if (typeof cutIdx !== 'number' || cutIdx < 0) return;
      window.__arActiveCutElKey = elKey || 'caption';
      if (elKey && elKey.startsWith('overlay:')) {
        window.__arSelectedOverlayIdx = Number(elKey.split(':')[1]);
      } else {
        window.__arSelectedOverlayIdx = -1;
      }
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderIgEditorHud();
      renderCutOverlayEditorLayer();
      renderCutEditorPanel();
      if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
    }

    function toggleDirectCanvasSelectMode() {
      window.__arDirectCanvasMode = !window.__arDirectCanvasMode;
      renderCutOverlayEditorLayer();
      renderCutEditorPanel();
      if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
    }

    function updateCutCaptionDirect(cutIdx, val) {
      if (typeof cutIdx !== 'number' || cutIdx < 0) return;
      if (!Array.isArray(campaign.cutCaptions)) campaign.cutCaptions = [];
      const changed = campaign.cutCaptions[cutIdx] !== String(val ?? '');
      campaign.cutCaptions[cutIdx] = String(val ?? '');
      if (changed && arActiveMemeDialogue()) {
        arSyncEditedMemeDialogue(cutIdx);
        arResetAndRebuildNarration();
      }
      const s2Input = document.getElementById(`s2CutCap_${cutIdx}`);
      if (s2Input && s2Input.value !== campaign.cutCaptions[cutIdx]) {
        s2Input.value = campaign.cutCaptions[cutIdx];
      }
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
    }

    let _arPhotoMotionPreviewRaf = 0;
    function setCutPhotoMotion(cutIdx, prop, val) {
      if (typeof cutIdx !== 'number' || cutIdx < 0) return;
      const ov = getCutElementOverride(cutIdx);
      if (!ov || !ov.photo) return;
      ov.photo[prop] = val;
      if (typeof renderCutEditorPanel === 'function') renderCutEditorPanel();
      if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
      // 선택한 사진 등장 / 카메라 움직임을 현재 컷 시작점부터 0.9초간 즉시 미리보기 재생
      if (_arPhotoMotionPreviewRaf) cancelAnimationFrame(_arPhotoMotionPreviewRaf);
      const tl = window.__timelines && window.__timelines.main;
      if (!tl) return;
      const totalC = typeof getTargetCutCount === 'function' ? Math.max(1, getTargetCutCount()) : 4;
      const mainD = typeof getMainDuration === 'function' ? Math.max(1, getMainDuration()) : Math.max(1, (tl.duration || 12) - 3);
      const cutD = mainD / totalC;
      const startT = cutIdx * cutD;
      const previewDur = Math.min(prop === 'cam' ? 1.8 : 1.15, Math.max(0.75, cutD - 0.1));
      const t0 = performance.now();
      const step = (now) => {
        const elapsed = (now - t0) / 1000;
        if (elapsed < previewDur) {
          tl.seek(startT + elapsed);
          _arPhotoMotionPreviewRaf = requestAnimationFrame(step);
        } else {
          tl.seek(startT + Math.min(cutD * 0.55, previewDur));
          _arPhotoMotionPreviewRaf = 0;
        }
      };
      _arPhotoMotionPreviewRaf = requestAnimationFrame(step);
    }
    function applyCutPhotoMotionToAll(srcCutIdx) {
      const src = getCutElementOverride(srcCutIdx);
      if (!src || !src.photo) return;
      const totalC = typeof getTargetCutCount === 'function' ? Math.max(1, getTargetCutCount()) : 4;
      for (let i = 0; i < totalC; i++) {
        const ov = getCutElementOverride(i);
        if (ov && ov.photo) {
          ov.photo.entrance = src.photo.entrance ?? 'auto';
          ov.photo.cam = src.photo.cam || 'auto';
        }
      }
      if (typeof arToast === 'function') arToast('선택한 사진·카메라 움직임을 전체 컷에 적용했어요');
      if (typeof renderCutEditorPanel === 'function') renderCutEditorPanel();
      if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
    }
    if (typeof window !== 'undefined') {
      window.setCutPhotoMotion = setCutPhotoMotion;
      window.applyCutPhotoMotionToAll = applyCutPhotoMotionToAll;
    }

    function updateCutElementOverride(cutIdx, elKey, prop, val, rerenderPanel) {
      if (typeof cutIdx !== 'number' || cutIdx < 0) return;
      const ov = getCutElementOverride(cutIdx);
      const target = ov[elKey];
      if (!target) return;
      if (prop === 'x' || prop === 'y') {
        target[prop] = Math.max(0.04, Math.min(0.96, Number(val) || 0.5));
        target.customPos = true;
      } else if (prop === 'scale') {
        target.scale = Math.max(0.5, Math.min(2.4, Number(val) || 1));
      } else if (prop === 'panX' || prop === 'panY') {
        target[prop] = Math.max(-0.5, Math.min(0.5, Number(val) || 0));
      } else if (prop === 'hidden') {
        target.hidden = !!val;
      } else {
        target[prop] = val;
        if (prop === 'font' && val && typeof kitEnsureFont === 'function') kitEnsureFont(val);
      }
      syncCutInspectorLiveValues(cutIdx, elKey);
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderCutOverlayEditorLayer();
      syncPreviewViewportFocusShift();
      if (rerenderPanel) renderPreviewCutPinBar();
    }

    function alignCutElement(cutIdx, elKey, alignVal) {
      if (typeof cutIdx !== 'number' || cutIdx < 0) return;
      const ov = getCutElementOverride(cutIdx);
      const target = ov[elKey];
      if (!target) return;
      const cv = document.getElementById('pv') || document.querySelector('canvas');
      const W = (cv && cv.width) || 540;
      const H = (cv && cv.height) || 960;
      const curBox = window.__arLastRenderedBoxes && window.__arLastRenderedBoxes[cutIdx] && window.__arLastRenderedBoxes[cutIdx][elKey];
      // Preserve current vertical position when first enabling customPos so alignment never jumps vertically
      if (!target.customPos && curBox && typeof curBox.cy === 'number') {
        target.y = Math.max(0.06, Math.min(0.94, curBox.cy / H));
      }
      const boxW = curBox && curBox.w ? curBox.w : W * 0.6;
      const halfNorm = Math.min(0.42, (boxW / 2) / W);
      const padNorm = 24 / W;
      let nextX = 0.5;
      if (alignVal === 'left') nextX = Math.max(0.08, Math.min(0.46, halfNorm + padNorm));
      else if (alignVal === 'right') nextX = Math.min(0.92, Math.max(0.54, 1 - halfNorm - padNorm));
      target.align = alignVal;
      target.x = nextX;
      target.customPos = true;
      syncCutInspectorLiveValues(cutIdx, elKey);
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderCutOverlayEditorLayer();
      renderPreviewCutPinBar();
    }

    function resetCutElementOverride(cutIdx, elKey) {
      if (typeof cutIdx !== 'number' || cutIdx < 0) return;
      const def = createDefaultCutElementOverride();
      const ov = getCutElementOverride(cutIdx);
      if (!elKey || elKey === 'all') {
        cutElementOverrides[cutIdx] = def;
        if (Array.isArray(campaign.cutFilters)) campaign.cutFilters[cutIdx] = 'none';
        if (Array.isArray(campaign.cutDecos)) campaign.cutDecos[cutIdx] = 'none';
        if (Array.isArray(campaign.cutFrames)) campaign.cutFrames[cutIdx] = '';
        if (Array.isArray(campaign.cutTransitions)) campaign.cutTransitions[cutIdx] = 'default';
        if (Array.isArray(campaign.scenePlan) && campaign.scenePlan[cutIdx]) {
          delete campaign.scenePlan[cutIdx].customLayout;
          delete campaign.scenePlan[cutIdx].customCap;
        }
      } else if (elKey === 'transition') {
        if (Array.isArray(campaign.cutTransitions)) campaign.cutTransitions[cutIdx] = 'default';
      } else if (def[elKey]) {
        ov[elKey] = def[elKey];
        if (elKey === 'photo') {
          if (Array.isArray(campaign.cutFilters)) campaign.cutFilters[cutIdx] = 'none';
          if (Array.isArray(campaign.scenePlan) && campaign.scenePlan[cutIdx]) {
            delete campaign.scenePlan[cutIdx].customLayout;
          }
        }
      }
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }

    function setCutCustomLayout(cutIdx, layoutId) {
      if (typeof cutIdx !== 'number' || cutIdx < 0) return;
      if (!Array.isArray(campaign.scenePlan)) campaign.scenePlan = [];
      if (!campaign.scenePlan[cutIdx]) campaign.scenePlan[cutIdx] = {};
      if (!layoutId) {
        delete campaign.scenePlan[cutIdx].customLayout;
      } else {
        campaign.scenePlan[cutIdx].customLayout = layoutId;
      }
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }

    function updateSelectedOverlayProp(cutIdx, ovIdx, prop, val, rerenderPanel) {
      const list = getCutOverlayList(cutIdx);
      const it = list[ovIdx];
      if (!it) return;
      if (prop === 'x' || prop === 'y') {
        it[prop] = Math.max(0.06, Math.min(0.94, Number(val) || 0.5));
      } else if (prop === 'scale') {
        it.scale = Math.max(0.45, Math.min(2.5, Number(val) || 1));
      } else if (prop === 'rot') {
        it.rot = Math.max(-45, Math.min(45, Number(val) || 0));
      } else if (prop === 'text') {
        if (it.type === 'sticker' && it.variant === 'widget') it.customText = String(val ?? '');
        else it.text = String(val ?? '');
      } else {
        it[prop] = val;
        if (prop === 'font' && val && typeof kitEnsureFont === 'function') kitEnsureFont(val);
      }
      saveCutOverlays();
      syncCutInspectorLiveValues(cutIdx, `overlay:${ovIdx}`);
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderCutOverlayEditorLayer();
      renderIgEditorHud();
      if (rerenderPanel) {
        renderCutEditorPanel();
        if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
      }
    }

    function syncCutInspectorLiveValues(cutIdx, elKey) {
      const ov = getCutElementOverride(cutIdx);
      const setVal = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
      };
      const setInput = (id, val) => {
        const el = document.getElementById(id);
        if (el && document.activeElement !== el) el.value = val;
      };
      if (elKey === 'caption' || elKey === 'badge' || elKey === 'price' || elKey === 'chip') {
        const t = ov[elKey] || {};
        setVal('arElValX', `${Math.round((typeof t.x === 'number' ? t.x : 0.5) * 100)}%`);
        setVal('arElValY', `${Math.round((typeof t.y === 'number' ? t.y : 0.5) * 100)}%`);
        setVal('arElValScale', `${Math.round((Number(t.scale) || 1) * 100)}%`);
        setInput('arElRangeX', typeof t.x === 'number' ? t.x : 0.5);
        setInput('arElRangeY', typeof t.y === 'number' ? t.y : 0.5);
        setInput('arElRangeScale', Number(t.scale) || 1);
      } else if (elKey === 'photo') {
        const ph = ov.photo || {};
        setVal('arElValPhotoScale', `${Math.round((Number(ph.scale) || 1) * 100)}%`);
        setVal('arElValPanX', `${Math.round((Number(ph.panX) || 0) * 100)}%`);
        setVal('arElValPanY', `${Math.round((Number(ph.panY) || 0) * 100)}%`);
        setInput('arElRangePhotoScale', Number(ph.scale) || 1);
        setInput('arElRangePanX', Number(ph.panX) || 0);
        setInput('arElRangePanY', Number(ph.panY) || 0);
      } else if (elKey && elKey.startsWith('overlay:')) {
        const ii = Number(elKey.split(':')[1]);
        const it = getCutOverlayList(cutIdx)[ii];
        if (it) {
          setVal('arElValOvX', `${Math.round((typeof it.x === 'number' ? it.x : 0.5) * 100)}%`);
          setVal('arElValOvY', `${Math.round((typeof it.y === 'number' ? it.y : 0.5) * 100)}%`);
          setVal('arElValOvScale', `${Math.round((Number(it.scale) || 1) * 100)}%`);
          setVal('arElValOvRot', `${Math.round(Number(it.rot) || 0)}°`);
          setInput('arElRangeOvX', typeof it.x === 'number' ? it.x : 0.5);
          setInput('arElRangeOvY', typeof it.y === 'number' ? it.y : 0.5);
          setInput('arElRangeOvScale', Number(it.scale) || 1);
          setInput('arElRangeOvRot', Number(it.rot) || 0);
        }
      }
    }

    function openCutPhotoReplaceModal(cutIdx) {
      const targetIdx = typeof cutIdx === 'number' && cutIdx >= 0 ? cutIdx : (window.__arPinnedCut >= 0 ? window.__arPinnedCut : 0);
      const vp = document.getElementById('previewViewport');
      const container = vp || document.body;
      let modal = document.getElementById('cutPhotoReplaceModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'cutPhotoReplaceModal';
        modal.className = 'hidden ar-preview-sheet-backdrop';
        modal.style.zIndex = '36';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.addEventListener('click', (ev) => {
          if (ev.target === modal) closeCutPhotoReplaceModal();
        });
        modal.addEventListener('mousedown', (ev) => ev.stopPropagation());
        modal.addEventListener('touchstart', (ev) => ev.stopPropagation(), { passive: true });
        container.appendChild(modal);
      } else if (modal.parentElement !== container) {
        container.appendChild(modal);
      }
      arWatchEditSheet(modal);
      const scenes = typeof getIndScenes === 'function' ? getIndScenes() : [];
      const curSceneIdx = (campaign && Array.isArray(campaign.cutSceneIndices) && typeof campaign.cutSceneIndices[targetIdx] === 'number')
        ? campaign.cutSceneIndices[targetIdx]
        : (targetIdx % Math.max(1, scenes.length));
      const hasCustomMedia = !!(campaign && ((campaign.uploadedPhotos && campaign.uploadedPhotos[targetIdx]) || (campaign.cutVideoUrls && campaign.cutVideoUrls[targetIdx])));

      modal.innerHTML = `
        <div class="ar-preview-bottom-sheet" onclick="event.stopPropagation()">
          <div class="ar-sheet-grabber"></div>
          <div class="flex items-center justify-between text-[12px]">
            <span class="text-white font-semibold">📷 ${targetIdx + 1}컷 사진·영상 교체</span>
            <button type="button" onclick="closeCutPhotoReplaceModal()" class="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] text-white cursor-pointer">닫기 ✕</button>
          </div>
          <!-- 버튼 하나: 누르면 휴대폰이 카메라로 찍을지 사진첩에서 고를지 물어봄 -->
          <label class="flex items-center justify-center gap-2 h-12 rounded-[12px] bg-white text-[#09090b] text-[14px] font-semibold cursor-pointer transition">
            📷 사진·영상 고르기 (카메라 · 사진첩)
            <input type="file" accept="image/*,video/*" class="hidden"
                   onchange="replaceCutMedia(${targetIdx}, event);closeCutPhotoReplaceModal();renderCutEditorPanel();if(typeof renderInlineQuickEditBar==='function')renderInlineQuickEditBar();" />
          </label>
          <button type="button" class="btn-secondary w-full" data-web-photo-search>실사진 검색</button>
          ${hasCustomMedia ? `
            <button type="button" onclick="clearCutUploadedPhoto(${targetIdx})"
                    class="w-full py-1.5 px-2.5 rounded-[10px] border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-[11px] text-[#f87171] font-medium transition">
              ↺ 업로드한 사진 제거하고 기본 장면으로 복원
            </button>
          ` : ''}
          ${scenes.length ? `
            <div class="space-y-1.5 pt-1.5 border-t border-white/10">
              <div class="text-[11px] font-medium text-[#a1a1a6]">🎬 업종 기본 제공 장면에서 선택</div>
              <div class="grid grid-cols-3 gap-1.5 max-h-[155px] overflow-y-auto pr-0.5">
                ${scenes.slice(0, 9).map((sc, si) => {
                  const active = !hasCustomMedia && curSceneIdx === si;
                  const thumb = sc.img || sc.url || '';
                  const title = sc.label || sc.title || `장면 ${si + 1}`;
                  return `
                    <button type="button" onclick="applyCutScenePresetFromModal(${targetIdx}, ${si})"
                            class="group relative rounded-[9px] overflow-hidden border ${active ? 'border-[#4cc38a] ring-1 ring-[#4cc38a]' : 'border-white/15 hover:border-white/40'} bg-black/40 aspect-[16/11] text-left">
                      ${thumb ? `<img src="${escapeCutHtml(thumb)}" alt="" class="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition" />` : ''}
                      <span class="absolute inset-x-0 bottom-0 px-1 py-0.5 bg-black/75 text-[9.5px] text-white truncate">${escapeCutHtml(title)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
      modal.querySelector('[data-web-photo-search]').onclick = () => {
        closeCutPhotoReplaceModal();
        arOpenWebPhotoSearch(targetIdx);
      };
      modal.classList.remove('hidden');
    }

    function closeCutPhotoReplaceModal() {
      const modal = document.getElementById('cutPhotoReplaceModal');
      if (modal) modal.classList.add('hidden');
    }

    function clearCutUploadedPhoto(cutIdx) {
      if (campaign && Array.isArray(campaign.uploadedPhotos)) campaign.uploadedPhotos[cutIdx] = null;
      if (campaign && Array.isArray(campaign.cutVideoUrls)) campaign.cutVideoUrls[cutIdx] = null;
      if (campaign && Array.isArray(campaign.cutVideos)) campaign.cutVideos[cutIdx] = null;
      closeCutPhotoReplaceModal();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      if (typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
      renderPreviewCutPinBar();
    }

    function applyCutScenePresetFromModal(cutIdx, sceneIdx) {
      if (typeof selectCutDefaultScene === 'function') {
        selectCutDefaultScene(cutIdx, sceneIdx);
      } else {
        if (!Array.isArray(campaign.cutSceneIndices)) campaign.cutSceneIndices = [];
        campaign.cutSceneIndices[cutIdx] = sceneIdx;
        if (Array.isArray(campaign.uploadedPhotos)) campaign.uploadedPhotos[cutIdx] = null;
      }
      closeCutPhotoReplaceModal();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }

    function triggerCutPhotoReplace(cutIdx, mode) {
      if (mode === undefined || mode === null) {
        openCutPhotoReplaceModal(cutIdx);
        return;
      }
      const useCamera = mode === true || mode === 'camera';
      const id = useCamera ? 'arCutPhotoCameraInput' : 'arCutPhotoReplaceInput';
      let inp = document.getElementById(id);
      if (!inp) {
        inp = document.createElement('input');
        inp.type = 'file';
        inp.id = id;
        inp.accept = useCamera ? 'image/*' : 'image/*,video/*';
        if (useCamera) inp.setAttribute('capture', 'environment');
        inp.className = 'hidden';
        document.body.appendChild(inp);
      }
      inp.onchange = (ev) => {
        const f = ev.target && ev.target.files && ev.target.files[0];
        if (!f) return;
        if (typeof replaceCutMedia === 'function') {
          replaceCutMedia(cutIdx, ev);
        } else if (typeof handleCutCardFileSelect === 'function') {
          handleCutCardFileSelect(cutIdx, f);
        }
        inp.value = '';
        closeCutPhotoReplaceModal();
        renderCutEditorPanel();
        if (typeof renderInlineQuickEditBar === 'function') renderInlineQuickEditBar();
      };
      inp.click();
    }

    function escapeCutHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function buildElementStyleAndAnimRowsHtml(cutIdx, elKey, obj) {
      const curFont = obj.font || '';
      const curBox = obj.boxStyle || 'default';
      const curAnim = obj.anim || 'default';
      return `
        <div class="ar-el-row">
          <span class="ar-el-label">정렬</span>
          <div class="flex items-center gap-1.5 flex-1 py-0.5">
            <button type="button" onclick="alignCutElement(${cutIdx}, '${elKey}', 'left')"
                    class="ar-el-chip ${obj.align === 'left' ? 'active' : ''}">◀ 좌정렬</button>
            <button type="button" onclick="alignCutElement(${cutIdx}, '${elKey}', 'center')"
                    class="ar-el-chip ${!obj.align || obj.align === 'center' ? 'active' : ''}">◆ 중앙</button>
            <button type="button" onclick="alignCutElement(${cutIdx}, '${elKey}', 'right')"
                    class="ar-el-chip ${obj.align === 'right' ? 'active' : ''}">▶ 우정렬</button>
          </div>
        </div>
        ${arRenderUnifiedFontPickerHtml({
          pickerId: `cut-el-${elKey}`,
          items: CUT_TEXT_FONTS,
          activeId: curFont,
          sampleText: (obj && obj.text) || '',
          fallbackText: '가나다 릴스 자막',
          title: `글꼴 미리보기 (${CUT_TEXT_FONTS.length}종)`,
          freeBadge: true,
          resetExpr: `updateCutElementOverride(${cutIdx}, '${elKey}', 'font', '', true)`,
          resetLabel: '기본 폰트 ↺',
          onSelectExpr: (fid) => `updateCutElementOverride(${cutIdx}, '${elKey}', 'font', '${fid}', true)`
        })}
        <div class="ar-el-row">
          <span class="ar-el-label">카드·박스</span>
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0 py-0.5">
            ${AR_ELEMENT_BOX_STYLES.map((bs) => `
              <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${elKey}', 'boxStyle', '${bs.id}', true)"
                      class="ar-el-chip ${curBox === bs.id ? 'active' : ''}">${bs.label}</button>
            `).join('')}
          </div>
        </div>
        <div class="ar-el-row">
          <span class="ar-el-label">애니메이션</span>
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0 py-0.5">
            ${AR_ELEMENT_ANIMS.map((an) => `
              <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${elKey}', 'anim', '${an.id}', true);previewCutElementAnimation(${cutIdx})"
                      class="ar-el-chip ${curAnim === an.id ? 'active' : ''}">${an.label}</button>
            `).join('')}
          </div>
        </div>
      `;
    }

    function buildStandardElementInspectorHtml(cutIdx, elKey, obj, labelTitle, curTextVal, placeholderTxt, textInputHandler, defaultY) {
      // 인스타 스토리 글자 편집처럼: 문구 → 글꼴 → 색 → 크기 순서. 위치는 화면에서 끌어 옮기고, 숫자 조절은 접어 둠
      const defPos = getDefaultCutElPos(elKey);
      const curX = obj.customPos && typeof obj.x === 'number' ? obj.x : defPos.x;
      const curY = obj.customPos && typeof obj.y === 'number' ? obj.y : (defaultY ?? defPos.y);
      const curFont = obj.font || '';
      const curBox = obj.boxStyle || 'default';
      const curAnim = obj.anim || 'default';
      const sc = Number(obj.scale) || 1;
      return `
        <div class="ig-ins-top">
          <button type="button" onclick="openCanvasDirectTextEdit(${cutIdx}, '${elKey}')" class="ig-pill ig-pill-main">Aa 문구 고치기</button>
          <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${elKey}', 'hidden', ${!obj.hidden}, true)" class="ig-pill ${obj.hidden ? 'off' : ''}">${obj.hidden ? '숨김' : '보임'}</button>
          <button type="button" onclick="arApplyElementStyleToAllCuts(${cutIdx}, '${elKey}')" class="ig-pill" title="이 모양·위치를 모든 컷에 똑같이">모든 컷에 똑같이</button>
        </div>
        ${arRenderUnifiedFontPickerHtml({
          pickerId: `cut-std-${elKey}`,
          items: CUT_TEXT_FONTS,
          activeId: curFont,
          sampleText: curTextVal || '',
          fallbackText: '가나다 릴스 자막',
          title: `글꼴 미리보기 (${CUT_TEXT_FONTS.length}종)`,
          freeBadge: true,
          resetExpr: `updateCutElementOverride(${cutIdx}, '${elKey}', 'font', '', true)`,
          resetLabel: '기본 ↺',
          onSelectExpr: (fid) => `updateCutElementOverride(${cutIdx}, '${elKey}', 'font', '${fid}', true)`
        })}
        <div class="ig-ins-colors no-scrollbar">
          <button type="button" onclick="updateCutElementOverride(${cutIdx}, '${elKey}', 'color', '', true)" class="ig-dot ig-dot-auto ${!obj.color ? 'on' : ''}" aria-label="디자인 기본색"></button>
          ${CUT_TEXT_COLORS.map((col) => `<button type="button" onclick="updateCutElementOverride(${cutIdx}, '${elKey}', 'color', '${col}', true)" class="ig-dot ${obj.color === col ? 'on' : ''}" style="background:${col}" aria-label="색상 ${col}"></button>`).join('')}
        </div>
        <div class="ig-ins-size">
          <span>가</span>
          <input id="arElRangeScale" type="range" min="0.55" max="1.9" step="0.05" value="${sc}" oninput="updateCutElementOverride(${cutIdx}, '${elKey}', 'scale', this.value, false)" />
          <span class="big">가</span>
          <span id="arElValScale" class="ar-el-val">${Math.round(sc * 100)}%</span>
        </div>
        <div class="ig-ins-row no-scrollbar">
          <button type="button" onclick="alignCutElement(${cutIdx}, '${elKey}', 'left')" class="ig-chip ${obj.align === 'left' ? 'on' : ''}" aria-label="왼쪽 정렬">⇤</button>
          <button type="button" onclick="alignCutElement(${cutIdx}, '${elKey}', 'center')" class="ig-chip ${!obj.align || obj.align === 'center' ? 'on' : ''}" aria-label="가운데 정렬">↔</button>
          <button type="button" onclick="alignCutElement(${cutIdx}, '${elKey}', 'right')" class="ig-chip ${obj.align === 'right' ? 'on' : ''}" aria-label="오른쪽 정렬">⇥</button>
          <span class="ig-sep"></span>
          ${AR_ELEMENT_BOX_STYLES.map((bs) => `<button type="button" onclick="updateCutElementOverride(${cutIdx}, '${elKey}', 'boxStyle', '${bs.id}', true)" class="ig-chip ${curBox === bs.id ? 'on' : ''}">${bs.label}</button>`).join('')}
        </div>
        <div class="ig-ins-row no-scrollbar">
          <span class="ig-row-label">움직임</span>
          ${AR_ELEMENT_ANIMS.map((an) => `<button type="button" onclick="updateCutElementOverride(${cutIdx}, '${elKey}', 'anim', '${an.id}', true);previewCutElementAnimation(${cutIdx})" class="ig-chip ${curAnim === an.id ? 'on' : ''}">${an.label}</button>`).join('')}
        </div>
        <details class="ig-ins-more">
          <summary>위치 숫자로 맞추기 · 초기화</summary>
          <div class="ar-el-row">
            <span class="ar-el-label">가로</span>
            <input id="arElRangeX" type="range" min="0.06" max="0.94" step="0.01" value="${curX}" oninput="updateCutElementOverride(${cutIdx}, '${elKey}', 'x', this.value, false)" class="flex-1" />
            <span id="arElValX" class="ar-el-val">${Math.round(curX * 100)}%</span>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">세로</span>
            <input id="arElRangeY" type="range" min="0.05" max="0.95" step="0.01" value="${curY}" oninput="updateCutElementOverride(${cutIdx}, '${elKey}', 'y', this.value, false)" class="flex-1" />
            <span id="arElValY" class="ar-el-val">${Math.round(curY * 100)}%</span>
          </div>
          <button type="button" onclick="resetCutElementOverride(${cutIdx}, '${elKey}')" class="ig-pill">이 요소 처음대로</button>
        </details>
      `;
    }

    // ★ 지금 컷에서 바꾼 요소 모양·위치를 모든 컷에 똑같이 (문구는 컷마다 그대로)
    function arApplyElementStyleToAllCuts(cutIdx, elKey) {
      const src = getCutElementOverride(cutIdx)[elKey];
      if (!src) return;
      const keys = ['x', 'y', 'scale', 'color', 'bgColor', 'font', 'boxStyle', 'anim', 'hidden', 'customPos', 'align'];
      const n = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      for (let i = 0; i < n; i++) {
        if (i === cutIdx) continue;
        const dst = getCutElementOverride(i)[elKey];
        keys.forEach((k) => { if (k in src) dst[k] = src[k]; else delete dst[k]; });
      }
      if (typeof arToast === 'function') arToast(`${n}개 컷에 같은 모양을 적용했어요.`);
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderCutEditorPanel();
    }

    // ★ 컷 순서 바꾸기 · 복사 · 빼기 · 길이
    const AR_PER_CUT_KEYS = ['cutCaptions', 'ttsLines', 'scenePlan', 'cutMotions', 'cutDecos', 'cutFilters', 'cutFrames', 'cutOverlays', 'cutStrokes', 'cutTransitions', 'cutVideoUrls', 'cutVideos', 'cutSceneIndices', 'cutLenScale'];
    function arPerCutArrays() {
      const n = getTargetCutCount();
      if (!Array.isArray(cutElementOverrides)) cutElementOverrides = [];
      const list = AR_PER_CUT_KEYS.map((k) => {
        if (!Array.isArray(campaign[k])) campaign[k] = [];
        return campaign[k];
      });
      list.push(cutElementOverrides);
      list.forEach((arr) => { if (arr.length < n) arr.length = n; });
      return list;
    }
    function arAfterCutStructureChange(focusIdx, openEditor = true) {
      window.cutElementOverrides = cutElementOverrides;
      campaign.cutElementOverrides = cutElementOverrides;
      if (typeof applyVideoDurations === 'function') applyVideoDurations();
      if (typeof renderDynamicCutCardsUI === 'function') renderDynamicCutCardsUI();
      if (typeof arResetAndRebuildNarration === 'function') arResetAndRebuildNarration();
      if (typeof saveAiScriptPrefs === 'function') saveAiScriptPrefs();
      window.__arPinnedCut = focusIdx;
      if (typeof renderPreviewCutPinBar === 'function') renderPreviewCutPinBar();
      if (typeof seekToTime === 'function' && typeof getCutStart === 'function') seekToTime(getCutStart(focusIdx) + 0.1);
      if (openEditor) openCutEditor(focusIdx, window.__arActiveCutElKey || 'caption');
    }
    function arMoveCutTo(i, j, openEditor = true) {
      const n = getTargetCutCount();
      if (i === j || i < 0 || j < 0 || i >= n || j >= n || arExportBusy) return;
      const order=storyCutMoveOrder(i,j,n);
      if (!order) { storyMovePhoto(i,j); return; }
      const focus=order.indexOf(i);
      const arrays = arPerCutArrays();
      const photos = campaign.uploadedPhotos || [];
      for (let k=0;k<n;k++) {
        if(order[k]===k) continue;
        const plan = campaign.scenePlan[k] ||= {};
        if (photos.length) {
          if (!photos[plan.photoIdx]) plan.photoIdx = arDefaultCutPhotoIndex(k, photos.length, n);
          plan.photoManual = true;
        }
      }
      if (Array.isArray(campaign.cutDesigns)) arrays.push(campaign.cutDesigns);
      if (arActiveMemeDialogue() && Array.isArray(window.__arCurrentMemeItem.cuts)) arrays.push(window.__arCurrentMemeItem.cuts);
      for (const arr of arrays) arr.splice(0,n,...order.map(k=>arr[k]));
      for (let k=0;k<n;k++) (campaign.scenePlan[k] ||= {}).cut=k+1;
      arPendingExport = null;
      window.lastRecordedVideoBlob = null;
      if (window.lastRecordedVideoUrl) URL.revokeObjectURL(window.lastRecordedVideoUrl);
      window.lastRecordedVideoUrl = null;
      storyReorderAudio(order);
      arAfterCutStructureChange(focus, openEditor);
      document.getElementById('cutMediaCardsContainer')?.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function arMoveCut(i, dir) {
      arMoveCutTo(i, i + dir);
    }
    function arDuplicateCut(i) {
      const n = getTargetCutCount();
      if (n >= 10) { if (typeof arToast === 'function') arToast('컷은 10개까지 만들 수 있어요.'); return; }
      arPerCutArrays().forEach((arr) => {
        const v = arr[i];
        arr.splice(i + 1, 0, v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);
      });
      campaign.cutCountOverride = n + 1;
      arAfterCutStructureChange(i + 1);
    }
    function arDeleteCut(i) {
      const n = getTargetCutCount();
      if (n <= 2) { if (typeof arToast === 'function') arToast('컷은 2개 이상 있어야 해요.'); return; }
      arPerCutArrays().forEach((arr) => { arr.splice(i, 1); });
      campaign.cutCountOverride = n - 1;
      arAfterCutStructureChange(Math.min(i, n - 2));
    }
    function arNudgeCutLength(i, delta) {
      const lens = getCutLengths();
      if (!Array.isArray(campaign.cutLenScale)) campaign.cutLenScale = [];
      const curK = Number(campaign.cutLenScale[i]) || 1;
      const base = (lens[i] || 3) / curK;
      const want = campaign.isPhotoCollageMode ? Math.max(.2, Math.min(60, (lens[i] || 3) + delta)) : Math.max(1, Math.min(8, (lens[i] || 3) + delta));
      campaign.cutLenScale[i] = campaign.isPhotoCollageMode ? want / base : Math.max(0.3, Math.min(4, want / base));
      if (typeof applyVideoDurations === 'function') applyVideoDurations();
      if (typeof seekToTime === 'function') seekToTime(getCutStart(i) + 0.1);
      renderCutEditorPanel();
    }

    function renderCutEditorPanel() {
      const panel = ensureCutEditorPanelDOM();
      if (!panel) return;
      const cutIdx = window.__arPinnedCut;
      if (!window.__arCutEditorOpen || typeof cutIdx !== 'number' || cutIdx < 0) {
        panel.classList.add('hidden');
        panel.innerHTML = '';
        syncPreviewViewportFocusShift();
        return;
      }
      panel.classList.remove('hidden');

      const totalCuts = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      const ov = getCutElementOverride(cutIdx);
      const overlays = getCutOverlayList(cutIdx);
      const curDeco = (campaign.cutDecos && campaign.cutDecos[cutIdx]) || 'none';
      const curFilter = (campaign.cutFilters && campaign.cutFilters[cutIdx]) || 'none';
      const curFrame = (campaign.cutFrames && campaign.cutFrames[cutIdx]) || '';
      const curTrans = (campaign.cutTransitions && campaign.cutTransitions[cutIdx]) || 'default';
      const curLayout = (campaign.scenePlan && campaign.scenePlan[cutIdx] && campaign.scenePlan[cutIdx].customLayout) || '';
      const design = typeof getActiveDesign === 'function' ? getActiveDesign() : {};

      let activeKey = window.__arActiveCutElKey || 'caption';
      if (window.__arSelectedOverlayIdx >= 0 && overlays[window.__arSelectedOverlayIdx]) {
        activeKey = `overlay:${window.__arSelectedOverlayIdx}`;
        window.__arActiveCutElKey = activeKey;
      } else if (activeKey.startsWith('overlay:')) {
        const idxCheck = Number(activeKey.split(':')[1]);
        if (!overlays[idxCheck]) {
          activeKey = 'caption';
          window.__arActiveCutElKey = 'caption';
        }
      }
      syncPreviewViewportFocusShift();

      const cutSwitchHtml = Array.from({ length: totalCuts }, (_, i) => {
        const on = i === cutIdx;
        const mod = hasAnyCutElementOverride(i);
        return `<button type="button" onclick="openCutEditor(${i}, '${activeKey}')"
                        class="px-2.5 py-1 rounded-[8px] text-[11px] font-semibold border transition shrink-0 ${on ? 'bg-white text-[#09090b] border-white' : mod ? 'bg-[#facc15]/15 border-[#facc15]/50 text-[#fde047]' : 'bg-white/5 border-white/10 text-[#a1a1a6] hover:text-white'}">${i + 1}컷${mod ? '✦' : ''}</button>`;
      }).join('');

      const baseChips = [
        { key: 'caption',    label: '자막',     hidden: !!ov.caption.hidden, mod: isCutElementModified(cutIdx, 'caption') },
        { key: 'chip',       label: '아래 이름', hidden: !!ov.chip.hidden,    mod: isCutElementModified(cutIdx, 'chip') },
        { key: 'photo',      label: '사진',     hidden: false,               mod: isCutElementModified(cutIdx, 'photo') },
        { key: 'transition', label: '전환',     hidden: false,               mod: isCutElementModified(cutIdx, 'transition') },
        { key: 'deco',       label: '꾸밈',     hidden: false,               mod: isCutElementModified(cutIdx, 'deco') },
        { key: 'badge',      label: '위 라벨',  hidden: !!ov.badge.hidden,   mod: isCutElementModified(cutIdx, 'badge') },
        { key: 'price',      label: '혜택',     hidden: !!ov.price.hidden,   mod: isCutElementModified(cutIdx, 'price') }
      ];

      const overlayChipsHtml = overlays.map((it, ii) => {
        const key = `overlay:${ii}`;
        const on = activeKey === key;
        const shortTxt = it.type === 'text'
          ? `🔤 ${escapeCutHtml(String(it.text || '텍스트').slice(0, 8))}`
          : it.style === 'photo'
            ? `📷 사진스티커 #${ii + 1}`
            : `⭐ ${escapeCutHtml(String(it.text || it.key || `스티커 #${ii + 1}`).slice(0, 8))}`;
        return `<button type="button" onclick="selectCutEditorElement('${key}')" aria-selected="${on ? 'true' : 'false'}" class="ar-el-chip modified ${on ? 'active' : ''}">${shortTxt}</button>`;
      }).join('');

      // 지금 디자인에 실제로 그려지는 요소만 보여 줌 (없는 요소를 골라도 아무 변화가 없어 헷갈렸음)
      const drawn = (window.__arLastRenderedBoxes && window.__arLastRenderedBoxes[cutIdx]) || null;
      const presentChips = baseChips.filter((ch) => {
        if (ch.key !== 'badge' && ch.key !== 'price') return true;
        if (ch.key === activeKey || ch.mod) return true;
        return !drawn || !!drawn[ch.key];
      });
      const chipsHtml = presentChips.map((ch) => {
        const on = activeKey === ch.key;
        const cls = [
          'ar-el-chip',
          on ? 'active' : '',
          ch.mod ? 'modified' : '',
          ch.hidden ? 'is-hidden' : ''
        ].filter(Boolean).join(' ');
        return `<button type="button" onclick="selectCutEditorElement('${ch.key}')" aria-selected="${on ? 'true' : 'false'}" class="${cls}">${ch.label}</button>`;
      }).join('') + overlayChipsHtml;

      let inspectorHtml = '';
      if (activeKey === 'caption') {
        const curCap = (campaign.cutCaptions && campaign.cutCaptions[cutIdx]) || '';
        inspectorHtml = buildStandardElementInspectorHtml(
          cutIdx,
          'caption',
          ov.caption,
          '컷 자막',
          curCap,
          `${cutIdx + 1}컷 자막을 입력하세요`,
          `updateCutCaptionDirect(${cutIdx}, this.value)`,
          0.72
        );
      } else if (activeKey === 'badge') {
        const detectedLabel = (window.__arLastDetectedBadgeText && window.__arLastDetectedBadgeText[cutIdx]) || (design && design.label) || '상단 라벨';
        inspectorHtml = buildStandardElementInspectorHtml(
          cutIdx,
          'badge',
          ov.badge,
          '상단 라벨',
          ov.badge.text || '',
          `기본: ${detectedLabel}`,
          `updateCutElementOverride(${cutIdx}, 'badge', 'text', this.value, false)`,
          0.08
        );
      } else if (activeKey === 'price') {
        const defPrice = (typeof arPriceTag === 'function' ? arPriceTag() : '') || (campaign && campaign.discount) || '혜택 강조 문구';
        inspectorHtml = buildStandardElementInspectorHtml(
          cutIdx,
          'price',
          ov.price,
          '혜택 문구',
          ov.price.text || '',
          `기본: ${defPrice}`,
          `updateCutElementOverride(${cutIdx}, 'price', 'text', this.value, false)`,
          0.56
        );
      } else if (activeKey === 'chip') {
        const dObj = typeof getActiveDealer === 'function' ? getActiveDealer() : {};
        const defChip = `${dObj.name || ''} ${dObj.title || dObj.branch || ''}`.trim() || '매장·프로필 바';
        inspectorHtml = buildStandardElementInspectorHtml(
          cutIdx,
          'chip',
          ov.chip,
          '프로필·상호',
          ov.chip.text || '',
          `기본: ${defChip}`,
          `updateCutElementOverride(${cutIdx}, 'chip', 'text', this.value, false)`,
          0.92
        );
      } else if (activeKey === 'photo') {
        const ph = ov.photo;
        inspectorHtml = `
          <div class="ar-el-row flex-wrap">
            <!-- 버튼 하나: 누르면 휴대폰이 카메라 / 갤러리 중 고르게 해 줌 -->
            <label class="ig-pill ig-pill-main cursor-pointer" style="display:inline-flex;align-items:center;">
              📷 사진·영상 바꾸기
              <input type="file" accept="image/*,video/*" class="hidden" onchange="replaceCutMedia(${cutIdx}, event);renderCutEditorPanel();if(typeof renderInlineQuickEditBar==='function')renderInlineQuickEditBar();" />
            </label>
            ${arCollageCanEditSlots(cutIdx) ? `<button type="button" onclick="closeCutEditor();arOpenPhotoCollageModal(${cutIdx});" class="ig-pill ig-pill-main">🧩 콜라주 칸별 맞추기</button>` : ''}
            <button type="button" onclick="resetCutElementOverride(${cutIdx}, 'photo')" class="ar-el-badge muted ml-auto">↺ 초기화</button>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">확대</span>
            <input id="arElRangePhotoScale" type="range" min="0.8" max="2.4" step="0.05" value="${Number(ph.scale) || 1}"
                   oninput="updateCutElementOverride(${cutIdx}, 'photo', 'scale', this.value, false)" class="flex-1" />
            <span id="arElValPhotoScale" class="ar-el-val">${Math.round((Number(ph.scale) || 1) * 100)}%</span>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">좌우 이동</span>
            <input id="arElRangePanX" type="range" min="-0.5" max="0.5" step="0.02" value="${Number(ph.panX) || 0}"
                   oninput="updateCutElementOverride(${cutIdx}, 'photo', 'panX', this.value, false)" class="flex-1" />
            <span id="arElValPanX" class="ar-el-val">${Math.round((Number(ph.panX) || 0) * 100)}%</span>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">상하 이동</span>
            <input id="arElRangePanY" type="range" min="-0.5" max="0.5" step="0.02" value="${Number(ph.panY) || 0}"
                   oninput="updateCutElementOverride(${cutIdx}, 'photo', 'panY', this.value, false)" class="flex-1" />
            <span id="arElValPanY" class="ar-el-val">${Math.round((Number(ph.panY) || 0) * 100)}%</span>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">사진 배치</span>
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
              ${AR_CUT_LAYOUT_OPTIONS.map((lo) => {
                const on = curLayout === lo.id;
                return `<button type="button" onclick="setCutCustomLayout(${cutIdx}, '${lo.id}')"
                                class="ar-el-chip ${on ? 'active' : ''}">${lo.label}</button>`;
              }).join('')}
            </div>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">사진 등장(24종)</span>
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
              ${((typeof AR_PHOTO_ENTRANCE_MODES !== 'undefined') ? AR_PHOTO_ENTRANCE_MODES : []).map((m) => {
                const curEnt = (ph.entrance !== undefined && ph.entrance !== null && ph.entrance !== '') ? ph.entrance : 'auto';
                const on = String(curEnt) === String(m.id);
                return `<button type="button" onclick="setCutPhotoMotion(${cutIdx}, 'entrance', '${m.id}')"
                                class="ar-el-chip ${on ? 'active' : ''}">${m.label}</button>`;
              }).join('')}
            </div>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">카메라 무브</span>
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
              ${((typeof AR_CAMERA_MOTION_MODES !== 'undefined') ? AR_CAMERA_MOTION_MODES : []).map((cm) => {
                const on = (ph.cam || 'auto') === cm.id;
                return `<button type="button" onclick="setCutPhotoMotion(${cutIdx}, 'cam', '${cm.id}')"
                                class="ar-el-chip ${on ? 'active' : ''}">${cm.label}</button>`;
              }).join('')}
            </div>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">모션 일괄</span>
            <button type="button" onclick="applyCutPhotoMotionToAll(${cutIdx})" class="ar-el-badge blue">이 컷의 사진·카메라 움직임을 전체 컷에 적용</button>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">색감 필터</span>
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
              ${CUT_FILTER_OPTIONS.map((f) => {
                const on = curFilter === f.id;
                return `<button type="button" onclick="setCutFilter(${cutIdx}, '${f.id}')"
                                class="ar-el-chip ${on ? 'active' : ''}">${f.label}</button>`;
              }).join('')}
            </div>
          </div>
        `;
      } else if (activeKey === 'transition') {
        inspectorHtml = `
          <div class="ar-el-row">
            <span class="ar-el-label">컷 전환(16종)</span>
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
              ${AR_CUT_TRANSITIONS.map((tr) => {
                const on = curTrans === tr.id;
                return `<button type="button" onclick="setCutTransition(${cutIdx}, '${tr.id}')"
                                class="ar-el-chip ${on ? 'active' : ''}">${tr.label}</button>`;
              }).join('')}
            </div>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">일괄 적용</span>
            <span class="text-[11px] text-white/65 flex-1">이 컷이 시작될 때 화면 전환 모션을 지정합니다</span>
            <button type="button" onclick="applyCutTransitionToAll('${curTrans}')" class="ar-el-badge blue">전체 컷에 동일 적용</button>
            <button type="button" onclick="resetCutElementOverride(${cutIdx}, 'transition')" class="ar-el-badge muted">↺ 초기화</button>
          </div>
        `;
      } else if (activeKey.startsWith('overlay:')) {
        const ii = Number(activeKey.split(':')[1]);
        const it = overlays[ii];
        if (it) {
          const isText = it.type === 'text';
          const isWidget = it.type === 'sticker' && it.variant === 'widget';
          const curTxt = isText ? (it.text || '') : (it.customText || it.text || '');
          inspectorHtml = `
            <div class="ar-el-row">
              <span class="ar-el-label">${isText ? '텍스트' : '오버레이'}</span>
              ${(isText || isWidget) ? `
                <input type="text" value="${escapeCutHtml(curTxt)}" placeholder="문구 입력"
                       oninput="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'text', this.value, false)"
                       class="flex-1 min-w-0 h-9 px-3 rounded-[8px] bg-black/45 border border-white/15 text-[13px] text-white focus:outline-none focus:border-[#4cc38a]" />
              ` : `<span class="text-[12px] text-white/80 flex-1">${it.style === 'photo' ? '📷 사진 스티커' : escapeCutHtml(it.text || it.key || '스티커')}</span>`}
              <button type="button" onclick="duplicateSelectedOverlay()" class="ar-el-badge muted">복제</button>
              <button type="button" onclick="removeSelectedOverlay()" class="ar-el-badge" style="color:#f87171;border-color:rgba(248,113,113,0.4);">🗑 삭제</button>
            </div>
            <div class="ar-el-row">
              <span class="ar-el-label">${isText ? '폰트 크기' : '크기'}</span>
              <input id="arElRangeOvScale" type="range" min="0.45" max="2.5" step="0.05" value="${Number(it.scale) || 1}"
                     oninput="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'scale', this.value, false)" class="flex-1" />
              <span id="arElValOvScale" class="ar-el-val">${Math.round((Number(it.scale) || 1) * 100)}%</span>
            </div>
            ${isText ? `
              ${arRenderUnifiedFontPickerHtml({
                pickerId: `cut-ov-${ii}`,
                items: CUT_TEXT_FONTS,
                activeId: it.font || 'dohyeon',
                sampleText: curTxt || '',
                fallbackText: '가나다 릴스 자막',
                title: `글꼴 미리보기 (${CUT_TEXT_FONTS.length}종)`,
                freeBadge: true,
                onSelectExpr: (fid) => `updateSelectedOverlayProp(${cutIdx}, ${ii}, 'font', '${fid}', true)`
              })}
              <div class="ar-el-row">
                <span class="ar-el-label">글자색</span>
                <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
                  ${CUT_TEXT_COLORS.map((col) => `
                    <button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'color', '${col}', true)"
                            class="ar-el-color-swatch ${(it.color || '#ffffff') === col ? 'active' : ''}"
                            style="background:${col}"></button>
                  `).join('')}
                </div>
              </div>
              <div class="ar-el-row">
                <span class="ar-el-label">배경색</span>
                <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
                  ${CUT_TEXT_BG_COLORS.map((bg) => {
                    const curBg = typeof it.bgColor === 'string' && it.bgColor ? it.bgColor : 'none';
                    const inner = bg.id === 'none' ? '<span style="font-size:10px;color:#f87171;font-weight:800;">✕</span>' : '';
                    return `<button type="button" title="배경: ${bg.label}" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'bgColor', '${bg.id}', true)"
                                    class="ar-el-color-swatch ${curBg === bg.id ? 'active' : ''}"
                                    style="background:${bg.id === 'none' ? '#18181b' : bg.css};display:inline-flex;align-items:center;justify-content:center;">${inner}</button>`;
                  }).join('')}
                </div>
              </div>
              <div class="ar-el-row">
                <span class="ar-el-label">배경 스타일</span>
                <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
                  ${CUT_TEXT_STYLES.map((bs) => {
                    const on = (it.style || 'box') === bs.id;
                    return `<button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'style', '${bs.id}', true)"
                                    class="ar-el-chip ${on ? 'active' : ''}">${bs.label}</button>`;
                  }).join('')}
                </div>
              </div>
            ` : ''}
            <div class="ar-el-row">
              <span class="ar-el-label">애니메이션</span>
              <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
                ${AR_ELEMENT_ANIMS.filter((a) => a.id !== 'default').map((an) => {
                  const curA = it.anim || 'static';
                  const on = (an.id === 'none' && (curA === 'static' || curA === 'none')) || curA === an.id;
                  return `<button type="button" onclick="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'anim', '${an.id}', true);previewCutElementAnimation(${cutIdx}, 'overlay:${ii}')"
                                  class="ar-el-chip ${on ? 'active' : ''}">${an.label}</button>`;
                }).join('')}
              </div>
            </div>
            <div class="ar-el-row">
              <span class="ar-el-label">가로 X</span>
              <input id="arElRangeOvX" type="range" min="0.06" max="0.94" step="0.01" value="${typeof it.x === 'number' ? it.x : 0.5}"
                     oninput="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'x', this.value, false)" class="flex-1" />
              <span id="arElValOvX" class="ar-el-val">${Math.round((typeof it.x === 'number' ? it.x : 0.5) * 100)}%</span>
            </div>
            <div class="ar-el-row">
              <span class="ar-el-label">세로 Y</span>
              <input id="arElRangeOvY" type="range" min="0.06" max="0.94" step="0.01" value="${typeof it.y === 'number' ? it.y : 0.5}"
                     oninput="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'y', this.value, false)" class="flex-1" />
              <span id="arElValOvY" class="ar-el-val">${Math.round((typeof it.y === 'number' ? it.y : 0.5) * 100)}%</span>
            </div>
            <div class="ar-el-row">
              <span class="ar-el-label">회전</span>
              <input id="arElRangeOvRot" type="range" min="-45" max="45" step="1" value="${Number(it.rot) || 0}"
                     oninput="updateSelectedOverlayProp(${cutIdx}, ${ii}, 'rot', this.value, false)" class="flex-1" />
              <span id="arElValOvRot" class="ar-el-val">${Math.round(Number(it.rot) || 0)}°</span>
            </div>
          `;
        }
      } else {
        // 'deco' 탭: 오버레이 추가 버튼 + 꾸밈효과·프레임 빠른 선택
        inspectorHtml = `
          <div class="ar-el-row">
            <span class="ar-el-label">요소 추가</span>
            <button type="button" onclick="closeCutEditor();openIgTextCompose(-1)" class="ar-el-chip active">＋ 🔤 텍스트 추가</button>
            <button type="button" onclick="closeCutEditor();openIgSheet('sticker')" class="ar-el-chip">＋ ⭐ 스티커·위젯</button>
            <button type="button" onclick="closeCutEditor();openIgDrawMode()" class="ar-el-chip">＋ ✏️ 그리기</button>
          </div>
          <div data-motion-panel></div>
          <div class="ar-el-row">
            <span class="ar-el-label">꾸밈 효과</span>
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
              ${CUT_DECO_OPTIONS.map((o) => {
                const on = curDeco === o.id;
                return `<button type="button" onclick="setCutDeco(${cutIdx}, '${o.id}')" class="ar-el-chip ${on ? 'active' : ''}">${o.label}</button>`;
              }).join('')}
            </div>
          </div>
          <div class="ar-el-row">
            <span class="ar-el-label">프레임</span>
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 py-0.5">
              ${CUT_STICKER_FRAMES.map((fr) => {
                const on = (curFrame || 'noneFrame') === fr.key;
                return `<button type="button" onclick="setCutFrame(${cutIdx}, '${fr.key}')" class="ar-el-chip ${on ? 'active' : ''}">${fr.label}</button>`;
              }).join('')}
            </div>
          </div>
        `;
      }

      window.__arDirectCanvasMode = true; // 화면에서 바로 끌어 옮기기는 늘 켜 둠
      const curLen = (getCutLengths()[cutIdx] || 0).toFixed(1);
      panel.innerHTML = `
        <div class="ar-preview-bottom-sheet ig-sheet" onclick="event.stopPropagation()">
          <div class="ig-sheet-head">
            <b class="ig-cut-title">컷 편집</b>
            <button type="button" class="ig-nav" onclick="openCutEditor(${Math.max(0, cutIdx - 1)}, '${activeKey}')" ${cutIdx === 0 ? 'disabled' : ''} aria-label="이전 컷">‹</button>
            <strong>${cutIdx + 1} <small>/ ${totalCuts}컷</small></strong>
            <button type="button" class="ig-nav" onclick="openCutEditor(${Math.min(totalCuts - 1, cutIdx + 1)}, '${activeKey}')" ${cutIdx >= totalCuts - 1 ? 'disabled' : ''} aria-label="다음 컷">›</button>
            <span class="ig-flex"></span>
            <button type="button" onclick="resetCutElementOverride(${cutIdx}, 'all')" class="ig-text-btn">컷 디자인 초기화</button>
            <button type="button" onclick="closeCutEditor()" class="ig-text-btn" aria-label="편집창 닫기">×</button>
          </div>
          <div class="ig-cut-body">
          <div class="ig-cut-actions no-scrollbar">
            <div class="ar-cut-moves"><button type="button" onclick="arMoveCut(${cutIdx}, -1)" ${cutIdx === 0 ? 'disabled' : ''} class="ar-cut-move ar-cut-left">순서 당기기</button>
            <button type="button" onclick="arMoveCut(${cutIdx}, 1)" ${cutIdx >= totalCuts - 1 ? 'disabled' : ''} class="ar-cut-move ar-cut-right">순서 미루기</button></div>
            <button type="button" onclick="arDuplicateCut(${cutIdx})" ${totalCuts >= 10 ? 'disabled' : ''} class="ig-act"><span>⧉</span>복사</button>
            <button type="button" onclick="arDeleteCut(${cutIdx})" ${totalCuts <= 2 ? 'disabled' : ''} class="ig-act"><span>🗑</span>빼기</button>
            <div class="ig-len">
              <em>이 컷 길이</em>
              <button type="button" onclick="arNudgeCutLength(${cutIdx}, -0.5)" aria-label="짧게">−</button>
              <span>${curLen}초</span>
              <button type="button" onclick="arNudgeCutLength(${cutIdx}, 0.5)" aria-label="길게">＋</button>
            </div>
          </div>
          <div class="ar-inline-scroll-row ig-el-tabs" role="tablist" aria-label="편집할 요소 선택">
            ${chipsHtml}
          </div>
          <div class="ar-el-inspector">
            ${inspectorHtml}
          </div>
          </div>
        </div>
      `;
      arBindMotionPanel(panel.querySelector("[data-motion-panel]"),cutIdx,document.body.classList.contains("ar-meme-mode") ? window.__arCurrentMemeItem : null);
    }

    function setCutDeco(idx, decoId) {
      if (!Array.isArray(campaign.cutDecos)) campaign.cutDecos = [];
      campaign.cutDecos[idx] = decoId;
      saveCutDecos();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }
    function applyCutDecoToAll() {
      const idx = window.__arPinnedCut;
      if (idx < 0) return;
      const n = typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4;
      if (window.__arIgSheetMode === 'filter') {
        const curF = (campaign.cutFilters && campaign.cutFilters[idx]) || 'none';
        campaign.cutFilters = Array.from({ length: n }, () => curF);
        saveCutFilters();
      } else {
        const cur = (campaign.cutDecos && campaign.cutDecos[idx]) || 'none';
        campaign.cutDecos = Array.from({ length: n }, () => cur);
        saveCutDecos();
      }
      closeIgSheet();
      if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      renderPreviewCutPinBar();
    }

    // 모션 스타일의 노트·말풍선·글래스필 카드 전체를 자막 요소와 함께 이동/확대/애니메이션/숨김 처리하는 헬퍼
    function arBeginMotionCaptionCard(c, W, H, cutIdx, localSec, cardCx, cardCy, cardW, cardH) {
      if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
      if (!window.__arLastRenderedBoxes[cutIdx]) window.__arLastRenderedBoxes[cutIdx] = {};
      window.__arLastRenderedBoxes[cutIdx].caption = { cx: cardCx, cy: cardCy, w: cardW, h: cardH };
      const capOv = cutElementOverrides && cutElementOverrides[cutIdx] && cutElementOverrides[cutIdx].caption;
      if (capOv && (capOv.hidden || (capOv.boxStyle && capOv.boxStyle !== 'default'))) {
        return false;
      }
      if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
      if (!window.__arNativeElementHandled[cutIdx]) window.__arNativeElementHandled[cutIdx] = {};
      window.__arNativeElementHandled[cutIdx].caption = true;
      c.save();
      window.__arInsideMotionCaptionCard = true;
      if (capOv && isCutElementPropCustomized(capOv)) {
        const sc = Math.max(0.5, Math.min(2.2, Number(capOv.scale) || 1));
        const tx = capOv.customPos && typeof capOv.x === 'number' ? capOv.x * W : cardCx;
        const ty = capOv.customPos && typeof capOv.y === 'number' ? capOv.y * H : cardCy;
        const ast = computeArElementAnimState(capOv.anim || 'default', localSec || 0);
        c.globalAlpha *= Math.max(0, Math.min(1, ast.alpha));
        c.translate(tx + ast.dx, ty + ast.dy);
        if (ast.rot) c.rotate(ast.rot);
        c.scale(sc * ast.scaleX, sc * ast.scaleY);
        c.translate(-cardCx, -cardCy);
        window.__arLastRenderedBoxes[cutIdx].caption = {
          cx: tx + ast.dx,
          cy: ty + ast.dy,
          w: cardW * sc,
          h: cardH * sc
        };
      }
      return true;
    }

    function arEndMotionCaptionCard(c) {
      window.__arInsideMotionCaptionCard = false;
      c.restore();
    }
    window.arBeginMotionCaptionCard = arBeginMotionCaptionCard;
    window.arEndMotionCaptionCard = arEndMotionCaptionCard;

    // 배경 사진 구도(Zoom / Pan X / Pan Y) 및 모든 템플릿 디자인 요소(자막카드·상단배지·하단프로필·혜택배지)를 모든 엔진(kit / motion / genre)에 일관 적용하기 위한 래퍼
    (function bindCutElementEngineHooks() {
      if (window.__arCutElementHooksBound) return;
      window.__arCutElementHooksBound = true;

      if (typeof kitCover === 'function' && !kitCover._arWrapped) {
        const origKitCover = kitCover;
        kitCover = function (c, img, x, y, w, h, scale, panX, panY) {
          let sc = scale || 1, px = panX || 0, py = panY || 0;
          const rIdx = window.__arActiveRenderCutIdx;
          if (typeof rIdx === 'number' && rIdx >= 0 && cutElementOverrides && cutElementOverrides[rIdx] && cutElementOverrides[rIdx].photo) {
            const ph = cutElementOverrides[rIdx].photo;
            sc *= (Number(ph.scale) || 1);
            px += (Number(ph.panX) || 0) * w;
            py += (Number(ph.panY) || 0) * h;
          }
          return origKitCover(c, img, x, y, w, h, sc, px, py);
        };
        kitCover._arWrapped = true;
      }

      if (typeof gDrawCover === 'function' && !gDrawCover._arWrapped) {
        const origGDrawCover = gDrawCover;
        gDrawCover = function (c, img, x, y, w, h, scale, panX, panY) {
          let sc = scale || 1, px = panX || 0, py = panY || 0;
          const rIdx = window.__arActiveRenderCutIdx;
          if (typeof rIdx === 'number' && rIdx >= 0 && cutElementOverrides && cutElementOverrides[rIdx] && cutElementOverrides[rIdx].photo) {
            const ph = cutElementOverrides[rIdx].photo;
            sc *= (Number(ph.scale) || 1);
            px += (Number(ph.panX) || 0) * w;
            py += (Number(ph.panY) || 0) * h;
          }
          return origGDrawCover(c, img, x, y, w, h, sc, px, py);
        };
        gDrawCover._arWrapped = true;
      }

      if (typeof gIsPriceCut === 'function' && !gIsPriceCut._arWrapped) {
        const origGIsPriceCut = gIsPriceCut;
        gIsPriceCut = function (raw) {
          const rIdx = window.__arActiveRenderCutIdx;
          if (typeof rIdx === 'number' && rIdx >= 0 && cutElementOverrides && cutElementOverrides[rIdx] && cutElementOverrides[rIdx].price) {
            const p = cutElementOverrides[rIdx].price;
            if (p.hidden) return false;
            if (p.boxStyle && p.boxStyle !== 'default') return false;
          }
          return origGIsPriceCut(raw);
        };
        gIsPriceCut._arWrapped = true;
      }

      // 1) Kit 엔진 메인 자막 카드 (glass, sticky, ticket, bubble, band, pill 등) 직접 제어
      if (typeof kitCaption === 'function' && !kitCaption._arWrapped) {
        const origKitCaption = kitCaption;
        kitCaption = function (c, W, H, t, zone, text, spec, V, K, e, cutIdx, S, fr) {
          const rIdx = typeof cutIdx === 'number' ? cutIdx : window.__arActiveRenderCutIdx;
          if (typeof rIdx === 'number' && rIdx >= 0) {
            if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
            if (!window.__arLastRenderedBoxes[rIdx]) window.__arLastRenderedBoxes[rIdx] = {};
            if (!window.__arLastDetectedBadgeText) window.__arLastDetectedBadgeText = {};
            if (K && K.label && !window.__arLastDetectedBadgeText[rIdx]) {
              window.__arLastDetectedBadgeText[rIdx] = K.label;
            }
            const fk = (spec && spec.font) || 'sans';
            const capType = (spec && spec.cap) || 'glass';
            const topY = zone.center ? zone.y + zone.h / 2 - 60 : zone.y;
            let defCx = zone.x + zone.w / 2;
            let defCy = topY + 62;
            let defW = zone.w;
            let defH = 124;
            try {
              if (typeof kWrap === 'function') {
                if (capType === 'glass') {
                  const r = kWrap(c, text, W - 130, 3, 36, 22, fk);
                  const bh = 66 + r.lines.length * r.lh;
                  const y0 = topY + (1 - gEase(e / 0.55)) * 36;
                  defCx = zone.x + zone.w / 2;
                  defCy = y0 + bh / 2;
                  defW = zone.w;
                  defH = bh;
                } else if (capType === 'sticky') {
                  const r = kWrap(c, text, 330, 3, 40, 26, fk);
                  const nh = r.lines.length * r.lh + 70;
                  const drop = (1 - gBack(e / 0.5)) * -220;
                  defCx = W / 2;
                  defCy = topY + nh / 2 + drop;
                  defW = 390;
                  defH = nh;
                } else if (capType === 'ticket') {
                  const r = kWrap(c, text, W - 140, 3, 32, 20, fk);
                  const bh = 76 + r.lines.length * r.lh;
                  const y0 = topY + (1 - gEase(e / 0.5)) * 90;
                  defCx = zone.x + zone.w / 2;
                  defCy = y0 + bh / 2;
                  defW = zone.w - 20;
                  defH = bh + 8;
                } else if (capType === 'bubble') {
                  const r = kWrap(c, text, W - 150, 3, 36, 22, fk);
                  let mw = 0;
                  r.lines.forEach((ln) => (mw = Math.max(mw, c.measureText(ln).width)));
                  const bw = mw + 56;
                  const bh = r.lines.length * r.lh + 40;
                  defCx = zone.x + bw / 2;
                  defCy = topY + bh / 2;
                  defW = bw;
                  defH = bh + 18;
                } else if (capType === 'notecard') {
                  const r = kWrap(c, text, zone.w - 70, 3, 30, 20, fk);
                  const bh = 92 + r.lines.length * r.lh + 56;
                  const y0 = topY + (1 - gEase(e / 0.5)) * 40;
                  defCx = zone.x + zone.w / 2;
                  defCy = y0 + bh / 2;
                  defW = zone.w;
                  defH = bh;
                } else if (capType === 'checkl') {
                  const itemsCount = Math.min(3, rIdx + 1);
                  const bh = 58 + itemsCount * 56;
                  defCx = zone.x + zone.w / 2;
                  defCy = topY + bh / 2;
                  defW = zone.w;
                  defH = bh;
                } else if (capType === 'typer') {
                  const r = kWrap(c, text, W - 130, 3, 32, 20, fk);
                  const bh = 60 + r.lines.length * r.lh;
                  defCx = zone.x + zone.w / 2;
                  defCy = topY + bh / 2;
                  defW = zone.w;
                  defH = bh;
                } else if (capType === 'stamp') {
                  const r = kWrap(c, text, W - 190, 2, 40, 24, fk);
                  let mw = 0;
                  r.lines.forEach((ln) => (mw = Math.max(mw, c.measureText(ln).width)));
                  const bw = Math.max(240, mw + 70);
                  const bh = r.lines.length * r.lh + 64;
                  defCx = W / 2;
                  defCy = topY + bh / 2 + 6;
                  defW = bw;
                  defH = bh;
                } else if (capType === 'headline') {
                  const r = kWrap(c, text, W - 70, 2, 44, 26, fk);
                  const bh = 70 + r.lines.length * r.lh;
                  defCx = W / 2;
                  defCy = topY - 6 + bh / 2;
                  defW = W - 24;
                  defH = bh;
                } else if (capType === 'lower3') {
                  const r = kWrap(c, text, W - 110, 2, 32, 20, fk);
                  let mw = 0;
                  r.lines.forEach((ln) => (mw = Math.max(mw, c.measureText(ln).width)));
                  const bw = Math.max(220, mw + 44);
                  const bh = 34 + r.lines.length * r.lh + 22;
                  defCx = zone.x + bw / 2;
                  defCy = topY + bh / 2;
                  defW = bw;
                  defH = bh;
                } else if (capType === 'pill') {
                  const r = kWrap(c, text, W - 130, 3, 36, 22, fk);
                  let mw = 0;
                  r.lines.forEach((ln) => (mw = Math.max(mw, c.measureText(ln).width)));
                  const bw = mw + 44;
                  const lineH = r.lh + 18;
                  const bh = r.lines.length * lineH + Math.max(0, r.lines.length - 1) * 10;
                  defCx = W / 2;
                  defCy = topY + bh / 2;
                  defW = bw;
                  defH = bh;
                } else if (capType === 'vsub') {
                  const r = kWrap(c, text, W - 120, 2, 32, 22, fk);
                  const bh = r.lines.length * (r.lh + 12);
                  const blockTop = zone.center ? topY : zone.y + zone.h - bh - 6;
                  defCx = W / 2;
                  defCy = blockTop + bh / 2;
                  defW = Math.min(W - 60, zone.w);
                  defH = Math.max(54, bh);
                } else {
                  const r = kWrap(c, text, Math.max(220, zone.w - 40), 3, 42, 24, fk);
                  const bh = Math.max(68, r.lines.length * r.lh + 28);
                  defCx = zone.x + zone.w / 2;
                  defCy = topY + bh / 2;
                  defW = Math.min(W - 36, Math.max(240, zone.w));
                  defH = bh;
                }
              }
            } catch (_e) {}
            window.__arLastRenderedBoxes[rIdx].caption = { cx: defCx, cy: defCy, w: defW, h: defH };

            const ov = cutElementOverrides && cutElementOverrides[rIdx];
            const capOv = ov && ov.caption;
            const bOv = ov && ov.badge;
            let nextK = K;
            let nextSpec = spec;
            if (bOv) {
              if (bOv.hidden || (bOv.boxStyle && bOv.boxStyle !== 'default') || bOv.customPos) {
                nextK = Object.assign({}, nextK, { label: '' });
              } else if (bOv.text) {
                nextK = Object.assign({}, nextK, { label: bOv.text });
              }
            }
            if (capOv) {
              if (capOv.hidden || (capOv.boxStyle && capOv.boxStyle !== 'default')) {
                return;
              }
              if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
              if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
              window.__arNativeElementHandled[rIdx].caption = true;
              if (isCutElementPropCustomized(capOv)) {
                const sc = Math.max(0.5, Math.min(2.2, Number(capOv.scale) || 1));
                const tx = capOv.customPos && typeof capOv.x === 'number' ? capOv.x * W : defCx;
                const ty = capOv.customPos && typeof capOv.y === 'number' ? capOv.y * H : defCy;
                const localSec = window.__arActiveRenderLocalSec || 0;
                const ast = computeArElementAnimState(capOv.anim || 'default', localSec);
                if (capOv.font) nextSpec = Object.assign({}, nextSpec, { font: capOv.font });
                if (capOv.color) nextK = Object.assign({}, nextK, { hl: capOv.color, ink: capOv.color });
                c.save();
                c.globalAlpha *= Math.max(0, Math.min(1, ast.alpha));
                c.translate(tx + ast.dx, ty + ast.dy);
                if (ast.rot) c.rotate(ast.rot);
                c.scale(sc * ast.scaleX, sc * ast.scaleY);
                c.translate(-defCx, -defCy);
                window.__arLastRenderedBoxes[rIdx].caption = {
                  cx: tx + ast.dx,
                  cy: ty + ast.dy,
                  w: defW * sc,
                  h: defH * sc
                };
                const res = origKitCaption(c, W, H, t, zone, text, nextSpec, V, nextK, e, cutIdx, S, fr);
                c.restore();
                return res;
              }
            } else {
              if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
              if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
              window.__arNativeElementHandled[rIdx].caption = true;
            }
            return origKitCaption(c, W, H, t, zone, text, nextSpec, V, nextK, e, cutIdx, S, fr);
          }
          return origKitCaption(c, W, H, t, zone, text, spec, V, K, e, cutIdx, S, fr);
        };
        kitCaption._arWrapped = true;
      }

      // 2) Kit 엔진 상단 헤더·배지 (pill, kicker, box, profile, counter) 직접 제어
      if (typeof kitHead === 'function' && !kitHead._arWrapped) {
        const origKitHead = kitHead;
        kitHead = function (c, W, t, spec, V, K, S, cutIdx, totalCuts, cutDur) {
          const rIdx = typeof cutIdx === 'number' ? cutIdx : window.__arActiveRenderCutIdx;
          if (typeof rIdx === 'number' && rIdx >= 0) {
            if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
            if (!window.__arLastRenderedBoxes[rIdx]) window.__arLastRenderedBoxes[rIdx] = {};
            if (!window.__arLastDetectedBadgeText) window.__arLastDetectedBadgeText = {};
            if (K && K.label) window.__arLastDetectedBadgeText[rIdx] = K.label;
            const hd = spec.deco === 'vhs' ? 'none' : spec.head;
            const defCx = (hd === 'pill' || hd === 'profile' || hd === 'counter') ? 130 : hd === 'box' ? W - 95 : W / 2;
            const defCy = (spec.deco === 'bars' ? 88 : 32) + 18;
            window.__arLastRenderedBoxes[rIdx].badge = { cx: defCx, cy: defCy, w: 230, h: 48 };

            const bOv = cutElementOverrides && cutElementOverrides[rIdx] && cutElementOverrides[rIdx].badge;
            if (bOv) {
              if (bOv.hidden || (bOv.boxStyle && bOv.boxStyle !== 'default') || (hd === 'none' && (isCutElementPropCustomized(bOv) || bOv.text))) {
                return;
              }
              if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
              if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
              window.__arNativeElementHandled[rIdx].badge = true;
              if (isCutElementPropCustomized(bOv) || bOv.text) {
                const sc = Math.max(0.5, Math.min(2.2, Number(bOv.scale) || 1));
                const tx = bOv.customPos && typeof bOv.x === 'number' ? bOv.x * W : defCx;
                const ty = bOv.customPos && typeof bOv.y === 'number' ? bOv.y * 960 : defCy;
                const localSec = window.__arActiveRenderLocalSec || 0;
                const ast = computeArElementAnimState(bOv.anim || 'default', localSec);
                const nextK = Object.assign({}, K, {
                  label: bOv.text || K.label,
                  hl: bOv.color || K.hl
                });
                const nextV = bOv.color ? Object.assign({}, V, { accent: bOv.color }) : V;
                const nextSpec = bOv.font ? Object.assign({}, spec, { font: bOv.font }) : spec;
                c.save();
                c.globalAlpha *= Math.max(0, Math.min(1, ast.alpha));
                c.translate(tx + ast.dx, ty + ast.dy);
                if (ast.rot) c.rotate(ast.rot);
                c.scale(sc * ast.scaleX, sc * ast.scaleY);
                c.translate(-defCx, -defCy);
                window.__arLastRenderedBoxes[rIdx].badge = { cx: tx + ast.dx, cy: ty + ast.dy, w: 230 * sc, h: 48 * sc };
                const res = origKitHead(c, W, t, nextSpec, nextV, nextK, S, cutIdx, totalCuts, cutDur);
                c.restore();
                return res;
              }
            } else if (hd !== 'none') {
              if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
              if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
              window.__arNativeElementHandled[rIdx].badge = true;
            }
          }
          return origKitHead(c, W, t, spec, V, K, S, cutIdx, totalCuts, cutDur);
        };
        kitHead._arWrapped = true;
      }

      // 3) Motion 엔진 자막 (mCaption) 직접 제어
      if (typeof mCaption === 'function' && !mCaption._arWrapped) {
        const origMCaption = mCaption;
        mCaption = function (c, text, x, y, maxW, maxH, size, fontKey, color, e, align, box) {
          const rIdx = window.__arActiveRenderCutIdx;
          if (typeof rIdx === 'number' && rIdx >= 0) {
            const capOv = cutElementOverrides && cutElementOverrides[rIdx] && cutElementOverrides[rIdx].caption;
            if (capOv && (capOv.hidden || (capOv.boxStyle && capOv.boxStyle !== 'default'))) {
              return { top: y, h: 0 };
            }
            if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
            if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
            window.__arNativeElementHandled[rIdx].caption = true;
            const nextFont = (capOv && capOv.font) || fontKey;
            const nextCol = (capOv && capOv.color) || color;
            if (!window.__arInsideMotionCaptionCard) {
              const W = 540;
              const H = 960;
              let defCx = align === 'left' ? x + maxW * 0.45 : align === 'right' ? x - maxW * 0.45 : x;
              let defCy = y + maxH / 2;
              let defW = Math.min(W - 40, Math.max(220, maxW));
              let defH = Math.min(140, Math.max(68, maxH));
              try {
                if (typeof mFit === 'function' && typeof KIT_FONTS !== 'undefined') {
                  const F = KIT_FONTS[nextFont] || KIT_FONTS.sans;
                  const maxLines = Math.max(1, Math.min(3, Math.floor(maxH / (size * F.k * 1.28))));
                  const r = mFit(c, text, maxW, maxLines, size, Math.round(size * 0.55), nextFont);
                  const totalH = r.lines.length * r.lh;
                  const topPos = y + Math.max(0, (maxH - totalH) / 2);
                  let mw = 0;
                  c.save();
                  c.font = gFont(F.w, r.size, F.f);
                  r.lines.forEach((ln) => (mw = Math.max(mw, c.measureText(ln).width)));
                  c.restore();
                  defW = Math.min(W - 36, Math.max(180, mw + 44));
                  defH = Math.max(54, totalH + 24);
                  defCx = align === 'left' ? x + defW / 2 - 14 : align === 'right' ? x - defW / 2 + 14 : x;
                  defCy = topPos + totalH / 2;
                }
              } catch (_e) {}
              if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
              if (!window.__arLastRenderedBoxes[rIdx]) window.__arLastRenderedBoxes[rIdx] = {};
              window.__arLastRenderedBoxes[rIdx].caption = { cx: defCx, cy: defCy, w: defW, h: defH };
              if (capOv && isCutElementPropCustomized(capOv)) {
                const sc = Math.max(0.5, Math.min(2.2, Number(capOv.scale) || 1));
                const tx = capOv.customPos && typeof capOv.x === 'number' ? capOv.x * W : defCx;
                const ty = capOv.customPos && typeof capOv.y === 'number' ? capOv.y * H : defCy;
                const localSec = window.__arActiveRenderLocalSec || 0;
                const ast = computeArElementAnimState(capOv.anim || 'default', localSec);
                c.save();
                c.globalAlpha *= Math.max(0, Math.min(1, ast.alpha));
                c.translate(tx + ast.dx, ty + ast.dy);
                if (ast.rot) c.rotate(ast.rot);
                c.scale(sc * ast.scaleX, sc * ast.scaleY);
                c.translate(-defCx, -defCy);
                window.__arLastRenderedBoxes[rIdx].caption = { cx: tx + ast.dx, cy: ty + ast.dy, w: defW * sc, h: defH * sc };
                const nextAlign = capOv.align || align;
                const res = origMCaption(c, text, x, y, maxW, maxH, size, nextFont, nextCol, e, nextAlign, box);
                c.restore();
                return res;
              }
            }
            return origMCaption(c, text, x, y, maxW, maxH, size, nextFont, nextCol, e, align, box);
          }
          return origMCaption(c, text, x, y, maxW, maxH, size, fontKey, color, e, align, box);
        };
        mCaption._arWrapped = true;
      }

      // 4) Motion 엔진 상단/서브 라벨 (inLabel — '여기에 남겨둘 말', '오늘은 어떤 장면이야?' 등) 직접 제어
      if (typeof inLabel === 'function' && !inLabel._arWrapped) {
        const origInLabel = inLabel;
        inLabel = function (c, text, x, y, color, align = 'left', size = 13) {
          const rIdx = window.__arActiveRenderCutIdx;
          if (typeof rIdx === 'number' && rIdx >= 0) {
            const isShortTab = text === '눈길' || text === '머문 곳' || text === '기억';
            if (!isShortTab) {
              if (!window.__arLastDetectedBadgeText) window.__arLastDetectedBadgeText = {};
              if (window.__arInsideMotionCaptionCard || !window.__arLastDetectedBadgeText[rIdx]) {
                window.__arLastDetectedBadgeText[rIdx] = text;
              }
              const W = 540;
              const H = 960;
              const defCx = align === 'left' ? x + 85 : align === 'right' ? x - 85 : x;
              const defCy = y;
              if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
              if (!window.__arLastRenderedBoxes[rIdx]) window.__arLastRenderedBoxes[rIdx] = {};
              if (window.__arInsideMotionCaptionCard || !window.__arLastRenderedBoxes[rIdx].badge) {
                window.__arLastRenderedBoxes[rIdx].badge = { cx: defCx, cy: defCy, w: 210, h: 42 };
              }
              const bOv = cutElementOverrides && cutElementOverrides[rIdx] && cutElementOverrides[rIdx].badge;
              if (bOv) {
                if (bOv.hidden || (bOv.boxStyle && bOv.boxStyle !== 'default')) {
                  return;
                }
                if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
                if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
                window.__arNativeElementHandled[rIdx].badge = true;
                const nextTxt = bOv.text || text;
                const nextCol = bOv.color || color;
                const sc = Math.max(0.5, Math.min(2.2, Number(bOv.scale) || 1));
                const nextSize = Math.round(size * sc);
                if (bOv.customPos || (bOv.anim && bOv.anim !== 'default')) {
                  const tx = bOv.customPos && typeof bOv.x === 'number' ? bOv.x * W : defCx;
                  const ty = bOv.customPos && typeof bOv.y === 'number' ? bOv.y * H : defCy;
                  const localSec = window.__arActiveRenderLocalSec || 0;
                  const ast = computeArElementAnimState(bOv.anim || 'default', localSec);
                  c.save();
                  c.globalAlpha *= Math.max(0, Math.min(1, ast.alpha));
                  c.translate(tx + ast.dx, ty + ast.dy);
                  if (ast.rot) c.rotate(ast.rot);
                  c.scale(ast.scaleX, ast.scaleY);
                  c.translate(-defCx, -defCy);
                  window.__arLastRenderedBoxes[rIdx].badge = { cx: tx + ast.dx, cy: ty + ast.dy, w: 210 * sc, h: 42 * sc };
                  origInLabel(c, nextTxt, x, y, nextCol, align, nextSize);
                  c.restore();
                  return;
                }
                return origInLabel(c, nextTxt, x, y, nextCol, align, nextSize);
              } else {
                if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
                if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
                window.__arNativeElementHandled[rIdx].badge = true;
              }
            }
          }
          return origInLabel(c, text, x, y, color, align, size);
        };
        inLabel._arWrapped = true;
      }

      // 5) 하단 프로필·상호 바 (kitChip, mChip, inSign, drawDealerChip) 직접 제어
      const wrapChipFn = (origFn, defaultCxRatio, defaultCyRatio) => {
        return function (c, d, W, H, ...rest) {
          const rIdx = window.__arActiveRenderCutIdx;
          const cw = typeof W === 'number' && W > 100 ? W : 540;
          const ch = typeof H === 'number' && H > 100 ? H : 960;
          if (typeof rIdx === 'number' && rIdx >= 0) {
            const defCx = cw * defaultCxRatio;
            const defCy = ch * defaultCyRatio;
            if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
            if (!window.__arLastRenderedBoxes[rIdx]) window.__arLastRenderedBoxes[rIdx] = {};
            window.__arLastRenderedBoxes[rIdx].chip = { cx: defCx, cy: defCy, w: 300, h: 54 };
            const cOv = cutElementOverrides && cutElementOverrides[rIdx] && cutElementOverrides[rIdx].chip;
            if (cOv) {
              if (cOv.hidden || (cOv.boxStyle && cOv.boxStyle !== 'default')) {
                return;
              }
              if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
              if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
              window.__arNativeElementHandled[rIdx].chip = true;
              const nextD = cOv.text ? Object.assign({}, d, { name: cOv.text, title: '', branch: '' }) : d;
              if (isCutElementPropCustomized(cOv) || cOv.text) {
                const sc = Math.max(0.5, Math.min(2.2, Number(cOv.scale) || 1));
                const tx = cOv.customPos && typeof cOv.x === 'number' ? cOv.x * cw : defCx;
                const ty = cOv.customPos && typeof cOv.y === 'number' ? cOv.y * ch : defCy;
                const localSec = window.__arActiveRenderLocalSec || 0;
                const ast = computeArElementAnimState(cOv.anim || 'default', localSec);
                c.save();
                c.globalAlpha *= Math.max(0, Math.min(1, ast.alpha));
                c.translate(tx + ast.dx, ty + ast.dy);
                if (ast.rot) c.rotate(ast.rot);
                c.scale(sc * ast.scaleX, sc * ast.scaleY);
                c.translate(-defCx, -defCy);
                window.__arLastRenderedBoxes[rIdx].chip = { cx: tx + ast.dx, cy: ty + ast.dy, w: 300 * sc, h: 54 * sc };
                const res = origFn(c, nextD, W, H, ...rest);
                c.restore();
                return res;
              }
            } else {
              if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
              if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
              window.__arNativeElementHandled[rIdx].chip = true;
            }
          }
          return origFn(c, d, W, H, ...rest);
        };
      };

      if (typeof kitChip === 'function' && !kitChip._arWrapped) {
        kitChip = wrapChipFn(kitChip, 0.36, 0.91);
        kitChip._arWrapped = true;
      }
      if (typeof mChip === 'function' && !mChip._arWrapped) {
        mChip = wrapChipFn(mChip, 0.35, 0.94);
        mChip._arWrapped = true;
      }
      if (typeof drawDealerChip === 'function' && !drawDealerChip._arWrapped) {
        drawDealerChip = wrapChipFn(drawDealerChip, 0.36, 0.92);
        drawDealerChip._arWrapped = true;
      }
      if (typeof inSign === 'function' && !inSign._arWrapped) {
        const origInSign = inSign;
        inSign = function (c, d, x, y, color, align = 'right', size = 18) {
          const rIdx = window.__arActiveRenderCutIdx;
          if (typeof rIdx === 'number' && rIdx >= 0) {
            const W = 540;
            const H = 960;
            const defCx = align === 'right' ? x - 80 : align === 'left' ? x + 80 : x;
            const defCy = y;
            if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
            if (!window.__arLastRenderedBoxes[rIdx]) window.__arLastRenderedBoxes[rIdx] = {};
            window.__arLastRenderedBoxes[rIdx].chip = { cx: defCx, cy: defCy, w: 200, h: 42 };
            const cOv = cutElementOverrides && cutElementOverrides[rIdx] && cutElementOverrides[rIdx].chip;
            if (cOv) {
              if (cOv.hidden || (cOv.boxStyle && cOv.boxStyle !== 'default')) return;
              if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
              if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
              window.__arNativeElementHandled[rIdx].chip = true;
              const nextD = cOv.text ? Object.assign({}, d, { name: cOv.text }) : d;
              const nextCol = cOv.color || color;
              const sc = Math.max(0.5, Math.min(2.2, Number(cOv.scale) || 1));
              if (cOv.customPos || (cOv.anim && cOv.anim !== 'default') || Math.abs(sc - 1) > 0.01) {
                const tx = cOv.customPos && typeof cOv.x === 'number' ? cOv.x * W : defCx;
                const ty = cOv.customPos && typeof cOv.y === 'number' ? cOv.y * H : defCy;
                const localSec = window.__arActiveRenderLocalSec || 0;
                const ast = computeArElementAnimState(cOv.anim || 'default', localSec);
                c.save();
                c.globalAlpha *= Math.max(0, Math.min(1, ast.alpha));
                c.translate(tx + ast.dx, ty + ast.dy);
                if (ast.rot) c.rotate(ast.rot);
                c.scale(sc * ast.scaleX, sc * ast.scaleY);
                c.translate(-defCx, -defCy);
                window.__arLastRenderedBoxes[rIdx].chip = { cx: tx + ast.dx, cy: ty + ast.dy, w: 200 * sc, h: 42 * sc };
                origInSign(c, nextD, x, y, nextCol, align, size);
                c.restore();
                return;
              }
              return origInSign(c, nextD, x, y, nextCol, align, size);
            } else {
              if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
              if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
              window.__arNativeElementHandled[rIdx].chip = true;
            }
          }
          return origInSign(c, d, x, y, color, align, size);
        };
        inSign._arWrapped = true;
      }

      // 6) 혜택·가격 배지 (kitPrice, mPrice) 직접 제어
      if (typeof kitPrice === 'function' && !kitPrice._arWrapped) {
        const origKitPrice = kitPrice;
        kitPrice = function (c, W, zone, spec, V, K, e) {
          const rIdx = window.__arActiveRenderCutIdx;
          if (typeof rIdx === 'number' && rIdx >= 0) {
            const pOv = cutElementOverrides && cutElementOverrides[rIdx] && cutElementOverrides[rIdx].price;
            if (pOv && (pOv.hidden || (pOv.boxStyle && pOv.boxStyle !== 'default'))) return 0;
            const isStar = (typeof KIT_STAR_CAPS !== 'undefined' && KIT_STAR_CAPS.includes(spec.cap)) || zone.h < 250;
            const defCx = isStar ? (spec.cap === 'vertical' ? 98 : W - 98) : (zone.center ? W / 2 : zone.x + 120);
            const defCy = isStar ? Math.max(110, zone.y - 92) : zone.y + 28;
            if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
            if (!window.__arLastRenderedBoxes[rIdx]) window.__arLastRenderedBoxes[rIdx] = {};
            window.__arLastRenderedBoxes[rIdx].price = { cx: defCx, cy: defCy, w: isStar ? 160 : 260, h: isStar ? 140 : 60 };
            if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
            if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
            window.__arNativeElementHandled[rIdx].price = true;
            if (pOv && (isCutElementPropCustomized(pOv) || pOv.text)) {
              const sc = Math.max(0.5, Math.min(2.2, Number(pOv.scale) || 1));
              const tx = pOv.customPos && typeof pOv.x === 'number' ? pOv.x * W : defCx;
              const ty = pOv.customPos && typeof pOv.y === 'number' ? pOv.y * 960 : defCy;
              const localSec = window.__arActiveRenderLocalSec || 0;
              const ast = computeArElementAnimState(pOv.anim || 'default', localSec);
              const nextV = pOv.color ? Object.assign({}, V, { accent: pOv.color }) : V;
              const nextK = pOv.color ? Object.assign({}, K, { hl: pOv.color }) : K;
              const savedDiscount = campaign ? campaign.discount : undefined;
              if (pOv.text && campaign) campaign.discount = pOv.text;
              c.save();
              c.globalAlpha *= Math.max(0, Math.min(1, ast.alpha));
              c.translate(tx + ast.dx, ty + ast.dy);
              if (ast.rot) c.rotate(ast.rot);
              c.scale(sc * ast.scaleX, sc * ast.scaleY);
              c.translate(-defCx, -defCy);
              window.__arLastRenderedBoxes[rIdx].price = { cx: tx + ast.dx, cy: ty + ast.dy, w: (isStar ? 160 : 260) * sc, h: (isStar ? 140 : 60) * sc };
              const res = origKitPrice(c, W, zone, spec, nextV, nextK, e);
              c.restore();
              if (pOv.text && campaign) campaign.discount = savedDiscount;
              return res;
            }
          }
          return origKitPrice(c, W, zone, spec, V, K, e);
        };
        kitPrice._arWrapped = true;
      }

      if (typeof mPrice === 'function' && !mPrice._arWrapped) {
        const origMPrice = mPrice;
        mPrice = function (c, W, y, spec, e) {
          const rIdx = window.__arActiveRenderCutIdx;
          if (typeof rIdx === 'number' && rIdx >= 0) {
            const pOv = cutElementOverrides && cutElementOverrides[rIdx] && cutElementOverrides[rIdx].price;
            if (pOv && (pOv.hidden || (pOv.boxStyle && pOv.boxStyle !== 'default'))) return;
            const defCx = W / 2;
            const defCy = y;
            if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
            if (!window.__arLastRenderedBoxes[rIdx]) window.__arLastRenderedBoxes[rIdx] = {};
            window.__arLastRenderedBoxes[rIdx].price = { cx: defCx, cy: defCy, w: 280, h: 64 };
            if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
            if (!window.__arNativeElementHandled[rIdx]) window.__arNativeElementHandled[rIdx] = {};
            window.__arNativeElementHandled[rIdx].price = true;
            if (pOv && (isCutElementPropCustomized(pOv) || pOv.text)) {
              const sc = Math.max(0.5, Math.min(2.2, Number(pOv.scale) || 1));
              const tx = pOv.customPos && typeof pOv.x === 'number' ? pOv.x * W : defCx;
              const ty = pOv.customPos && typeof pOv.y === 'number' ? pOv.y * 960 : defCy;
              const localSec = window.__arActiveRenderLocalSec || 0;
              const ast = computeArElementAnimState(pOv.anim || 'default', localSec);
              const nextSpec = pOv.color ? Object.assign({}, spec, { accent: pOv.color }) : spec;
              const savedDiscount = campaign ? campaign.discount : undefined;
              if (pOv.text && campaign) campaign.discount = pOv.text;
              c.save();
              c.globalAlpha *= Math.max(0, Math.min(1, ast.alpha));
              c.translate(tx + ast.dx, ty + ast.dy);
              if (ast.rot) c.rotate(ast.rot);
              c.scale(sc * ast.scaleX, sc * ast.scaleY);
              c.translate(-defCx, -defCy);
              window.__arLastRenderedBoxes[rIdx].price = { cx: tx + ast.dx, cy: ty + ast.dy, w: 280 * sc, h: 64 * sc };
              origMPrice(c, W, y, nextSpec, e);
              c.restore();
              if (pOv.text && campaign) campaign.discount = savedDiscount;
              return;
            }
          }
          return origMPrice(c, W, y, spec, e);
        };
        mPrice._arWrapped = true;
      }
    })();

    function arCapturePrevCutFrame(srcCanvas, cutIdx) {
      if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return;
      if (!window.__arPrevCutFrame) {
        const oc = document.createElement('canvas');
        oc.width = 540; oc.height = 960;
        window.__arPrevCutFrame = oc;
      }
      try {
        const octx = window.__arPrevCutFrame.getContext('2d');
        octx.clearRect(0, 0, 540, 960);
        octx.drawImage(srcCanvas, 0, 0, 540, 960);
        window.__arPrevCutIdx = cutIdx;
      } catch (_) {}
    }

    function applyCutTransitionPre(c, W, H, transId, localSec, paintPreviousPhoto) {
      if (!transId || transId === 'default' || transId === 'none') return false;
      const isMorph = transId.startsWith('morph');
      const dur = isMorph ? 0.78 : 0.82;
      if (typeof localSec !== 'number' || localSec < 0 || localSec >= dur) return false;
      const tp = Math.max(0, Math.min(1, localSec / dur));
      const ep = tp < 0.5 ? 4 * tp * tp * tp : 1 - Math.pow(-2 * tp + 2, 3) / 2;

      // 원테이크 모핑: 직전 컷 스냅샷이 있으면 검은 화면 대신 이전 장면을 바닥에 그대로 깔아 끊김 없이 이어짐!
      if (paintPreviousPhoto) {
        // 썸네일 렌더나 탐색 직후에도 자막이 섞인 캐시 대신 직전 컷의 사진을 직접 그립니다.
        paintPreviousPhoto(isMorph ? 1 + ep * .08 : 1);
      } else if (isMorph && window.__arPrevCutFrame && window.__arPrevCutIdx !== window.__arActiveRenderCutIdx) {
        c.save();
        const outZoom = 1 + ep * 0.08;
        c.translate(W / 2, H / 2);
        c.scale(outZoom, outZoom);
        c.translate(-W / 2, -H / 2);
        c.drawImage(window.__arPrevCutFrame, 0, 0, W, H);
        c.restore();
      } else {
        c.fillStyle = '#09090b';
        c.fillRect(0, 0, W, H);
      }
      c.save();

      if (transId === 'morphIris') {
        // 원테이크 원형 모핑: 중앙에서 숨 쉬듯 확장되며 살짝 줌 안착
        const maxR = Math.hypot(W, H) * 0.62;
        const r = Math.max(6, maxR * ep);
        c.beginPath();
        c.arc(W / 2, H / 2, r, 0, Math.PI * 2);
        c.clip();
        const z = 1.12 - 0.12 * ep;
        c.translate(W / 2, H / 2); c.scale(z, z); c.translate(-W / 2, -H / 2);
      } else if (transId === 'morphRibbon') {
        // 원테이크 리본 흐름: 부드러운 S-곡선 사선 경계가 화면을 가로지르며 장면 전환
        const sweepX = -W * 0.25 + (W * 1.65) * ep;
        const slant = W * 0.28;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(sweepX, 0);
        c.bezierCurveTo(sweepX + slant * 0.6, H * 0.32, sweepX - slant * 0.9, H * 0.68, sweepX - slant * 0.4, H);
        c.lineTo(0, H);
        c.closePath();
        c.clip();
        c.translate((1 - ep) * 24, 0);
      } else if (transId === 'morphLiquid') {
        // 원테이크 물결 모핑: 유기적인 사인파 물결 경계가 아래에서 위로 차오르며 이어짐
        const baseY = H * (1.06 - 1.16 * ep);
        const amp = Math.sin(ep * Math.PI) * 44;
        c.beginPath();
        c.moveTo(0, H);
        c.lineTo(0, baseY);
        const steps = 16;
        for (let i = 0; i <= steps; i++) {
          const px = (i / steps) * W;
          const wy = baseY + Math.sin((i / steps) * Math.PI * 2.2 + ep * 5.2) * amp;
          c.lineTo(px, wy);
        }
        c.lineTo(W, H);
        c.closePath();
        c.clip();
        const z = 1.07 - 0.07 * ep;
        c.translate(W / 2, H / 2); c.scale(z, z); c.translate(-W / 2, -H / 2);
      } else if (transId === 'morphDoor') {
        // 원테이크 슬릿 열림: 중앙에서 좌우로 커튼이 매끄럽게 갈라지며 다음 컷 등장
        const halfW = (W / 2) * ep;
        c.beginPath();
        c.rect(W / 2 - halfW, 0, halfW * 2, H);
        c.clip();
        const z = 1.09 - 0.09 * ep;
        c.translate(W / 2, H / 2); c.scale(z, z); c.translate(-W / 2, -H / 2);
      } else if (transId === 'morphOrbit') {
        // 원테이크 궤도 회전: 부채꼴 원호 스윕 + 미세 회전 안착
        const maxR = Math.hypot(W, H) * 0.72;
        const startA = -Math.PI / 2;
        const endA = startA + Math.PI * 2 * ep;
        c.beginPath();
        c.moveTo(W / 2, H / 2);
        c.arc(W / 2, H / 2, maxR, startA, endA);
        c.closePath();
        c.clip();
        const ang = (1 - ep) * 0.14;
        const z = 1.08 - 0.08 * ep;
        c.translate(W / 2, H / 2); c.rotate(ang); c.scale(z, z); c.translate(-W / 2, -H / 2);
      } else if (transId === 'pushLeft') {
        c.translate((1 - ep) * W, 0);
      } else if (transId === 'pushRight') {
        c.translate(-(1 - ep) * W, 0);
      } else if (transId === 'pushUp') {
        c.translate(0, (1 - ep) * H);
      } else if (transId === 'pushDown') {
        c.translate(0, -(1 - ep) * H);
      } else if (transId === 'zoomIn') {
        const z = 0.52 + 0.48 * ep;
        c.globalAlpha *= ep;
        c.translate(W / 2, H / 2);
        c.scale(z, z);
        c.translate(-W / 2, -H / 2);
      } else if (transId === 'zoomOut') {
        const z = 1.48 - 0.48 * ep;
        c.globalAlpha *= ep;
        c.translate(W / 2, H / 2);
        c.scale(z, z);
        c.translate(-W / 2, -H / 2);
      } else if (transId === 'circleWipe' || transId === 'pingWipe') {
        const maxR = Math.hypot(W, H) * 0.58;
        c.beginPath();
        c.arc(W / 2, H / 2, Math.max(4, maxR * ep), 0, Math.PI * 2);
        c.clip();
      } else if (transId === 'diamondWipe') {
        const r = (W + H) * 0.62 * ep;
        c.beginPath();
        c.moveTo(W / 2, H / 2 - r);
        c.lineTo(W / 2 + r, H / 2);
        c.lineTo(W / 2, H / 2 + r);
        c.lineTo(W / 2 - r, H / 2);
        c.closePath();
        c.clip();
      } else if (transId === 'blinds') {
        const slats = 8;
        const sh = H / slats;
        c.beginPath();
        for (let i = 0; i < slats; i++) {
          c.rect(0, i * sh, W, sh * ep);
        }
        c.clip();
      } else if (transId === 'spin') {
        const z = 0.35 + 0.65 * ep;
        const ang = (1 - ep) * 0.48;
        c.globalAlpha *= ep;
        c.translate(W / 2, H / 2);
        c.rotate(ang);
        c.scale(z, z);
        c.translate(-W / 2, -H / 2);
      } else if (transId === 'glitch') {
        const jitter = (1 - ep) * 28 * Math.sin(localSec * 95);
        c.translate(jitter, 0);
      }
      return true;
    }

    function applyCutTransitionPost(c, W, H, transId, localSec, hadPre) {
      if (hadPre) c.restore();
      if (!transId || transId === 'default' || transId === 'none') return;
      const isMorph = transId.startsWith('morph');
      const dur = isMorph ? 0.78 : 0.82;
      if (typeof localSec !== 'number' || localSec < 0 || localSec >= dur) return;
      const tp = Math.max(0, Math.min(1, localSec / dur));
      const ep = tp < 0.5 ? 4 * tp * tp * tp : 1 - Math.pow(-2 * tp + 2, 3) / 2;

      c.save();
      if (transId === 'morphIris') {
        const maxR = Math.hypot(W, H) * 0.62;
        const r = Math.max(6, maxR * ep);
        const fade = Math.sin(ep * Math.PI);
        c.strokeStyle = `rgba(255,255,255,${(fade * 0.85).toFixed(3)})`;
        c.lineWidth = Math.max(1.5, 5 * (1 - ep * 0.6));
        c.beginPath(); c.arc(W / 2, H / 2, r, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = `rgba(147,197,253,${(fade * 0.48).toFixed(3)})`;
        c.lineWidth = 2;
        c.beginPath(); c.arc(W / 2, H / 2, r * 0.92, 0, Math.PI * 2); c.stroke();
      } else if (transId === 'morphRibbon') {
        const sweepX = -W * 0.25 + (W * 1.65) * ep;
        const slant = W * 0.28;
        const fade = Math.sin(ep * Math.PI);
        c.strokeStyle = `rgba(255,255,255,${(fade * 0.9).toFixed(3)})`;
        c.lineWidth = 8 * fade + 2;
        c.beginPath();
        c.moveTo(sweepX, 0);
        c.bezierCurveTo(sweepX + slant * 0.6, H * 0.32, sweepX - slant * 0.9, H * 0.68, sweepX - slant * 0.4, H);
        c.stroke();
      } else if (transId === 'morphLiquid') {
        const baseY = H * (1.06 - 1.16 * ep);
        const amp = Math.sin(ep * Math.PI) * 44;
        const fade = Math.sin(ep * Math.PI);
        c.strokeStyle = `rgba(255,255,255,${(fade * 0.85).toFixed(3)})`;
        c.lineWidth = 4;
        c.beginPath();
        const steps = 16;
        for (let i = 0; i <= steps; i++) {
          const px = (i / steps) * W;
          const wy = baseY + Math.sin((i / steps) * Math.PI * 2.2 + ep * 5.2) * amp;
          if (i === 0) c.moveTo(px, wy); else c.lineTo(px, wy);
        }
        c.stroke();
      } else if (transId === 'morphDoor') {
        const halfW = (W / 2) * ep;
        const fade = Math.sin(ep * Math.PI);
        c.fillStyle = `rgba(255,255,255,${(fade * 0.85).toFixed(3)})`;
        c.fillRect(W / 2 - halfW - 2, 0, 4, H);
        c.fillRect(W / 2 + halfW - 2, 0, 4, H);
      } else if (transId === 'morphOrbit') {
        const fade = Math.sin(ep * Math.PI);
        const ang = -Math.PI / 2 + Math.PI * 2 * ep;
        const maxR = Math.hypot(W, H) * 0.65;
        c.strokeStyle = `rgba(255,255,255,${(fade * 0.8).toFixed(3)})`;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(W / 2, H / 2);
        c.lineTo(W / 2 + Math.cos(ang) * maxR, H / 2 + Math.sin(ang) * maxR);
        c.stroke();
      } else if (transId === 'whiteFlash') {
        c.fillStyle = `rgba(255,255,255,${((1 - ep) * 0.92).toFixed(3)})`;
        c.fillRect(0, 0, W, H);
      } else if (transId === 'blackDissolve') {
        c.fillStyle = `rgba(0,0,0,${((1 - ep) * 0.94).toFixed(3)})`;
        c.fillRect(0, 0, W, H);
      } else if (transId === 'crossfade') {
        c.fillStyle = `rgba(12,12,16,${((1 - ep) * 0.78).toFixed(3)})`;
        c.fillRect(0, 0, W, H);
      } else if (transId === 'glitch') {
        const a = (1 - ep) * 0.38;
        c.fillStyle = `rgba(56,189,248,${a.toFixed(3)})`;
        c.fillRect(0, (H * 0.28) | 0, W, 18);
        c.fillStyle = `rgba(244,63,94,${a.toFixed(3)})`;
        c.fillRect(0, (H * 0.64) | 0, W, 14);
      } else if (transId === 'pingWipe') {
        // script-to-motion FXKit.pingWipe: expanding sonar ring + deterministic spark ring
        const maxR = Math.hypot(W, H) * 0.58;
        const r = Math.max(4, maxR * ep);
        c.strokeStyle = `rgba(89, 243, 224, ${(1 - ep) * 0.9})`;
        c.lineWidth = 4 * (1 - ep * 0.5);
        c.beginPath();
        c.arc(W / 2, H / 2, r, 0, Math.PI * 2);
        c.stroke();
        if (ep > 0.08) {
          c.strokeStyle = `rgba(255, 255, 255, ${(1 - ep) * 0.45})`;
          c.lineWidth = 2;
          c.beginPath();
          c.arc(W / 2, H / 2, r * 0.86, 0, Math.PI * 2);
          c.stroke();
        }
        for (let si = 0; si < 18; si++) {
          const ang = (si / 18) * Math.PI * 2 + ep * 0.5;
          const sx = W / 2 + Math.cos(ang) * r;
          const sy = H / 2 + Math.sin(ang) * r;
          c.fillStyle = `rgba(180, 255, 245, ${(1 - ep) * 0.85})`;
          c.beginPath();
          c.arc(sx, sy, 2.5 * (1 - ep * 0.4), 0, Math.PI * 2);
          c.fill();
        }
      } else if (transId === 'cineLightSweep') {
        // script-to-motion FXKit.leak + subtle warm flash
        c.globalCompositeOperation = 'screen';
        const sx = W * (-0.2 + 1.4 * ep);
        const sy = H * 0.45;
        const lk = c.createRadialGradient(sx, sy, 12, sx, sy, W * 0.72);
        const peak = Math.sin(ep * Math.PI);
        lk.addColorStop(0, `rgba(255, 224, 178, ${(peak * 0.65).toFixed(3)})`);
        lk.addColorStop(0.5, `rgba(255, 138, 80, ${(peak * 0.28).toFixed(3)})`);
        lk.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = lk;
        c.fillRect(0, 0, W, H);
      }
      c.restore();
    }

    function renderGenreFrame(t, mainDuration, totalCuts, d) {
      const c = ctx;
      // 09-renderer.js에서 ctx.setTransform(canvas.width/540, 0, 0, canvas.height/960, 0, 0)으로
      // 논리 좌표계를 540×960에 고정하므로, 1080×1920 내보내기 중에도 항상 논리 크기(540×960)를 사용해야 2배 확대 잘림이 발생하지 않음
      const W = 540;
      const H = 960;
      const cutDur = mainDuration / totalCuts;
      const activeCutIdx = t < mainDuration ? Math.min(totalCuts - 1, Math.floor(t / cutDur)) : -1;
      // 컷마다 섞기: 이 컷에 정한 디자인으로 그림 (엔딩은 대표 디자인)
      window.__arMixCut = campaign.cutDesigns ? activeCutIdx : -1;
      const baseDesign = getActiveDesign();
      const localSec = activeCutIdx >= 0 ? (t - activeCutIdx * cutDur) : 0;
      const isStillLookbook = baseDesign?.mstyle === 'in_lookbook_still';
      const chosenTransition = campaign.cutTransitions?.[activeCutIdx];
      const transId = campaign.isPhotoCollageMode ? (chosenTransition && chosenTransition !== 'default' ? chosenTransition : 'none') : isStillLookbook ? 'none' : (chosenTransition || 'default');
      window.__arActiveRenderCutIdx = activeCutIdx;
      window.__arActiveRenderLocalSec = localSec;
      window.__arInsideMotionCaptionCard = false;
      if (activeCutIdx >= 0) {
        if (!window.__arLastRenderedBoxes) window.__arLastRenderedBoxes = {};
        window.__arLastRenderedBoxes[activeCutIdx] = {};
        if (!window.__arNativeElementHandled) window.__arNativeElementHandled = {};
        window.__arNativeElementHandled[activeCutIdx] = {};
      }

      // 컷별 요소 오버라이드: kit / motion 엔진은 각 네이티브 훅(kitCaption, kitHead, mCaption, inLabel 등)에서 템플릿 원본 디자인을 유지한 채 이동·크기·색상·폰트·애니메이션을 직접 적용하며, genre 엔진이거나 박스 디자인을 새로 고른 경우에만 오버레이 렌더러가 대체함
      const ov = activeCutIdx >= 0 && cutElementOverrides ? cutElementOverrides[activeCutIdx] : null;
      const isNativeHookEngine = baseDesign && (baseDesign.engine === 'kit' || baseDesign.engine === 'motion');
      const hasCustomBadge = !!(ov && ov.badge && (isNativeHookEngine ? (ov.badge.hidden || (ov.badge.boxStyle && ov.badge.boxStyle !== 'default')) : isCutElementPropCustomized(ov.badge)));
      const design = ov && ov.badge && (hasCustomBadge || ov.badge.text)
        ? Object.assign({}, baseDesign, {
            head: hasCustomBadge ? 'none' : baseDesign.head,
            label: ov.badge.hidden ? '' : (ov.badge.text || baseDesign.label)
          })
        : baseDesign;
      const V = buildDesignVariant(design, getActivePalette());
      if (ov && ov.badge) {
        if (hasCustomBadge) {
          V.label = '';
        } else if (ov.badge.text) {
          V.label = ov.badge.text;
        }
      }

      const isRefMotion = !!(baseDesign && baseDesign.mstyle === 'reference');
      const suppressBaseCaption = !!(ov && ov.caption && (!isNativeHookEngine || isRefMotion) && isCutElementPropCustomized(ov.caption));
      const savedCutCap = suppressBaseCaption && campaign.cutCaptions ? campaign.cutCaptions[activeCutIdx] : undefined;
      const savedHook = suppressBaseCaption ? campaign.hook : undefined;
      if (suppressBaseCaption) {
        if (Array.isArray(campaign.cutCaptions)) campaign.cutCaptions[activeCutIdx] = ' ';
        campaign.hook = ' ';
      }

      c.save();
      c.textBaseline = 'alphabetic';
      c.globalAlpha = 1;
      c.setLineDash([]);
      c.shadowBlur = 0;
      const travelStyle=design.referenceStyle;
      const travelScene=activeCutIdx>=0 && !campaign.isPhotoCollageMode && !campaign.scenePlan?.[activeCutIdx]?.customLayout &&
        AR_TRAVEL_MASK_LAYOUTS.has(travelStyle?.layout) ? kitScene(t,mainDuration,false) : null;
      let hadTransPre = false;
      try {
        if (t < mainDuration) {
          const paintPreviousPhoto=travelScene ? zoom=>mPhoto(c,arReferenceFanScene(travelScene,Math.max(0,activeCutIdx-1)),0,0,0,W,H,zoom) : null;
          hadTransPre = applyCutTransitionPre(c, W, H, transId, localSec, paintPreviousPhoto);
        }
        // 사진 탭 또는 요소 편집 모달에서 이 컷의 화면 배치(customLayout)를 변경했으면, 모션·장르 디자인이어도 그 컷은 고른 배치로 그림
        if (t < mainDuration && design.engine !== 'kit' && !isStillLookbook) {
          const cIdx = activeCutIdx;
          const cPlan = (campaign.scenePlan && campaign.scenePlan[cIdx]) || {};
          if (cPlan.customLayout) {
            const kd = arCutKitDesign(design);
            if (kd) {
              const KV = buildDesignVariant(kd, getActivePalette());
              renderKitFrame(c, W, H, t, mainDuration, totalCuts, d, kd, KV);
              if (suppressBaseCaption) {
                if (Array.isArray(campaign.cutCaptions)) campaign.cutCaptions[activeCutIdx] = savedCutCap;
                campaign.hook = savedHook;
              }
              const frac = Math.min(1, Math.max(0, (t - cIdx * cutDur) / cutDur));
              if (cPlan._customWidget && cPlan.widget) {
                drawCustomCutWidget(c, W, H, t, cIdx, frac, cPlan.widget, d, KV);
              }
              drawCustomCutDecoOverlay(c, W, H, t, mainDuration, totalCuts, cutDur, kd, KV);
              applyCutTransitionPost(c, W, H, transId, localSec, hadTransPre);
              hadTransPre = false;
              return;
            }
          }
        }
        if (travelScene) {
          const frac = mClamp(localSec / cutDur);
          const caption = gCleanCaption(campaign.cutCaptions?.[activeCutIdx] ?? campaign.hook ?? '');
          const title = arTravelHeading(suppressBaseCaption ? savedHook : campaign.hook, suppressBaseCaption && activeCutIdx===0 ? savedCutCap : campaign.cutCaptions?.[0]);
          c.fillStyle=travelStyle.background;c.fillRect(0,0,W,H);
          arTravelMaskFrame(c,W,H,travelScene,travelStyle,activeCutIdx,frac,totalCuts,title);
          const plan = campaign.scenePlan?.[activeCutIdx];
          if(plan?._customWidget && plan.widget) drawCustomCutWidget(c,W,H,t,activeCutIdx,frac,plan.widget,d,V);
          drawCutVisualDecorations(c,W,H,t,activeCutIdx,design,V);
          applyCutTransitionPost(c,W,H,transId,localSec,hadTransPre);
          hadTransPre=false;
          // finally가 전환용 사진을 저장한 뒤 호출합니다. 편집 좌표와 자막에는 컷 변환이 남지 않습니다.
          return () => {
            c.save();
            try {
              if(!suppressBaseCaption) arTravelSubtitle(c,W,H,caption,travelStyle,window.__arLastRenderedBoxes?.[activeCutIdx]);
              inSign(c,d,W/2,H*.94,travelStyle.foreground,'center',W*.03);
              drawCutForeground(c,W,H,activeCutIdx,localSec,design,V);
            } finally {c.restore();}
          };
        }
        if (design.engine === 'motion') {
          const keepFinishedCard = isStillLookbook && campaign.lookbookFinishedCards;
          // 직접 fillText로 자막을 그리는 모든 모션/에디토리얼/화풍 테마도 실제 그려진 자막 좌표를 자동 추적
          let autoCap = null;
          const trackCap = activeCutIdx >= 0 && !window.__exportingVideo && typeof c.getTransform === 'function';
          const origFillText = trackCap ? c.fillText : null;
          const capTarget = trackCap ? gCleanCaption((campaign.cutCaptions && campaign.cutCaptions[activeCutIdx]) || campaign.hook || '').replace(/\s+/g, '') : '';
          const dprX = (c.canvas && c.canvas.width) ? (c.canvas.width / W) : 1;
          const dprY = (c.canvas && c.canvas.height) ? (c.canvas.height / H) : 1;
          if (trackCap && capTarget) {
            c.fillText = function (txt, tx, ty) {
              const res = origFillText.apply(this, arguments);
              try {
                const s = String(txt || '').trim().replace(/\s+/g, '');
                if (s.length >= 2 && capTarget.includes(s)) {
                  const tw = this.measureText(String(txt || '')).width;
                  const fm = String(this.font || '').match(/(\d+(?:\.\d+)?)px/);
                  const fh = fm ? parseFloat(fm[1]) : 28;
                  let lx0 = tx, lx1 = tx + tw;
                  if (this.textAlign === 'center') { lx0 = tx - tw / 2; lx1 = tx + tw / 2; }
                  else if (this.textAlign === 'right' || this.textAlign === 'end') { lx0 = tx - tw; lx1 = tx; }
                  let ly0 = ty - fh * 0.8, ly1 = ty + fh * 0.25;
                  if (this.textBaseline === 'middle') { ly0 = ty - fh * 0.55; ly1 = ty + fh * 0.55; }
                  else if (this.textBaseline === 'top' || this.textBaseline === 'hanging') { ly0 = ty; ly1 = ty + fh * 1.1; }
                  const m = this.getTransform();
                  const pts = [[lx0, ly0], [lx1, ly0], [lx0, ly1], [lx1, ly1]];
                  for (const [px, py] of pts) {
                    const gx = (m.a * px + m.c * py + m.e) / dprX;
                    const gy = (m.b * px + m.d * py + m.f) / dprY;
                    if (!autoCap) autoCap = { minX: gx, minY: gy, maxX: gx, maxY: gy };
                    else {
                      if (gx < autoCap.minX) autoCap.minX = gx;
                      if (gy < autoCap.minY) autoCap.minY = gy;
                      if (gx > autoCap.maxX) autoCap.maxX = gx;
                      if (gy > autoCap.maxY) autoCap.maxY = gy;
                    }
                  }
                }
              } catch (_) {}
              return res;
            };
          }
          try {
            renderMotionFrame(c, W, H, t, mainDuration, totalCuts, d, design, V);
          } finally {
            if (origFillText) c.fillText = origFillText;
          }
          if (autoCap && activeCutIdx >= 0 && window.__arLastRenderedBoxes && window.__arLastRenderedBoxes[activeCutIdx] && !window.__arLastRenderedBoxes[activeCutIdx].caption) {
            const bw = Math.min(W - 24, Math.max(120, (autoCap.maxX - autoCap.minX) + 34));
            const bh = Math.min(H * 0.45, Math.max(46, (autoCap.maxY - autoCap.minY) + 22));
            window.__arLastRenderedBoxes[activeCutIdx].caption = {
              cx: Math.max(bw / 2, Math.min(W - bw / 2, (autoCap.minX + autoCap.maxX) / 2)),
              cy: Math.max(bh / 2, Math.min(H - bh / 2, (autoCap.minY + autoCap.maxY) / 2)),
              w: bw,
              h: bh
            };
          }
          if (suppressBaseCaption) {
            if (Array.isArray(campaign.cutCaptions)) campaign.cutCaptions[activeCutIdx] = savedCutCap;
            campaign.hook = savedHook;
          }
          if (t < mainDuration && !keepFinishedCard) {
            const cutIdx = activeCutIdx;
            const plan = (campaign.scenePlan && campaign.scenePlan[cutIdx]) || {};
            const overlayTime = isStillLookbook ? (cutIdx + 0.5) * cutDur : t;
            if (plan._customWidget && plan.widget) {
              const frac = Math.min(1, Math.max(0, (overlayTime - cutIdx * cutDur) / cutDur));
              drawCustomCutWidget(c, W, H, overlayTime, cutIdx, frac, plan.widget, d, V);
            }
            drawCustomCutDecoOverlay(c, W, H, overlayTime, mainDuration, totalCuts, cutDur, design, V);
            applyCutTransitionPost(c, W, H, transId, localSec, hadTransPre);
            hadTransPre = false;
          }
          return;
        }
        if (design.engine === 'kit') {
          renderKitFrame(c, W, H, t, mainDuration, totalCuts, d, design, V);
          if (suppressBaseCaption) {
            if (Array.isArray(campaign.cutCaptions)) campaign.cutCaptions[activeCutIdx] = savedCutCap;
            campaign.hook = savedHook;
          }
          if (t < mainDuration) {
            const cutIdx = activeCutIdx;
            const plan = (campaign.scenePlan && campaign.scenePlan[cutIdx]) || {};
            if (plan._customWidget && plan.widget) {
              const frac = Math.min(1, Math.max(0, (t - cutIdx * cutDur) / cutDur));
              drawCustomCutWidget(c, W, H, t, cutIdx, frac, plan.widget, d, V);
            }
            drawCustomCutDecoOverlay(c, W, H, t, mainDuration, totalCuts, cutDur, design, V);
            applyCutTransitionPost(c, W, H, transId, localSec, hadTransPre);
            hadTransPre = false;
          }
          return;
        }

        if (t < mainDuration) {
          if (typeof campaign !== 'undefined' && campaign && campaign.isPhotoCollageMode && typeof arRenderCollageThemedFullBleed === 'function') {
            arRenderCollageThemedFullBleed(c, W, H, t, mainDuration, totalCuts, d, design, V);
            const cutIdx = activeCutIdx;
            const local = Math.min(1, Math.max(0, (t - cutIdx * cutDur) / cutDur));
            const activePlan = (campaign.scenePlan && campaign.scenePlan[cutIdx]) || {};
            if (activePlan._customWidget && activePlan.widget) {
              drawCustomCutWidget(c, W, H, t, cutIdx, local, activePlan.widget, d, V);
            }
            drawCustomCutDecoOverlay(c, W, H, t, mainDuration, totalCuts, cutDur, design, V);
            applyCutTransitionPost(c, W, H, transId, localSec, hadTransPre);
            hadTransPre = false;
            return;
          }
          drawGenreBackground(c, W, H, t, mainDuration, V, false);
          const cutIdx = activeCutIdx;
          const local = Math.min(1, Math.max(0, (t - cutIdx * cutDur) / cutDur));
          const raw = suppressBaseCaption ? '' : ((campaign.cutCaptions && campaign.cutCaptions[cutIdx]) || campaign.hook || '');
          const caption = gCleanCaption(raw);
          const info = {
            V,
            d,
            cutIdx,
            local: Math.min(1, localSec / 1.2),
            frac: local,
            caption,
            isPrice: gIsPriceCut(raw),
            cutDur,
            totalCuts,
            high: design.high,
            alt: design.alt
          };
          if (V.genre === 'sale') drawSaleMain(c, W, H, t, info);
          else if (V.genre === 'luxury') drawLuxuryMain(c, W, H, t, info);
          else if (V.genre === 'ev') drawEvMain(c, W, H, t, info);
          else if (V.genre === 'sports') drawSportsMain(c, W, H, t, info);
          else if (V.genre === 'finance') drawFinanceMain(c, W, H, t, info);
          else drawTrustMain(c, W, H, t, info);
          if (V.genre !== 'finance') drawDealerChip(c, d, W, H, V, gEase(t / 0.6));
          if (suppressBaseCaption) {
            if (Array.isArray(campaign.cutCaptions)) campaign.cutCaptions[activeCutIdx] = savedCutCap;
            campaign.hook = savedHook;
          }
          const activePlan = (campaign.scenePlan && campaign.scenePlan[cutIdx]) || {};
          if (activePlan._customWidget && activePlan.widget) {
            drawCustomCutWidget(c, W, H, t, cutIdx, local, activePlan.widget, d, V);
          }
          drawCustomCutDecoOverlay(c, W, H, t, mainDuration, totalCuts, cutDur, design, V);
          applyCutTransitionPost(c, W, H, transId, localSec, hadTransPre);
          hadTransPre = false;
        } else {
          syncCutVideos(-1, 0);
          drawGenreBackground(c, W, H, t, mainDuration, V, true);
          const local = Math.min(1, (t - mainDuration) / 1.2);
          if (design.cover) drawCoverOutro(c, W, H, t, local, V, d);
          else drawGenreOutro(c, W, H, t, local, V, d);
        }
      } finally {
        if (hadTransPre) c.restore();
        if (suppressBaseCaption) {
          if (Array.isArray(campaign.cutCaptions)) campaign.cutCaptions[activeCutIdx] = savedCutCap;
          campaign.hook = savedHook;
        }
        window.__arActiveRenderCutIdx = -1;
        c.restore();
        // 원테이크 모핑용 직전 컷 스냅샷 캐시 (전환 완료 후 120ms 간격으로 가볍게 갱신)
        if (activeCutIdx >= 0 && t < mainDuration && localSec >= 0.78 && typeof canvas !== 'undefined' && canvas) {
          const prevSnapKey = `${activeCutIdx}:${Math.floor(localSec * 6)}`;
          if (window.__arPrevCutSnapKey !== prevSnapKey) {
            window.__arPrevCutSnapKey = prevSnapKey;
            arCapturePrevCutFrame(canvas, activeCutIdx);
          }
        }
      }
    }

    // ==========================================================================
    const arOneTakeMorphs = ['morphIris', 'morphRibbon', 'morphLiquid', 'morphDoor', 'morphOrbit'];

    function arHasOneTakeMorphPack() {
      const transitions = campaign.cutTransitions;
      return Array.isArray(transitions) && transitions.length >= 10 &&
        transitions.every((transition, i) => transition === arOneTakeMorphs[i % arOneTakeMorphs.length]);
    }

    function arClearOneTakeMorphPack() {
      if (!arHasOneTakeMorphPack()) return;
      campaign.cutTransitions = [];
      try { localStorage.removeItem('autoreels_cut_transitions'); } catch (_) {}
      window.__timelines?.main?.seek(window.__timelines.main.currentTime);
      arRunReelsCritic();
      arToast('모핑 전환을 해제했습니다.', true);
    }

    function arApplyOneTakeMorphPack() {
      if (typeof campaign === 'undefined' || !campaign) return;
      const cuts = Math.max(4, typeof getTargetCutCount === 'function' ? getTargetCutCount() : 4);
      campaign.cutTransitions = Array.from({ length: Math.max(10, cuts) }, (_, i) => arOneTakeMorphs[i % arOneTakeMorphs.length]);
      try { localStorage.setItem('autoreels_cut_transitions', JSON.stringify(campaign.cutTransitions)); } catch (_) {}
      if (typeof arRunReelsCritic === 'function') arRunReelsCritic();
      if (window.__timelines && window.__timelines.main) {
        window.__timelines.main.seek(0);
      }
      if (typeof arToast === 'function') arToast('✨ 원테이크 모핑 전환 팩(원형·리본·물결·슬릿·궤도)을 모든 컷에 적용했어요!', true);
    }
    if (typeof window !== 'undefined') {
      window.arApplyOneTakeMorphPack = arApplyOneTakeMorphPack;
    }

    // ─── Exact Bounding Box Hooks for Genre & Motion Card Styles + Clean Selection Overlay + Direct On-Canvas Text Editing ───
    (function enhanceCanvasSelectionAndDirectEdit() {
      function recordCutElementBox(cutIdx, key, defCx, defCy, defW, defH) {
        if (cutIdx < 0 || cutIdx > 3) return;
        const allOv = (typeof getCutElementOverride === 'function') ? getCutElementOverride(cutIdx) : null;
        const ov = (allOv && allOv[key]) ? allOv[key] : null;
        const cxBase = (ov && ov.customPos && typeof ov.x === 'number') ? ov.x * 540 : defCx;
        const cyBase = (ov && ov.customPos && typeof ov.y === 'number') ? ov.y * 960 : defCy;
        const rawScale = ov && typeof ov.scale === 'number' && ov.scale > 0 ? ov.scale : 1;
        const sc = rawScale > 4 ? rawScale / 100 : rawScale;
        window.__arLastRenderedBoxes = window.__arLastRenderedBoxes || {};
        window.__arLastRenderedBoxes[cutIdx] = window.__arLastRenderedBoxes[cutIdx] || {};
        window.__arLastRenderedBoxes[cutIdx][key] = {
          cx: Math.max(40, Math.min(500, cxBase)),
          cy: Math.max(40, Math.min(920, cyBase)),
          w: Math.max(80, Math.min(520, defW * sc)),
          h: Math.max(44, Math.min(340, defH * sc)),
          key
        };
      }

      // 1) Genre Engine exact card boxes (info.high / sig / isPrice 반영)
      const genreCaptionCardDefs = {
        drawSaleMain:    (W, H, info) => ({ cx: W / 2, cy: (info && info.high) ? 300 : 560, w: 484, h: 178 }),
        drawLuxuryMain:  (W, H, info) => { const bar = (info && info.V && info.V.sig === 'film') ? 128 : 92; return { cx: W / 2, cy: (info && info.high) ? (bar + 218) : (H - bar - 140), w: 460, h: 165 }; },
        drawEvMain:      (W, H, info) => ({ cx: W / 2, cy: ((info && info.high) ? 190 : 590) + 75, w: 484, h: 165 }),
        drawSportsMain:  (W, H, info) => ({ cx: W / 2, cy: ((info && info.high) ? 190 : 600) + 68, w: 484, h: 155 }),
        drawFinanceMain: (W, H, info) => { const split = info && info.V && info.V.sig === 'split'; const cy = (info && info.isPrice) ? (split ? 825 : 715) : (split ? 525 : 610); return { cx: W / 2, cy, w: 484, h: 150 }; },
        drawTrustMain:   (W, H, info) => ({ cx: W / 2, cy: (info && info.high) ? 150 : 775, w: 476, h: 160 })
      };
      Object.keys(genreCaptionCardDefs).forEach((fnName) => {
        const orig = window[fnName];
        if (typeof orig === 'function' && !orig.__arBoxWrapped) {
          const getBox = genreCaptionCardDefs[fnName];
          const wrapped = function (c, W, H, t, info) {
            const cutIdx = (typeof window.__arActiveRenderCutIdx === 'number') ? window.__arActiveRenderCutIdx : -1;
            const res = orig.call(this, c, W, H, t, info);
            if (cutIdx >= 0 && cutIdx < 4) {
              const box = getBox(W || 540, H || 960, info);
              recordCutElementBox(cutIdx, 'caption', box.cx, box.cy, box.w, box.h);
            }
            return res;
          };
          wrapped.__arBoxWrapped = true;
          window[fnName] = wrapped;
        }
      });

      // 2) Motion Engine custom card styles (in_music, in_lock, in_cal, in_h_plaque, in_g_bookmark, poll)
      if (typeof window.renderMotionFrame === 'function' && !window.renderMotionFrame.__arCardBoxWrapped) {
        const origMotion = window.renderMotionFrame;
        const motionCardMap = {
          in_music:      { caption: { cx: 270, cy: 720, w: 468, h: 196 }, badge: { cx: 270, cy: 92,  w: 260, h: 48 }, price: { cx: 180, cy: 696, w: 260, h: 44 } },
          in_lock:       { caption: { cx: 270, cy: 695, w: 476, h: 170 }, badge: { cx: 270, cy: 196, w: 320, h: 120 }, price: { cx: 220, cy: 650, w: 260, h: 44 } },
          in_cal:        { caption: { cx: 270, cy: 694, w: 468, h: 228 }, badge: { cx: 270, cy: 615, w: 468, h: 70 }, price: { cx: 270, cy: 768, w: 420, h: 52 } },
          in_h_plaque:   { caption: { cx: 270, cy: 720, w: 468, h: 200 }, badge: { cx: 270, cy: 655, w: 280, h: 44 }, price: { cx: 270, cy: 782, w: 320, h: 44 } },
          in_g_bookmark: { caption: { cx: 270, cy: 692, w: 452, h: 236 }, badge: { cx: 270, cy: 604, w: 300, h: 44 }, price: { cx: 270, cy: 774, w: 300, h: 44 } },
          cn_deck:       { caption: { cx: 270, cy: 642, w: 404, h: 175 }, badge: { cx: 115, cy: 122, w: 120, h: 38 }, price: { cx: 270, cy: 556, w: 280, h: 44 } },
          cn_summary:    { caption: { cx: 270, cy: 630, w: 428, h: 195 }, badge: { cx: 150, cy: 140, w: 220, h: 40 }, price: { cx: 270, cy: 528, w: 280, h: 44 } },
          cn_boldquote:  { caption: { cx: 270, cy: 178, w: 464, h: 154 }, badge: { cx: 100, cy: 62,  w: 140, h: 36 }, price: { cx: 270, cy: 716, w: 280, h: 44 } },
          cn_splitbar:   { caption: { cx: 270, cy: 702, w: 452, h: 165 }, badge: { cx: 110, cy: 589, w: 120, h: 36 }, price: { cx: 270, cy: 636, w: 280, h: 44 } },
          stm_split:       { caption: { cx: 270, cy: 725, w: 460, h: 150 }, badge: { cx: 140, cy: 68,  w: 200, h: 36 }, price: { cx: 270, cy: 650, w: 280, h: 44 } },
          stm_ticket:      { caption: { cx: 270, cy: 702, w: 440, h: 130 }, badge: { cx: 120, cy: 584, w: 160, h: 36 }, price: { cx: 270, cy: 642, w: 280, h: 44 } },
          cn_timeline:     { caption: { cx: 299, cy: 640, w: 414, h: 180 }, badge: { cx: 160, cy: 514, w: 180, h: 36 }, price: { cx: 299, cy: 560, w: 280, h: 44 } },
          cn_qna:          { caption: { cx: 270, cy: 668, w: 424, h: 145 }, badge: { cx: 120, cy: 87,  w: 140, h: 36 }, price: { cx: 270, cy: 610, w: 280, h: 44 } },
          cn_compare:      { caption: { cx: 270, cy: 662, w: 432, h: 185 }, badge: { cx: 111, cy: 102, w: 140, h: 36 }, price: { cx: 270, cy: 586, w: 280, h: 44 } },
          cn_receipt:      { caption: { cx: 270, cy: 628, w: 404, h: 175 }, badge: { cx: 120, cy: 116, w: 160, h: 36 }, price: { cx: 270, cy: 552, w: 280, h: 44 } },
          cn_polaroid_duo: { caption: { cx: 270, cy: 675, w: 456, h: 165 }, badge: { cx: 270, cy: 558, w: 200, h: 36 }, price: { cx: 270, cy: 606, w: 280, h: 44 } },
          stm_glassbar:    { caption: { cx: 276, cy: 714, w: 412, h: 108 }, badge: { cx: 130, cy: 636, w: 180, h: 36 }, price: { cx: 270, cy: 672, w: 280, h: 44 } },
          poll:            { caption: { cx: 270, cy: 676, w: 468, h: 232 }, badge: { cx: 270, cy: 590, w: 240, h: 44 }, price: { cx: 270, cy: 735, w: 428, h: 108 } }
        };
        const wrappedMotion = function (c, W, H, s, t, m) {
          const res = origMotion.apply(this, arguments);
          const cutIdx = (typeof window.__arActiveRenderCutIdx === 'number') ? window.__arActiveRenderCutIdx : -1;
          if (cutIdx >= 0 && cutIdx < 4 && m && motionCardMap[m.id]) {
            const defs = motionCardMap[m.id];
            if (defs.caption) recordCutElementBox(cutIdx, 'caption', defs.caption.cx, defs.caption.cy, defs.caption.w, defs.caption.h);
            if (defs.badge)   recordCutElementBox(cutIdx, 'badge',   defs.badge.cx,   defs.badge.cy,   defs.badge.w,   defs.badge.h);
            if (defs.price)   recordCutElementBox(cutIdx, 'price',   defs.price.cx,   defs.price.cy,   defs.price.w,   defs.price.h);
          }
          return res;
        };
        wrappedMotion.__arCardBoxWrapped = true;
        window.renderMotionFrame = wrappedMotion;
      }

      // 3) Direct On-Canvas Floating Text Editor (#arCanvasInlineInputWrap)
      function isTextElementKey(key) {
        if (!key || key === 'none' || key === 'photo' || key === 'transition' || key === 'deco') return false;
        if (key === 'caption' || key === 'badge' || key === 'price' || key === 'chip') return true;
        if (String(key).startsWith('overlay:')) {
          const idx = Number(String(key).split(':')[1]);
          const list = typeof getCutOverlayList === 'function' ? getCutOverlayList(window.__arPinnedCut) : [];
          const it = list[idx];
          return !!(it && (it.type === 'text' || (it.type === 'sticker' && it.variant === 'widget')));
        }
        return false;
      }

      function getCanvasElementLabel(key) {
        if (key === 'caption') return '컷 자막';
        if (key === 'badge') return '상단 라벨';
        if (key === 'price') return '혜택 배지';
        if (key === 'chip') return '프로필·상호';
        if (String(key).startsWith('overlay:')) return '오버레이 문구';
        return '문구';
      }

      function getCanvasElementCurrentText(cutIdx, key) {
        if (String(key).startsWith('overlay:')) {
          const idx = Number(String(key).split(':')[1]);
          const list = typeof getCutOverlayList === 'function' ? getCutOverlayList(cutIdx) : [];
          const it = list[idx];
          if (!it) return '';
          return it.type === 'text' ? String(it.text || '') : String(it.customText || it.text || '');
        }
        if (key === 'caption') {
          if (campaign && Array.isArray(campaign.cutCaptions) && campaign.cutCaptions[cutIdx]) {
            return String(campaign.cutCaptions[cutIdx]);
          }
          return (campaign && campaign.hook) ? String(campaign.hook) : '';
        }
        const ov = (typeof getCutElementOverride === 'function') ? getCutElementOverride(cutIdx) : null;
        if (ov && ov[key] && ov[key].text) return String(ov[key].text);
        if (key === 'badge') {
          const design = typeof getActiveDesign === 'function' ? getActiveDesign() : {};
          return (window.__arLastDetectedBadgeText && window.__arLastDetectedBadgeText[cutIdx]) || (design && design.label) || '';
        }
        if (key === 'price') {
          return (typeof arPriceTag === 'function' ? arPriceTag() : '') || (campaign && campaign.discount) || '';
        }
        if (key === 'chip') {
          const dObj = typeof getActiveDealer === 'function' ? getActiveDealer() : {};
          return `${dObj.name || ''} ${dObj.title || dObj.branch || ''}`.trim();
        }
        return '';
      }

      function applyCanvasElementLiveText(cutIdx, key, val) {
        if (String(key).startsWith('overlay:')) {
          const idx = Number(String(key).split(':')[1]);
          if (typeof updateSelectedOverlayProp === 'function') {
            updateSelectedOverlayProp(cutIdx, idx, 'text', val, false);
          }
          return;
        }
        if (key === 'caption' && typeof updateCutCaptionDirect === 'function') {
          updateCutCaptionDirect(cutIdx, val);
          const ov = (typeof getCutElementOverride === 'function') ? getCutElementOverride(cutIdx) : null;
          if (ov && ov.caption && ov.caption.text) {
            ov.caption.text = val;
          }
        } else if (typeof updateCutElementOverride === 'function') {
          updateCutElementOverride(cutIdx, key, 'text', val, false);
        }
      }

      function ensureCanvasDirectTextEditorDom() {
        const vp = document.getElementById('previewViewport');
        if (!vp) return null;
        let wrap = document.getElementById('arCanvasInlineInputWrap');
        if (!wrap) {
          wrap = document.createElement('div');
          wrap.id = 'arCanvasInlineInputWrap';
          wrap.innerHTML = `
            <textarea id="arCanvasInlineInput" rows="2" placeholder="문구를 직접 입력하세요"></textarea>
            <div class="ar-canvas-inline-toolbar">
              <span class="ar-hint" id="arCanvasInlineHint">줄바꿈 키 = 여기서 줄 나누기</span>
              <div style="display:flex;gap:5px;align-items:center;">
                <button type="button" class="ar-cancel-btn" id="arCanvasInlineCancelBtn">취소</button>
                <button type="button" id="arCanvasInlineDoneBtn">완료</button>
              </div>
            </div>
          `;
          vp.appendChild(wrap);

          const ta = wrap.querySelector('#arCanvasInlineInput');
          const doneBtn = wrap.querySelector('#arCanvasInlineDoneBtn');
          const cancelBtn = wrap.querySelector('#arCanvasInlineCancelBtn');

          ta.addEventListener('pointerdown', (e) => e.stopPropagation());
          ta.addEventListener('mousedown', (e) => e.stopPropagation());
          ta.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
          wrap.addEventListener('pointerdown', (e) => e.stopPropagation());
          wrap.addEventListener('mousedown', (e) => e.stopPropagation());
          wrap.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

          ta.addEventListener('input', () => {
            if (!wrap.__editCtx) return;
            const { cutIdx, key } = wrap.__editCtx;
            applyCanvasElementLiveText(cutIdx, key, ta.value);
            if (window.__timelines && window.__timelines.main) {
              window.__timelines.main.seek(window.__timelines.main.currentTime);
            }
          });

          ta.addEventListener('keydown', (e) => {
            // 휴대폰은 줄바꿈 키가 곧 Enter라서, 터치 화면에서는 Enter = 줄 나누기, 완료는 버튼으로
            const touch = (() => { try { return window.matchMedia('(pointer: coarse)').matches; } catch (er) { return false; } })();
            if (e.key === 'Enter' && !e.shiftKey && !touch) {
              e.preventDefault();
              closeCanvasDirectTextEdit(true);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              closeCanvasDirectTextEdit(false);
            }
          });

          doneBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeCanvasDirectTextEdit(true);
          });

          cancelBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeCanvasDirectTextEdit(false);
          });
        }
        return wrap;
      }

      function openCanvasDirectTextEdit(cutIdx, elKey) {
        const targetCut = (typeof cutIdx === 'number' && cutIdx >= 0) ? cutIdx : window.__arPinnedCut;
        if (typeof targetCut !== 'number' || targetCut < 0) return;
        const key = elKey || window.__arActiveCutElKey || 'caption';
        if (!isTextElementKey(key)) return;
        if (typeof closePresetDrawer === 'function') closePresetDrawer();

        const wrap = ensureCanvasDirectTextEditorDom();
        const vp = document.getElementById('previewViewport');
        if (!wrap || !vp) return;

        let hb = null;
        if (String(key).startsWith('overlay:')) {
          const idx = Number(String(key).split(':')[1]);
          const it = (typeof getCutOverlayList === 'function') ? getCutOverlayList(targetCut)[idx] : null;
          if (it) {
            hb = { cx: (typeof it.x === 'number' ? it.x : 0.5) * 540, cy: (typeof it.y === 'number' ? it.y : 0.5) * 960, w: 360, h: 90 };
          }
        } else if (typeof getCutElementHitBox === 'function') {
          hb = getCutElementHitBox(targetCut, key, 540, 960);
        }
        if (!hb) hb = { cx: 270, cy: 640, w: 440, h: 110 };

        const initialText = getCanvasElementCurrentText(targetCut, key);

        wrap.__editCtx = {
          cutIdx: targetCut,
          key,
          initialText
        };

        // transform: translate(-50%, -50%) 기준이므로 leftPct는 요소 중심좌표(%)로 두고 양끝이 잘리지 않게 클램프
        const wPct = Math.max(72, Math.min(90, (hb.w / 540) * 100 + 6));
        const halfW = wPct / 2;
        const cxPct = (hb.cx / 540) * 100;
        const leftPct = Math.max(halfW + 4, Math.min(96 - halfW, cxPct));
        const sheetOpen = !!(window.__arInlineEditActive || window.__arCutEditorOpen);
        const cyPct = (hb.cy / 960) * 100;
        const topPct = sheetOpen
          ? Math.max(14, Math.min(44, cyPct))
          : Math.max(14, Math.min(82, cyPct));

        wrap.style.width = `${wPct.toFixed(1)}%`;
        wrap.style.left = `${leftPct.toFixed(1)}%`;
        wrap.style.top = `${topPct.toFixed(1)}%`;
        wrap.classList.add('is-open');

        const hintEl = wrap.querySelector('#arCanvasInlineHint');
        if (hintEl) {
          const touch = (() => { try { return window.matchMedia('(pointer: coarse)').matches; } catch (er) { return false; } })();
          // 줄을 직접 안 나누면 디자인이 알아서 나눈다는 것을 분명히 알려 줌 (화면의 줄바꿈이 자동인지 헷갈리지 않게)
          hintEl.textContent = touch
            ? '줄바꿈 키로 원하는 곳에서 줄을 나눠요 · 안 나누면 디자인이 알아서 나눠요'
            : 'Shift+Enter로 줄 나누기 · 안 나누면 디자인이 알아서 나눠요 · Enter 완료';
        }

        const ta = wrap.querySelector('#arCanvasInlineInput');
        if (ta) {
          ta.value = initialText;
          setTimeout(() => {
            ta.focus();
            ta.select();
          }, 20);
        }
      }

      function closeCanvasDirectTextEdit(commit = true) {
        const wrap = document.getElementById('arCanvasInlineInputWrap');
        if (!wrap || !wrap.classList.contains('is-open')) return;
        const ctx = wrap.__editCtx;
        const ta = wrap.querySelector('#arCanvasInlineInput');
        if (ctx && ta) {
          applyCanvasElementLiveText(ctx.cutIdx, ctx.key, commit ? ta.value : ctx.initialText);
          if (window.__timelines && window.__timelines.main) {
            window.__timelines.main.seek(window.__timelines.main.currentTime);
          }
          if (typeof renderCutOverlayEditorLayer === 'function') renderCutOverlayEditorLayer();
          if (typeof renderCutEditorPanel === 'function' && window.__arCutEditorOpen) renderCutEditorPanel();
          if (typeof renderInlineQuickEditBar === 'function' && window.__arInlineEditActive) renderInlineQuickEditBar();
        }
        wrap.classList.remove('is-open');
        wrap.__editCtx = null;
      }

      window.openCanvasDirectTextEdit = openCanvasDirectTextEdit;
      window.closeCanvasDirectTextEdit = closeCanvasDirectTextEdit;
    })();

    loadDesignPrefs();
    (function () {
      const ds = getActiveDesign();
      setTimeout(() => applyDesignBgm(ds, false), 0);
      if (ds && ds.engine === 'kit') Promise.all([ds.font, ds.sfont, 'brush'].filter(Boolean).map(kitEnsureFont)).then(() => {
        if (window.__timelines && window.__timelines.main) window.__timelines.main.seek(window.__timelines.main.currentTime);
      });
    })();
