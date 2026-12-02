'use strict';
const {isIP}=require('node:net');
const {timingSafeEqual}=require('node:crypto');

// 이전 기간 AWS 프록시에서 덮어쓴 접속 주소만 인증하여 기존 사용자별 요청 한도를 유지합니다.
function relayIp(req) {
  const key=process.env.AUTOREELS_RELAY_KEY;
  const received=req.headers?.['x-autoreels-relay-key'];
  const address=req.headers?.['x-autoreels-client-ip'];
  if (!key || key.length<32 || typeof received!=='string' || typeof address!=='string' || !isIP(address)) return '';
  const a=Buffer.from(key), b=Buffer.from(received);
  return a.length===b.length && timingSafeEqual(a,b) ? address : '';
}
module.exports={relayIp};
