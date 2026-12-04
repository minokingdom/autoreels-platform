'use strict';
const crypto = require('node:crypto');
const db = require('./db');
const { digest, ip, limit } = require('./security');

function fail(status, code, message) {
  return Object.assign(new Error(message), {status, code});
}

function address(raw) {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return email.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) ? email : '';
}

function configured() {
  return process.env.EMAIL_AUTH_ENABLED === 'true' && Boolean(address(process.env.EMAIL_AUTH_FROM) && process.env.EMAIL_AUTH_REGION);
}

let client;
async function sendCode(email, code, link) {
  const {SESv2Client, SendEmailCommand} = require('@aws-sdk/client-sesv2');
  const accessKeyId=process.env.EMAIL_AUTH_ACCESS_KEY_ID;
  const secretAccessKey=process.env.EMAIL_AUTH_SECRET_ACCESS_KEY;
  client ||= new SESv2Client({region:process.env.EMAIL_AUTH_REGION, maxAttempts:1,
    ...(accessKeyId && secretAccessKey ? {credentials:{accessKeyId,secretAccessKey}} : {})});
  const action = link ? '이메일 연결' : '로그인';
  const text = '오토릴스메이커 '+action+' 인증번호는 '+code+'입니다. 5분 안에 요청한 화면에 입력해 주세요. 직접 요청하지 않았다면 이 메일을 무시해 주세요.';
  const result = await client.send(new SendEmailCommand({
    FromEmailAddress: process.env.EMAIL_AUTH_FROM,
    Destination: {ToAddresses:[email]},
    Content: {Simple:{Subject:{Data:'오토릴스메이커 '+action+' 인증번호',Charset:'UTF-8'},Body:{Text:{Data:text,Charset:'UTF-8'}}}}
  }), {abortSignal:AbortSignal.timeout(10000)});
  if (!result.MessageId) throw new Error('mail_not_accepted');
}

async function requestCode(req, email, userId) {
  if (!configured()) throw fail(503,'mail_not_ready','인증 메일 발송을 준비 중입니다.');
  const id = crypto.randomUUID(), code = String(crypto.randomInt(100000,1000000));
  await db.tx(async c => {
    await limit(c,'email-global',1000,86400);
    await limit(c,'email-ip:'+digest(ip(req)),15,3600);
    await limit(c,'email-day:'+digest(email),12,86400);
    await limit(c,'email-minute:'+digest(email),1,60);
    await c.query('DELETE FROM ar_email_codes WHERE expires_at<=now()');
    await c.query(`INSERT INTO ar_email_codes(id,email,link_user_id,code_hash,expires_at)
      VALUES($1,$2,$3,$4,now()+interval '5 minutes')`,[id,email,userId,digest(id+':'+code)]);
  });
  try {
    await sendCode(email,code,Boolean(userId));
  } catch (err) {
    console.error('[email-login] delivery failed', err.name);
    throw fail(503,'mail_failed','인증 메일을 보내지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
  }
  await db.tx(async c => {
    await c.query('DELETE FROM ar_email_codes WHERE email=$1 AND link_user_id IS NOT DISTINCT FROM $2::bigint AND sent AND id<>$3',[email,userId,id]);
    await c.query('UPDATE ar_email_codes SET sent=true WHERE id=$1',[id]);
  });
  return {challengeId:id,expiresIn:300};
}

async function confirm(email, userId, body, industry) {
  if (!configured()) throw fail(503,'mail_not_ready','이메일 로그인을 준비 중입니다.');
  const invalid = () => fail(400,'invalid_code','인증번호가 맞지 않거나 만료됐습니다.');
  const id=String(body.challengeId||''), code=String(body.code||'');
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(id) || !/^\d{6}$/.test(code)) throw invalid();
  const proof=await db.query(`UPDATE ar_email_codes SET attempts=attempts+1
    WHERE id=$1 AND email=$2 AND link_user_id IS NOT DISTINCT FROM $3::bigint
    AND attempts<5 AND sent AND expires_at>now() RETURNING code_hash`,[id,email,userId]);
  if (!proof.rows.length || !crypto.timingSafeEqual(Buffer.from(proof.rows[0].code_hash),Buffer.from(digest(id+':'+code)))) throw invalid();
  try {
    return await db.tx(async c => {
      const consumed=await c.query('DELETE FROM ar_email_codes WHERE id=$1 AND expires_at>now() RETURNING id',[id]);
      if (!consumed.rows.length) throw invalid();
      if (userId) {
        const linked=await c.query(`UPDATE ar_users SET login_email=$1,updated_at=now() WHERE id=$2
          AND (login_email IS NULL OR login_email=$1) RETURNING *`,[email,userId]);
        if (!linked.rows.length) throw fail(409,'already_linked','이 계정에 이미 다른 로그인 이메일이 연결돼 있습니다.');
        return linked.rows[0];
      }
      // 영수증 주소는 본인 인증되지 않았으므로 로그인 계정 조회에 사용하지 않는다.
      const result=await c.query(`INSERT INTO ar_users(login_email,email,password_hash,name,industry)
        VALUES($1,$1,'','사용자',$2) ON CONFLICT(login_email) DO UPDATE SET login_email=EXCLUDED.login_email RETURNING *`,[email,industry]);
      return result.rows[0];
    });
  } catch (err) {
    if (err.code==='23505') throw fail(409,'email_in_use','이 이메일은 이미 다른 계정에 연결돼 있습니다.');
    throw err;
  }
}

module.exports={address,configured,requestCode,confirm};
