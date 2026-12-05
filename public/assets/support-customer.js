// 상담 요청은 브라우저 탭과 로그인한 회원에 귀속됩니다.
(() => {
  const dialog = document.querySelector('#supportDialog');
  if (!dialog || window.__AR_MOBILE_SHELL) return;
  const bar = document.querySelector('#arSupportLive');
  const barEnd = bar.querySelector('button');
  const codeInput = dialog.querySelector('[data-support-code]');
  const peer = dialog.querySelector('[data-support-peer]');
  let server = null, appLink = null;
  const isAndroid = /Android/i.test(navigator.userAgent);
  function linkFor(id,token) {
    return {id,until:Date.now()+165000,url:'intent://join#Intent;scheme=autoreels-help;package=kr.autoreelsmaker.support;S.ticket='+id+';S.handoff='+token+';end'};
  }
  const launch = dialog.querySelector('[data-support-launch]');
  const prepare = dialog.querySelector('[data-support-prepare]');
  const buttons = Array.from(document.querySelectorAll('[data-support-open]'));
  const message = dialog.querySelector('[role=status]');
  const primary = dialog.querySelector('[data-support-main]');
  const end = dialog.querySelector('[data-support-end]');
  let ticket = null, device = '', stage = '제작 상담', account = '', busy = false;
  const key = () => 'ar_support_tab_' + account;
  function saveDevice(value) {
    device = value;
    if (value) sessionStorage.setItem(key(),value); else sessionStorage.removeItem(key());
  }
  const operatorLink=document.getElementById('studioSupportOperator');
  const settingsLink = document.getElementById('settingsSupportConsole');
  function syncAccount() {
    const me = window.AR_SERVER?.me;
    const staff = Boolean(me?.user && me.canProvideSupport === true);
    const master = Boolean(me?.user && me.canManageSupport === true);
    if (operatorLink) operatorLink.hidden = !staff;
    if (settingsLink) {
      settingsLink.hidden = !(master || staff);
      settingsLink.href = master ? '/admin#support' : '/support-operator.html';
    }
    const id = String(window.AR_SERVER?.me?.user?.id || '');
    if (account !== id) {
      account = id; ticket = null; server = null; peer.value = ''; device = id ? sessionStorage.getItem(key()) || '' : '';
      if (dialog.open && !id) dialog.close();
    }
  }
  function draw() {
    const state = ticket?.state;
    bar.hidden = !(state === 'approved' && server?.android && isAndroid);
    bar.dataset.active = String(['screen','touch'].includes(ticket?.sharing));
    bar.querySelector('[role=status]').textContent = ({touch:'화면·터치 지원 중',screen:'화면 공유 중'})[ticket?.sharing] || '상담원 연결 준비 중';
    dialog.querySelector('h2').textContent = '제작 도움받기';
    dialog.querySelector('[data-support-code-field]').hidden = !!ticket;
    message.textContent = !ticket ? '통화 중인 상담원이 알려 준 접속번호 8자리를 입력해 주세요.' :
      state === 'waiting' ? '요청을 접수했습니다. 상담원이 맡으면 이 기기에 알려드립니다.' :
      state === 'assigned' ? ticket.operator_name + ' 상담원이 '+ticket.stage+' 요청을 맡았습니다.' :
      !server ? '상담원 배정을 승인했습니다. 현재는 상담 접수만 가능합니다.' :
      ticket.peer_shared ? '담당 상담원에게 기기 ID를 전달했습니다. 지원을 마칠 때는 RustDesk에서 연결을 끊고 여기서 접수를 종료하세요.' : '상담원을 승인했습니다. 기기 ID를 전달하면 상담원이 연결을 요청할 수 있습니다.';
    const android = ['assigned','approved'].includes(state) && server?.android && isAndroid && !ticket.peer_shared;
    if (!android || appLink?.id !== ticket?.id || appLink?.until <= Date.now()) appLink = null;
    dialog.querySelector('[data-support-app]').hidden = !android;
    if (isAndroid && state === 'approved' && !server?.android) message.textContent = '상담원에게 요청이 전달됐습니다. 이 기기에서는 현재 상담 접수까지 가능합니다.';
    if (state === 'approved' && isAndroid && ticket.peer_shared && server?.android) message.textContent = ticket.operator_name + ' 상담원 · ' + bar.querySelector('[role=status]').textContent;
    if (android) message.textContent = ticket.operator_name + ' 상담원과 연결을 준비합니다.';
    prepare.hidden = !!appLink;
    launch.hidden = !appLink;
    if (appLink) launch.href = appLink.url; else launch.removeAttribute('href');
    dialog.querySelector('[data-support-native]').hidden = isAndroid || state !== 'approved' || !server || ticket?.peer_shared;
    dialog.querySelector('[data-support-host]').textContent = server?.host || '';
    dialog.querySelector('[data-support-key]').textContent = server?.key || '';
    primary.hidden = android || (!!ticket && state !== 'assigned');
    primary.textContent = state === 'assigned' ? '상담원 승인' : '상담원 확인';
    end.hidden = !ticket; end.textContent = state === 'approved' ? '접수 종료' : '요청 취소';
    buttons.forEach(button => {button.textContent = state === 'assigned' ? '상담원 승인하기' : ticket ? '지원 요청 확인' : '제작 도움받기';});
  }
  async function act(op) {
    syncAccount();
    if (!account || (busy && op !== 'end') || (op === 'end' && barEnd.disabled)) return;
    if (op === 'end') barEnd.disabled = true;
    busy = true; primary.disabled = true; end.disabled = op === 'end';
    const owner = account, previous = ticket;
    try {
      if (op === 'redeem-code' && !device) saveDevice(crypto.randomUUID());
      if (!device) return;
      const response = await arApi('support',{op,device,code:op === 'redeem-code' ? codeInput.value : undefined,id:ticket?.id,stage,android:isAndroid,peer:op === 'share-peer' ? peer.value : undefined,project:typeof arProjectCurrent === 'object' ? arProjectCurrent?.id : null});
      syncAccount();
      if (owner !== account || (op === 'read' && previous?.id !== ticket?.id)) return;
      if (!response.ok) throw Error(response.body.message || '지원 요청을 확인하지 못했습니다.');
      ticket = response.body.ticket; server = response.body.server || null;
      if (ticket && /^[a-f0-9]{64}$/.test(response.body.handoff || '')) appLink=linkFor(ticket.id,response.body.handoff);
      if (op === 'redeem-code') codeInput.value = '';
      if (!ticket || ticket.peer_shared) peer.value = '';
      if (!ticket) saveDevice('');
      draw();
      if (isAndroid && server?.android && ['assigned','approved'].includes(ticket?.state) && !ticket.peer_shared && !appLink) await prepareApp();
      if (ticket?.state === 'assigned' && previous?.state !== 'assigned' && !dialog.open) dialog.showModal();
      if (!ticket && previous && dialog.open) {dialog.close(); arToast('지원 요청이 종료되었습니다.',true);}
    } catch(e) {
      message.textContent = e.message || '잠시 후 다시 시도해 주세요.';
      if (op === 'end' && !dialog.open) dialog.showModal();
    } finally {busy=false; primary.disabled=false; if(op === 'end') barEnd.disabled=false; end.disabled=barEnd.disabled;}
  }
  for (const button of buttons) button.addEventListener('click',async () => {
    syncAccount();
    if (!account) {openDealerAuthModal(); return;}
    stage = button.dataset.supportOpen || '제작 상담';
    if (stage === '제작 상담') {
      const tab=document.querySelector('[role=tab][aria-selected=true][id^=studioTabBtn_]')?.id;
      stage=({studioTabBtn_topic:'주제 선택',studioTabBtn_script:'대본 편집',studioTabBtn_photo:'사진·영상 배치',studioTabBtn_sound:'음성 편집',studioTabBtn_card:'엔딩 편집',studioTabBtn_publish:'영상 저장'})[tab] || stage;
    }
    draw(); if (!dialog.open) dialog.showModal();
    if (device) await act('read');
  });
  async function prepareApp() {
    const id=ticket?.id, owner=account;
    if (!id || !device || prepare.disabled) return;
    prepare.disabled=true;
    try {
      const res=await arApi('support',{op:'open-app',id,device});
      syncAccount();
      if (owner!==account || id!==ticket?.id) return;
      if (!res.ok || !/^[a-f0-9]{64}$/.test(res.body.handoff || '')) throw Error(res.body.message || '앱 연결을 준비하지 못했습니다.');
      appLink=linkFor(id,res.body.handoff);
      draw();
      if (dialog.open) launch.focus();
    } catch(e) { message.textContent=e.message; }
    finally {prepare.disabled=false;}
  }
  prepare.addEventListener('click',prepareApp);
  primary.addEventListener('click',()=>{
    syncAccount();
    if (!account) { if(dialog.open) dialog.close(); openDealerAuthModal(); return; }
    if (!ticket && !/^\d{8}$/.test(codeInput.value.replace(/[ -]/g,''))) {message.textContent='접속번호 8자리를 입력해 주세요.'; codeInput.focus(); return;}
    void act(ticket ? 'approve' : 'redeem-code');
  });
  dialog.querySelector('[data-support-share]').addEventListener('click',()=>act('share-peer'));
  codeInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();primary.click();}});
  barEnd.addEventListener('click',()=>act('end'));
  end.addEventListener('click',()=>act('end'));
  dialog.querySelector('[data-support-close]').addEventListener('click',()=>dialog.close());
  function poll() {const oldAccount=account; syncAccount(); if (account!==oldAccount) draw(); if (device && !document.hidden) void act('read');}
  if (new URLSearchParams(location.search).get('support') === '1') {
    const showRequest = () => {
      syncAccount();
      stage = '제작 상담';
      draw();
      if (!dialog.open) dialog.showModal();
      if (device) void act('read');
    };
    showRequest();
  }
  syncAccount();
  window.addEventListener('ar-support-account-change',syncAccount);
  setInterval(poll,5000); document.addEventListener('visibilitychange',poll);
})();
