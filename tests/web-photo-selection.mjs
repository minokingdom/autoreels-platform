import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  for (const width of [390,1280]) {
    const page = await browser.newPage({viewport:{width,height:844},hasTouch:width===390});
    const errors=[];
    const hdPhoto=Buffer.from(await page.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=1280; canvas.height=720;
      return canvas.toDataURL('image/png').split(',')[1];
    }),'base64');
    let failThird=false;
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*', async route=>{
      const u=new URL(route.request().url());
      if(u.host!=='studio.test') return route.abort();
      if(u.searchParams.has('webPhoto')){
        const title=u.searchParams.get('q');
        const items=[1,2,3,4,5].map(n=>({title:title+' '+n,thumbUrl:'/photo.png?'+n,fullUrl:'/unavailable.jpg?'+n,sourceUrl:'/photo.png',width:1280,height:n===5?719:720}));
        return route.fulfill({json:{ok:true,items}});
      }
      if(u.pathname==='/unavailable.jpg') return route.abort();
      if(u.pathname==='/photo.png' && u.search==='?3' && failThird) return route.abort();
      if(u.pathname==='/photo.png' && u.search!=='?4') return route.fulfill({contentType:'image/png',body:hdPhoto});
      if(u.pathname==='/photo.png') return route.fulfill({contentType:'image/png',body:Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')});
      const file=path.join(process.cwd(),'public',u.pathname==='/studio'?'studio.html':decodeURIComponent(u.pathname));
      return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file}):route.fulfill({status:404,body:''});
    });
    await page.goto('https://studio.test/studio',{waitUntil:'load'});
    await page.evaluate(async()=>{
      campaign.hideCardOnVideo=true;
      campaign.ttsLines=Array.from({length:8},(_,i)=>(i+1)+'번째 차량의 실내 공간을 자세히 살펴봅니다.');
      storyBegin();
      await storyCount(10);
      switchStudioTab('photo');
    });
    assert.match(await page.locator('#photoSlotSummary').innerText(),/사진 배치 10장/);
    assert.equal(await page.evaluate(()=>campaign.ttsLines.filter(Boolean).length),8);
    assert.equal(await page.evaluate(()=>Array.from({length:10},(_,i)=>AudioEngine.getCutNarration(i)).filter(Boolean).length),8);
    await page.evaluate(()=>{
      if(isPlaying) togglePlayPause();
      campaign.cutCountOverride=8;
      togglePlayPause();
      if(isPlaying) togglePlayPause();
    });
    assert.equal(await page.evaluate(()=>getTargetCutCount()),10);
    await page.locator('#openWebPhotoSearch').click();
    const query=page.locator('#webPhotoQuery');
    await query.fill('쏘렌토');
    await page.getByRole('button',{name:'쏘렌토 1 · 사진 선택'}).waitFor();
    await query.fill('gv80 2026');
    assert.equal(await page.getByRole('button',{name:'쏘렌토 1 · 사진 선택'}).count(),0);
    const cuts=page.locator('#webPhotoCuts');
    assert.equal(await cuts.getByRole('button').count(),10);
    await cuts.getByRole('button',{name:'3컷',exact:true}).click();
    await cuts.getByRole('button',{name:'8컷',exact:true}).click();
    for (const n of [1,2,4]) await page.getByRole('button',{name:'gv80 2026 '+n+' · 사진 선택'}).click();
    assert.equal(await page.getByRole('button',{name:'gv80 2026 5 · 사진 선택'}).count(),0);
    await page.getByRole('button',{name:'3개 컷 교체'}).click();
    await page.waitForFunction(()=>document.getElementById('webPhotoStatus').textContent.includes('해상도가 낮아 제외'));
    assert.equal(await page.getByRole('button',{name:'gv80 2026 4 · 사진 선택'}).count(),0);
    assert.equal(await page.evaluate(()=>[0,2,7].some(i=>campaign.scenePlan[i]?.photoManual)),false);
    await page.getByRole('button',{name:'gv80 2026 3 · 사진 선택'}).click();
    failThird=true;
    await page.getByRole('button',{name:'3개 컷 교체'}).click();
    await page.waitForFunction(()=>document.getElementById('webPhotoStatus').textContent.includes('8컷 사진을 불러오지 못했어요'));
    assert.equal(await page.evaluate(()=>[0,2,7].some(i=>campaign.scenePlan[i]?.photoManual)),false);
    failThird=false;
    await page.getByRole('button',{name:'3개 컷 교체'}).click();
    await page.locator('#webPhotoDialog').waitFor({state:'hidden'});
    assert.deepEqual(await page.evaluate(()=>[0,2,7].map(i=>campaign.uploadedPhotos[campaign.scenePlan[i].photoIdx]._sceneTitle)),['gv80 2026 1','gv80 2026 2','gv80 2026 3']);
    assert.equal(await page.evaluate(()=>Boolean(campaign.scenePlan[1].photoManual)),false);
    const mainTools=await page.locator('#photoStepTools .photo-step-actions button').allTextContents();
    assert.equal(mainTools.length,7);
    await page.evaluate(()=>openCutPhotoReplaceModal(0));
    const modal=page.locator('#cutPhotoReplaceModal ar-cut-photo-tools');
    assert.deepEqual(await modal.locator('button').allTextContents(), mainTools);
    await modal.getByRole('button',{name:'실사진 검색'}).click();
    assert.equal(await query.inputValue(),'gv80 2026');
    await page.locator('#webPhotoClose').click();
    await page.evaluate(()=>openCutEditor(2,'photo'));
    const inspector=page.locator('#cutEditorPanel ar-cut-photo-tools').first();
    assert.deepEqual(await inspector.locator('button').allTextContents(),mainTools);
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),
      inspector.getByRole('button',{name:'내 사진으로 변경'}).click({timeout:6500})]);
    await chooser.setFiles({name:'mine.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')});
    await page.waitForFunction(()=>campaign.uploadedPhotos[campaign.scenePlan[2].photoIdx]?._label==='3. 3컷 내 사진');
    await page.reload();
    await page.evaluate(()=>arOpenWebPhotoSearch(0));
    assert.equal(await query.inputValue(),'gv80 2026');
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(width+'px 공통 사진 도구, 1·3·8컷 일괄 교체, 실패 후 재시도, 검색어 유지 통과');
  }
} finally { await browser.close(); }
