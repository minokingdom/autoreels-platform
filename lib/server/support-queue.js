'use strict';
const { randomUUID, createHash, randomBytes, randomInt } = require('node:crypto');
const db = require('./db');
const security = require('./security');

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const topics = new Set(['제작 상담', '영상 저장', '대본 편집', '사진·영상 배치', '음성 편집', '엔딩 편집', '주제 선택']);
function fail(status, message) { throw Object.assign(new Error(message), {status}); }
const columns = 'id, stage, state, operator_name, created_at, expires_at, peer_id IS NOT NULL AS peer_shared, call_code_hash IS NOT NULL AS phone_call, CASE WHEN sharing_seen_at > now() - interval \'15 seconds\' THEN sharing_state END AS sharing';
function nativeServer() {
  const key = process.env.AR_RUSTDESK_PUBLIC_KEY || '';
  return /^[A-Za-z0-9+/]{43}=$/.test(key) ? {host:'35.76.148.202',key,android:process.env.AR_SUPPORT_ANDROID_ENABLED === 'true'} : null;
}

// Public verification key of the attended Lightsail relay. Only authenticated operators issue calls.
function callServer() {
  return {host:'35.76.148.202',key:process.env.AR_RUSTDESK_PUBLIC_KEY || 'Iajyz+UJbmUnMIFAbisfrmOQBvEJDlPTya8g8G9D0iQ=',android:true};
}
function forTicket(ticket) {return ticket?.phone_call ? callServer() : nativeServer();}

async function issueCode(user,client) {
  for (let i=0;i<4;i++) {
    const code=String(randomInt(100000000)).padStart(8,'0');
    const {rows}=await client.query(`INSERT INTO ar_support_requests
      (id,device_hash,stage,state,operator_id,operator_name,call_code_hash,code_until,expires_at)
      VALUES ($1,$2,'제작 상담','assigned',$3,$4,$5,now()+interval '5 minutes',now()+interval '5 minutes')
      ON CONFLICT DO NOTHING RETURNING id,code_until`,[randomUUID(),randomUUID(),user.id,user.name || '운영 상담원',security.digest('support-code:'+code)]);
    if (rows.length) return {...rows[0],code};
  }
  fail(503,'접속번호를 다시 발급해 주세요.');
}

async function redeem(body,userId,device,req) {
  const code=String(body.code || '').replace(/[ -]/g,'');
  if (!/^\d{8}$/.test(code)) fail(400,'접속번호 8자리를 입력해 주세요.');
  if (!userId && !/^[a-f0-9]{64}$/.test(body.nonce || '')) fail(400,'지원 앱에서 다시 입력해 주세요.');
  await security.limit(db,'support-code-ip:'+security.digest(security.ip(req)),10,300);
  const nonce=userId ? null : digest(body.nonce);
  const {rows}=await db.query(`UPDATE ar_support_requests SET redeemed_at=COALESCE(redeemed_at,now()),
    user_id=$2,device_hash=$3,handoff_hash=COALESCE(handoff_hash,$4),
    handoff_until=COALESCE(handoff_until,now()+interval '3 minutes'),
    expires_at=COALESCE(redeemed_at,now())+interval '30 minutes'
    WHERE call_code_hash=$1 AND code_until>now() AND state='assigned' AND
      (redeemed_at IS NULL OR (device_hash=$3 AND user_id IS NOT DISTINCT FROM $2))
    RETURNING `+columns,[security.digest('support-code:'+code),userId,device || nonce,nonce]);
  if (!rows.length) fail(409,'번호가 일치하지 않거나 사용 시간이 지났습니다. 상담원에게 번호를 확인해 주세요.');
  return {ticket:rows[0],server:callServer()};
}

async function cleanExpired(client=db) {
  await client.query('DELETE FROM ar_support_requests WHERE expires_at <= now()');
}

async function customer(user, body, req) {
  if (!uuid.test(body.device || '')) fail(400, '지원 요청을 다시 열어 주세요.');
  const device = createHash('sha256').update(body.device).digest('hex');
  if (body.op === 'redeem-code') return redeem(body,user.id,device,req);
  const owner = [user.id,device];
  const find = async () => (await db.query('SELECT '+columns+' FROM ar_support_requests WHERE user_id=$1 AND device_hash=$2 AND expires_at>now()',owner)).rows[0] || null;
  if (body.op === 'read') {
    const ticket = await find();
    return {ticket,server:ticket?.state === 'approved' ? forTicket(ticket) : (ticket?.state === 'assigned' && body.android === true && forTicket(ticket)?.android ? {android:true} : null)};
  }
  if (body.op === 'create') {
    await cleanExpired();
    const project = uuid.test(body.project || '') ? body.project : null;
    await db.query(`INSERT INTO ar_support_requests(id,user_id,device_hash,stage,project_id)
      VALUES($1,$2,$3,$4,(SELECT id FROM ar_projects WHERE id=$5 AND user_id=$2))
      ON CONFLICT(user_id,device_hash) DO NOTHING`,[randomUUID(),...owner,topics.has(body.stage)?body.stage:'제작 상담',project]);
    return {ticket:await find()};
  }
  if (!uuid.test(body.id || '')) fail(400,'요청을 새로 확인해 주세요.');
  if (body.op === 'end') {
    await db.query('DELETE FROM ar_support_requests WHERE user_id=$1 AND device_hash=$2 AND id=$3',[...owner,body.id]);
    return {ticket:null};
  }
  if (body.op === 'open-app') {
    if (!forTicket(await find())?.android) fail(409,'전용 앱 연결이 준비되지 않았습니다.');
    const token = randomBytes(32).toString('hex');
    const {rows} = await db.query(`UPDATE ar_support_requests SET handoff_hash=$4,
      handoff_until=LEAST(expires_at,now()+interval '3 minutes')
      WHERE user_id=$1 AND device_hash=$2 AND id=$3 AND state IN ('assigned','approved') AND peer_id IS NULL
        AND expires_at>now() RETURNING id`,[...owner,body.id,digest(token)]);
    if (!rows.length) fail(409,'지원 요청을 다시 확인해 주세요.');
    return {handoff:token};
  }
  if (body.op === 'share-peer') {
    if (!nativeServer()) fail(409,'현재는 상담 접수만 가능합니다.');
    const peer = String(body.peer || '').replace(/[ -]/g,'');
    if (!/^\d{6,16}$/.test(peer)) fail(400,'RustDesk에 표시된 숫자 기기 ID를 확인해 주세요.');
    const {rows} = await db.query("UPDATE ar_support_requests SET peer_id=$4 WHERE user_id=$1 AND device_hash=$2 AND id=$3 AND state='approved' AND (handoff_hash IS NULL OR peer_id=$4) AND expires_at>now() RETURNING "+columns,[...owner,body.id,peer]);
    if (!rows.length) fail(409,'지원 요청을 다시 확인해 주세요.');
    return {ticket:rows[0],server:nativeServer()};
  }
  if (body.op !== 'approve') fail(400,'알 수 없는 요청입니다.');
  const {rows}=await db.query(`UPDATE ar_support_requests SET state='approved'
    WHERE user_id=$1 AND device_hash=$2 AND id=$3 AND state IN ('assigned','approved') AND expires_at>now()
    RETURNING `+columns,[...owner,body.id]);
  if (!rows.length) fail(409,'이미 종료되었거나 배정되지 않은 요청입니다.');
  const server=forTicket(rows[0]);
  const result={ticket:rows[0],server};
  if (server?.android && body.android === true && !rows[0].peer_shared) {
    Object.assign(result,await customer(user,{...body,op:'open-app'}));
  }
  return result;
}

async function staffAccess(master,body) {
  if (!body || body.op==='search') {
    const search=String(body?.query || '').trim().slice(0,80);
    const {rows}=await db.query(`SELECT u.id,u.name,u.branch,a.user_id IS NOT NULL AS enabled
      FROM ar_users u LEFT JOIN ar_support_agents a ON a.user_id=u.id
      WHERE a.user_id IS NOT NULL OR ($1<>'' AND (u.id::text=$1 OR STRPOS(LOWER(COALESCE(u.name,'')),LOWER($1))>0 OR STRPOS(LOWER(COALESCE(u.branch,'')),LOWER($1))>0))
      ORDER BY (u.id::text=$1) DESC,(a.user_id IS NOT NULL) DESC,u.id LIMIT 50`,[search]);
    return {members:rows};
  }
  const id=String(body.userId);
  if (!/^\d{1,16}$/.test(id) || !['grant','revoke'].includes(body.op)) fail(400,'회원을 선택해 주세요.');
  return db.tx(async client=>{
    if (body.op==='grant') {
      const {rows}=await client.query('INSERT INTO ar_support_agents(user_id,granted_by) SELECT id,$2 FROM ar_users WHERE id=$1 ON CONFLICT(user_id) DO UPDATE SET granted_by=EXCLUDED.granted_by RETURNING user_id',[id,master.id]);
      if(!rows.length) fail(404,'등록된 회원을 찾을 수 없습니다.');
    } else {
      await client.query('DELETE FROM ar_support_agents WHERE user_id=$1',[id]);
      await client.query('DELETE FROM ar_support_requests WHERE operator_id=$1 AND call_code_hash IS NOT NULL',[id]);
    }
    return {};
  });
}

async function delegatedOperator(user,body) {
  return db.tx(async client=>{
    if (!(await client.query('SELECT user_id FROM ar_support_agents WHERE user_id=$1 FOR SHARE',[user.id])).rows.length) fail(403,'원격 상담 권한이 필요합니다.');
    if (body && !['issue-code','end'].includes(body.op)) fail(403,'담당 통화만 관리할 수 있습니다.');
    return operator(user,body,client,true);
  });
}

async function operator(user, body, client=db, onlyMine=false) {
  await cleanExpired(client);
  if (body?.op === 'issue-code') return issueCode(user,client);
  if (!body) {
    const {rows}=await client.query(`SELECT r.id,r.call_code_hash IS NOT NULL AS phone_call,r.redeemed_at,r.state,r.stage,r.created_at,r.operator_name,r.operator_id=$1 AS mine,
      heartbeat.sharing, heartbeat.remaining_ms,
      CASE WHEN r.state='approved' AND r.operator_id=$1
        AND (r.call_code_hash IS NULL OR heartbeat.sharing IN ('ready','screen','touch')) THEN r.peer_id END AS peer_id,
      u.name AS customer,u.branch,p.name AS project FROM ar_support_requests r
      LEFT JOIN LATERAL (
        SELECT CASE WHEN r.sharing_seen_at IS NULL THEN NULL
          WHEN r.sharing_seen_at>now()-interval '15 seconds' THEN r.sharing_state ELSE 'offline' END AS sharing,
          GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (r.sharing_seen_at + interval '15 seconds' - now())) * 1000))::integer AS remaining_ms
      ) heartbeat ON r.call_code_hash IS NOT NULL AND r.operator_id=$1
      LEFT JOIN ar_users u ON u.id=r.user_id
      LEFT JOIN ar_projects p ON p.id=r.project_id AND p.user_id=r.user_id WHERE r.expires_at>now() AND (NOT $2::boolean OR (r.operator_id=$1 AND r.call_code_hash IS NOT NULL)) ORDER BY r.created_at,r.id`,[user.id,onlyMine]);
    const server=forTicket(rows.find(t=>t.mine && t.peer_id && t.phone_call));
    return {tickets:rows,server:rows.some(t=>t.mine && t.peer_id) && server ? {host:server.host,key:server.key} : null};
  }
  if (!uuid.test(body.id || '')) fail(400,'지원 요청을 선택해 주세요.');
  let changed;
  if (body.op === 'claim') {
    changed=await db.query(`UPDATE ar_support_requests SET state='assigned',operator_id=$2,operator_name=$3
      WHERE id=$1 AND expires_at>now() AND (state='waiting' OR (state='assigned' AND operator_id=$2)) RETURNING id`,
      [body.id,user.id,user.name || '운영 상담원']);
  } else if (body.op === 'end') {
    changed=await client.query('DELETE FROM ar_support_requests WHERE id=$1 AND operator_id=$2 RETURNING id',[body.id,user.id]);
  } else fail(400,'알 수 없는 요청입니다.');
  if (!changed.rows.length) fail(409,'다른 상담원이 맡았거나 이미 종료된 요청입니다.');
  return {};
}
function digest(token) { return createHash('sha256').update(token).digest('hex'); }

// This capability can identify a peer for one approved ticket. It cannot grant screen or input access.
async function androidHandoff(body,req) {
  if (body.op === 'redeem-code') {
    const result=await redeem(body,null,null,req);
    return {id:result.ticket.id,operator:result.ticket.operator_name,stage:result.ticket.stage};
  }
  if (!uuid.test(body.id || '') || !/^[a-f0-9]{64}$/.test(body.token || '')) fail(400,'스튜디오에서 지원 앱을 다시 열어 주세요.');
  const args = [body.id,digest(body.token)];
  const record=(await db.query('SELECT call_code_hash IS NOT NULL AS phone_call FROM ar_support_requests WHERE id=$1 AND handoff_hash=$2',args)).rows[0];
  const server=forTicket(record);
  if (!server?.android) fail(409,'지원 요청을 확인해 주세요.');
  const valid = "id=$1 AND handoff_hash=$2 AND state IN ('assigned','approved') AND expires_at>now() AND handoff_until>now()";
  if (body.op === 'consent') {
    const {rows}=await db.query("UPDATE ar_support_requests SET state='approved' WHERE "+valid+' RETURNING id',args);
    if (rows.length) return {};
  } else if (body.op === 'end') {
    const {rows}=await db.query("DELETE FROM ar_support_requests WHERE id=$1 AND handoff_hash=$2 AND state='approved' AND expires_at>now() AND (handoff_until>now() OR peer_id IS NOT NULL) RETURNING id",args);
    if (rows.length) return {};
  } else if (body.op === 'status') {
    const active = "id=$1 AND handoff_hash=$2 AND state='approved' AND expires_at>now() AND peer_id IS NOT NULL";
    const query=`UPDATE ar_support_requests SET sharing_state=CASE
      WHEN $3='waiting' AND sharing_state='update_required' THEN sharing_state
      WHEN $3='waiting' AND call_code_hash IS NOT NULL AND sharing_state IN ('ready','screen','touch','paused') THEN 'paused'
      ELSE $3 END,
      sharing_seen_at=now() WHERE `+active+' RETURNING id';
    args.push(['ready','touch','screen'].includes(body.sharing) ? body.sharing : 'waiting');
    if ((await db.query(query,args)).rows.length) return {};
  } else if (body.op === 'inspect') {
    const {rows}=await db.query('SELECT operator_name,stage FROM ar_support_requests WHERE '+valid,args);
    if (rows.length) return {operator:rows[0].operator_name,stage:rows[0].stage,server:{host:server.host,key:server.key}};
  } else if (body.op === 'link' && /^[0-9]{6,16}$/.test(body.peer || '')) {
    // A retry from the same app is harmless. The token cannot change an already linked peer.
    const {rows}=await db.query(`UPDATE ar_support_requests SET state='approved',peer_id=$3,
      sharing_state=CASE WHEN peer_id IS NOT NULL THEN sharing_state WHEN $4 THEN 'ready'
        WHEN call_code_hash IS NOT NULL THEN 'update_required' ELSE sharing_state END,
      sharing_seen_at=CASE WHEN peer_id IS NULL AND ($4 OR call_code_hash IS NOT NULL) THEN now() ELSE sharing_seen_at END WHERE `+valid+
      ' AND (peer_id IS NULL OR peer_id=$3) RETURNING id',[...args,body.peer,body.sharing==='ready']);
    if (rows.length) return {};
  } else fail(400,'지원 앱에서 다시 시도해 주세요.');
  fail(409,'연결 시간이 지났거나 접수가 종료됐습니다. 스튜디오에서 다시 열어 주세요.');
}

module.exports={customer,operator,staffAccess,delegatedOperator,cleanExpired,androidHandoff};
