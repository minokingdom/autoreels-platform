'use strict';
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process');
const {resolveBrand}=require('../lib/brand-references.cjs');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function call(job,key){
  const time=Date.now();
  const signature=crypto.sign(null,Buffer.from(JSON.stringify([time,job])),key).toString('base64');
  const res=await fetch('https://autoreelsmaker.kr/api/trends?collection=brand-worker',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({time,job,signature}),signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error('작업 서버 '+res.status);
  return res.json();
}
function collect(brand){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'autoreels-ad-'));
  try{
    const mod=pathToFileURL(path.join(__dirname,'brand-ad-collector.mjs')).href;
    const output=path.join(dir,'rows.json'),entry=path.join(dir,'run.mjs');
    fs.writeFileSync(entry,[
      'import { collectAds } from '+JSON.stringify(mod),
      "import {writeFile} from 'node:fs/promises'",
      "const task=await taskSpace("+JSON.stringify('AutoReels 광고 '+crypto.randomUUID())+')',
      'try {const rows=await collectAds(task,'+JSON.stringify(brand)+');await writeFile('+JSON.stringify(output)+',JSON.stringify(rows));} finally {await task.finish({keep:[]});}'
    ].join('\n'));
    execFileSync('ego-browser',['nodejs','-e','await import('+JSON.stringify(pathToFileURL(entry).href)+')'],{windowsHide:true,timeout:80000,stdio:'pipe'});
    return JSON.parse(fs.readFileSync(output,'utf8'));
  }finally{for(const f of ['rows.json','run.mjs'])fs.rmSync(path.join(dir,f),{force:true});fs.rmdirSync(dir);}
}
async function main(){
  if(process.argv[2]==='--check'){const rows=collect(resolveBrand(process.argv[3]));for(const row of rows){const resp=await fetch(row.media,{headers:{Range:'bytes=0-1',Origin:'https://autoreelsmaker.kr'},signal:AbortSignal.timeout(10000)});console.log(row.author,row.id,resp.status,resp.headers.get('access-control-allow-origin'));await resp.body?.cancel();}console.log('확인된 소재',rows.length);return;}
  let input='';for await(const chunk of process.stdin)input+=chunk;
  const key=crypto.createPrivateKey({key:Buffer.from(input.trim(),'base64'),format:'der',type:'pkcs8'});input='';
  // 간단한 사전 점검은 출처 인증만 확인하고 작업을 가져가지 않는다.
  if(process.argv.includes('--ping')){const result=await call({action:'ping'},key);if(result.worker!=='brand-references')throw Error('수집기 연결을 확인하지 못했습니다.');console.log('수집 서버 연결 확인');return;}
  for(;;){
    try{
      const {brand,lease}=await call({action:'claim'},key);
      if(!brand){await delay(30000);continue;}
      let items=[],failed=false;try{items=collect(resolveBrand(brand));}catch{failed=true;}
      await call({action:'complete',brand,lease,items,failed},key);
    }catch(error){console.error(new Date().toISOString(),error.message);await delay(30000);}
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
