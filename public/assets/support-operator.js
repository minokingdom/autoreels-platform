(() => {
  const get=id=>document.getElementById(id);
  const status=get('status'),issue=get('issue'),list=get('calls'),number=get('number');
  let pending=false;
  async function request(body) {
    const res=await fetch('/api/account?action=support-operator',{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
    const data=await res.json();
    if(!res.ok) {
      if([401,403].includes(res.status)) {
        issue.hidden=true;list.replaceChildren();number.textContent='';get('login').hidden=res.status!==401;
      }
      throw Error(res.status===401?'상담원 계정으로 로그인해 주세요.':data.message || '연결 상태를 확인하지 못했습니다.');
    }
    return data;
  }
  async function refresh() {
    if(pending || document.hidden)return;
    pending=true;
    try {
      const data=await request();issue.hidden=false;get('login').hidden=true;
      status.textContent=data.tickets.length?'':'진행 중인 상담이 없습니다.';
      const items=data.tickets.map(ticket=>{
        const li=document.createElement('li'),label=document.createElement('strong'),end=document.createElement('button');
        label.textContent=(ticket.customer || '전화 상담')+' · '+(!ticket.redeemed_at?'번호 입력 전':ticket.peer_id?'연결 요청 가능':'고객 권한 확인 중');li.append(label);
        if(ticket.peer_id && data.server) {
          const link=document.createElement('a');link.textContent='고객 휴대폰에 연결';
          link.href='rustdesk://connection/new/'+ticket.peer_id+'@'+data.server.host+'?'+new URLSearchParams({key:data.server.key,'request-approval':'true'});
          li.append(link);
        }
        end.textContent='상담 종료';end.addEventListener('click',async()=>{end.disabled=true;try{await request({op:'end',id:ticket.id});if(number.dataset.id===ticket.id)number.textContent='';await refresh();}catch(e){status.textContent=e.message;end.disabled=false;}});li.append(end);
        return li;
      });
      if(number.dataset.id && !data.tickets.some(t=>t.id===number.dataset.id && !t.redeemed_at))number.textContent='';
      list.replaceChildren(...items);
    } catch(e){status.textContent=e.message;}finally{pending=false;}
  }
  issue.addEventListener('click',async()=>{
    issue.disabled=true;
    try{const call=await request({op:'issue-code'});number.dataset.id=call.id;number.textContent='접속번호 '+call.code.slice(0,4)+' '+call.code.slice(4)+' · 5분 유효';await refresh();}
    catch(e){status.textContent=e.message;}finally{issue.disabled=false;}
  });
  void refresh();setInterval(refresh,4000);document.addEventListener('visibilitychange',refresh);
})();