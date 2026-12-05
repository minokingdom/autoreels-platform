'use strict';
const { randomUUID, createHash } = require('node:crypto');
const db = require('./db');

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const topics = new Set(['제작 상담', '영상 저장', '대본 편집', '사진·영상 배치', '음성 편집', '엔딩 편집', '주제 선택']);
function fail(status, message) { throw Object.assign(new Error(message), {status}); }
const columns = 'id, stage, state, operator_name, created_at, expires_at, peer_id IS NOT NULL AS peer_shared';
function nativeServer() {
  const key = process.env.AR_RUSTDESK_PUBLIC_KEY || '';
  return /^[A-Za-z0-9+/]{43}=$/.test(key) ? {host:'35.76.148.202',key} : null;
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
    return {ticket,server:ticket?.state === 'approved' ? nativeServer() : null};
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
  if (body.op === 'share-peer') {
    if (!nativeServer()) fail(409,'현재는 상담 접수만 가능합니다.');
    const peer = String(body.peer || '').replace(/[ -]/g,'');
    if (!/^\d{6,16}$/.test(peer)) fail(400,'RustDesk에 표시된 숫자 기기 ID를 확인해 주세요.');
    const {rows} = await db.query("UPDATE ar_support_requests SET peer_id=$4 WHERE user_id=$1 AND device_hash=$2 AND id=$3 AND state='approved' AND expires_at>now() RETURNING "+columns,[...owner,body.id,peer]);
    if (!rows.length) fail(409,'지원 요청을 다시 확인해 주세요.');
    return {ticket:rows[0],server:nativeServer()};
  }
  if (body.op !== 'approve') fail(400,'알 수 없는 요청입니다.');
  const {rows}=await db.query(`UPDATE ar_support_requests SET state='approved'
    WHERE user_id=$1 AND device_hash=$2 AND id=$3 AND state IN ('assigned','approved') AND expires_at>now()
    RETURNING `+columns,[...owner,body.id]);
  if (!rows.length) fail(409,'이미 종료되었거나 배정되지 않은 요청입니다.');
  return {ticket:rows[0],server:nativeServer()};
}

async function operator(user, body) {
  await cleanExpired();
  if (!body) {
    const {rows}=await db.query(`SELECT r.id,r.state,r.stage,r.created_at,r.operator_name,r.operator_id=$1 AS mine,
      CASE WHEN r.state='approved' AND r.operator_id=$1 THEN r.peer_id END AS peer_id, u.name AS customer,u.branch,p.name AS project FROM ar_support_requests r JOIN ar_users u ON u.id=r.user_id
      LEFT JOIN ar_projects p ON p.id=r.project_id AND p.user_id=r.user_id WHERE r.expires_at>now() ORDER BY r.created_at,r.id`,[user.id]);
    return {tickets:rows};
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
module.exports={customer,operator,cleanExpired};
