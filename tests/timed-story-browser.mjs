import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const browser = await chromium.launch(process.env.CHROME_CHANNEL ? {channel:process.env.CHROME_CHANNEL} : {});
try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const script=['아침에 문을 열어요.','오늘은 따뜻한 빵을 준비했어요.','따끈할 때 한 입 드세요.','내일도 여기서 만나요.'];
  let voiceCalls=0, generationCalls=0;
  const requests=[], errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.host!=='studio.test') return route.abort();
    if(u.pathname==='/api/generate-script'){
      const body=route.request().postDataJSON(); requests.push(body); generationCalls++;
      const lines=body.sourceScript ? [...script,'오후에도 한 번 더 구워요.'] : script;
      const data={hook:'오늘의 빵',cutCaptions:lines,ttsLines:lines};
      return route.fulfill({json:{ok:true,data,variants:[data]}});
    }
    if(u.pathname==='/api/tts-script'){
      voiceCalls++;
      const lines=route.request().method()==='POST'?route.request().postDataJSON().lines:JSON.parse(u.searchParams.get('lines'));
      const starts=lines.map((_,i)=>i===0?0:1.5+2*(i-1)), rate=8000;
      const samples=rate*(starts.at(-1)+3);
      const wav=Buffer.alloc(44+samples*2);
      wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8); wav.writeUInt32LE(16,16);
      wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22); wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate*2,28);
      wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(samples*2,40);
      for(let i=0;i<samples;i++) wav.writeInt16LE(Math.round(8000*Math.sin(i/10)),44+2*i);
      return route.fulfill({json:{model:'google-wavenet',parts:[{starts,audio_base64:wav.toString('base64')}]}});
    }
    const f=path.join(process.cwd(),'public',u.pathname==='/studio'?'studio.html':decodeURIComponent(u.pathname));
    return fs.existsSync(f) && fs.statSync(f).isFile()?route.fulfill({path:f}):route.fulfill({status:404,body:''});
  });
  await page.goto('https://studio.test/studio',{waitUntil:'load'});
  await page.evaluate(()=>{
    window.AR_SERVER ||= {}; window.AR_SERVER.me={user:{id:'review-fixture'}};
    campaign.hideCardOnVideo=true;
    AudioEngine.defaultVoicePending=false; AudioEngine.voiceListRequest=null;
    switchStudioTab('script');
  });
  await page.evaluate(()=>generateStoryboardFromPrompt());
  assert.equal(generationCalls,1);
  const input=page.locator('#storyText'), count=page.locator('#storyPhotoCount');
  assert.equal(await input.inputValue(),script.join('\n'));
  await page.evaluate(()=>switchStudioTab('photo'));
  assert.equal(await page.locator('#studioPanel_photo').evaluate(e=>e.classList.contains('hidden')),true);
  assert.equal(voiceCalls,0);
  await page.locator('#storyDuration').fill('30'); await page.locator('#storyDuration').press('Tab');
  assert.equal(await input.inputValue(),script.join('\n')); assert.equal(generationCalls,1);
  await page.locator('#scriptDurRewriteBar button').click();
  await page.waitForFunction(()=>storyDraft()?.writtenFor===30);
  assert.equal(requests.at(-1).targetSeconds,30); assert.equal(requests.at(-1).sourceScript,script.join('\n'));
  await count.fill('4'); await count.press('Tab');
  await page.locator('#storyListen').click();
  await page.waitForFunction(()=>!document.querySelector('#storyConfirm').disabled);
  const seconds=await page.locator('#storySeconds li').count();
  assert.equal(seconds,11); assert.equal(voiceCalls,1);
  await page.locator('#storyConfirm').click();
  const verify=()=>page.evaluate(()=>{
    const d=storyDraft(), a=d.approved;
    return {duration:TOTAL_DURATION,recorded:AudioEngine.masterBuffer?.duration,count:getTargetCutCount(),
      lengths:getCutLengths(),text:d.text,key:a.key,valid:storyValidApproval()};
  });
  const first=await verify(); assert.equal(first.count,4); assert.equal(first.duration,first.recorded);
  assert.equal(first.duration,10.5); assert(first.valid);
  await page.evaluate(()=>switchStudioTab('script')); await page.locator('#storyMore').click();
  const second=await verify(); assert.equal(second.count,5);assert.equal(second.duration,first.duration);
  assert.equal(second.text,first.text);assert.equal(voiceCalls,1);
  assert.deepEqual(second.lengths,[1.5,2,2,2,3]);
  await page.locator('#storyLess').click(); assert.equal((await verify()).count,4);
  await page.evaluate(()=>{storyMovePhoto(3,1); arMoveCutTo(3,1,false);});
  assert.equal((await verify()).duration,10.5); assert.equal(voiceCalls,1);
  await page.evaluate(async()=>{AudioEngine.scriptMasters.clear(); await storyRestoreAudio(storyDraft());});
  assert(await page.evaluate(()=>AudioEngine.scriptMasters.has(storyDraft().approved.key)));
  await page.evaluate(()=>switchStudioTab('script'));
  await input.fill('새로운 대본을 직접 적었어요.');
  assert(await page.locator('#storyConfirm').isDisabled()); assert.equal(voiceCalls,1);
  const example=[
    '어릴 적 그려왔던 멋진 어른의 모습으로 살아가고 계신가요',
    '매일 반복되는 야근과 피로 때문에 몸부터 무거워지셨을 겁니다',
    '바쁘다는 이유로 미뤄 둔 산책을 오늘 시작해 보세요.'
  ];
  await input.fill(example.join(' '));
  const scenes=page.locator('#storyIntervals > li > p');
  assert.deepEqual(await scenes.allTextContents(),example);
  assert(await page.locator('#storyMore').isDisabled());
  await page.locator('#storyLess').click();
  const grouped=await scenes.allTextContents();
  assert.equal(grouped.length,2);
  assert.equal(grouped.join(' '),example.join(' '));
  assert(example.some(sentence=>grouped[0].endsWith(sentence)));
  const single='매일 반복되는 일상에서 '+('바쁜 하루에도 잠깐 시간을 내서 ').repeat(12)+'동네 한 바퀴를 걸었습니다.';
  await input.fill(single);
  assert.deepEqual(await scenes.allTextContents(),[single]);
  assert(await page.locator('#storyMore').isDisabled());
  const price='첫 주문은 3.5% 할인입니다. 두 번째 주문은 정상 가격입니다.';
  await input.fill(price);
  assert.deepEqual(await scenes.allTextContents(),price.split(/(?<=입니다\.) /));
  assert.equal(voiceCalls,1);
  assert.deepEqual(errors,[]);
  console.log('PASS duration rewrite, 1-second script, reviewed audio timing, photo count changes, scene reorder and saved audio');
} finally {await browser.close();}
