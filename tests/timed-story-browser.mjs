import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const browser = await chromium.launch(process.env.CHROME_CHANNEL ? {channel:process.env.CHROME_CHANNEL} : {});
try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const script=['아침에 문을 열어요.','오늘은 따뜻한 빵을 준비했어요.','따끈할 때 한 입 드세요.','내일도 여기서 만나요.'];
  let voiceCalls=0, generationCalls=0, testChirpMarks=false;
  const requests=[], photoRequests=[], errors=[];
  let sentLines;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.host!=='studio.test') return route.abort();
    if(u.pathname==='/api/generate-script'){
      const body=route.request().postDataJSON();
      if (body.mode==='scene-prompts') {
        photoRequests.push({count:body.count,total:body.totalCuts});
        return route.fulfill({json:{ok:true,prompts:Array.from({length:body.count},(_,i)=>'photo '+i)}});
      }
      if (body.mode==='scene-image') {
        const svg='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="rgb('+body.index*20+',40,180)"/></svg>';
        return route.fulfill({json:{ok:true,image:{dataUrl:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')}}});
      }
      requests.push(body); generationCalls++;
      const lines=body.sourceScript ? [...script,'오후에도 한 번 더 구워요.'] : script;
      const data={hook:'오늘의 빵',cutCaptions:lines,ttsLines:lines};
      return route.fulfill({json:{ok:true,data,variants:[data]}});
    }
    if(u.pathname==='/api/tts-script'){
      voiceCalls++;
      const lines=route.request().method()==='POST'?route.request().postDataJSON().lines:JSON.parse(u.searchParams.get('lines'));
      sentLines=lines;
      const starts=lines.map((_,i)=>i===0?0:1.5+2*(i-1)), rate=8000;
      const samples=rate*(starts.at(-1)+3);
      const wav=Buffer.alloc(44+samples*2);
      wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8); wav.writeUInt32LE(16,16);
      wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22); wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate*2,28);
      wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(samples*2,40);
      for(let i=0;i<samples;i++) wav.writeInt16LE(Math.round(8000*Math.sin(i/10)),44+2*i);
      if(testChirpMarks) return route.fulfill({json:{model:'google-chirp3-hd',
        clips_base64:lines.map(()=>wav.toString('base64')),
        wordMarks:lines.map(line=>line.split(/\s+/).map((_,i)=>.2+i*.7))}});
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
  assert.equal(await page.locator('#studioPanel_photo').evaluate(e=>e.classList.contains('hidden')),false);
  assert.equal(voiceCalls,0);
  await page.evaluate(()=>switchStudioTab('script'));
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
  const cuesBefore=await page.evaluate(()=>storyDraft().approved.sentenceCues);
  assert.equal(first.duration,10.5); assert(first.valid);
  await page.evaluate(()=>switchStudioTab('script')); await page.locator('#storyMore').click();
  const second=await verify(); assert.equal(second.count,5);assert.equal(second.duration,first.duration);
  assert.equal(second.text,first.text);assert.equal(voiceCalls,1);
  assert.deepEqual(await page.evaluate(()=>storyDraft().approved.sentenceCues),cuesBefore);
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
  assert(await page.locator('#storyMore').isEnabled());
  await count.fill('3'); await count.press('Tab');
  await page.locator('#storyLess').click();
  const grouped=await scenes.allTextContents();
  assert.equal(grouped.length,2);
  assert.equal(grouped.join(' '),example.join(' '));
  assert(example.some(sentence=>grouped[0].endsWith(sentence)));
  const single='매일 반복되는 일상에서 '+('바쁜 하루에도 잠깐 시간을 내서 ').repeat(12)+'동네 한 바퀴를 걸었습니다.';
  await input.fill(single);
  assert.deepEqual(await scenes.allTextContents(),[single]);
  assert(await page.locator('#storyMore').isEnabled());
  const price='첫 주문은 3.5% 할인입니다. 두 번째 주문은 정상 가격입니다.';
  await input.fill(price);
  assert.deepEqual(await scenes.allTextContents(),price.split(/(?<=입니다\.) /));
  assert.equal(voiceCalls,1);
  const six=['아침이 밝았어요.','문을 열었어요.','오늘은 빵을 구워요.','따뜻한 커피가 준비됐어요.','이제 한 입 드세요.','즐거운 하루 보내세요.'];
  await input.fill(six.join(' '));
  await count.fill('10'); await count.press('Tab');
  assert.equal(await count.inputValue(),'10'); assert.deepEqual(await scenes.allTextContents(),six);
  await page.locator('#storyListen').click();
  await page.waitForFunction(()=>!document.querySelector('#storyConfirm').disabled);
  await page.locator('#storyConfirm').click();
  assert.equal((await verify()).count,10);
  assert.equal(await page.locator('#cutMediaJumpBar button').count(),10);
  assert.match(await page.locator('#easyStepCount').innerText(),/3\s*\/\s*6단계/);
  assert.match(await page.locator('#photoSlotSummary').innerText(),/10장.*4장/);
  for(const tier of ['standard','pro']){
    await page.evaluate(tier=>{window.AR_SERVER.me.entitlement={tier};},tier);
    await page.locator('#regenTopicImgBtn').click();
    await page.waitForFunction(()=>!document.getElementById('regenTopicImgBtn').disabled);
    const unique=tier==='pro'?10:4;
    assert.deepEqual(photoRequests.at(-1),{count:unique,total:10});
    assert.equal(await page.evaluate(()=>new Set(campaign.uploadedPhotos.map(photo=>photo._dataUrl)).size),unique);
  }
  await page.evaluate(()=>{arMoveCutTo(0,9,false);});
  const reordered=await page.evaluate(async()=>{
    const d=storyDraft(); await AudioEngine.prefetchTtsBuffers(true);
    return {lines:campaign.ttsLines.filter(Boolean), valid:storyValidApproval(),slots:getTargetCutCount(),
      audio:AudioEngine.masterBuffer.duration, end:d.approved.total};
  });
  assert.deepEqual([...reordered.lines].sort(),[...six].sort()); assert.equal(reordered.slots,10);
  assert(reordered.valid);assert.equal(reordered.audio,reordered.end);assert.equal(voiceCalls,2);
  await page.evaluate(()=>{closeCutEditor();selectDesignStyle('pro_punch_hook');});
  const preview=await page.evaluate(function checkCaptionFrames(){
  const saved={ttsLines:campaign.ttsLines,cutCaptions:campaign.cutCaptions,cutCountOverride:campaign.cutCountOverride,scriptReview:campaign.scriptReview,hideCardOnVideo:campaign.hideCardOnVideo,scenePlan:campaign.scenePlan};
  const beforeT=window.__timelines.main.currentTime;
  try {
    const line='개개인의 체형과 체력 수준에 맞춰 운동 강도를 직접 조절해 드립니다.';
    const expected=['개개인의 체형과 체력 수준에 맞춰','운동 강도를 직접 조절해 드립니다.'];
    const lines=[line,''];
    campaign.ttsLines=lines; campaign.cutCaptions=[line,line];campaign.cutCountOverride=2;campaign.hideCardOnVideo=true;
    campaign.scenePlan=[{cut:1,photoIdx:0},{cut:2,photoIdx:1}];
    const key=AudioEngine.scriptKeyFor([line]);campaign.scriptReview={text:line,count:2,manualCount:true,approved:{voice:AudioEngine.ttsVoice,speed:AudioEngine.ttsSpeed,key:AudioEngine.scriptKeyFor(lines),canonical:key,closing:'',transcript:lines.join('\n'),lengths:[3,3],photosPerScene:[2],bounds:[0,3,6],sourceBounds:[0,6],total:6,outro:0}};
    applyVideoDurations();
    const frames=[];
    for(const t of [1.8,4.8]){
      const text=[];
      const orig=ctx.fillText;
      ctx.fillText=function(value,...args){text.push(String(value));return orig.call(this,value,...args);};
      try{window.__timelines.main.seek(t);}finally{ctx.fillText=orig;}
      frames.push({time:t,cut:window.__arActiveRenderCutIdx,text:[...new Set(text)].join(' / ').slice(0,450)});
    }
    const actual=campaign.cutCaptions.slice();
    const custom='직접 고친 자막';campaign.cutCaptions[1]=custom;
    window.__timelines.main.seek(4.9);
    return {frames,actual,custom:campaign.cutCaptions[1]};
  } finally {Object.assign(campaign,saved);applyVideoDurations();window.__timelines.main.seek(beforeT);}
});
  const cueExamples=await page.evaluate(()=>{
    const examples=[
      '개개인의 체형과 체력 수준에 맞춰 운동 강도를 직접 조절해 드립니다.',
      '어릴 때 떠올리던 건강하고 멋진 어른의 모습과는 조금 다를 수 있습니다.',
      '운동이 처음이라도 코치가 곁에서 안전하게 이끌어 드립니다.'
    ];
    return examples.map(sentence=>storyCaptionCues(sentence.split(' ').map((text,time)=>({text,time})),0).map(c=>c.text));
  });
  assert.deepEqual(cueExamples[0],['개개인의 체형과 체력 수준에 맞춰','운동 강도를 직접 조절해 드립니다.']);
  assert.deepEqual(cueExamples[1],['어릴 때 떠올리던 건강하고 멋진 어른의 모습과는','조금 다를 수 있습니다.']);
  assert(cueExamples[2].some(c=>c.includes('안전하게 이끌어 드립니다.')));
  assert.notEqual(preview.frames[0].text,preview.frames[1].text);
  const plain=s=>s.replace(/[\s/]/g,'');
  assert(preview.frames[0].text.includes('개개인의'));
  assert(preview.actual[0].endsWith('맞춰'));
  assert(preview.actual[1].startsWith('운동 강도'));
  assert(preview.frames[0].text.includes('체력 수준에 맞춰'), preview.frames[0].text);
  assert(preview.frames[1].text.includes('운동 강도를 / 직접 조절해 드립니다.'), preview.frames[1].text);
  assert(!preview.frames[1].text.includes('개개인의'));
  assert.equal(plain(preview.actual.join(' ')),plain('개개인의 체형과 체력 수준에 맞춰 운동 강도를 직접 조절해 드립니다.'));
  assert.equal(preview.custom,'직접 고친 자막');
  // 실제 성우 선택 시트에서 선택한 뒤, 사운드 화면을 떠나지 않고 전체 대본을 적용한다.
  // 모바일에서는 보이는 버튼으로도 길게 누를 때와 같은 컷 편집 시트를 연다.
  const editEntry=page.locator('#studioCutEdit');
  await editEntry.click();
  await page.getByRole('button',{name:'편집창 닫기'}).click();
  await editEntry.waitFor();
  const fxPanel=page.locator('#previewFxShelf');
  const fxToggle=page.locator('#arQuickFx summary');
  await fxToggle.click();
  await fxPanel.waitFor({state:'visible'});
  await fxPanel.locator('[data-fx-reset]').click();
  const sampleFrame=()=>page.evaluate(()=>{
    window.__timelines.main.seek(1.37);
    const w=canvas.width,h=canvas.height;
    const pixels=ctx.getImageData(0,0,w,h).data;
    let color=0,top=0;
    for(let y=0;y<h;y+=12)for(let x=0;x<w;x+=12){
      const i=(y*w+x)*4;
      color+=Math.max(pixels[i],pixels[i+1],pixels[i+2])-Math.min(pixels[i],pixels[i+1],pixels[i+2]);
      if(y<h*.08)top+=pixels[i]+pixels[i+1]+pixels[i+2];
    }
    return {color,top};
  });
  const original=await sampleFrame();
  await fxPanel.getByRole('button',{name:'모노크롬'}).click();
  const mono=await sampleFrame();
  assert(mono.color<original.color,JSON.stringify({original,mono}));
  await fxPanel.getByRole('button',{name:'레터박스'}).click();
  const boxed=await sampleFrame();
  assert(boxed.top<mono.top,JSON.stringify({mono,boxed}));
  await fxPanel.getByRole('button',{name:'초기화'}).click();
  assert.equal(await fxPanel.getByRole('button',{name:'원본',exact:true}).getAttribute('aria-pressed'),'true');
  await fxPanel.getByRole('button',{name:'필터·효과 닫기'}).click();
  await fxPanel.waitFor({state:'hidden'});
  const bgmButton = page.getByRole('button', {name:'랜덤 BGM', exact:true});
  const musicState = () => page.evaluate(() => ({
    id: document.querySelector('#bgmStyleSelect').value,
    saved: localStorage.getItem('autoreels_bgm_style'),
    url: AudioEngine.customBgmAudioEl?.src,
    voice: AudioEngine.ttsVoice, enabled: AudioEngine.enabled
  }));
  let priorMusic = await musicState();
  for (let i = 0; i < 3; i++) {
    await bgmButton.click();
    const next = await musicState();
    assert.notEqual(next.id, priorMusic.id);
    assert.equal(next.saved, next.id);
    assert(next.url.endsWith('/' + next.id + '.mp3'));
    assert.equal(next.voice, priorMusic.voice);
    assert.equal(next.enabled, priorMusic.enabled);
    priorMusic = next;
  }
  const voices=['ko-KR-Chirp3-HD-Kore','ko-KR-Chirp3-HD-Charon'];
  const before=await page.evaluate(voices=>{
    closeCutEditor(); switchStudioTab('sound');
    AudioEngine.voiceListLoaded=true; AudioEngine.defaultVoicePending=false;
    for (const voice of voices) document.querySelector('#ttsVoiceSelect').add(new Option(voice,voice));
    campaign.cutCaptions[0]='직접 다듬은 첫 자막';
    return {photos:campaign.scenePlan.map(p=>p.photoIdx),text:storyDraft().text};
  },voices);
  const choose=async voice=>{
    await page.evaluate(()=>arQuickAction('voice'));
    await page.locator('#arOptionSheet button[data-v="'+voice+'"]').click();
    assert(await page.locator('#arOptionSheet').isHidden(),'성우를 한 번 누르면 바로 선택된다');
  };
  await choose(voices[0]);
  await page.waitForFunction(voice=>storyDraft()?.approved?.voice===voice,voices[0]);
  assert.equal(await page.locator('#studioTabBtn_sound').getAttribute('aria-selected'),'true');
  assert.match(await page.locator('#storyVoiceMessage').textContent(),/적용했어요/);
  assert.equal(voiceCalls,3);
  await page.locator('#storyVoiceAction').click();
  const saved=await page.evaluate(()=>({photos:campaign.scenePlan.map(p=>p.photoIdx),text:storyDraft().text,caption:campaign.cutCaptions[0],active:AudioEngine.masterKey===storyDraft().approved.key}));
  assert.deepEqual(saved.photos,before.photos);assert.equal(saved.text,before.text);assert.equal(saved.caption,'직접 다듬은 첫 자막');assert(saved.active);
  let release;
  const barrier=new Promise(resolve=>{release=resolve;});
  const slow=async route=>{await barrier;await route.fallback();};
  await page.route('**/api/tts-script**',slow);
  const waiting=page.waitForRequest(r=>r.url().includes('/api/tts-script'));
  await choose(voices[1]); await waiting;
  await choose(voices[0]);
  await page.waitForFunction(()=>!storyState().busy);
  release(); await page.waitForFunction(()=>AudioEngine.scriptMasters.size>0);
  await page.unroute('**/api/tts-script**',slow);
  await page.waitForFunction(voice=>[...AudioEngine.scriptMasters.keys()].some(k=>k.startsWith(voice+'@')),voices[1]);
  assert.equal(await page.evaluate(()=>storyDraft().approved.voice),voices[0]);
  assert.equal(await page.evaluate(()=>AudioEngine.masterKey),await page.evaluate(()=>storyDraft().approved.key));
  assert.deepEqual(errors,[]);
  await page.evaluate(()=>{
    switchStudioTab('script');
    const field=document.getElementById('storyText');
    field.value='운동 강도를 직접 조절해 드립니다. 함께 천천히 시작해요.';
    field.dispatchEvent(new Event('input',{bubbles:true}));
    switchStudioTab('sound');
  });
  testChirpMarks=true;
  await choose(voices[1]);
  await page.locator('#storyVoicePhotos').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>Boolean(storyDraft().approved)),false);
  await page.locator('#storyVoicePhotos').click();
  assert.equal(await page.locator('#studioTabBtn_photo').getAttribute('aria-selected'),'true');
  assert(await page.evaluate(()=>storyValidApproval()));
  const marks=await page.evaluate(()=>storyDraft().approved.wordMarks);
  assert.deepEqual(marks[0],[.2,.2+.7,.2+2*.7,.2+3*.7,.2+4*.7]);
  assert(marks[1][0]>marks[0].at(-1));
  const breath=await page.evaluate(()=>{
    const sr=8000, samples=new Float32Array(4*sr).fill(.5);
    samples.fill(0,1.3*sr,2.2*sr);
    const pauses=storyRecordingPauses({sampleRate:sr,duration:4,getChannelData:()=>samples});
    const phrase={text:'오늘은 여기에서 함께 시작해요.',start:0,end:4};
    const estimated=storyPhraseWords(phrase,pauses);
    const marked=storyPhraseWords(phrase,pauses,[0,.8,2.22,3]);
    return {estimated,marked};
  });
  assert(breath.estimated.some(w=>w.breath && Math.abs(w.start-2.2)<.03));
  assert.deepEqual(breath.marked.map(w=>w.start),[0,.8,2.22,3]);
  await page.evaluate(()=>switchStudioTab('script'));
  await input.fill('GV80을 소개합니다. GV800은 다른 표기입니다.');
  assert.equal(await page.evaluate(()=>storyBuild(storyDraft()).spoken[0]),'지브이 팔공을 소개합니다.');
  assert.equal(await page.evaluate(()=>storyBuild(storyDraft()).spoken[1]),'GV800은 다른 표기입니다.');
  await page.locator('#storyPronunciation summary').click();
  await page.getByLabel('화면 표기',{exact:true}).fill('GV80을');
  await page.getByLabel('읽을 발음',{exact:true}).fill('지브이 팔공 모델을');
  await page.locator('#storySaveReading').click();
  await page.locator('#storyListen').click();
  await page.waitForFunction(()=>!document.querySelector('#storyConfirm').disabled);
  assert.equal(sentLines[0],'지브이 팔공 모델을 소개합니다.');
  await page.locator('#storyConfirm').click();
  assert.match(await page.evaluate(()=>campaign.cutCaptions.join(' ')),/GV80을/);
  assert(!await page.evaluate(()=>storyDraft().approved.sentenceCues.some(c=>c.text.includes('팔공'))));
  await page.evaluate(()=>switchStudioTab('script'));
  await page.getByRole('button',{name:'GV80을 발음 설정 삭제'}).click();
  assert.equal(await page.evaluate(()=>storyBuild(storyDraft()).spoken[0]),'지브이 팔공을 소개합니다.');
  assert.equal(await input.inputValue(),'GV80을 소개합니다. GV800은 다른 표기입니다.');
  console.log('PASS duration rewrite, 1-second script, reviewed audio timing, photo count changes, scene reorder and saved audio');
} finally {await browser.close();}
