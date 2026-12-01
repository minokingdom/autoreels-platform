// 권한·녹음 교체·두 합성 경로를 실제 SQL과 모의 Fish 응답으로 검증합니다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {PGlite} = require('@electric-sql/pglite');
const {decode} = require('@msgpack/msgpack');
const db = require('../lib/server/db');
const usage = require('../lib/server/usage');

async function run() {
  const pg = new PGlite();
  try {
    const schema = fs.readFileSync(require.resolve('../lib/server/db'),'utf8').match(/const SCHEMA = `([\s\S]*?)`;/)[1];
    await pg.exec(schema);
    await pg.exec("INSERT INTO ar_users(id,password_hash) VALUES (1,'test'),(2,'test')");
    db.query = async (sql,params) => {
      const result = await pg.query(sql,params);
      return {...result,rowCount:result.affectedRows};
    };
    process.env.FISH_API_KEY = 'test';
    usage.resolveSubject = async req => ({userId:req.account,tier:req.tier});
    usage.consume = async () => ({ok:true,skipped:true});
    const voices = require('../api/tts-voices');
    const preview = require('../api/tts');
    const script = require('../api/tts-script');
    async function call(handler,{account=1,tier='pro',method='GET',query={},body}={}) {
      const res = {statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v;},
        status(n){this.statusCode=n;return this;},json(v){this.body=v;},send(v){this.body=v;}};
      await handler({account,tier,method,query,body,headers:{host:'app.test'}},res);
      return res;
    }
    const manage = (method,body={},params={}) => call(voices,{method,query:{action:'personal-voice'},body:{accountId:'1',...body},...params});
    const wav = Buffer.alloc(44+32000*6);
    wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8);
    wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
    wav.writeUInt32LE(16000,24); wav.writeUInt32LE(32000,28); wav.writeUInt16LE(2,32);
    wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(wav.length-44,40);
    const silent = {consent:true,audio:wav.toString('base64')};
    for (let i=44;i<wav.length;i+=2) wav.writeInt16LE(Math.round(4000*Math.sin(i/12)),i);
    const sample = {consent:true,audio:wav.toString('base64')};
    assert.equal((await manage('POST',silent)).statusCode,400);
    assert.equal((await manage('POST',{...sample,consent:false})).statusCode,400);
    assert.equal((await manage('POST',sample,{tier:'standard'})).statusCode,403);
    assert.equal((await manage('POST',sample,{account:2})).statusCode,409);
    assert.equal((await manage('GET',{}, {account:null})).statusCode,401);
    const first = (await manage('POST',sample)).body.id;
    assert.match(first,/^myvoice-/);
    assert.equal((await manage('POST',sample)).statusCode,409);
    const list = async account => (await call(voices,{account,query:{v:'5'}})).body.voices;
    assert.ok((await list(1)).some(v=>v.id===first));
    assert.ok(!(await list(2)).some(v=>v.id===first));
    const meta = (await manage('GET')).body;
    assert.equal(meta.id,first);
    assert.equal(meta.audio,undefined);
    let calls=0;
    global.fetch = async (url,options) => {
      assert.equal(options.headers['Content-Type'],'application/msgpack');
      const data = decode(options.body);
      assert.equal(data.reference_id,undefined);
      assert.ok(Buffer.from(data.references[0].audio).equals(wav));
      assert.equal(data.references[0].text,meta.prompt);
      calls++;
      if (url.endsWith('/tts')) return new Response(Buffer.from('test'));
      assert.ok(url.endsWith('/tts/stream/with-timestamp'));
      const evt = {audio_base64:'dGVzdA==',alignment:{segments:[
        {text:'안녕',start:0,end:1},{text:'반가워',start:1,end:2}]}};
      return new Response('data: '+JSON.stringify(evt)+'\n');
    };
    const query = {ref:first,text:'안녕',lines:'["안녕","반가워"]',provider:'fish'};
    assert.equal((await call(preview,{account:2,query})).statusCode,404);
    assert.equal((await call(script,{tier:'standard',query})).statusCode,403);
    assert.equal(calls,0);
    const clip = await call(preview,{query});
    assert.equal(clip.body.toString(),'test');
    assert.equal(clip.headers['Cache-Control'],'private, no-store');
    const narration = await call(script,{query});
    assert.equal(narration.body.duration,2);
    assert.equal(narration.body.lines.length,2);
    assert.equal(calls,2);
    const next = (await manage('POST',{...sample,previous:first})).body.id;
    assert.notEqual(first,next);
    assert.equal((await manage('DELETE',{previous:first})).statusCode,409);
    assert.equal((await call(preview,{query})).statusCode,404);
    assert.equal((await manage('DELETE',{previous:next},{tier:'standard'})).statusCode,200);
    assert.equal((await manage('GET')).body.id,null);
    console.log('개인 음성 등록·교체·삭제, 소유권, 미리듣기와 대본 합성 확인');
  } finally { await pg.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
