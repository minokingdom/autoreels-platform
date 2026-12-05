// 실제 PostgreSQL 엔진(PGlite)으로 SQL·트랜잭션을 검증합니다. 외부 문자·게시 요청은 보내지 않습니다.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const root=path.resolve(__dirname,'..');
function load(file,deps={},env={},extra={}){const module={exports:{}};vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),{module,exports:module.exports,require:n=>Object.hasOwn(deps,n)?deps[n]:require('node:module').createRequire(path.join(root,file))(n),process:{env},Buffer,URL,URLSearchParams,Date,AbortSignal,console,setTimeout,clearTimeout,...extra});return module.exports;}
(async()=>{
 const pg=new PGlite();
 try{
 const schema=fs.readFileSync(path.join(root,'lib/server/db.js'),'utf8').match(/const SCHEMA = `([\s\S]*?)`;/)[1];await pg.exec(schema);await pg.exec(schema);
 // PGlite는 단일 연결입니다. 트랜잭션 잠금 호출은 확인 후 생략하고 나머지 SQL은 실제 실행합니다.
 const wrap=c=>({query:(q,p=[])=>q.includes('pg_advisory_xact_lock')?Promise.resolve({rows:[]}):c.query(q,p)});
 const db={...wrap(pg),tx:fn=>pg.transaction(c=>fn(wrap(c)))};
 await pg.query("INSERT INTO ar_users(id,phone,password_hash) VALUES(1,'010-0000-0001','test'),(2,'010-0000-0002','test')");
 const planRules = require('../lib/server/plans');
 const trialStart = new Date('2026-10-28T06:00:00Z');
 const trialEnd = new Date('2026-11-11T06:00:00Z');
 let clock = Date.parse('2026-10-31T14:59:59Z');
 class TrialClock extends Date {
  constructor(...args){super(...(args.length ? args : [clock]));}
  static now(){return clock;}
 }
 const usage = load('lib/server/usage.js',{
  './db':db, './config':{readiness:()=>({serverMode:true})},
  './session':{readSession:req=>({uid:String(req.userId),v:1})},
  './plans':{...planRules,limits:()=>planRules.limits({})},
  './comp-pro':{effectiveSubscription:(_,sub)=>sub}
 },{}, {Date:TrialClock});
 await pg.query("INSERT INTO ar_users(id,password_hash,created_at) VALUES (901,'test',$1),(902,'test',$1),(903,'test','2025-11-01')",[trialStart.toISOString()]);
 await pg.query("INSERT INTO ar_usage(subject,period,ai_scripts,tts_chars) VALUES ('u:901','2026-10',4,1000),('u:902','2026-10',3,40),('u:902','2026-11',2,60)");
 await pg.query("INSERT INTO ar_subscriptions(user_id,plan,status,current_period_end) VALUES (903,'standard','active','2026-11-25')");
 const firstTrial = {id:901,created_at:trialStart};
 let receipt = await usage.consume({userId:901},'ai',2);
 assert.equal(receipt.ok,true);assert.equal(receipt.used,6);
 clock += 2000;
 let free = await usage.usageFor(firstTrial,'free');
 assert.equal(free.aiScripts,6);assert.equal(free.ttsChars,1000);
 assert.equal(free.trial.endsAt,trialEnd.toISOString());assert.equal(free.trial.active,true);
 assert.equal(free.exportLimit,5);
 assert.equal((await usage.resolveSubject({userId:901})).trialPro,true);
 const exportOptions={requestId:'trial-export-test-0001',signature:'download'};
 const exported=await usage.consume({userId:901},'export',1,exportOptions);
 assert.equal(exported.accounting.period,'trial');assert.equal(exported.cap,5);
 assert.equal((await usage.consume({userId:901},'export',1,exportOptions)).used,1);
 const post=await usage.consume({userId:901},'export',1,{requestId:'trial-publish-test-001',signature:'sns:test'});
 assert.equal(post.used,2);
 const trialAdmin=load('lib/server/admin-members.js',{'./db':db,'./usage':usage});
 const memberUsage=async()=>(await trialAdmin.readMembers('901',1)).members[0].trialUsage;
 assert.equal((await memberUsage()).videos,1);assert.equal((await memberUsage()).posts,1);
 await usage.refundUsage({userId:901},'export',1,post);
 assert.equal((await memberUsage()).posts,0);assert.equal((await memberUsage()).videos,1);
 assert.equal((await usage.consume({userId:901},'export',5,{requestId:'trial-export-over-0001',signature:'download'})).body.error,'quota_exceeded');
 assert.equal((await usage.consume({userId:901},'ai',25)).body.error,'quota_exceeded');
 assert.equal((await usage.consume({userId:901},'ai',24)).used,30);
 const newTrial = {id:902,created_at:trialStart};
 await pg.query("UPDATE ar_usage SET exports=3 WHERE subject='u:902' AND period='2026-10'");
 free = await usage.usageFor(newTrial,'free');
 assert.equal(free.exports,0);
 assert.equal(free.aiScripts,5);assert.equal(free.ttsChars,100);
 receipt = await usage.consume({userId:902},'tts',20,{requirePro:true});
 assert.equal(receipt.used,120);
 await usage.refundUsage({userId:902},'tts',20,receipt);
 assert.equal((await usage.usageFor(newTrial,'free')).ttsChars,100);
 clock = trialEnd.getTime()-1;
 assert.equal((await usage.consume({userId:902},'ai',1)).ok,true);
 clock++;
 assert.equal((await usage.usageFor(newTrial,'free')).trial.active,false);
 for(const kind of ['ai','tts','export']){
  const blocked = await usage.consume({userId:902},kind,1);
  assert.equal(blocked.status,403);assert.equal(blocked.body.error,'trial_expired');
 }
 assert.equal((await usage.consume({userId:903},'ai',1)).used,1);
 const paid = await usage.usageFor({id:903},'standard');
 assert.equal(paid.trial,null);assert.equal(paid.period,'2026-11');assert.equal(paid.aiScripts,1);
 clock = Date.parse('2026-12-01T00:00:00Z');
 assert.equal((await usage.consume({userId:902},'ai',1)).body.error,'trial_expired');
 const userStyles=load('lib/server/user-styles.js',{'./db':db});
 const projects=load('lib/server/projects.js',{'./db':db,'./user-styles':userStyles});
 const snapshot={version:1,industry:'auto',campaign:{vehicle:'검증',cutCaptions:['한 컷'],ttsLines:['음성'],scenePlan:[]},photos:[{src:'/assets/scenes/auto/1.jpg'}]};
 const u={id:1},other={id:2};
 const personalStyle = { id: 'custom:test-style-1', name: '나만의 테마', baseStyleId: 'in_x_cover', fontKey: 'pretM',
  colors: { primary: '#f6f1e7', accent: '#756452' }, caption: { position: 'bottom', sizeRatio: 0.06 }, logo: { corner: 'top-left' } };
 assert.equal((await userStyles.list(u)).revision, 0);
 const styleSave = {accountId: '1', revision: 0, styles: [personalStyle]};
 assert.equal((await userStyles.save(u,styleSave)).revision,1);
 await assert.rejects(()=>userStyles.save(u,styleSave),e=>e.code==='style_conflict');
 await assert.rejects(()=>userStyles.save(other,styleSave),e=>e.code==='style_account_changed');
 assert.equal((await userStyles.list(other)).styles.length,0);
 await assert.rejects(()=>userStyles.save(u,{...styleSave,revision:1,styles:[{...personalStyle,logo:{corner:'top-left',dataUrl:'data:image/svg+xml;base64,aaaa'}}]}),e=>e.status===400);
 await assert.rejects(()=>projects.handle(u,'project-save',{snapshot:{...snapshot,customStyles:[personalStyle]}}),e=>e.status===400);
 const styled = await projects.handle(u,'project-save',{snapshot:{...snapshot,campaign:{...snapshot.campaign,designStyle:personalStyle.id},customStyles:[personalStyle]}});
 await userStyles.save(u,{...styleSave,revision:1,styles:[]});
 const restoredStyle=(await projects.handle(u,'project-load',{id:styled.project.id})).project.snapshot.customStyles[0];
 assert.equal(restoredStyle.name,personalStyle.name);
 await projects.handle(u,'project-delete',{id:styled.project.id,revision:1});
 const saved=await projects.handle(u,'project-save',{name:'사진 프로젝트',snapshot});assert.equal(saved.project.revision,1);
 const id=saved.project.id;
 assert.equal((await projects.handle(u,'project-load',{id})).project.snapshot.campaign.vehicle,'검증');
 await assert.rejects(()=>projects.handle(other,'project-load',{id}),e=>e.status===404);
 await assert.rejects(()=>projects.handle(other,'project-save',{id,revision:1,snapshot}),e=>e.status===404);
 await assert.rejects(()=>projects.handle(u,'project-save',{id,revision:0,snapshot}),e=>e.status===409);
 await projects.handle(u,'project-save',{id,revision:1,name:'수정',snapshot});
 await assert.rejects(()=>projects.handle(u,'project-delete',{id,revision:1}),e=>e.status===409);
 await assert.rejects(()=>projects.handle(u,'project-save',{snapshot:{...snapshot,photos:[{src:'blob:lost'}]}}),e=>e.status===400);
 await assert.rejects(()=>projects.handle(u,'project-save',{snapshot:{...snapshot,extra:'x'.repeat(2000000)}}),e=>e.status===413);
 for(let i=0;i<4;i++)await projects.handle(u,'project-save',{name:'저장'+i,snapshot});
 await assert.rejects(()=>projects.handle(u,'project-save',{snapshot}),e=>e.code==='project_limit');
 assert.equal((await projects.handle(other,'project-list',{})).projects.length,0);
 await projects.handle(u,'project-delete',{id,revision:2});
 const env={AUTH_SECRET:'test-only-secret-'.repeat(4),ADMIN_TOKEN:'local-test-admin-token-only',ALIGO_API_KEY:'test-key',ALIGO_USER_ID:'test-user',ALIGO_SENDER:'02-0000-0000'};
 let sentCode,sends=0;
 let smsReply={result_code:1,success_cnt:1,error_cnt:0,msg_id:12345};
 const session=load('lib/server/session.js',{},env);
 const security=load('lib/server/security.js',{'./db':db,'./session':session},env,{fetch:async(url,opt)=>{
  sends++;
  assert.equal(url,'https://apis.aligo.in/send/');
  assert.equal(opt.method,'POST');
  assert.equal(opt.redirect,'error');
  assert.equal(opt.headers['Content-Type'],'application/x-www-form-urlencoded; charset=UTF-8');
  const body=new URLSearchParams(opt.body);
  for(const [key,value] of Object.entries({key:env.ALIGO_API_KEY,user_id:env.ALIGO_USER_ID,sender:'0200000000',msg_type:'SMS',testmode_yn:'N'})) assert.equal(body.get(key),value);
  assert.match(body.get('receiver'),/^0100000000[1-3]$/);
  assert.match(body.get('msg'),/^\[오토릴스메이커\] (비밀번호 재설정|회원가입) 인증번호 \d{6} \(5분\)$/);
  sentCode=body.get('msg').match(/\d{6}/)[0];
  return {ok:true,json:async()=>smsReply};
 }});
 const req={headers:{'x-vercel-forwarded-for':'192.0.2.1'}};
 let code=await security.requestCode(req,'010-0000-0001','reset');
 await assert.rejects(()=>security.requestCode(req,'010-0000-0001','reset'),e=>e.status===429);assert.equal(sends,1);
 assert.equal(await security.verifyCode('010-0000-0002','reset',code.challengeId,sentCode),null);
 assert.equal(await security.verifyCode('010-0000-0001','signup',code.challengeId,sentCode),null);
 await security.resetPassword(req,'010-0000-0001',{challengeId:code.challengeId,code:sentCode,password:'new-test-password'});
 const row=(await pg.query('SELECT * FROM ar_users WHERE id=1')).rows[0];assert.equal(row.session_version,2);assert.ok(session.checkPassword('new-test-password',row.password_hash));
 assert.equal(await security.verifyCode('010-0000-0001','reset',code.challengeId,sentCode),null);
 await pg.exec('DELETE FROM ar_auth_limits');
 code=await security.requestCode(req,'010-0000-0003','signup');
 for(let i=0;i<5;i++)assert.equal(await security.verifyCode('010-0000-0003','signup',code.challengeId,'000000'),null);
 assert.equal(await security.verifyCode('010-0000-0003','signup',code.challengeId,sentCode),null);
 await pg.exec('DELETE FROM ar_auth_limits');code=await security.requestCode(req,'010-0000-0003','signup');
 await pg.query("UPDATE ar_phone_codes SET expires_at=now()-interval '1 second' WHERE id=$1",[code.challengeId]);
 assert.equal(await security.verifyCode('010-0000-0003','signup',code.challengeId,sentCode),null);
 for(let i=0;i<10;i++)await security.loginLimit(req,'010-0000-0001');
 await assert.rejects(()=>security.loginLimit(req,'010-0000-0001'),e=>e.status===429);
 await security.loginLimit({headers:{'x-vercel-forwarded-for':'192.0.2.2'}},'010-0000-0001');
 const noSms=load('lib/server/security.js',{'./db':db,'./session':session},{AUTH_SECRET:env.AUTH_SECRET});await assert.rejects(()=>noSms.requestCode(req,'010-0000-0001','signup'),e=>e.status===503);
 const malformedSms=load('lib/server/security.js',{'./db':db,'./session':session},{...env,ALIGO_SENDER:'sender'});
 assert.equal(malformedSms.smsReady(),false);
 assert.equal(security.smsReady(),true);
 for(const rejection of [{result_code:-101},{result_code:1,success_cnt:0,error_cnt:1,msg_id:12346}]){
  smsReply=rejection;
  await pg.exec('DELETE FROM ar_auth_limits');
  const previousSends=sends;
  await assert.rejects(()=>security.requestCode(req,'010-0000-0002','reset'),e=>e.code==='sms_failed');
  await assert.rejects(()=>security.requestCode(req,'010-0000-0002','reset'),e=>e.status===429);
  assert.equal(sends,previousSends+1);
  const failed=await pg.query("SELECT id,sent FROM ar_phone_codes WHERE phone='010-0000-0002'");
  assert.ok(failed.rows.length>0);
  for(const challenge of failed.rows){
   assert.equal(challenge.sent,false);
   assert.equal(await security.verifyCode('010-0000-0002','reset',challenge.id,sentCode),null);
  }
 }
 smsReply={result_code:'1',success_cnt:'1',error_cnt:'0',msg_id:'12347'};
 // 계정 API 자체도 실제 DB에 연결해 가입/세션/미인증 저장을 확인합니다.
 await pg.exec("SELECT setval('ar_users_id_seq',2)");
 const proof3=await security.requestCode(req,'010-0000-0003','signup');
 const specialtyRules=require('../lib/business-specialty.cjs');
 const specialtyTrends=load('lib/server/specialty-trends.js',{'./db':db,'../business-specialty.cjs':specialtyRules,'../topic-references.cjs':require('../lib/topic-references.cjs')});
 const adminSession=load('lib/server/admin-session.js',{'./session':session},env);
 const adminMembers=load('lib/server/admin-members.js',{'./db':db,'./usage':usage,
   './comp-pro':load('lib/server/comp-pro.js',{'./config':{readiness:()=>({serverMode:true})}},{COMP_PRO_USER_IDS:'902'})});
 const account=load('api/account.js',{'../lib/server/db':db,'../lib/server/config':{readiness:()=>({serverMode:true})},'../lib/server/security':security,'../lib/server/projects':projects,'../lib/server/scheduler':{available:async()=>false},'../lib/server/session':session,'../lib/server/billing':{getSubscription:async()=>null,publicSubscription:()=>null},'../lib/server/plans':planRules,'../lib/server/usage':load('lib/server/usage.js',{'./db':db}),'../lib/business-specialty.cjs':specialtyRules,'../lib/server/specialty-trends':specialtyTrends,'../lib/server/admin-session':adminSession,'../lib/server/admin-members':adminMembers},env);
 const response=()=>({statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v},status(s){this.statusCode=s;return this},json(b){this.body=b}});
 let reply=response();await account({headers:req.headers,query:{action:'signup'},method:'POST',body:{phone:'010-0000-0003',password:'strong-test-password',industry:'clinic',specialty:'  치과  ',challengeId:proof3.challengeId,code:sentCode}},reply);
 assert.equal(reply.statusCode,200);assert.ok(reply.headers['Set-Cookie']);
 assert.equal(reply.body.entitlement.trialPro,true); assert.equal(reply.body.entitlement.pro,true);
 assert.equal(reply.body.subscription,null); assert.equal(reply.body.usage.exportLimit,5);
 const cookie=reply.headers['Set-Cookie'].split(';')[0];
 assert.equal(reply.body.user.specialty,'치과');
 const member = async (action, body) => {
  const res = response();
  await account({ headers: {...req.headers,cookie}, query: { action }, method: body ? 'POST' : 'GET', body }, res);
  return res;
 };
 assert.equal((await member('profile',{specialty:'010-5555-2222'})).statusCode,400);
 assert.equal((await member('profile',{specialty:'피부과',branch:'테스트 지점'})).body.user.specialty,'피부과');
 assert.equal((await member('profile',{industry:'clinic'})).body.user.branch,'테스트 지점');
 assert.equal((await member('me')).body.user.specialty,'피부과');
 await pg.exec("UPDATE ar_users SET industry='clinic', specialty='치과' WHERE id IN (1,2); UPDATE ar_users SET industry='personal', specialty='군인' WHERE id=903");
 const searches = [];
 const mockSearch = async query => {
  searches.push(query);
  return [{title:'피부과 첫 방문 준비'}, {title:'치과 검진 안내'}, {title:'중식당 메뉴'}];
 };
 const nightly = await specialtyTrends.runScheduledSpecialtyTrends(mockSearch);
 assert.equal(nightly.attempted,2);
 assert.equal(nightly.collected,2);
 assert.equal(searches.filter(query=>query.startsWith('치과 ')).length,1);
 assert.equal((await specialtyTrends.runScheduledSpecialtyTrends(mockSearch)).skipped,true);
 assert.equal((await specialtyTrends.refreshSpecialtyTrends(mockSearch)).attempted,0);
 assert.deepEqual((await member('specialty-trends')).body.keywords,['피부과 첫 방문 준비']);
 assert.deepEqual((await specialtyTrends.readSpecialtyTrends('clinic','치과')).keywords,['치과 검진 안내']);
 const adminCall = async (action, {body, headers={}, query={}}={}) => {
  const res = response();
  await account({query:{action,...query},method:body ? 'POST' : 'GET',body,headers:{...req.headers,...headers}},res);
  return res;
 };
 assert.equal((await adminCall('admin-specialties',{headers:{cookie}})).statusCode,401);
 assert.equal((await adminCall('admin-console-login',{body:{token:env.ADMIN_TOKEN}})).statusCode,401);
 await pg.query("INSERT INTO ar_login_identities(provider,provider_user_id,user_id) VALUES('kakao','test-operator',1)");
 env.ADMIN_CONSOLE_USER_IDS='1';
 const operatorLogin=response();
 session.setSession(req,operatorLogin,row);
 const operatorHeaders={cookie:operatorLogin.headers['Set-Cookie'].split(';')[0]};
 const operatorMe=await adminCall('me',{headers:operatorHeaders});
 assert.equal(operatorMe.body.user.verifiedEmail,'');
 assert.equal(operatorMe.body.user.registrationRequired,false);
 assert.equal((await member('me')).body.user.registrationRequired,false);
 assert.equal((await adminCall('admin-members',{headers:operatorHeaders})).statusCode,401);
 const loggedAdmin=response();
 adminSession.openSession({headers:{'x-forwarded-proto':'https'}},loggedAdmin,row);
 assert.match(loggedAdmin.headers['Set-Cookie'],/HttpOnly; SameSite=Strict; Max-Age=3600; Secure/);
 const adminCookie = loggedAdmin.headers['Set-Cookie'].split(';')[0];
 assert.equal((await adminCall('admin-members',{headers:{cookie}})).statusCode,401);
 const memberSearch = async search => (await adminCall('admin-members',{headers:{cookie:adminCookie},query:{search}})).body.members;
 assert.equal((await memberSearch('902'))[0].grade,'무상 PRO');
 const expired = (await memberSearch('903'))[0];
 assert.equal(expired.grade,'무료');
 assert.equal(expired.subscription.plan,'베이직 (스탠다드)');
 assert.equal(expired.subscription.active,false);
 assert.equal(expired.phone,'');
 await pg.query("UPDATE ar_users SET verified_contact_email='verified@example.test',contact_phone='010-1234-5678' WHERE id=903");
 const verifiedMember=(await memberSearch('verified@example.test'))[0];
 assert.equal(verifiedMember.verifiedEmail,'verified@example.test');
 assert.equal(verifiedMember.phone,'010-1234-5678');
 await pg.query("UPDATE ar_subscriptions SET current_period_end='2099-01-01',cancel_at_period_end=true WHERE user_id=903");
 const paidMember = (await memberSearch('903'))[0];
 assert.equal(paidMember.grade,'베이직');
 assert.equal(paidMember.subscription.cancelAtEnd,true);
 assert.equal((await memberSearch('일치하지 않는 매장')).length,0);
 const overview = await adminCall('admin-specialties',{headers:{cookie:adminCookie},query:{industry:'clinic'}});
 assert.equal(overview.statusCode,200);
 assert.equal(overview.body.summary.configured,3);
 assert.equal(overview.body.summary.specialties,2);
 assert.equal(overview.body.lastRun.status,'complete');
 assert.equal(overview.body.lastRun.attempted,2);
 assert.equal(overview.body.lastRun.collected,2);
 assert.equal(overview.body.lastRun.failed,0);
 assert.equal(overview.body.rows[0].specialty,'치과');
 assert.equal(overview.body.rows[0].accounts,2);
 assert.equal(overview.body.rows[0].last_result,'collected');
 assert.deepEqual(overview.body.rows[0].keywords,['치과 검진 안내']);
 assert.equal(overview.body.rows[0].phone,undefined);
 env.ADMIN_CONSOLE_USER_IDS='';
 assert.equal((await adminCall('me',{headers:operatorHeaders})).body.user.registrationRequired,true);
 assert.equal((await adminCall('admin-specialties',{headers:{cookie:adminCookie}})).statusCode,401);
 env.ADMIN_CONSOLE_USER_IDS='1';
 const pgNoAuth = await adminCall('admin-pg-test-account',{body:{op:'create'}});
 assert.equal(pgNoAuth.statusCode,401);
 const pgCreated = await adminCall('admin-pg-test-account',{body:{op:'create'},headers:{cookie:adminCookie}});
 assert.equal(pgCreated.statusCode,200);
 assert.equal(pgCreated.body.phone,'010-0000-7179');
 assert.ok(pgCreated.body.password.length >= 12);
 const pgLoginRes = response();
 await account({headers:req.headers,query:{action:'login'},method:'POST',body:{phone:pgCreated.body.phone,password:pgCreated.body.password}},pgLoginRes);
 assert.equal(pgLoginRes.statusCode,200);
 assert.equal(pgLoginRes.body.user.registrationRequired,false);
 assert.equal(pgLoginRes.body.user.verifiedEmail,'pg-review@autoreelsmaker.kr');
 const pgDeleted = await adminCall('admin-pg-test-account',{body:{op:'delete'},headers:{cookie:adminCookie}});
 assert.equal(pgDeleted.statusCode,200);
 assert.equal(pgDeleted.body.deleted,true);
 await pg.query('UPDATE ar_users SET session_version=session_version+1 WHERE id=1');
 assert.equal((await adminCall('admin-specialties',{headers:{cookie:adminCookie}})).statusCode,401);
 assert.match((await adminCall('admin-console-logout',{body:{},headers:{cookie:adminCookie}})).headers['Set-Cookie'],/Max-Age=0/);
 assert.equal((await member('profile',{industry:'restaurant'})).body.user.specialty,'');
 assert.equal((await member('profile',{specialty:'태국  음식점'})).body.user.specialty,'태국 음식점');
 assert.equal((await member('specialty-trends')).body.keywords.length,0);
 assert.equal((await member('profile',{industry:'personal',specialty:'정치인'})).body.user.industry,'personal');
 assert.equal((await member('me')).body.user.specialty,'정치인');
 const personalProject = await member('project-save',{
   name:'공개 일정 요약',
   snapshot:{version:1,industry:'personal',campaign:{cutCaptions:['공개 일정 요약'],ttsLines:[],scenePlan:[]},photos:[]}
 });
 assert.equal(personalProject.statusCode,200);
 assert.equal((await member('project-load',{id:personalProject.body.project.id})).body.project.snapshot.industry,'personal');
 reply=response();await account({headers:{...req.headers,cookie},query:{action:'project-list'},method:'POST',body:{}},reply);assert.equal(reply.statusCode,200);
 reply=response();await account({headers:req.headers,query:{action:'project-list'},method:'POST',body:{}},reply);assert.equal(reply.statusCode,401);
 reply=response();await account({headers:req.headers,query:{action:'signup'},method:'POST',body:{phone:'010-0000-0004',password:'strong-test-password',challengeId:proof3.challengeId,code:sentCode}},reply);assert.equal(reply.statusCode,400);
 const scheduler=load('lib/server/scheduler.js' ,{'./db':db},{SNS_SCHEDULING_ENABLED:'true',CRON_SECRET:'test'});
 assert.equal(await scheduler.available(),false);
 for(let i=0;i<3;i++){await scheduler.heartbeat();if(i<2)await pg.exec("UPDATE ar_worker_health SET last_success=now()-interval '60 seconds'");}
 assert.equal(await scheduler.available(),true);
 const sns=load('lib/server/sns.js',{'./db':db,'./scheduler':scheduler,'./config':{clean:v=>String(v||''),siteUrl:()=>''},'./usage':{refundUsage:async()=>true}},{});
 const b={requestId:'test-request-123456789',targets:['instagram','threads'],videoUrl:'https://test.public.blob.vercel-storage.com/publish/1/v.mp4',scheduledAt:new Date(Date.now()+180000).toISOString()};
 const jobs=await sns.startPublish(u,b);assert.equal(jobs.length,2);assert.equal((await sns.startPublish(u,b))[0].id,jobs[0].id);
 assert.equal((await sns.history(other)).length,0);
 await assert.rejects(()=>sns.cancelJob(other,jobs[0].id),e=>e.status===409);
 assert.equal((await sns.cancelJob(u,jobs[0].id)).cancelled,true);
 await assert.rejects(()=>sns.cancelJob(u,jobs[0].id),e=>e.status===409);
 await assert.rejects(()=>sns.startPublish(other,{...b,requestId:'another-123456789'}),e=>e.status===403);
 await pg.query("UPDATE ar_publish_jobs SET scheduled_at=now()-interval '1 minute' WHERE status='scheduled'");
 await sns.runScheduledAndPending();assert.equal((await pg.query("SELECT status FROM ar_publish_jobs WHERE id=$1",[jobs[1].id])).rows[0].status,'failed');
 // 오래전에 만든 예약도 실제 실행 시각부터 처리 지연을 계산합니다.
 await pg.query("INSERT INTO ar_publish_jobs(user_id,provider,status,created_at,scheduled_at) VALUES(1,'threads','processing',now()-interval '2 days',now())");
 await sns.runScheduledAndPending();
 assert.equal((await pg.query("SELECT status FROM ar_publish_jobs WHERE provider='threads' AND request_key IS NULL")).rows[0].status,'processing');
 await scheduler.heartbeat();await pg.exec("UPDATE ar_worker_health SET last_success=now()-interval '3 minutes'");assert.equal(await scheduler.available(),false);
 // 포트원 V2 간편결제(카카오페이) 빌링키 발급 확인 → 첫 결제 → 환불 흐름 검증
 const p1Env = {
  DATABASE_URL: 'postgres://test',
  AUTH_SECRET: env.AUTH_SECRET,
  PORTONE_STORE_ID: 'store-test-001',
  PORTONE_API_SECRET: 'secret-test-001',
  PORTONE_CHANNEL_KAKAOPAY: 'channel-key-kakao-001',
  PORTONE_PAYMENTS_ENABLED: 'true',
  SITE_URL: 'https://autoreelsmaker.kr'
 };
 const p1Config = load('lib/server/config.js', {}, p1Env);
 assert.equal(p1Config.readiness(p1Env).portoneReady, true);
 assert.equal(p1Config.readiness(p1Env).billing, true);
 const p1Calls = [];
 const p1Fetch = async (url, opt = {}) => {
  p1Calls.push({ method: opt.method || 'GET', url: String(url) });
  if (String(url).includes('/billing-keys/')) {
   return { ok: true, status: 200, json: async () => ({ status: 'ISSUED', customer: { id: '2' }, methods: [{ type: 'BillingKeyPaymentMethodEasyPay', provider: 'KAKAOPAY' }] }) };
  }
  if (String(url).includes('/billing-key')) {
   return { ok: true, status: 200, json: async () => ({ payment: { pgTxId: 'pg-tx-kakaopay-1', paidAt: '2026-12-05T00:00:00Z' } }) };
  }
  if (String(url).includes('/cancel')) {
   return { ok: true, status: 200, json: async () => ({ cancellation: { status: 'SUCCEEDED' } }) };
  }
  return { ok: false, status: 404, json: async () => ({ message: 'not found' }) };
 };
 const p1Client = load('lib/server/portone.js', { './config': p1Config }, p1Env, { fetch: p1Fetch });
 const p1Billing = load('lib/server/billing.js', {
  './db': db,
  './config': p1Config,
  './portone': p1Client,
  './veyon': { createVeyon: () => { throw new Error('veyon should not be called'); }, VeyonError: class extends Error {} },
  './plans': planRules,
  './comp-pro': { hasCompProConfig: () => false, isCompPro: () => false, effectiveSubscription: (_, sub) => sub }
 }, p1Env);
 const p1Prep = await p1Billing.preparePortOne({ id: 2, name: '홍길동', phone: '010-0000-0002' }, 'standard', 'kakaopay');
 assert.equal(p1Prep.storeId, 'store-test-001');
 assert.equal(p1Prep.channelKey, 'channel-key-kakao-001');
 assert.equal(p1Prep.billingKeyMethod, 'EASY_PAY');
 assert.equal(p1Prep.issueId, p1Prep.trackId);
 assert.equal(p1Prep.displayAmount, 29900);
 assert.equal(p1Prep.currency, 'KRW');
 assert.ok(p1Prep.customer.phoneNumber && p1Prep.customer.email);
 const p1Done = await p1Billing.completePortOne({ id: 2, name: '홍길동', phone: '010-0000-0002' }, { state: p1Prep.state, trackId: p1Prep.trackId, billingKey: 'bk-kakao-123' });
 assert.equal(p1Done.charged, true);
 assert.equal(p1Done.subscription.plan, 'standard');
 assert.equal(p1Done.subscription.cardIssuer, '카카오페이');
 assert.equal((await pg.query('SELECT recurring_id FROM ar_subscriptions WHERE user_id = 2')).rows[0].recurring_id, 'portone:bk-kakao-123');
 const p1Refund = await p1Billing.adminRefund(p1Done.result.trackId, '테스트 환불');
 assert.equal(p1Refund.refunded, true);
 assert.equal(p1Calls.some(c => c.url.includes('/cancel')), true);
 // PORTONE_REVIEW_ONLY_PHONES 설정 시 심사 전용 계정만 결제 허용 검증
 const p1GateEnv = { ...p1Env, PORTONE_REVIEW_ONLY_PHONES: '010-0000-7179' };
 const p1GateConfig = load('lib/server/config.js', {}, p1GateEnv);
 assert.equal(p1GateConfig.readiness(p1GateEnv).portoneReviewOnly, true);
 assert.equal(p1GateConfig.isPortOneAllowedForUser({ phone: '010-0000-0002' }, p1GateEnv), false);
 assert.equal(p1GateConfig.isPortOneAllowedForUser({ phone: '010-0000-7179' }, p1GateEnv), true);
 const p1GateBilling = load('lib/server/billing.js', {
  './db': db,
  './config': p1GateConfig,
  './portone': p1Client,
  './veyon': { createVeyon: () => { throw new Error('veyon should not be called'); }, VeyonError: class extends Error {} },
  './plans': planRules,
  './comp-pro': { hasCompProConfig: () => false, isCompPro: () => false, effectiveSubscription: (_, sub) => sub }
 }, p1GateEnv);
 await assert.rejects(() => p1GateBilling.preparePortOne({ id: 2, name: '일반회원', phone: '010-0000-0002' }, 'standard', 'kakaopay'), e => e.code === 'PORTONE_REVIEW_ONLY');
 const p1ReviewerPrep = await p1GateBilling.preparePortOne({ id: 2, name: 'PG심사관', phone: '010-0000-7179' }, 'standard', 'kakaopay');
 assert.equal(p1ReviewerPrep.channelKey, 'channel-key-kakao-001');
 console.log('account/projects/scheduler/portone PostgreSQL tests ok: ownership, revisions, limits, OTP expiry/replay/attempts, session revocation, heartbeat, schedule dedup/cancel/worker, portone billing/refund/review-gate');
 }finally{await pg.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
