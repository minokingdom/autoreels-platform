import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const browser=await chromium.launch();
try {
  for (const [width,purpose] of [[390,'login'],[320,'contact'],[390,'contact'],[1280,'link']]) {
    const page=await browser.newPage({viewport:{width,height:844}});
    const payload={ok:true,user:{id:'42',name:'테스트',title:'',branch:'',email:'',specialty:'',promo:'',phone:null,industry:'auto'},subscription:null,usage:{},entitlement:{tier:'free',pro:false}};
    payload.user.registrationRequired=purpose==='contact';
    let loggedIn=purpose!=='login';
    const requests=[];
    let allowConfig;
    const configReady = new Promise(resolve => { allowConfig = resolve; });
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.host!=='studio.test')return route.abort();
      if(url.pathname==='/api/account'){
        const action=url.searchParams.get('action');
        if(action==='config'){await configReady;return route.fulfill({json:{ok:true,serverMode:true,emailLogin:true,kakaoLogin:true,sns:{}}});}
        if(action==='me')return route.fulfill({json:loggedIn?payload:{ok:false,guest:true}});
        if(action==='finish-registration'){
          requests.push({action,...route.request().postDataJSON()});
          payload.user.registrationRequired=false;
          return route.fulfill({json:payload});
        }
        if(['email-code','email-confirm'].includes(action)){
          const body=route.request().postDataJSON();
          requests.push({action,...body});
          if(action==='email-code')return route.fulfill({json:{ok:true,challengeId:'fixture'}});
          if(purpose==='contact') payload.user.verifiedEmail=body.email;
          else payload.user.loginEmail=body.email;
          loggedIn=true;
          return route.fulfill({json:payload});
        }
      }
      const file=path.join(process.cwd(),'public',['/studio','/login'].includes(url.pathname)?'studio.html':url.pathname);
      return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file}):route.fulfill({status:404,body:''});
    });
    const entry=purpose==='login'?'/login?ind=auto':'/studio';
    await page.goto('https://studio.test'+entry,{waitUntil:'domcontentloaded'});
    if(purpose==='login') assert(await page.locator('#arLoginReturn').isHidden());
    allowConfig();
    await page.waitForFunction(()=>window.AR_SERVER?.cfg?.emailLogin);
    if(loggedIn)await page.waitForFunction(()=>window.AR_SERVER?.me?.user);
    await page.evaluate(link=>{
      if(link) arOpenAccount();
    },purpose==='link');
    if(purpose==='login'){
      await page.locator('#dealerAuthModal').waitFor();
      assert.equal(new URL(page.url()).pathname,'/login');
      assert(await page.locator('#arLoginReturn').isHidden());
    }
    if(purpose==='contact'){
      const section=page.locator('#arKpEmailVerification');
      const industry=page.locator('#arKpIndustry');
      const save=page.locator('#arKpSaveBtn');
      await section.waitFor();
      assert.equal(await industry.inputValue(),'');
      assert.equal(await page.locator('#arKpBranch').inputValue(),'');
      assert(await save.isDisabled());
      const specialty=width===390?'꽃집':'';
      await industry.fill(specialty);
      await page.locator('#arKpPhone').fill('01012345678');
      const email=section.getByLabel('이메일 주소');
      assert(await section.locator('[name=code]').isHidden());
      assert(await section.locator('[name=confirmCode]').isHidden());
      const send=section.getByRole('button',{name:'인증번호 받기'});
      const [fieldBox,buttonBox]=await Promise.all([email.boundingBox(),send.boundingBox()]);
      assert(Math.abs(fieldBox.y-buttonBox.y)<2 && fieldBox.x+fieldBox.width<=buttonBox.x && buttonBox.x+buttonBox.width<=width, JSON.stringify({fieldBox,buttonBox,width}));
      await email.fill('owner@example.test');
      await send.click();
      await section.getByLabel('이메일 인증번호 6자리').fill('123456');
      await section.getByRole('button',{name:'인증하기'}).click();
      await page.locator('#arKpVerifiedEmail').waitFor();
      assert.equal(await industry.inputValue(),specialty);
      assert(await save.isEnabled());
      await Promise.all([page.waitForResponse(r=>r.url().includes('action=finish-registration')),save.click()]);
      const submitted=requests.find(r=>r.action==='finish-registration');
      assert.equal(submitted.industry,'personal');
      assert.equal(submitted.specialty,specialty);
      assert.equal(submitted.branch,'');
      await page.close();
      console.log(width+'px signup email and optional industry passed');
      continue;
    }
    const form=page.locator(loggedIn?'#arEmailLink':'#arEmailLogin');
    await form.locator('summary').click();
    await form.getByLabel('이메일 주소').fill('owner@example.test');
    await form.getByRole('button',{name:'인증번호 받기'}).click();
    await form.getByLabel('이메일 인증번호 6자리').fill('123456');
    await form.getByLabel('이메일 인증번호 6자리').press('Enter');
    await page.waitForFunction(()=>window.AR_SERVER?.me?.user?.loginEmail==='owner@example.test');
    assert.deepEqual(requests.map(r=>[r.action,r.purpose]),[['email-code',purpose],['email-confirm',purpose]]);
    assert.equal(requests[1].challengeId,'fixture');
    assert.equal(requests[1].code,'123456');
    assert.equal(await form.locator('[role=status]').textContent(),'');
    if(purpose==='link')assert.match(await page.locator('#arLinkedEmail').innerText(),/owner@example.test/);
    await page.close();
    console.log(width+'px email '+purpose+' passed');
  }
} finally {await browser.close();}
