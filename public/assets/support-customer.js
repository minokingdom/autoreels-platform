// 상담 요청은 브라우저 탭과 로그인한 회원에 귀속됩니다.
(() => {
  const dialog = document.querySelector('#supportDialog');
  if (!dialog || window.__AR_MOBILE_SHELL) return;
  const peer = dialog.querySelector('[data-support-peer]');
  let server = null;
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
  function syncAccount() {
    const id = String(window.AR_SERVER?.me?.user?.id || '');
    if (account !== id) {
      account = id; ticket = null; server = null; peer.value = ''; device = id ? sessionStorage.getItem(key()) || '' : '';
      if (dialog.open) dialog.close();
    }
  }
  function draw() {
    const state = ticket?.state;
    dialog.querySelector('h2').textContent = state === 'assigned' ? '담당 상담원을 승인할까요?' : '제작 도움받기';
    message.textContent = !ticket ? stage + ' 단계에서 상담원에게 도움을 요청합니다.' :
      state === 'waiting' ? '요청을 접수했습니다. 상담원이 맡으면 이 기기에 알려드립니다.' :
      state === 'assigned' ? ticket.operator_name + ' 상담원이 '+ticket.stage+' 요청을 맡았습니다.' :
      !server ? '상담원 배정을 승인했습니다. 현재는 상담 접수만 가능합니다.' :
      ticket.peer_shared ? '담당 상담원에게 기기 ID를 전달했습니다. 지원을 마칠 때는 RustDesk에서 연결을 끊고 여기서 접수를 종료하세요.' : '상담원을 승인했습니다. 기기 ID를 전달하면 상담원이 연결을 요청할 수 있습니다.';
    dialog.querySelector('[data-support-native]').hidden = state !== 'approved' || !server || ticket?.peer_shared;
    dialog.querySelector('[data-support-host]').textContent = server?.host || '';
    dialog.querySelector('[data-support-key]').textContent = server?.key || '';
    primary.hidden = !!ticket && state !== 'assigned';
    primary.textContent = state === 'assigned' ? '상담원 승인' : '도움 요청';
    end.hidden = !ticket; end.textContent = state === 'approved' ? '접수 종료' : '요청 취소';
    buttons.forEach(button => {button.textContent = state === 'assigned' ? '상담원 승인하기' : ticket ? '지원 요청 확인' : '제작 도움받기';});
  }
  async function act(op) {
    syncAccount();
    if (!account || busy) return;
    busy = true; primary.disabled = true; end.disabled = true;
    const owner = account, previous = ticket;
    try {
      if (op === 'create' && !device) saveDevice(crypto.randomUUID());
      if (!device) return;
      const response = await arApi('support',{op,device,id:ticket?.id,stage,peer:op === 'share-peer' ? peer.value : undefined,project:typeof arProjectCurrent === 'object' ? arProjectCurrent?.id : null});
      syncAccount();
      if (owner !== account) return;
      if (!response.ok) throw Error(response.body.message || '지원 요청을 확인하지 못했습니다.');
      ticket = response.body.ticket; server = response.body.server || null;
      if (!ticket || ticket.peer_shared) peer.value = '';
      if (!ticket) saveDevice('');
      draw();
      if (ticket?.state === 'assigned' && previous?.state !== 'assigned' && !dialog.open) dialog.showModal();
      if (!ticket && previous && dialog.open) {dialog.close(); arToast('지원 요청이 종료되었습니다.',true);}
    } catch(e) {
      message.textContent = e.message || '잠시 후 다시 시도해 주세요.';
    } finally {busy=false; primary.disabled=false; end.disabled=false;}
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
  primary.addEventListener('click',()=>act(ticket ? 'approve' : 'create'));
  dialog.querySelector('[data-support-share]').addEventListener('click',()=>act('share-peer'));
  end.addEventListener('click',()=>act('end'));
  dialog.querySelector('[data-support-close]').addEventListener('click',()=>dialog.close());
  function poll() {const oldAccount=account; syncAccount(); if (account!==oldAccount) draw(); if (device && !document.hidden) void act('read');}
  setInterval(poll,5000); document.addEventListener('visibilitychange',poll);
})();
