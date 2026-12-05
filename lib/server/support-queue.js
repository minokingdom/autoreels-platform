'use strict';
const { randomUUID, createHash, randomBytes } = require('node:crypto');
const db = require('./db');

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const topics = new Set(['제작 상담', '영상 저장', '대본 편집', '사진·영상 배치', '음성 편집', '엔딩 편집', '주제 선택']);
function fail(status, message) { throw Object.assign(new Error(message), {status}); }
const columns = 'id, stage, state, operator_name, created_at, expires_at, peer_id IS NOT NULL AS peer_shared, CASE WHEN sharing_seen_at > now() - interval \'15 seconds\' THEN sharing_state END AS sharing';
function nativeServer() {
  const key = process.env.AR_RUSTDESK_PUBLIC_KEY || '';
  return /^[A-Za-z0-9+/]{43}=$/.test(key) ? {host:'35.76.148.202',key,android:process.env.AR_SUPPORT_ANDROID_ENABLED === 'true'} : null;
}

async function cleanExpired() {
  await db.query('DELETE FROM ar_support_requests WHERE expires_at <= now()');
}

async function customer(user, body) {
  if (!uuid.test(body.device || '')) fail(400, '지원 요청을 다시 열어 주세요.');
  const device = createHash('sha256').update(body.device).digest('hex');
  const owner = [user.id,device];
  const find = async () => (await db.query('SELECT '+columns+' FROM ar_support_requests WHERE user_id=$1 AND device_hash=$2 AND expires_at>now()',owner)).rows[0] || null;
  if (body.op === 'read') {
    const ticket = await find();
    return {ticket,server:ticket?.state === 'approved' ? nativeServer() : (ticket?.state === 'assigned' && body.android === true && nativeServer()?.android ? {android:true} : null)};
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
    if (!nativeServer()?.android) fail(409,'전용 앱 연결이 준비되지 않았습니다.');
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
  const server=nativeServer();
  const result={ticket:rows[0],server};
  if (server?.android && body.android === true && !rows[0].peer_shared) {
    Object.assign(result,await customer(user,{...body,op:'open-app'}));
  }
  return result;
}

async function operator(user, body) {
  await cleanExpired();
  if (!body) {
    const {rows}=await db.query(`SELECT r.id,r.state,r.stage,r.created_at,r.operator_name,r.operator_id=$1 AS mine,
      CASE WHEN r.state='approved' AND r.operator_id=$1 THEN r.peer_id END AS peer_id, u.name AS customer,u.branch,p.name AS project FROM ar_support_requests r JOIN ar_users u ON u.id=r.user_id
      LEFT JOIN ar_projects p ON p.id=r.project_id AND p.user_id=r.user_id WHERE r.expires_at>now() ORDER BY r.created_at,r.id`,[user.id]);
    const server=nativeServer();
    return {tickets:rows,server:rows.some(t=>t.mine && t.peer_id) && server ? {host:server.host,key:server.key} : null};
  }
  if (!uuid.test(body.id || '')) fail(400,'지원 요청을 선택해 주세요.');
  let changed;
  if (body.op === 'claim') {
    changed=await db.query(`UPDATE ar_support_requests SET state='assigned',operator_id=$2,operator_name=$3
      WHERE id=$1 AND expires_at>now() AND (state='waiting' OR (state='assigned' AND operator_id=$2)) RETURNING id`,
      [body.id,user.id,user.name || '운영 상담원']);
  } else if (body.op === 'end') {
    changed=await db.query('DELETE FROM ar_support_requests WHERE id=$1 AND operator_id=$2 RETURNING id',[body.id,user.id]);
  } else fail(400,'알 수 없는 요청입니다.');
  if (!changed.rows.length) fail(409,'다른 상담원이 맡았거나 이미 종료된 요청입니다.');
  return {};
}
function digest(token) { return createHash('sha256').update(token).digest('hex'); }

// This capability can identify a peer for one approved ticket. It cannot grant screen or input access.
async function androidHandoff(body) {
  const server = nativeServer();
  if (!server?.android) fail(409,'현재 전용 앱 연결을 사용할 수 없습니다.');
  if (!uuid.test(body.id || '') || !/^[a-f0-9]{64}$/.test(body.token || '')) fail(400,'스튜디오에서 지원 앱을 다시 열어 주세요.');
  const args = [body.id,digest(body.token)];
  const valid = "id=$1 AND handoff_hash=$2 AND state IN ('assigned','approved') AND expires_at>now() AND handoff_until>now()";
  if (body.op === 'status' || body.op === 'end') {
    const active = "id=$1 AND handoff_hash=$2 AND state='approved' AND expires_at>now() AND peer_id IS NOT NULL";
    const query = body.op === 'end' ? 'DELETE FROM ar_support_requests WHERE '+active+' RETURNING id' :
      "UPDATE ar_support_requests SET sharing_state=$3,sharing_seen_at=now() WHERE "+active+' RETURNING id';
    if (body.op === 'status') args.push(['touch','screen'].includes(body.sharing) ? body.sharing : 'waiting');
    if ((await db.query(query,args)).rows.length) return {};
  } else if (body.op === 'inspect') {
    const {rows}=await db.query('SELECT operator_name,stage FROM ar_support_requests WHERE '+valid,args);
    if (rows.length) return {operator:rows[0].operator_name,stage:rows[0].stage,server:{host:server.host,key:server.key}};
  } else if (body.op === 'link' && /^[0-9]{6,16}$/.test(body.peer || '')) {
    // A retry from the same app is harmless. The token cannot change an already linked peer.
    const {rows}=await db.query("UPDATE ar_support_requests SET state='approved',peer_id=$3 WHERE "+valid+
      ' AND (peer_id IS NULL OR peer_id=$3) RETURNING id',[...args,body.peer]);
    if (rows.length) return {};
  } else fail(400,'지원 앱에서 다시 시도해 주세요.');
  fail(409,'연결 시간이 지났거나 접수가 종료됐습니다. 스튜디오에서 다시 열어 주세요.');
}

module.exports={customer,operator,cleanExpired,androidHandoff};
