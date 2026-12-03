import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  for (const width of [390,1280]) {
    const page = await browser.newPage({viewport:{width,height:844},hasTouch:width===390});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*', async route=>{
      const u=new URL(route.request().url());
      if(u.host!=='studio.test') return route.abort();
      if(u.searchParams.has('webPhoto')){
        const title=u.searchParams.get('q');
        const items=[{title,thumbUrl:'/photo.png',fullUrl:'/unavailable.jpg',sourceUrl:'/photo.png'}];
        return route.fulfill({json:{ok:true,items}});
      }
      if(u.pathname==='/unavailable.jpg') return route.abort();
      if(u.pathname==='/photo.png') return route.fulfill({contentType:'image/png',body:Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')});
      const file=path.join(process.cwd(),'public',u.pathname==='/studio'?'studio.html':decodeURIComponent(u.pathname));
      return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file}):route.fulfill({status:404,body:''});
    });
    await page.goto('https://studio.test/studio',{waitUntil:'load'});
    await page.evaluate(()=>switchStudioTab('photo'));
    await page.locator('#openWebPhotoSearch').click();
    const query=page.locator('#webPhotoQuery');
    await query.fill('쏘렌토');
    await page.getByRole('button',{name:'쏘렌토 · 선택한 컷에 적용'}).waitFor();
    await query.fill('크루아상');
    assert.equal(await page.getByRole('button',{name:'쏘렌토 · 선택한 컷에 적용'}).count(),0);
    const pick=page.getByRole('button',{name:'크루아상 · 선택한 컷에 적용'});
    await page.locator('#webPhotoCut').selectOption('1');
    await pick.click();
    await page.locator('#webPhotoDialog').waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>campaign.uploadedPhotos[campaign.scenePlan[1].photoIdx]._sceneTitle),'크루아상');
    await page.evaluate(()=>openCutPhotoReplaceModal(0));
    await page.locator('[data-web-photo-search]').click();
    await query.fill('아이스커피');
    await page.getByRole('button',{name:'아이스커피 · 선택한 컷에 적용'}).click();
    await page.locator('#webPhotoDialog').waitFor({state:'hidden'});
    assert.deepEqual(await page.evaluate(()=>campaign.scenePlan.slice(0,2).map(c=>campaign.uploadedPhotos[c.photoIdx]._sceneTitle)),['아이스커피','크루아상']);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(width+'px 사진 재검색·원본 실패 시 선택·컷별 교체 통과');
  }
} finally { await browser.close(); }
