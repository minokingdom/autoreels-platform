(() => {
  const get = id => document.getElementById(id);
  const status = get('status'), issue = get('issue'), list = get('calls'), number = get('number');
  const callsBox = list.closest('section');
  function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }
  const clock = new Intl.DateTimeFormat('ko-KR', {hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false});
  const codeEndings = new Map();
  let revision = 0;
  let loading = false;
  let rendered = '';
  let expiryTimer;
  let calls = [];
  let relay = null;
  const stages = {
    ready:'연결 요청 가능', screen:'화면 공유 중', touch:'화면·터치 지원 중',
    waiting:'고객 화면 공유 확인 필요', offline:'고객 공유 신호 끊김',
    paused:'고객 화면 공유가 일시 중지됨', update_required:'고객 지원 앱 업데이트 필요'
  };

  function clearNumber() {
    delete number.dataset.id;
    number.textContent = '';
  }

  async function request(body) {
    const res = await fetch('/api/account?action=support-operator', {
      method:body ? 'POST' : 'GET', credentials:'same-origin', cache:'no-store',
      ...(body ? {headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {})
    });
    const data = await res.json();
    if (!res.ok) {
      if ([401,403].includes(res.status)) {
        issue.hidden = true;
        clearTimeout(expiryTimer);
        calls = [];
        relay = null;
        list.replaceChildren();
        callsBox.hidden = true;
        clearNumber();
        codeEndings.clear();
        rendered = '';
        get('login').hidden = res.status !== 401;
      }
      throw Error(res.status === 401 ? '상담원 계정으로 로그인해 주세요.' : data.message || '연결 상태를 확인하지 못했습니다.');
    }
    return data;
  }

  function callCard(ticket, server) {
    const li = el('li', 'op-call');
    const head = el('div', 'op-call-head');
    const actions = el('div', 'op-call-actions');
    const title = document.createElement('strong');
    title.textContent = ticket.customer || '전화 상담';
    const ending = codeEndings.get(ticket.id);
    if (ending) title.textContent += ' · 끝번호 ' + ending;
    const canConnect = Boolean(ticket.peer_id && server && ['ready','screen','touch'].includes(ticket.sharing));
    const stage = stages[ticket.sharing] || (ticket.redeemed_at ? '화면 공유 준비 대기' : '고객 번호 입력 대기');
    const badge = el('span', 'op-badge', stage);
    badge.dataset.tone = canConnect ? 'ready' : ticket.redeemed_at ? 'wait' : 'idle';
    head.append(title, badge);
    li.append(head, el('small', 'op-call-meta', clock.format(new Date(ticket.created_at)) + ' 발급'));
    if (ticket.sharing === 'waiting') {
      const hint = el('small', 'op-call-meta');
      hint.textContent = '고객이 공유를 켰는데도 대기 중이면 지원 앱을 최신 버전으로 업데이트해 주세요.';
      li.append(hint);
    }
    if (canConnect) {
      const link = el('a', 'op-btn op-btn-primary');
      link.textContent = ticket.sharing === 'ready' ? '고객 휴대폰에 연결' : '지원 화면 열기';
      link.href = 'rustdesk://connection/new/' + ticket.peer_id + '@' + server.host + '?' + new URLSearchParams({key:server.key,'request-approval':'true'});
      link.addEventListener('click', event => {
        const call = calls.find(row => row.ticket.id === ticket.id);
        if (!call || call.deadline <= performance.now()) {
          event.preventDefault();
          renderCalls();
          void refresh(true);
        }
      });
      actions.append(link);
    }
    const end = el('button', 'op-btn op-btn-secondary', '상담 종료');
    end.type = 'button';
    end.addEventListener('click', async () => {
      end.disabled = true;
      try {
        await request({op:'end', id:ticket.id});
        if (number.dataset.id === ticket.id) clearNumber();
        await refresh(true);
      } catch (err) {
        status.textContent = err.message;
        end.disabled = false;
      }
    });
    actions.append(end);
    li.append(actions);
    return li;
  }

  function renderCalls() {
    clearTimeout(expiryTimer);
    const now = performance.now();
    let nextExpiry = Infinity;
    const visible = calls.map(({ticket, deadline}) => {
      if (deadline === null) return ticket;
      if (deadline <= now) return {...ticket, peer_id:null, sharing:'offline'};
      nextExpiry = Math.min(nextExpiry, deadline);
      return ticket;
    });
    const snapshot = JSON.stringify([visible, relay, Array.from(codeEndings)]);
    if (snapshot !== rendered) {
      list.replaceChildren(...visible.map(ticket => callCard(ticket, relay)));
      rendered = snapshot;
    }
    if (Number.isFinite(nextExpiry)) expiryTimer = setTimeout(renderCalls, Math.ceil(nextExpiry - now));
  }

  async function refresh(force = false) {
    if ((loading && force !== true) || document.hidden) return;
    const current = ++revision;
    const started = performance.now();
    loading = true;
    try {
      const data = await request();
      if (current !== revision) return;
      issue.hidden = false;
      get('login').hidden = true;
      const tickets = data.tickets.filter(t => t.phone_call && t.mine).reverse();
      callsBox.hidden = false;
      status.textContent = '';
      if (number.dataset.id && !tickets.some(t => t.id === number.dataset.id && !t.redeemed_at)) clearNumber();
      const activeIds = new Set(tickets.map(ticket => ticket.id));
      for (const id of codeEndings.keys()) {
        if (!activeIds.has(id)) codeEndings.delete(id);
      }
      calls = tickets.map(({remaining_ms, ...ticket}) => ({
        ticket,
        deadline:ticket.sharing && ticket.sharing !== 'offline' ? started + Math.max(0, Number(remaining_ms) || 0) : null
      }));
      relay = data.server;
      renderCalls();
    } catch (err) {
      if (current === revision) status.textContent = err.message;
    } finally {
      if (current === revision) loading = false;
    }
  }

  issue.addEventListener('click', async () => {
    issue.disabled = true;
    try {
      const call = await request({op:'issue-code'});
      codeEndings.set(call.id, call.code.slice(-4));
      number.dataset.id = call.id;
      number.replaceChildren(
        el('span', '', '고객에게 불러 줄 번호'),
        el('strong', '', call.code.slice(0,4) + ' ' + call.code.slice(4)),
        el('span', '', '5분 동안 유효')
      );
      await refresh(true);
    } catch (err) {
      status.textContent = err.message;
    } finally {
      issue.disabled = false;
    }
  });
  void refresh();
  setInterval(refresh, 4000);
  document.addEventListener('visibilitychange', refresh);
})();
