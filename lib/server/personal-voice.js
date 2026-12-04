'use strict';
const {randomUUID} = require('node:crypto');
const {encode} = require('@msgpack/msgpack');
const db = require('./db');
const {resolveSubject, isSameSiteRequest} = require('./usage');

const prompt = '오늘은 어떤 릴스를 만들어 볼까요? 오토릴스메이커와 함께 사진 한 장으로 시작해 보세요. 제가 직접 고른 장면에 이야기를 더해 볼게요.';
const prefix = 'myvoice-';
const isPersonal = ref => typeof ref === 'string' && ref.startsWith(prefix);
const revisionPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function readWav(value) {
  if (typeof value !== 'string' || value.length > 1280060) return null;
  const b = Buffer.from(value,'base64');
  if (b.length < 44 + 16000 * 2 * 5 || b.length > 44 + 16000 * 2 * 30 ||
      b.toString('ascii',0,4) !== 'RIFF' || b.readUInt32LE(4) !== b.length-8 ||
      b.toString('ascii',8,16) !== 'WAVEfmt ' || b.readUInt32LE(16) !== 16 ||
      b.readUInt16LE(20) !== 1 || b.readUInt16LE(22) !== 1 || b.readUInt32LE(24) !== 16000 ||
      b.readUInt32LE(28) !== 32000 || b.readUInt16LE(32) !== 2 || b.readUInt16LE(34) !== 16 ||
      b.toString('ascii',36,40) !== 'data' || b.readUInt32LE(40) !== b.length-44 || b.length % 2) return null;
  let energy = 0;
  for (let i=44; i<b.length; i+=2) energy += (b.readInt16LE(i)/32768)**2;
  return energy/((b.length-44)/2) > 0.000001 ? b : null;
}

async function metadata(userId) {
  const {rows} = await db.query('SELECT revision FROM ar_personal_voices WHERE user_id=$1',[userId]);
  return rows.length ? prefix+rows[0].revision : null;
}

async function manage(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (!['GET','POST','DELETE'].includes(req.method)) return res.status(405).json({ok:false});
  if (!isSameSiteRequest(req)) return res.status(403).json({ok:false});
  const subject = await resolveSubject(req);
  if (!subject.userId) return res.status(401).json({ok:false,message:'로그인 후 사용할 수 있습니다.'});
  if (req.method === 'GET') {
    const pro = subject.tier === 'pro' || subject.trialPro === true;
    const canSave = pro && Boolean(process.env.FISH_API_KEY?.trim());
    return res.status(200).json({ok:true,accountId:String(subject.userId),id:await metadata(subject.userId),prompt,canSave,
      message:canSave ? undefined : pro ? '음성 합성 서비스를 연결할 수 없습니다.' : '내 목소리는 Pro 계정에서 사용할 수 있습니다.'});
  }
  if (req.body?.accountId !== String(subject.userId)) return res.status(409).json({ok:false,message:'로그인 계정이 변경되었습니다. 성우 선택창을 다시 열어 주세요.'});
  const old = req.body?.previous || '';
  const revision = isPersonal(old) ? old.slice(prefix.length) : '';
  if (old && !revisionPattern.test(revision)) return res.status(400).json({ok:false});
  let result;
  if (req.method === 'DELETE') {
    if (!revision) return res.status(400).json({ok:false});
    result = await db.query('DELETE FROM ar_personal_voices WHERE user_id=$1 AND revision=$2',[subject.userId,revision]);
  } else {
    if ((subject.tier !== 'pro' && !subject.trialPro) || !process.env.FISH_API_KEY?.trim()) return res.status(403).json({ok:false,message:'내 목소리 등록은 Pro에서 사용할 수 있습니다.'});
    const audio = req.body?.consent === true && readWav(req.body.audio);
    if (!audio) return res.status(400).json({ok:false,message:'안내 문장을 5~30초 동안 들리는 목소리로 녹음해 주세요.'});
    const id = randomUUID();
    const args = [subject.userId,id,audio,prompt];
    result = revision
      ? await db.query('UPDATE ar_personal_voices SET revision=$2,audio=$3,transcript=$4 WHERE user_id=$1 AND revision=$5',[...args,revision])
      : await db.query('INSERT INTO ar_personal_voices(user_id,revision,audio,transcript) VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO NOTHING',args);
    if (result.rowCount) return res.status(200).json({ok:true,id:prefix+id});
  }
  return result.rowCount ? res.status(200).json({ok:true,id:null}) : res.status(409).json({ok:false,message:'다른 화면에서 내 목소리가 변경되었습니다. 다시 열어 주세요.'});
}

async function fishBody(req,res,ref,payload) {
  if (!isPersonal(ref)) return {type:'application/json',body:JSON.stringify(payload)};
  res.setHeader('Cache-Control','private, no-store');
  const subject = await resolveSubject(req);
  if (!subject.userId || (subject.tier !== 'pro' && !subject.trialPro)) {
    res.status(subject.userId ? 403 : 401).json({ok:false,error:'personal_voice_pro_required'});
    return null;
  }
  const revision = ref.slice(prefix.length);
  const row = revisionPattern.test(revision) && (await db.query('SELECT audio,transcript FROM ar_personal_voices WHERE user_id=$1 AND revision=$2',[subject.userId,revision])).rows[0];
  if (!row) {
    res.status(404).json({ok:false,error:'personal_voice_unavailable'});
    return null;
  }
  const {reference_id,...options} = payload;
  return {type:'application/msgpack',body:encode({...options,references:[{audio:row.audio,text:row.transcript}]})};
}
module.exports = {metadata,manage,fishBody,isPersonal};
