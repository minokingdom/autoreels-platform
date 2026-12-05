(() => {
  const get=id=>document.getElementById(id);
  const status=get('status'),issue=get('issue'),list=get('calls'),number=get('number'),callsBox=list.closest('section');
  let pending=false;
  callsBox.hidden=true;
  function el(tag,cls,text) {const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
  function clearNumber() {number.replaceChildren();delete number.dataset.id;}
  async function request(body) {
    const res=await fetch('/api/account?action=support-operator',{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
    const data=await res.json();
    if(!res.ok) {
      if([401,403].includes(res.status)) {
        issue.hidden=true;list.replaceChildren();callsBox.hidden=true;clearNumber();get('login').hidden=res.status!==401;
      }
      throw Error(res.status===401?'상담원 계정으로 로그인해 주세요.':data.message || '연결 상태를 확인하지 못했습니다.');
    }
    return data;
  }
  async function refresh() {
    if(pending || document.hidden)return;
    pending=true;
    try {
      const data=await request();issue.hidden=false;get('login').hidden=true;callsBox.hidden=false;
      status.textContent='';
      const items=data.tickets.map(ticket=>{
        const li=el('li','op-call'),head=el('div','op-call-head'),actions=el('div','op-call-actions');
        const tone=!ticket.redeemed_at?'idle':ticket.peer_id?'ready':'wait';
        const badge=el('span','op-badge',{idle:'번호 입력 전',wait:'고객 권한 확인 중',ready:'연결 요청 가능'}[tone]);badge.dataset.tone=tone;
        head.append(el('strong','',ticket.customer || '전화 상담'),badge);li.append(head);
        if(ticket.peer_id && data.server) {
          const link=el('a','op-btn op-btn-primary','고객 휴대폰에 연결');
          link.href='rustdesk://connection/new/'+ticket.peer_id+'@'+data.server.host+'?'+new URLSearchParams({key:data.server.key,'request-approval':'true'});
          actions.append(link);
        }
        const end=el('button','op-btn op-btn-secondary','상담 종료');end.type='button';
        end.addEventListener('click',async()=>{end.disabled=true;try{await request({op:'end',id:ticket.id});if(number.dataset.id===ticket.id)clearNumber();await refresh();}catch(e){status.textContent=e.message;end.disabled=false;}});
        actions.append(end);li.append(actions);
        return li;
      });
      if(number.dataset.id && !data.tickets.some(t=>t.id===number.dataset.id && !t.redeemed_at))clearNumber();
      list.replaceChildren(...items);
    } catch(e){status.textContent=e.message;}finally{pending=false;}
  }
  issue.addEventListener('click',async()=>{
    issue.disabled=true;
    try{
      const call=await request({op:'issue-code'});
      number.dataset.id=call.id;
      number.replaceChildren(el('span','','고객에게 불러 줄 번호'),el('strong','',call.code.slice(0,4)+' '+call.code.slice(4)),el('span','','5분 동안 유효'));
      await refresh();
    }
    catch(e){status.textContent=e.message;}finally{issue.disabled=false;}
  });
  void refresh();setInterval(refresh,4000);document.addEventListener('visibilitychange',refresh);
})();
