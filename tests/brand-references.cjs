'use strict';
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const crypto=require('node:crypto');
const {handle,resolveBrand}=require('../lib/brand-references.cjs');
(async()=>{
  const db=new PGlite();
  try {
    const pool={async query(sql,args){const result=await db.query(sql,args);return {...result,rowCount:result.affectedRows||result.rows.length};}};
    const options={getPool:()=>pool,resolveSubject:async()=>({kind:'anonymous'}),consume:()=>{throw Error('unexpected quota use');}};
    async function request(collection,method,brand,body){
      const res={code:200,setHeader(){},status(code){this.code=code;return this;},json(data){this.body=data;return this;}};
      await handle({query:{brand,collection,source:'ads'},method,body},res,options);return res;
    }
    const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519');
    const worker=async(job)=>{
      const time=Date.now(),signature=crypto.sign(null,Buffer.from(JSON.stringify([time,job])),privateKey).toString('base64');
      return request('brand-worker','POST',null,{job,time,signature});
    };
    options.workerPublicKey=publicKey;
    const find=(brand,method='POST')=>request('brand-references',method,brand);
    assert.equal(resolveBrand('@oliveyoung_official').name,'올리브영');
    assert.equal((await find('테스트브랜드')).code,401);
    assert.equal((await find('올리브영')).body.status,'pending');
    assert.equal((await find('올리브영')).body.status,'pending');
    assert.equal((await request('brand-worker','POST',null,{})).code,403);
    const claim=await worker({action:'claim'});assert.equal(claim.body.brand,'올리브영');
    assert.equal((await worker({action:'claim'})).body.brand,undefined);
    assert.equal((await worker({action:'complete',brand:'올리브영',lease:'wrong',items:[]})).code,409);
    const items=[{author:'올리브영',id:'1234567890',media:'https://example.fbcdn.net/video.mp4',otherIds:['9876543210']}];
    assert.equal((await worker({action:'complete',brand:'올리브영',lease:claim.body.lease,items})).code,200);
    const ready=(await find('올리브영','GET')).body;
    assert.equal(ready.status,'ready');assert.equal(ready.items.length,1);assert.equal(ready.items[0].id,'ad-1234567890');
    assert.deepEqual(ready.items[0].otherIds,['9876543210']);
    console.log('브랜드 검색 권한·서명·작업 중복 방지·결과 조회 통과');
  } finally {await db.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
