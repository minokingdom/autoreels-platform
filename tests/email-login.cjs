const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const root=path.resolve(__dirname,'..');
function load(file,deps={},env={},extra={}){const module={exports:{}};vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),{module,exports:module.exports,require:n=>Object.hasOwn(deps,n)?deps[n]:require('node:module').createRequire(path.join(root,file))(n),process:{env},Buffer,URL,URLSearchParams,Date,AbortSignal,console,setTimeout,clearTimeout,...extra});return module.exports;}
(async()=>{
 const pg=new PGlite();
 try{
 const schema=fs.readFileSync(path.join(root,'lib/server/db.js'),'utf8').match(/const SCHEMA = `([\s\S]*?)`;/)[1];await pg.exec(schema);await pg.exec(schema);
 const db={query:(q,p)=>pg.query(q,p),tx:fn=>pg.transaction(fn)};
 await pg.query("INSERT INTO ar_users(phone,password_hash) VALUES ('010-0000-0001','unused'),('010-0000-0002','unused')");
 const env={AUTH_SECRET:'email-test-only-'.repeat(4)};
 const session=load('lib/server/session.js',{},env);
 const security=load('lib/server/security.js',{'./db':db},env);
 const req={headers:{host:'studio.test',origin:'https://studio.test'}};
 const response=()=>({statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v},status(s){this.statusCode=s;return this},json(b){this.body=b}});
 const oldLogin=response();
 session.setSession(req,oldLogin,{id:1,session_version:1});
 const cookie=oldLogin.headers['Set-Cookie'].split(';')[0];
 let mailBody, rejectMail=false;
 const relayKey='fixture-relay-key-'.repeat(3);
 const signingKey=require('node:crypto').createHmac('sha256',relayKey).update('autoreels:email-delivery:v1').digest('hex');
 const mail=load('lib/server/email-login.js',{'./db':db,'./security':security,'@aws-sdk/client-sesv2':{
   SESv2Client:class {async send(command){if(rejectMail)throw new Error('simulated');mailBody=command.input.Content.Simple.Body.Text.Data;return {MessageId:'accepted'};}},
   SendEmailCommand:class {constructor(input){this.input=input;}}
 }},{...env,EMAIL_AUTH_ENABLED:'true',EMAIL_AUTH_FROM:'sender@example.test',EMAIL_AUTH_REGION:'ap-northeast-1',EMAIL_AUTH_DELIVERY_SIGNING_KEY:signingKey});
 const relay=load('lib/server/email-login.js',{'./db':db,'./security':security},{...env,EMAIL_AUTH_USE_AWS_RELAY:'true',AUTOREELS_RELAY_KEY:relayKey},{
   fetch:async (url,options)=>{
     assert.equal(url,'https://autoreelsmaker.kr/_mail/otp');
     const payload=JSON.parse(options.body), proof=options.headers['X-Autoreels-Mail-Signature'];
     await assert.rejects(mail.acceptDelivery({...payload,email:'changed@example.test'},proof),{status:403});
     await mail.acceptDelivery(payload,proof);
     await assert.rejects(mail.acceptDelivery(payload,proof),{status:409});
     return {ok:true,json:async()=>({ok:true})};
   }
 });
 await relay.requestCode(req,'relay@example.test',null);
 assert.match(mailBody,/\d{6}/);
 const mailAccount=load('api/account.js',{'../lib/server/db':db,'../lib/server/email-login':mail,
   '../lib/server/config':{readiness:()=>({serverMode:true})},'../lib/server/session':session,
   '../lib/server/billing':{getSubscription:async()=>null,publicSubscription:()=>null},'../lib/server/usage':{usageFor:async()=>({}),isActive:()=>false}},env);
 const emailApi=async(action,body,auth)=>{
   const res=response();
   await mailAccount({method:'POST',headers:{...req.headers,cookie:auth||''},query:{action},body},res);
   return res;
 };
 const body={email:' Member@Example.Test ',purpose:'link'};
 assert.equal((await emailApi('email-code',body)).statusCode,401);
 const challenge=await emailApi('email-code',body,cookie);
 assert.equal(challenge.statusCode,200);
 const verified={...body,challengeId:challenge.body.challengeId,code:mailBody.match(/\d{6}/)[0]};
 assert.equal((await emailApi('email-confirm',{...verified,purpose:'login'})).statusCode,400);
 const linked=await emailApi('email-confirm',verified,cookie);
 assert.equal(linked.body.user.loginEmail,'member@example.test');
 assert.equal(linked.body.user.id,'1');
 assert.equal((await emailApi('email-confirm',verified,cookie)).statusCode,400);
 assert.equal((await emailApi('email-code',{...body,purpose:'login'})).statusCode,429);
 await pg.exec("DELETE FROM ar_auth_limits WHERE key LIKE 'email-minute:%'");
 const again=await emailApi('email-code',{...body,purpose:'login'});
 const returning=await emailApi('email-confirm',{...body,purpose:'login',challengeId:again.body.challengeId,code:mailBody.match(/\d{6}/)[0]});
 assert.equal(returning.body.user.id,linked.body.user.id);
 assert.ok(returning.headers['Set-Cookie']);
 const fresh={email:'new@example.test',purpose:'login',industry:'cafe'};
 await pg.query('UPDATE ar_users SET email=$1 WHERE id=2',[fresh.email]);
 const first=await emailApi('email-code',fresh);
 const created=await emailApi('email-confirm',{...fresh,challengeId:first.body.challengeId,code:mailBody.match(/\d{6}/)[0]});
 assert.equal(created.body.user.industry,'cafe');assert.notEqual(created.body.user.id,'2');
 const newCookie=created.headers['Set-Cookie'].split(';')[0];
 assert.equal(created.body.user.registrationRequired,true);
 const details={name:'홍길동',industry:'cafe'};
 assert.equal((await emailApi('finish-registration',details,newCookie)).statusCode,400);
 const completed=await emailApi('finish-registration',{...details,contactPhone:'01012345678'},newCookie);
 assert.equal(completed.body.user.registrationRequired,false);
 assert.equal(completed.body.user.contactPhone,'010-1234-5678');
 assert.equal(completed.body.user.phone,null);
 assert.equal(completed.body.user.industry,'cafe');
 const contactDetails={name:details.name,contactPhone:'01012345678'};
 const custom=await emailApi('finish-registration',{...contactDetails,specialty:'꽃집'},newCookie);
 assert.equal(custom.body.user.specialty,'꽃집');
 assert.equal(custom.body.user.industry,'personal');
 const skipped=await emailApi('finish-registration',{...contactDetails,specialty:'',branch:''},newCookie);
 assert.equal(skipped.body.user.registrationRequired,false);
 assert.equal(skipped.body.user.specialty,'');
 assert.equal(skipped.body.user.branch,'');
 assert.equal(skipped.body.user.industry,'personal');
 assert.equal(completed.body.user.verifiedEmail,fresh.email);
 assert.equal((await emailApi('profile',{phone:'01011112222'},newCookie)).body.error,'phone_verification_required');
 const locked={email:'locked@example.test',purpose:'login'};
 const lock=await emailApi('email-code',locked);
 const right=mailBody.match(/\d{6}/)[0];
 for(let i=0;i<5;i++) assert.equal((await emailApi('email-confirm',{...locked,challengeId:lock.body.challengeId,code:'000000'})).statusCode,400);
 assert.equal((await emailApi('email-confirm',{...locked,challengeId:lock.body.challengeId,code:right})).statusCode,400);
 await pg.exec("DELETE FROM ar_auth_limits WHERE key LIKE 'email-minute:%'");
 const competing=response();
 session.setSession(req,competing,{id:2,session_version:1});
 const otherCookie=competing.headers['Set-Cookie'].split(';')[0];
 const withoutEmail=await emailApi('finish-registration',{...details,contactPhone:'01088889999'},otherCookie);
 assert.equal(withoutEmail.statusCode,200);
 assert.equal(withoutEmail.body.user.registrationRequired,false);
 const contact={email:'contact@example.test',purpose:'contact'};
 assert.equal((await emailApi('email-code',contact)).statusCode,401);
 const sentContact=await emailApi('email-code',contact,otherCookie);
 const contactProof={...contact,challengeId:sentContact.body.challengeId,code:mailBody.match(/\d{6}/)[0]};
 assert.equal((await emailApi('email-confirm',{...contactProof,purpose:'link'},otherCookie)).statusCode,400);
 const verifiedContact=await emailApi('email-confirm',contactProof,otherCookie);
 assert.equal(verifiedContact.body.user.verifiedEmail,contact.email);
 assert.equal(verifiedContact.body.user.loginEmail,null);
 const conflict=await emailApi('email-code',body,otherCookie);
 const claim={...body,challengeId:conflict.body.challengeId,code:mailBody.match(/\d{6}/)[0]};
 assert.equal((await emailApi('email-confirm',claim,otherCookie)).statusCode,409);
 assert.equal((await pg.query('SELECT login_email FROM ar_users WHERE id=2')).rows[0].login_email,null);
 const exp={email:'expired@example.test',purpose:'login'};
 const expired=await emailApi('email-code',exp);
 await pg.query("UPDATE ar_email_codes SET expires_at=now()-interval '1 second' WHERE id=$1",[expired.body.challengeId]);
 assert.equal((await emailApi('email-confirm',{...exp,challengeId:expired.body.challengeId,code:mailBody.match(/\d{6}/)[0]})).statusCode,400);
 rejectMail=true;
 assert.equal((await emailApi('email-code',{email:'failed@example.test',purpose:'login'})).statusCode,503);
 console.log('email login, linking, existing project ownership, normalization, rate limit and replay tests passed');
 }finally{await pg.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
