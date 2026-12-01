const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function load(file,deps={},env={},globals={}){const module={exports:{}};vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),{module,exports:module.exports,require:n=>{if(Object.hasOwn(deps,n))return deps[n];if(n.startsWith('node:')||n==='crypto')return require(n);throw Error(n)},process:{env},Buffer,URL,URLSearchParams,console:{error(){}},setTimeout,clearTimeout,...globals});return module.exports;}
function response(){return {statusCode:200,body:null,setHeader(){},status(n){this.statusCode=n;return this},json(b){this.body=b;return this},send(b){this.body=b;return this}};}
(async()=>{
 let called=0,refunds=0;
 let unavailable=true;
 const dependencies={consume:async()=>{if(unavailable)throw Error('db_down');return {ok:true}},refundUsage:async()=>refunds++,isSameSiteRequest:()=>true};
 const meter=load('lib/server/meter.js',{'./usage':dependencies});
 let res=response();await meter.withMeter(async()=>called++,'ai',()=>1)({method:'POST'},res);
 assert.equal(res.statusCode,503);assert.equal(called,0);
 unavailable=false;
 res=response();await meter.withMeter(async(q,r)=>r.json({ok:false}),'ai',()=>1)({method:'POST'},res);assert.equal(refunds,1);
 await assert.rejects(()=>meter.withMeter(async()=>{throw Error('provider')},'ai',()=>1)({method:'POST'},response()));assert.equal(refunds,2);
 await meter.withMeter(async(q,r)=>r.json({ok:true}),'ai',()=>1)({method:'POST'},response());assert.equal(refunds,2);
 const unitOf=load('api/generate-script.js',{'../lib/server/usage':{isSameSiteRequest:()=>true},'../lib/server/meter':{withMeter:(h,k,u)=>u},'../lib/topic-references.cjs':require('../lib/topic-references.cjs'),'../lib/business-specialty.cjs':require('../lib/business-specialty.cjs')});
 for(const mode of ['topics','scene-prompts','scene-image','script'])assert.equal(unitOf({method:'POST',body:{mode}}),1);
 assert.equal(unitOf({method:'POST',body:{mode:'scene-images',count:4}}),5);
 assert.equal(unitOf({method:'POST',body:{mode:'scene-images',count:999}}),11);
 const compConfig={COMP_PRO_USER_IDS:'41, 42',COMP_PRO_PHONES:'010-0000-0023, 010-0000-0024',COMP_PRO_UNLIMITED_AI_USER_IDS:'42, 99'};
 const config={readiness:()=>({serverMode:true})};
 const comp=load('lib/server/comp-pro.js',{'./config':config},compConfig);
 assert.equal(comp.hasCompProConfig({COMP_PRO_USER_IDS:'42'}),true);
 assert.equal(comp.isCompPro({id:42,phone:null}),true);
 assert.equal(comp.isCompPro({id:'420',phone:null}),false);
 assert.equal(comp.isCompPro({id:'23',phone:'01000000023'}),true);
 assert.equal(comp.isCompPro({id:'24',phone:'010-0000-0024'}),true);
 assert.equal(comp.isCompPro({id:'25',phone:'010-0000-0025'}),false);
 assert.equal(comp.effectiveSubscription({id:42,phone:null},null).unlimitedAi,true);
 assert.equal(comp.effectiveSubscription({id:41,phone:null},null).unlimitedAi,false);
 assert.equal(comp.effectiveSubscription({id:23,phone:'01000000023'},null).unlimitedAi,false);
 assert.equal(comp.effectiveSubscription({id:99,phone:null},null),null);
 assert.equal(load('lib/server/comp-pro.js',{'./config':{readiness:()=>({serverMode:false})}},compConfig)
  .isCompPro({id:42,phone:null}),false);
 const testBilling=load('lib/server/billing.js',{
  './config':config,'./comp-pro':comp,'./veyon':{},'./plans':{PLANS:{}},
  './db':{query:async(sql)=>({rows:sql.includes('FROM ar_users')?[{id:42,phone:null}]:[]})}
 },{COMP_PRO_USER_IDS:'42'});
 const testSubscription=testBilling.publicSubscription(await testBilling.getSubscription(42));
 assert.equal(testSubscription.comp,true);
 assert.equal(testSubscription.plan,'pro');
 assert.equal(testSubscription.amount,0);
 await assert.rejects(()=>testBilling.prepareCard({id:42,phone:null},'pro'),{code:'COMP_PRO_ACTIVE'});
 let balances=new Map(),receipts=new Map();
 const key=(s,p)=>s+'|'+p;
 const query=async(sql,p=[])=>{
  if(sql.includes('FROM ar_users')) {
   if (['41','42'].includes(p[0])) return {rows:[{id:Number(p[0]),phone:null,session_version:1,created_at:new Date(Date.now()-15*86400000)}]};
   return {rows:p[0]==='2'
    ? [{id:2,session_version:1,created_at:new Date(Date.now()-15*86400000)}]
    : [{id:1,session_version:1,plan:'standard',status:'active',current_period_end:new Date(Date.now()+86400000)}]};
  }
  if(sql.includes('pg_advisory'))return {rows:[]};
  if(sql.startsWith('SELECT period, tts_chars'))return {rows:[]};
  if(sql.startsWith('SELECT kind, result'))return {rows:receipts.has(key(p[0],p[1]))?[receipts.get(key(p[0],p[1]))]:[]};
  if(sql.startsWith('INSERT INTO ar_usage_requests')){receipts.set(key(p[0],p[1]),{kind:p[2],result:JSON.parse(p[3])});return {rows:[]};}
  if(sql.startsWith('UPDATE ar_usage_requests')){receipts.get(key(p[0],p[1])).result.refunded=true;return {rows:[]};}
  if(sql.startsWith('INSERT INTO ar_usage ')){
   assert.ok(sql.includes('WHERE $4::bigint IS NULL OR'));const k=key(p[0],p[1]),old=balances.get(k)||0;
   if(p[3]!==null&&old+p[2]>p[3])return {rows:[]};balances.set(k,old+p[2]);return {rows:[{used:old+p[2]}]};
  }
  if(sql.startsWith('UPDATE ar_usage SET')){const k=key(p[0],p[1]);balances.set(k,Math.max(0,(balances.get(k)||0)-p[2]));return {rows:[]};}
  throw Error(sql);
 };
 const db={query,tx:async fn=>{const before=new Map(balances),prior=structuredClone(receipts);try{return await fn({query})}catch(e){balances=before;receipts=prior;throw e}}};
 const nightlyToken = 'a'.repeat(64);
 const usage=load('lib/server/usage.js',{'./db':db,'./config':{readiness:()=>({serverMode:true})},'./session':{readSession:req=>req.testSession},'./plans':{FREE_TRIAL_DAYS:require('../lib/server/plans').FREE_TRIAL_DAYS,limits:()=>({standard:{aiScripts:5,ttsChars:10,exportPublishLimit:2},pro:{aiScripts:1,ttsChars:10,exportPublishLimit:null}})},'./comp-pro':comp},{AI_DAILY_UNIT_CAP:'3',AI_MONTHLY_UNIT_CAP:'3',NIGHTLY_MEDIA_TOKEN:nightlyToken,REFERENCE_STYLE_WORKER_TOKEN:'c'.repeat(64)});
 assert.equal((await usage.resolveSubject({testSession:{uid:'42',v:1}})).tier,'pro');
 assert.equal((await usage.resolveSubject({testSession:{uid:'42',v:2}})).kind,'anonymous');
 const unlimited={testSession:{uid:'42',v:1}};
 const ordinaryPro={testSession:{uid:'41',v:1}};
 assert.equal((await usage.consume(ordinaryPro,'ai',2)).body.error,'quota_exceeded');
 assert.equal(balances.size,0);
 assert.equal((await usage.consume(unlimited,'ai',2)).used,2);
 assert.equal((await usage.consume(unlimited,'ai',2)).body.error,'service_budget_exceeded');
 const unlimitedUsage=await usage.usageFor({id:42},'pro',comp.effectiveSubscription({id:42},null));
 assert.equal(unlimitedUsage.aiLimit,null);
 assert.equal(unlimitedUsage.ttsLimit,10);
 assert.equal((await usage.usageFor({id:41},'pro',comp.effectiveSubscription({id:41},null))).aiLimit,1);
 balances.clear();
 const guardedMeter = load('lib/server/meter.js', {'./usage':usage});
 const deps = {
   '../lib/server/personal-voice':require('../lib/server/personal-voice'),
   '../lib/server/usage':usage,
   '../lib/server/meter':guardedMeter,
   '../lib/topic-references.cjs':require('../lib/topic-references.cjs'),'../lib/business-specialty.cjs':require('../lib/business-specialty.cjs'),
   '../lib/reference-analysis.cjs':{handleReferenceAnalysis:()=>assert.fail('비로그인 영상 분석 실행')},
   '../lib/fish-voices':require('../lib/fish-voices'),
   '../lib/korean-numbers':require('../lib/korean-numbers'),
   '../lib/airy-tts':require('../lib/airy-tts'),
   '../lib/google-tts':require('../lib/google-tts')
 };
 let providerCalls = 0;
 const guardedApi = file => load('api/'+file+'.js', deps, {
   GEMINI_API_KEY:'test', KIE_API_KEY:'test', FISH_API_KEY:'test', BLOB_READ_WRITE_TOKEN:'test'
 }, {fetch:()=>{providerCalls++; throw Error('unexpected_provider_request')}});
 const scriptApi = guardedApi('generate-script');
 const batchTopics = Array.from({length:10}, (_, i) => ({ title: `오늘의 주제 ${i + 1}`, why: '오늘 키워드', prompt: '오늘의 대본 방향' }));
 const batchPrompts = Array.from({length:10}, (_, i) => `Clean square thumbnail for scene ${i + 1}`);
 let batchProviderCalls = 0;
 const batchApi = load('api/generate-script.js', deps, { GEMINI_API_KEY:'test' }, {
   AbortSignal,
   fetch: async () => {
     const answer = batchProviderCalls++ === 1 ? batchPrompts : { topics: batchTopics };
     return new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify(answer)}]}}]}));
   }
 });
 const sendBatch = async (body, token, origin = 'https://app.test') => {
   const headers = { host:'app.test', origin };
   if (token !== undefined) headers['x-autoreels-nightly-token'] = token;
   const result = response();
   await batchApi({ method:'POST', headers, body }, result);
   return result;
 };
 const batchRequest = { mode:'nightly-topics', industry:'auto' };
 assert.equal((await sendBatch(batchRequest)).body.error,'nightly_media_forbidden');
 assert.equal((await sendBatch(batchRequest,'b'.repeat(64))).statusCode,403);
 assert.equal((await sendBatch(batchRequest,nightlyToken,'https://other.test')).body.error,'forbidden_origin');
 assert.equal((await sendBatch({mode:'scene-images',count:10},nightlyToken)).body.error,'login_required');
 assert.equal(batchProviderCalls,0);
 assert.equal((await sendBatch(JSON.stringify(batchRequest),nightlyToken)).body.topics.length,10);
 const sceneRequest = { mode:'nightly-scene-prompts', industry:'auto', topicsList:batchTopics };
 assert.equal((await sendBatch(sceneRequest,nightlyToken)).body.prompts.length,10);
 assert.equal((await sendBatch(batchRequest,nightlyToken)).body.ok,true);
 assert.equal((await sendBatch(batchRequest,nightlyToken)).body.error,'service_budget_exceeded');
 assert.equal(batchProviderCalls,3);
 assert.ok(Array.from(balances.keys()).some(key=>key.startsWith('nightly:media|d:')));
 balances.clear();
 let styleCalls = 0;
 const styleApi = load('api/generate-script.js', {...deps,
   '../lib/reference-analysis.cjs':{handleReferenceAnalysis:async (body,res)=>{
     styleCalls++;
     return body.timeline === 'fail' ? res.status(422).json({ok:false,error:'unsupported'}) : res.json({ok:true,style:{name:'시험'}});
   }}
 });
 const sendStyle = async (id, token = 'c'.repeat(64), mode = 'reference-style-worker', timeline = 'sample', origin = 'https://app.test') => {
   const result = response();
   await styleApi({method:'POST',headers:{host:'app.test',origin,'x-autoreels-style-token':token},
     body:JSON.stringify({mode,requestId:id,frames:[],timeline})},result);
   return result;
 };
 assert.equal((await sendStyle('reference-test0001','')).statusCode,403);
 assert.equal((await sendStyle('reference-test0001','b'.repeat(64))).statusCode,403);
 assert.equal((await sendStyle('reference-test0001','c'.repeat(64),'script')).statusCode,401);
 assert.equal((await sendStyle('reference-test0001','c'.repeat(64),'reference-style')).statusCode,401);
 assert.equal((await sendStyle('reference-test0001','c'.repeat(64),'nightly-topics')).statusCode,403);
 assert.equal((await sendStyle('reference-test0001','c'.repeat(64),'reference-style-worker','sample','https://other.test')).statusCode,403);
 assert.equal((await sendStyle('bad-id')).statusCode,400);
 assert.equal(styleCalls,0);
 assert.equal((await sendStyle('reference-test0001')).statusCode,200);
 assert.equal((await sendStyle('reference-test0001')).body.error,'style_request_already_used');
 assert.equal((await sendStyle('reference-test0001','c'.repeat(64),'reference-style-worker','changed')).statusCode,409);
 assert.equal(styleCalls,1);
 assert.equal((await sendStyle('reference-test0002','c'.repeat(64),'reference-style-worker','fail')).statusCode,422);
 assert.equal((await sendStyle('reference-test0002')).statusCode,409);
 assert.equal((await sendStyle('reference-test0003')).statusCode,200);
 assert.equal((await sendStyle('reference-test0004')).statusCode,200);
 assert.equal((await sendStyle('reference-test0005')).body.error,'service_budget_exceeded');
 assert.equal(styleCalls,4);
 assert.ok(Array.from(balances.keys()).some(key=>key.startsWith('style:reference|d:')));
 balances.clear();
 receipts.clear();
 const cases = [
   ...['script','topics','scene-prompts','scene-image','scene-images','reference-style']
     .map(mode=>[scriptApi,{method:'POST',body:{mode,prompt:'sample',count:4}}]),
   ...['kie','gemini'].map(diag=>[scriptApi,{method:'GET',query:{diag}}]),
   [guardedApi('tts'),{method:'GET',query:{text:'sample',ref:'ko-KR-Wavenet-A'}}],
   [guardedApi('tts'),{method:'POST',body:'{}',query:{text:'sample',ref:'ko-KR-Wavenet-A'}}],
   [guardedApi('tts-script'),{method:'GET',query:{lines:JSON.stringify(['sample']),ref:'ko-KR-Wavenet-A'}}],
   [guardedApi('tts-voices'),{method:'POST',query:{action:'generate-bgm'},body:{prompt:'sample'}}]
 ];
 for(const [api,request] of cases){
   const headers={host:'app.test',origin:'https://app.test'};
   for(const testSession of [undefined,{uid:'1',v:2}]){
     const denied=response();
     await api({...request,testSession,headers},denied);
     assert.equal(denied.statusCode,401,JSON.stringify(request));
     assert.equal(denied.body.error,'login_required');
   }
   const expired=response();
   await api({...request,headers,testSession:{uid:'2',v:1}},expired);
   assert.equal(expired.statusCode,403,JSON.stringify(request));
   assert.equal(expired.body.error,'trial_expired');
 }
 assert.equal(providerCalls,0);
 const airyEnv = {TTS_PROVIDER:'airy', AIRY_API_KEY:'test-key'};
 const airyDeps = {
   './fish-voices':require('../lib/fish-voices'),
   './korean-numbers':require('../lib/korean-numbers')
 };
 const airyCalls = [];
 let airyStatus = 200;
 const airy = load('lib/airy-tts.js',airyDeps,airyEnv,{AbortSignal,fetch:async(url,options)=>{
   airyCalls.push({url,...JSON.parse(options.body),authorization:options.headers.Authorization});
   return new Response(airyStatus===200 ? Buffer.from('audio') : null,{status:airyStatus,headers:{'content-type':'audio/mpeg'}});
 }});
 const airyMeter = load('lib/server/meter.js',{'./usage':dependencies});
 const airyScript = load('api/tts-script.js', {...deps,'../lib/airy-tts':airy,'../lib/server/meter':airyMeter,'../lib/server/usage':dependencies},airyEnv);
 const airyRequest = {method:'GET',headers:{host:'app.test'},query:{v:'10',lines:JSON.stringify(['첫 컷','다음 컷','첫 컷']),ref:airyDeps['./fish-voices'].CURATED_VOICE_IDS[1]}};
 assert.equal(airy.usesAiry(),true);
 const oldAiryScript=response();
 await airyScript({...airyRequest,query:{...airyRequest.query,v:'9'}},oldAiryScript);
 assert.equal(oldAiryScript.statusCode,409);
 assert.equal(oldAiryScript.body.error,'studio_refresh_required');
 assert.equal(airyCalls.length,0);
 assert.equal(providerCalls,0);
 const airyResult = response();
 await airyScript(airyRequest,airyResult);
 assert.equal(airyResult.statusCode,200);
 assert.equal(airyResult.body.clips_base64.length,3);
 assert.equal(airyCalls.length,2);
 assert.deepEqual(airyCalls.map(call=>call.input),['첫 컷','다음 컷']);
 assert.ok(airyCalls.every(call=>call.language==='ko' && call.voice==='bdb7de5e2cdd3324' && call.authorization==='Bearer test-key'));
 const airyApi=load('api/tts.js',{...deps,'../lib/airy-tts':airy,'../lib/server/meter':airyMeter,'../lib/server/usage':dependencies},airyEnv);
 const oldAiryLine=response();
 await airyApi({method:'GET',headers:{host:'app.test'},query:{v:'8',text:'네 대'}},oldAiryLine);
 assert.equal(oldAiryLine.statusCode,200);
 assert.equal(airyCalls.at(-1).url,'https://api.airy.so/v1/audio/speech');
 const airyVoiceApi=load('api/tts-voices.js',{...deps,'../lib/airy-tts':airy},airyEnv);
 const oldVoiceList=response();
 await airyVoiceApi({method:'GET',query:{}},oldVoiceList);
 assert.equal(oldVoiceList.statusCode,200);
 assert.deepEqual(Array.from(oldVoiceList.body.voices,voice=>voice.title),['Silvia','Rowan','Sori']);
 airyStatus=429;
 const priorRefunds=refunds;
 const rateLimited=response();
 await airyScript(airyRequest,rateLimited);
 assert.equal(rateLimited.statusCode,429);
 assert.equal(rateLimited.body.error,'airy_rate_limited');
 assert.equal(refunds,priorRefunds+1);
 const googleEnv={GOOGLE_TTS_API_KEY:'google-test-key'};
 const googleCalls=[];
 const google = load('lib/google-tts.js',{'./korean-numbers':require('../lib/korean-numbers')},googleEnv,{AbortSignal,fetch:async(url,options)=>{
   googleCalls.push({url,body:JSON.parse(options.body),headers:options.headers});
   return new Response(JSON.stringify({audioContent:'YXVkaW8=',timepoints:[{markName:'cut_1',timeSeconds:1.25}]}));
 }});
 const googleScript = load('api/tts-script.js', {...deps,'../lib/google-tts':google,'../lib/server/meter':airyMeter,'../lib/server/usage':dependencies},googleEnv);
 const googleRequest = {method:'POST',headers:{host:'app.test'},body:{ref:'ko-KR-Wavenet-C',speed:1.2,lines:['BMW 7시리즈 & 4대','1:1 혜택 -20%']}};
 const googleResult=response();
 await googleScript(googleRequest,googleResult);
 assert.equal(googleResult.statusCode,200);
 assert.equal(googleResult.body.model,'google-wavenet');
 assert.deepEqual(Array.from(googleResult.body.parts[0].starts),[0,1.25]);
 assert.equal(googleCalls.length,1);
 const googleRequestBody=googleCalls[0].body;
 assert.equal(googleRequestBody.voice.name,'ko-KR-Wavenet-C');
 assert.equal(googleRequestBody.audioConfig.speakingRate,1.2);
 assert.deepEqual(googleRequestBody.enableTimePointing,['SSML_MARK']);
 assert.match(googleRequestBody.input.ssml,/칠시리즈 &amp; 네 대/);
 assert.match(googleRequestBody.input.ssml,/<mark name="cut_1"\/>일대일 혜택 20프로 할인/);
 assert.equal(googleCalls[0].headers['X-Goog-Api-Key'],'google-test-key');
 assert.equal(googleCalls[0].url,'https://texttospeech.googleapis.com/v1beta1/text:synthesize');
 const sections=google.googleScriptSections(Array(12).fill('한'.repeat(200)));
 assert.ok(sections.length>1 && sections.every(part=>Buffer.byteLength(part.ssml)<=5000));
 assert.equal(sections.reduce((count,part)=>count+part.count,0),12);
 assert.ok(sections.every(part=>part.units===part.ssml.replace(/<mark[^>]+\/>/g,'').length));
 const catalog = google.listGoogleVoices(3);
 const chirpVoices = catalog.filter(voice=>voice.id.startsWith('ko-KR-Chirp3-HD-'));
 assert.equal(google.listGoogleVoices(2).length,4);
 assert.equal(chirpVoices.length,30);
 assert.equal(new Set(chirpVoices.map(voice=>voice.id)).size,30);
 assert.equal(catalog.filter(voice=>voice.preferred).length,1);
 assert.equal(catalog[0].id,'ko-KR-Chirp3-HD-Puck');
 const currentVoiceApi=load('api/tts-voices.js',{...deps,'../lib/airy-tts':airy,'../lib/google-tts':google},airyEnv);
 const currentList=response();
 await currentVoiceApi({method:'GET',query:{v:'3'}},currentList);
 assert.equal(currentList.body.voices.length,30);
 assert.ok(currentList.body.voices.every(voice=>google.isGoogleVoice(voice.id)));
 const oldList=response();
 await currentVoiceApi({method:'GET',query:{v:'2'}},oldList);
 assert.equal(oldList.body.voices.length,7);
 assert.ok(chirpVoices.every(voice=>google.isGoogleVoice(voice.id) && voice.title && voice.group));
 const chirpRequest = {method:'POST',headers:{host:'app.test'},body:{ref:catalog[0].id,speed:1.1,lines:[
   'BMW 3시리즈 vs 5시리즈, 뭘 사야 할까요', '1:1 시승을 신청하세요', 'BMW 3시리즈 대 5시리즈, 뭘 사야 할까요?'
 ]}};
 const chirpResult = response();
 const priorGoogleCalls = googleCalls.length;
 await googleScript(chirpRequest,chirpResult);
 assert.equal(chirpResult.statusCode,200);
 assert.equal(chirpResult.body.model,'google-chirp3-hd');
 assert.equal(chirpResult.body.clips_base64.length,3);
 const chirpCalls=googleCalls.slice(priorGoogleCalls);
 assert.deepEqual(chirpCalls.map(call=>call.body.input.text),['BMW 삼시리즈 대 오시리즈, 뭘 사야 할까요?','일대일 시승을 신청하세요.']);
 assert.ok(chirpCalls.every(call=>call.url.endsWith('/v1/text:synthesize') && !call.body.enableTimePointing &&
   call.body.audioConfig.speakingRate===1.1 && call.body.voice.name===catalog[0].id));

 const fish = deps['../lib/fish-voices'];
 const ref = fish.PRO_FISH_VOICES[0].id;
 const fishEnv = { FISH_API_KEY:'fish-test-key' };
 const fishCalls = [];
 const standardSession = { uid:'1', v:1 };
 const proSession = { uid:'42', v:1 };
 const fishDeps = {...deps,'../lib/airy-tts':airy,'../lib/google-tts':google};
 const premiumVoiceApi = load('api/tts-voices.js',{
   ...fishDeps,'../lib/fish-voices': {...fish,fishProPreviewUrl:async id => {
     assert.equal(id,ref);
     return 'https://fixture.example/preview.mp3';
   }}
 },fishEnv);
 for (const [testSession, locked] of [[undefined,true],[standardSession,true],[proSession,false]]) {
   const catalogResult = response();
   await premiumVoiceApi({method:'GET',headers:{},query:{v:'4'},testSession},catalogResult);
   const premiumVoices = catalogResult.body.voices.filter(v => v.tier === 'pro');
   assert.deepEqual(Array.from(premiumVoices, ({id, title}) => ({id, title})), fish.PRO_FISH_VOICES);
   assert.ok(premiumVoices.every(v => v.group === 'Pro' && v.locked === locked));
   assert.equal(catalogResult.body.voices.find(v=>v.id===ref).preferred,!locked);
 }
 const previewHeaders = {};
 const preview = {...response(),setHeader(k,v){previewHeaders[k]=v},end(){return this}};
 await premiumVoiceApi({method:'GET',headers:{},query:{action:'voice-preview',ref}},preview);
 assert.equal(preview.statusCode,302);
 assert.equal(previewHeaders.Location,'https://fixture.example/preview.mp3');
 const invalidPreview=response();
 await premiumVoiceApi({method:'GET',headers:{},query:{action:'voice-preview',ref:'unlisted'}},invalidPreview);
 assert.equal(invalidPreview.statusCode,404);
 const mockFish = {fetch:async(url,opts)=>{
   fishCalls.push({url, model:opts.headers.model, input:JSON.parse(opts.body)});
   const sse = {audio_base64:'YXVkaW8=',alignment:{segments:[{text:'한 컷',start:0,end:1}]}};
   return url.includes('with-timestamp') ? new Response('data: '+JSON.stringify(sse)) : new Response('audio');
 }};
 for (const [file, query] of [['tts',{text:'한 컷'}],['tts-script',{lines:'["한 컷"]'}]]) {
   const api = load('api/'+file+'.js',fishDeps,fishEnv,mockFish);
   const req = {method:'GET',headers:{host:'app.test'},query:{...query,provider:'fish',ref}};
   const callsBefore = fishCalls.length;
   const denied = response();
   await api({...req,testSession:standardSession},denied);
   assert.equal(denied.statusCode,403);
   assert.equal(denied.body.error,'fish_pro_required');
   assert.equal(fishCalls.length,callsBefore);
   const accepted = response();
   await api({...req,testSession:proSession},accepted);
   assert.equal(accepted.statusCode,200);
   assert.equal(fishCalls.length,callsBefore+1);
   assert.equal(fishCalls.at(-1).model,'s2.1-pro');
   assert.equal(fishCalls.at(-1).input.reference_id,ref);
 }
 balances.clear();

 assert.equal(balances.size,0);
 const {domesticPost,locationCountry,isPromotional} = require('../lib/instagram-popular.cjs');
 assert.equal(domesticPost({author:'@blackwaterissue'},'cafe'),true);
 assert.equal(domesticPost({author:'@gymshark',title:'서울 카페'},'all'),false);
 assert.equal(domesticPost({author:'@blackwaterissue',countryCode:'US'},'all'),false);
 assert.equal(domesticPost({author:'@blackwaterissue'},'clinic'),false);
 assert.equal(domesticPost({author:'local',countryCode:'KR',title:'동네 카페'},'cafe'),true);
 assert.equal(locationCountry({address_json:JSON.stringify({country_code:'KR'})}),'KR');
 assert.ok(isPromotional({caption:'행사 안내 '+'.'.repeat(700)+' #협찬'}));
 assert.ok(isPromotional({ownerUsername:'starbuckskorea',caption:'HELLO KITTY'}));
 assert.ok(isPromotional({isPaidPartnership:true}));
 assert.ok(isPromotional({edge_media_to_sponsor_user:{edges:[{}]}}));
 assert.ok(isPromotional({caption:'올영세일 캠페인 필름 댓글 이벤트 진행 중'}));
 assert.equal(isPromotional({caption:'원두 보관 방법과 습도에 따른 맛 차이'}),false);
 const {findPosts,isEntertainmentPost,popularitySources}=require('../lib/instagram-popular.cjs');
 assert.ok(isEntertainmentPost({ownerUsername:'@HYERI_0609'}));
 assert.ok(isEntertainmentPost({author:'@khmnim1513'}));
 assert.ok(isEntertainmentPost({owner:{username:'magazine'},coauthor_producers:[{username:'hyukohofficial'}]}));
 assert.ok(isEntertainmentPost({owner:{username:'magazine'},coauthorProducers:[{category_name:'Musician/band'}]}));
 assert.ok(isEntertainmentPost({owner:{username:'new',categoryName:'배우'}}));
 assert.equal(isEntertainmentPost({author:'reader',fullCaption:'혜리와 기안84',taggedUsers:[{username:'hyeri_0609'}]}),false);
 assert.ok(Object.values(popularitySources).flat().every(account=>!isEntertainmentPost({account})));
 const recipe={industry:'restaurant',author:'10000recipe',fullCaption:'집에서 끓이는 들깨 두부전골 레시피'};
 const pub={industry:'restaurant',author:'pub',fullCaption:'골목 호프에서 혼자 한잔\n바 좌석에서 생맥주를 마셨어요.'};
 assert.deepEqual(findPosts([recipe,pub],'','restaurant'),[pub]);
 assert.equal(findPosts([recipe],'두부전골 레시피','restaurant').length,1);
 assert.equal(findPosts([pub],'동네 호프집 혼술','restaurant')[0].matchExcerpt,'골목 호프에서 혼자 한잔');
 assert.deepEqual(findPosts([{...pub,author:'동네 호프집 혼술',fullCaption:'이곳은 빵집입니다.'}],'동네 호프집 혼술','restaurant'),[]);
 assert.deepEqual(findPosts([pub],'음식점','restaurant'),[]);
 assert.deepEqual(findPosts([pub],'___','restaurant'),[]);
 for(const label of ['[광고] 오늘의 소설','광고ㅣ명화 이야기','(도서제공) 책 소개']) assert.ok(isPromotional({fullCaption:label}));
 assert.equal(isPromotional({fullCaption:'광고 기획자를 위한 독서법'}),false);
 assert.ok(isPromotional({fullCaption:'OPEN D-2 카페 콜라보 기간'}));
 assert.ok(isPromotional({fullCaption:'댓글에 🍊 남겨주시는 10분께\n조생귤을 보내드려요'}));
 const publicUrls=[];
 const samplePosts=[{videoId:'one',mediaKind:'video',fullCaption:'카페',stats:{plays:500,likes:10,comments:null}},{videoId:'two',mediaKind:'carousel',fullCaption:'카페',stats:{plays:null,likes:100,comments:3}},{videoId:'three',mediaKind:'unknown',fullCaption:'카페',stats:{plays:80,likes:0,comments:0}}];
 const trends = load('api/trends.js',{
   '../lib/instagram-cardnews.cjs':{...require('../lib/instagram-cardnews.cjs'),discoverSeries:async()=>[]},
   '../lib/instagram-popular.cjs':{...require('../lib/instagram-popular.cjs'),personalSources:{creators:['zzangjeolmi'],illustration:['grim_b']},accounts:{cafe:['blackwaterissue']},popularitySources:{creators:['zzangjeolmi']},readAccount:async handle=>handle==='zzangjeolmi'?[
     {videoId:'pet',author:'zzangjeolmi',mediaKind:'photo',fullCaption:'강아지가 산책했어요',stats:{plays:200,likes:null,comments:12}},
     {videoId:'star',mediaKind:'photo',author:'@hyeri_0609',stats:{comments:99999,likes:99999,plays:99999}},
     {videoId:'ad',mediaKind:'photo',fullCaption:'단독 티켓 오픈',stats:{plays:99999,likes:99999,comments:99999}}
   ]:handle==='grim_b'?[...samplePosts.map(post=>({...post,author:'grim_b'})),
     {videoId:'team',author:'thekfa',mediaKind:'photo',stats:{comments:10000}},
     {videoId:'collab',author:'grim_b',mediaKind:'carousel',coauthors:['seoul_official'],stats:{likes:20000}}
   ]:samplePosts, publicInstagramPost:async url=>{
     const code=new URL(url).pathname.split('/')[2];
     const sample={videoId:code,author:"eoyeon_d",mediaKind:"carousel",slideCount:7,stats:{comments:9,likes:null}};
     if(code==="C5P_lg6R2X_") return [sample];
     if(code==="C5GrX3qvbty") return [{...sample,slideCount:8,coauthors:["seoul_official"]}];
     return [];
   }},
   pg:{Pool:class {}}, '../lib/server/usage':usage,
   '../lib/server/specialty-trends':{runScheduledSpecialtyTrends:()=>assert.fail('비로그인 배치 실행')}
 },{APIFY_TOKEN:'test',IG_ACCESS_TOKEN:'test',IG_USER_ID:'test',YOUTUBE_API_KEY:'test'},{
   AbortSignal, fetch:async url=>{publicUrls.push(new URL(url).hostname);return {ok:true,text:async()=>''}}
 });
 const publicTrends=response();
 await trends({method:'GET',query:{industry:'auto',refresh:'1'},headers:{}},publicTrends);
 assert.equal(publicTrends.statusCode,200);
 assert.deepEqual(publicUrls,['www.youtube.com']);
 for(const [metric,expected] of [['plays','one,three'],['likes','two,one,three'],['comments','two,three']]) {
   const result=response();
   await trends({method:'GET',query:{collection:'instagram',industry:'cafe',metric},headers:{}},result);
   assert.equal(result.body.items.map(p=>p.videoId).join(','),expected);
 }
 for(const [metric,expected] of [['plays','one,pet,three'],['comments','pet,two,three'],['likes','two,one,three']]) {
   const ranked=response();
   await trends({method:'GET',query:{collection:'instagram',feed:'popularity',industry:'all',q:'무관한 키워드',metric},headers:{}},ranked);
   assert.equal(ranked.body.source,'instagram_popularity');
   assert.equal(ranked.body.items.map(p=>p.videoId).join(','),expected);
 }
 for (const [filter,expected] of [[{},"C5P_lg6R2X_"],[{metric:"likes"},""],[{q:"강아지"},""]]) {
   const result=response();
   await trends({method:"GET",query:{collection:"instagram",media:"posts",format:"cardnews",...filter},headers:{}},result);
   assert.equal(result.body.source,"instagram_cardnews");
   assert.equal(result.body.items.map(p=>p.videoId).join(","),expected);
 }
 const scopedCafe=response();
 await trends({method:'GET',query:{collection:'instagram',feed:'popularity',media:'posts',industry:'cafe',metric:'comments'},headers:{}},scopedCafe);
 assert.equal(scopedCafe.body.items.some(p=>p.author==='zzangjeolmi'),false);
 const {mediaKind,isPersonalFeedPost,domesticPost:matchesSector}=require('../lib/instagram-popular.cjs');
 assert.equal(matchesSector({author:'ed.coduck_motd',fullCaption:'물고기모양 #힛팬'},'beauty'),true);
 assert.equal(matchesSector({author:'ed.coduck_motd',fullCaption:'가을 산책 #이너뷰티'},'beauty'),false);
 assert.equal(findPosts([{fullCaption:'오늘 립발색 #립발색추천'}],'#립발색','all').length,0);
 assert.equal(findPosts([{fullCaption:'직접 써본 #립발색'}],'#립발색','all').length,1);
 assert.equal(isPromotional({fullCaption:'[협찬 (단순선물)] 발색 사진'}),true);
 const personal={mediaKind:'photo',author:'@GRIM_B'};
 for (const author of ['2032_illust','eggrice_kim','jitotoon','inbongtoon']) assert.equal(isPersonalFeedPost({...personal,author}),false);
 for (const tag of ['#정보툰','#인스타툰','#네컷만화','#webcomic']) assert.equal(isPersonalFeedPost({...personal,fullCaption:tag}),false);
 assert.equal(isPersonalFeedPost({...personal,fullCaption:'웹툰 산업 통계를 정리한 카드뉴스'}),true);
 assert.equal(isPersonalFeedPost({...personal,taggedUsers:[{username:'thekfa'}]}),true);
 assert.equal(isPersonalFeedPost({...personal,coauthor_producers:[{username:'dotorisisters'}]}),true);
 assert.equal(isPersonalFeedPost({...personal,coauthorProducers:[{username:'thekfa'}]}),false);
 assert.equal(isPersonalFeedPost({...personal,coauthors:['unreviewed']}),false);
 assert.equal(isPersonalFeedPost({...personal,coauthors:[{}]}),false);
 assert.equal(isPersonalFeedPost({...personal,author:'always_kia_tigers'}),false);
 assert.equal(isPersonalFeedPost({...personal,author:undefined,account:'grim_b'}),false);
 assert.equal(mediaKind('GraphSidecar',false),'carousel');
 assert.equal(mediaKind('Image',false),'photo');
 assert.equal(mediaKind('GraphImage',true),'video');
 assert.equal(mediaKind(null,false),'unknown');
 for(const [metric,expected] of [[undefined,'pet,C5P_lg6R2X_,two'],['comments','pet,C5P_lg6R2X_,two'],['likes','two']]) {
   const result=response();
   await trends({method:'GET',query:{collection:'instagram',feed:'popularity',media:'posts',metric},headers:{}},result);
   assert.equal(result.body.total,3);
   assert.equal(result.body.items.map(p=>p.videoId).join(','),expected);
 }
 const unsupported=response();
 await trends({method:'GET',query:{collection:'instagram',feed:'popularity',media:'posts',metric:'plays'},headers:{}},unsupported);
 assert.equal(unsupported.statusCode,400);
 const cronDenied=response();
 await trends({method:'GET',query:{cron:'1'},headers:{}},cronDenied);
 assert.equal(cronDenied.statusCode,403);
 const req={headers:{},testSession:{uid:'1',v:1}};
 const first=await usage.consume(req,'ai',2);assert.equal(first.ok,true);
 const before=[...balances];assert.equal((await usage.consume(req,'ai',2)).ok,false);assert.deepEqual([...balances],before);
 await usage.refundUsage(req,'ai',2,first);assert.ok([...balances.values()].every(x=>x===0));
 const id='test-export-request-001';
 const one=await usage.consume(req,'export',1,{requestId:id});const two=await usage.consume(req,'export',1,{requestId:id});
 assert.equal(one.used,1);assert.equal(two.used,1);
 await usage.refundUsage(req,'export',1,one);await usage.refundUsage(req,'export',1,one);
 assert.equal(balances.get(key('u:1',one.accounting.period)),0);
 assert.equal((await usage.consume(req,'export',1,{requestId:id})).status,409);
 const jobs=new Map();let accesses=0;
 const snsDb={query:async(sql,p=[])=>{
   if(sql.startsWith('INSERT INTO ar_publish_jobs')){
     const k=p[6]+'|'+p[1];if(jobs.has(k))return {rows:[]};jobs.set(k,{id:1,status:'pending',url:'',error:''});return {rows:[{id:1}]};
   }
   if(sql.startsWith('SELECT id, status'))return {rows:[jobs.get(p[1]+'|'+p[2])]};
   if(sql.startsWith('SELECT * FROM ar_sns_accounts')){accesses++;return {rows:[]};}
   if(sql.startsWith('UPDATE ar_publish_jobs')){const j=[...jobs.values()].find(x=>x.id===p[0]);j.status=p[1];j.error=p[3];return {rows:[]};}
   throw Error(sql);
 }};
 const sns=load('lib/server/sns.js',{'./db':snsDb,'./scheduler':{available:async()=>false},'./config':{clean:v=>String(v||'').trim(),siteUrl:()=>''}});
 const publishBody={targets:['instagram','instagram'],videoUrl:'https://test.public.blob.vercel-storage.com/publish/1/video.mp4',requestId:'sns-request-12345678'};
 const firstJobs=await sns.startPublish({id:1},publishBody),retryJobs=await sns.startPublish({id:1},publishBody);
 assert.equal(firstJobs.length,1);assert.equal(firstJobs[0].status,'failed');assert.equal(retryJobs[0].id,firstJobs[0].id);assert.equal(accesses,1);
 await assert.rejects(()=>sns.startPublish({id:1},{...publishBody,scheduledAt:'2026-12-01'}),e=>e.code==='scheduling_unavailable');
 let charged=0,returned=0;
 const snsApi=load('api/sns.js',{'../lib/server/db':{query:async()=>({rows:[{id:1,session_version:1}]})},'../lib/server/config':{readiness:()=>({serverMode:true}),siteUrl:()=>''},'../lib/server/session':{readSession:()=>({uid:'1',v:1}),sameOrigin:()=>true},'../lib/server/billing':{getSubscription:async()=>({})},'../lib/server/usage':{isActive:()=>true,consume:async()=>{charged++;return {ok:true}},refundUsage:async()=>{returned++}},'../lib/server/sns':{TARGETS:sns.TARGETS,SnsError:sns.SnsError,requireSchedule:sns.requireSchedule,startPublish:async()=>[{status:'failed'}]}});
 let reply=response();await snsApi({query:{action:'publish'},method:'POST',body:{...publishBody,scheduledAt:'2026-12-01'}},reply);assert.equal(reply.statusCode,503);assert.equal(charged,0);
 reply=response();await snsApi({query:{action:'publish'},method:'POST',body:publishBody},reply);assert.equal(reply.statusCode,502);assert.equal(charged,1);assert.equal(returned,1);

 const source=fs.readFileSync(path.join(root,'lib/server/sns.js'),'utf8');
 assert.match(source,/status = 'starting'.*status = 'scheduled'/);
 assert.match(source,/ON CONFLICT \(user_id, request_key, provider\) DO NOTHING/);
 console.log('production safety ok: fail-closed meter, failed-response refund, all AI modes charged, atomic budget rollback, idempotent export/refund, SNS claim guards');
})().catch(e=>{console.error(e);process.exitCode=1});
