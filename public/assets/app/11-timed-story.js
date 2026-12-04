// AutoReels 대본, 녹음 확인 및 사진 배치
function storySupported() {
  return !campaign.isPhotoCollageMode && !document.body.matches('.ar-meme-mode,.ar-cn-mode,.ar-shorts-mode,.ar-collage-mode');
}
function storyDraft() { return storySupported() ? campaign.scriptReview : null; }
function storyState() { return window.__arStoryState ||= {}; }
function storyById(id) { return document.getElementById(id); }
function storyBegin() {
  if (!storySupported()) return;
  storyStop();
  const lines = (campaign.ttsLines || []).filter(Boolean);
  const previous=storyDraft();
  campaign.scriptReview = {text:lines.join('\n'), writtenFor:BASE_DURATION, manualCount:!!previous?.manualCount,
    count:previous?.manualCount ? previous.count : Math.min(10,lines.length)};
  campaign.cutCountOverride = Math.min(10, Math.max(1, campaign.scriptReview.count || 1));
  storyState().message = ''; storyState().reviewed = '';
  storyRender();
}
function storyStop() {
  const state = storyState();
  state.request = (state.request || 0) + 1;
  state.busy = false;
  if(state.voiceSelection?.pending) state.voiceSelection=null;
  if (state.player) {
    state.player.onended = null;
    try { state.player.stop(); } catch (_) {}
    state.player.disconnect();
    state.player = null;
  }
}
function storySentences(text) {
  const clean = AudioEngine.cleanNarration(text);
  if (!clean) return [];
  const parts = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter('ko', {granularity:'sentence'}).segment(clean), item => item.segment)
    : clean.split(/(?<=[.!?。！？]["'”’」』]?)\s+/u);
  // 생성 대본에는 물음표와 마침표가 생략되기도 한다. 분명한 종결 어미만 경계로 인정한다.
  const ending = /(?<=(?:습니다|습니까|입니다|겁니다|합니다|됩니다|드립니다|봅니다|갑니다|옵니다|네요|군요|까요|인가요|신가요|했나요|잖아요|거예요|이에요|예요|세요|해요|어요|아요|죠))\s+/u;
  return parts.flatMap(part => part.trim().split(ending)).filter(Boolean);
}
function storyLines(sentences) {
  const lines = [];
  for (const sentence of sentences) {
    let line = '';
    for (const word of sentence.split(/\s+/)) {
      if (line.length + word.length + 1 > 160 && line) { lines.push(line); line = ''; }
      line = line ? line + ' ' + word : word;
    }
    if (line) lines.push(line);
  }
  while (lines.length > 10) {
    let best = -1, size = 201;
    for (let i = 1; i < lines.length; i++) {
      const len = lines[i-1].length + lines[i].length + 1;
      if (len < size) { best = i; size = len; }
    }
    if (best < 0) break;
    lines.splice(best - 1, 2, lines[best-1] + ' ' + lines[best]);
  }
  return lines;
}
// 사진을 줄이면 가장 짧은 이웃 문장을 합친다. 사진 전환 후보는 문장 끝뿐이다.
function storySceneGroups(sentences, count) {
  const groups = [...sentences];
  while (groups.length > count) {
    let best = 0;
    for (let i = 1; i < groups.length - 1; i++) {
      if (groups[i].length + groups[i+1].length < groups[best].length + groups[best+1].length) best = i;
    }
    groups.splice(best, 2, groups[best] + ' ' + groups[best+1]);
  }
  return groups;
}
// 발음은 음성 요청에만 적용한다. 자막과 구간 계산에는 원래 대본을 사용한다.
function storyReadAloud(text, draft) {
  if (!draft?.pronunciations?.length) return text.replace(/(?<![A-Za-z0-9])GV\s*80(?![A-Za-z0-9])/gi, '지브이 팔공');
  const rules = draft.pronunciations.filter(r => r.written && r.reading)
    .slice().sort((a,b) => b.written.length - a.written.length);
  const defaults = '(?<![A-Za-z0-9])GV\\s*80(?![A-Za-z0-9])';
  const escaped = rules.map(r => r.written.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const terms = escaped.map((term,i) => {
    const written = rules[i].written;
    return (/^[A-Za-z0-9]/.test(written) ? '(?<![A-Za-z0-9])' : '') + term +
      (/[A-Za-z0-9]$/.test(written) ? '(?![A-Za-z0-9])' : '');
  });
  const pattern = new RegExp([...terms, defaults].join('|'), 'gi');
  return text.replace(pattern, match => rules.find(r => r.written.toLowerCase() === match.toLowerCase())?.reading || '지브이 팔공');
}
function storyRecordedLines(draft, outro) {
  const approved = draft.approved;
  const prefix = approved && (approved.voice+'@'+approved.speed+'|');
  if (!approved || !approved.canonical.startsWith(prefix) || approved.closing !== outro) return null;
  if (approved.sourceLines) return approved.sourceLines.join(' ') === AudioEngine.cleanNarration(draft.text) ? approved.sourceLines : null;
  const lines = approved.canonical.slice(prefix.length).split('\n');
  if (outro) lines.pop();
  return lines.join(' ') === AudioEngine.cleanNarration(draft.text) ? lines : null;
}
// 녹음에서 0.14초 이상 이어지는 쉼을 찾아 저장한다. 무음·균일한 파형은 기존 추정을 쓴다.
function storyRecordingPauses(buffer) {
  const samples=buffer.getChannelData(0), step=Math.max(1,Math.round(buffer.sampleRate*.02));
  const power=[];
  let peak=0;
  for(let i=0;i<samples.length;i+=step){
    let sum=0, n=0;
    for(let j=i;j<Math.min(i+step,samples.length);j+=4){sum+=samples[j]*samples[j];n++;}
    const value=Math.sqrt(sum/n);
    power.push(value); peak=Math.max(peak,value);
  }
  const pauses=[];
  if(!peak) return pauses;
  const threshold=peak*.045;
  for(let i=0;i<power.length;){
    if(power[i]>threshold){i++;continue;}
    const first=i;
    while(i<power.length && power[i]<=threshold)i++;
    if(i-first>=7) pauses.push({start:first*step/buffer.sampleRate,end:Math.min(buffer.duration,i*step/buffer.sampleRate)});
  }
  return pauses;
}
function storyPhraseWords(phrase,pauses,marks) {
  const texts=phrase.text.split(/\s+/);
  if(Array.isArray(marks) && marks.length===texts.length && marks.every((t,i)=>Number.isFinite(t) && t>=phrase.start && t<phrase.end && (!i || t>marks[i-1])))
    return texts.map((text,i)=>({text,start:marks[i],breath:i>0 && pauses.some(p=>Math.abs(p.end-marks[i])<.09)}));
  let start=phrase.start, end=phrase.end;
  for(const p of pauses){
    if(p.start<=start+.02 && p.end>start && p.end<end) start=p.end;
    if(p.end>=end-.02 && p.start<end && p.start>start) end=p.start;
  }
  const gaps=pauses.filter(p=>p.start>start && p.end<end);
  const speaking=end-start-gaps.reduce((n,p)=>n+p.end-p.start,0);
  const weight=texts.reduce((n,t)=>n+t.length,0);
  let offset=0;
  const words=texts.map(text=>{
    let at=start+speaking*offset/weight;
    for(const p of gaps) if(at>=p.start) at+=p.end-p.start;
    offset+=text.length;
    return {text,start:at};
  });
  // 가장 가까운 어절 시작을 실제 쉼 끝에 맞추되 붙여 읽을 표현은 보존한다.
  for(const p of gaps){
    let best=0, distance=.55;
    for(let i=1;i<words.length;i++){
      if(words[i].breath || words[i-1].start>=p.start || (words[i+1]?.start ?? end)<=p.end ||
          gCaptionPredicateLink(words[i-1].text,words[i].text)) continue;
      const gap=Math.min(Math.abs(words[i].start-p.start),Math.abs(words[i].start-p.end));
      if(gap<distance){best=i;distance=gap;}
    }
    if(best){words[best].start=p.end;words[best].breath=true;}
  }
  return words;
}
// 문장과 녹음은 그대로 두고, 긴 문장부터 추가 사진을 배치한다.
function storyPhotoSlots(scenes, count, wordTimes, previous) {
  if (!scenes.length) return [];
  let allocation = scenes.map(()=>1);
  const reuse = previous?.length === scenes.length && previous.every(n=>Number.isInteger(n) && n>0)
    && previous.reduce((sum,n)=>sum+n,0)===count;
  if (reuse) allocation = previous;
  else for(let n=scenes.length;n<count;n++) {
    let longest=0;
    const span=i=>(scenes[i].end-scenes[i].start)/allocation[i];
    for(let i=1;i<scenes.length;i++) if(span(i)>span(longest)) longest=i;
    allocation[longest]++;
  }
  const slots=[];
  scenes.forEach((scene,index)=>{
    const size=allocation[index], span=(scene.end-scene.start)/size;
    const landmarks=wordTimes.filter(w=>w.start>scene.start && w.start<scene.end);
    let start=scene.start;
    for(let j=1;j<=size;j++){
      let end=scene.end;
      if(j<size){
        const target=scene.start+span*j;
        const nearby=landmarks.filter(w=>Math.abs(w.start-target)<span*.35);
        const score=w=>Math.abs(w.start-target)-(w.breath ? span*.25 : 0);
        const natural=nearby.filter(w=>!w.linked);
        end=natural.reduce((best,w)=>!best || score(w)<score(best)?w:best,null)?.start ?? target;
      }
      slots.push({scene:index,start,end});
      start=end;
    }
  });
  return slots;
}
function storyBuild(draft) {
  const sentences = storySentences(draft.text);
  const outro = AudioEngine.getCutNarration(getTargetCutCount());
  const lines = storyRecordedLines(draft, outro) || draft.voiceLines || storyLines(sentences);
  const readingLines = lines.map(line => storyReadAloud(line, draft));
  const spoken = outro ? [...readingLines, outro] : readingLines;
  const key = AudioEngine.scriptKeyFor(spoken);
  const master = AudioEngine.scriptMasters.get(key);
  const saved = draft.approved?.canonical === key ? draft.approved : null;
  const times = saved?.sourceBounds || master?.bounds;
  const total = master?.full.duration || saved?.total || draft.writtenFor || BASE_DURATION;
  const weight = s => Math.max(1, s.replace(/\s/g, '').length);
  const sum = spoken.reduce((n,s) => n + weight(s), 0) || 1;
  let elapsed = 0;
  const phrases = spoken.map((text,i) => {
    const start = times ? (i ? times[i] : 0) : elapsed;
    elapsed += total * weight(text) / sum;
    const end = times ? (i === spoken.length-1 ? total : times[i+1]) : elapsed;
    return {text:lines[i] ?? text,start,end};
  });
  const pauses=master ? (master.pauses ||= storyRecordingPauses(master.full)) : saved?.pauses || [];
  const recordingMarks=master?.wordMarks || saved?.wordMarks;
  const marks=recordingMarks?.map((times,i)=>lines[i] && lines[i]!==spoken[i] ? null : times);
  const words=phrases.slice(0,lines.length).flatMap((phrase,i)=>storyPhraseWords(phrase,pauses,marks?.[i]));
  words.forEach((w,i)=>{w.linked=i>0 && gCaptionPredicateLink(words[i-1].text,w.text);});
  let wordIndex=0;
  const sentenceCues=sentences.flatMap(sentence=>{
    const size=sentence.split(/\s+/).length;
    const part=words.slice(wordIndex,wordIndex+size);
    wordIndex+=size;
    return storyCaptionCues(part.map(w=>({text:w.text,time:w.start,breath:w.breath})),part[0]?.start);
  });
  const end = phrases[lines.length-1]?.end || 0;
  const suggested = Math.min(10, sentences.length);
  const requested = draft.manualCount || draft.approved ? Number(draft.count) : suggested;
  const count = Math.max(1, Math.min(10, Math.round(requested) || 1));
  const groups = storySceneGroups(sentences, count);
  // 음성 요청은 긴 문장을 나누거나 짧은 문장을 묶을 수 있다. 녹음 구간과
  // 대본을 같은 글자 위치로 연결해 전송 단위가 사진 경계가 되지 않게 한다.
  let phraseIndex = 0, phraseOffset = 0, offset = 0, start = 0, nextWord=0;
  const scenes = groups.map((text, i) => {
    offset += weight(text);
    while (phraseIndex < lines.length-1 && offset > phraseOffset + weight(lines[phraseIndex])) {
      phraseOffset += weight(lines[phraseIndex++]);
    }
    const phrase = phrases[phraseIndex];
    const size = weight(phrase.text);
    nextWord+=text.split(/\s+/).length;
    const finish = i === groups.length-1 ? end : offset === phraseOffset + size ? phrase.end :
      words[nextWord]?.start ?? (phrase.start + (phrase.end-phrase.start) * (offset-phraseOffset) / size);
    const scene = {text, start, end:finish};
    start = finish;
    return scene;
  });
  const slots=storyPhotoSlots(scenes,count,words,draft.approved?.photosPerScene);
  return {key,master,spoken,sourceLines:lines,phrases,scenes,slots,sentenceCues,pauses,wordMarks:marks,suggested,end,total,outro,wordTimes:words.map((w,i)=>({...w,end:words[i+1]?.start ?? end}))};
}
function storyValidApproval() {
  const d=storyDraft(), a=d?.approved;
  return !!a && !d.needsPronunciationReview && a.voice===AudioEngine.ttsVoice && a.speed===AudioEngine.ttsSpeed &&
    a.closing===AudioEngine.getCutNarration(getTargetCutCount()) && a.transcript===(campaign.ttsLines || []).slice(0,getTargetCutCount()).join('\n');
}
// 같은 주제에서 길이별로 사용자가 수정한 대본과 녹음 승인을 보관합니다.
function storySaveVersion(d) {
  if (!d.versionGroup) d.versionGroup=crypto.getRandomValues(new Uint32Array(2)).join('-');
  const state=storyState();
  if(state.versionGroup!==d.versionGroup){state.versions=new Map();state.versionGroup=d.versionGroup;}
  const versions=state.versions ||= new Map();
  versions.set(d.writtenFor, {draft:structuredClone(d), captions:[...campaign.cutCaptions],
    narration:[...campaign.ttsLines], scenes:structuredClone(campaign.scenePlan||[]), cuts:getTargetCutCount()});
}
function storyTargetChanged() {
  const d=storyDraft();
  storyStop();
  const state=storyState();
  if (d.writtenFor!==BASE_DURATION) storySaveVersion(d);
  const saved=state.versionGroup===d.versionGroup ? state.versions?.get(BASE_DURATION) : null;
  if(saved && d.writtenFor!==BASE_DURATION){
    campaign.scriptReview=structuredClone(saved.draft); campaign.cutCaptions=[...saved.captions];
    campaign.ttsLines=[...saved.narration]; campaign.scenePlan=structuredClone(saved.scenes);
    campaign.cutCountOverride=saved.cuts; applyVideoDurations();
  }
  state.message='';
  storyRender();
  saveAiScriptPrefs();
}
function storyRender() {
  storyShowVoiceResult();
  const panel=storyById('storyReview');
  if (!panel) return;
  const d=storyDraft(), state=storyState(), loading=!!window.__arScriptGenerating;
  panel.classList.toggle('hidden', !d || loading);
  storyById('storyMoveLabel')?.classList.toggle('hidden', !d?.approved);
  storyById('scriptCutsPanel')?.classList.toggle('hidden', !!d || loading);
  const durEl=storyById('storyDuration');
  if (durEl) durEl.value=Math.round(BASE_DURATION);
  if (!d || loading) return;
  const p=storyBuild(d), field=storyById('storyText');
  if (field.value!==d.text) field.value=d.text;
  const readings = storyById('storyReadings');
  readings.replaceChildren();
  for (const {written, reading} of d.pronunciations || []) {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn-secondary';
    remove.textContent = written + ' → ' + reading + ' ×';
    remove.setAttribute('aria-label', written + ' 발음 설정 삭제');
    remove.addEventListener('click', () => storySetReading(written, ''));
    readings.append(remove);
  }
  const suggested=p.suggested;
  storyById('storyTarget').textContent=(p.master || d.approved?.canonical===p.key ? '녹음 ' : '예상 ')+Number(p.total.toFixed(1))+'초';
  storyById('storyRecommend').textContent=suggested ? '권장 '+suggested+'장 · 최대 10장' : '대본을 입력해 주세요';
  storyById('storyPhotoCount').value=p.slots.length || (d.manualCount ? d.count : 1);
  storyById('storyPhotoCount').max=10;
  storyById('storyLess').disabled=p.slots.length<=1;
  storyById('storyMore').disabled=!p.scenes.length || p.slots.length>=10;
  const bar=storyById('scriptDurRewriteBar');
  bar.classList.toggle('hidden',d.writtenFor===BASE_DURATION);
  if (d.writtenFor!==BASE_DURATION) {
    storyById('scriptDurRewriteText').textContent=d.writtenFor+'초 대본을 보관 중이에요.';
    bar.querySelector('button').textContent=BASE_DURATION+'초용 대본 작성하기';
  }
  const rows=storyById('storyIntervals');
  rows.replaceChildren();
  const timing=n=>Number(n.toFixed(1))+'초';
  const range=(start,end)=>Number(start.toFixed(1))+'–'+timing(end);
  function addScene(label,start,end,copy) {
    const row=document.createElement('li');
    const meta=document.createElement('div');
    meta.className='story-scene-meta';
    const name=document.createElement('span');
    name.textContent=label;
    const time=document.createElement('span');
    time.textContent=range(start,end);
    meta.append(name,time);
    const line=document.createElement('p');
    line.textContent=copy;
    row.append(meta,line);
    rows.append(row);
  }
  p.scenes.forEach((scene,i)=>{
    const first=p.slots.findIndex(slot=>slot.scene===i)+1;
    const last=first+p.slots.filter(slot=>slot.scene===i).length-1;
    const number=n=>String(n).padStart(2,'0');
    const label=first===last ? number(first) : number(first)+'–'+number(last);
    addScene('사진 '+label,scene.start,scene.end,scene.text);
  });
  if (p.outro && p.scenes.length) addScene('엔딩',p.end,p.total,p.outro);
  const seconds=storyById('storySeconds'); seconds.replaceChildren();
  if (p.scenes.length) for(let t=0;t<Math.ceil(p.total);t++) {
    const active=p.wordTimes.filter(s=>s.start<t+1 && s.end>t);
    if(p.outro && t+1>p.end)active.push({text:p.outro});
    const row=document.createElement('li');
    const time=document.createElement('span');
    time.textContent=range(t,Math.min(p.total,t+1));
    const line=document.createElement('span');
    line.textContent=active.map(s=>s.text).join(' ');
    row.append(time,line);
    seconds.append(row);
  }
  const heard=state.reviewed===p.key && !!p.master;
  storyById('storyConfirm').disabled=!heard || state.busy || !p.scenes.length;
  storyById('storyListen').disabled=state.busy || !p.scenes.length;
  storyById('storyListen').textContent=state.busy?'음성 준비 중…':state.player?'듣기 멈추기':p.master?'다시 듣기':'음성 만들고 듣기';
  const hints=[];
  if(d.approved && p.scenes.map(s=>s.text).join('\n')!==d.approved.transcript.split('\n').filter(Boolean).join('\n')) hints.push('음성을 듣고 사진 배치를 확인하면 새 문장 구간을 적용해요.');
  storyById('storyStatus').textContent=[state.message,...hints].filter(Boolean).join(' · ');
}
// 성우 목록의 '적용'은 예문 미리듣기와 별개로 현재 대본 전체를 녹음한다.
function storyShowVoiceResult() {
  const box=storyById('storyVoiceResult');
  if (!box) return;
  const state=storyState(), job=state.voiceSelection;
  const visible=job && job.draft===storyDraft() && job.text===job.draft.text &&
    job.voice===AudioEngine.ttsVoice && job.speed===AudioEngine.ttsSpeed;
  box.hidden=!visible;
  if (!visible) return;
  storyById('storyVoiceMessage').textContent=job.message;
  const action=storyById('storyVoiceAction');
  action.hidden=job.pending || job.voice==='off';
  action.textContent=job.failed?'다시 만들기':state.player?'듣기 멈추기':'다시 듣기';
  storyById('storyVoicePhotos').hidden=job.pending || job.failed || job.voice==='off' || !state.reviewed;
}
function storyApplySelectedVoice() {
  if(!storyDraft() && storySupported() && !window.__arScriptGenerating && campaign.ttsLines?.some(line=>line?.trim())) storyBegin();
  const d=storyDraft(), state=storyState();
  if(!d?.text.trim()) return false;
  storyStop();
  arResetAndRebuildNarration();
  if(!storyValidApproval()) {arPendingExport=null; window.lastRecordedVideoBlob=null;}
  const job={draft:d,text:d.text,voice:AudioEngine.ttsVoice,speed:AudioEngine.ttsSpeed,pending:false,failed:false};
  state.voiceSelection=job;
  if(job.voice==='off'){
    job.message='나레이션을 껐어요.'; storyRender(); return true;
  }
  job.pending=true;
  job.message='선택한 성우로 대본 전체를 녹음하고 있어요…';
  storyListen({voiceJob:job});
  return true;
}
async function storyListen({voiceJob=null}={}) {
  const d=storyDraft(), state=storyState();
  if (!d || state.busy) return;
  if (state.player) {storyStop(); storyRender(); return;}
  if(!voiceJob) storyStop();
  arPauseForStudioEdit();
  const token=state.request, original=d.text;
  state.busy=true; state.message=''; storyRender();
  const current=()=>token===state.request && storyDraft()===d && d.text===original && (!voiceJob || state.voiceSelection===voiceJob);
  try {
    const ctx=AudioEngine.ensureContext(); if (!ctx) throw Error('음성 재생을 지원하는 브라우저에서 열어 주세요.');
    await ctx.resume();
    if (AudioEngine.defaultVoicePending || AudioEngine.voiceListRequest) await AudioEngine.loadVoiceList();
    if (!current()) return;
    if (AudioEngine.ttsVoice==='off') throw Error('사운드에서 성우를 먼저 골라 주세요.');
    if(d.approved) await storyRestoreAudio(d);
    if(!current())return;
    const p=storyBuild(d);
    if(!p.scenes.length || p.spoken.length>12 || (!p.master && p.spoken.some(s=>s.length>200))) throw Error('긴 문장에 마침표나 띄어쓰기를 넣어 주세요.');
    if(!p.master) {
      if (!arRequireAiAccess()) throw Error(arAiAccessNotice());
      await AudioEngine.fetchScriptNarration(p.spoken);
    }
    if (!current() || storyBuild(d).key!==p.key) return;
    const master=AudioEngine.scriptMasters.get(p.key);
    if(!master || !master.full.duration || master.bounds.length!==p.spoken.length+1) throw Error('음성 시간을 확인할 수 없어요. 다시 들어 주세요.');
    // 미리보기 재생과 동일한 캐시 버퍼를 공유해 중복 생성 없이 바로 재생되게 연결
    AudioEngine.masterWantKey = p.key;
    AudioEngine.useScriptMaster(p.key);
    if(voiceJob){
      if(d.approved && !storyValidApproval()) storyPlace(d,storyBuild(d),{retime:true});
      else if(storyValidApproval()) { AudioEngine.masterWantKey=d.approved.key; AudioEngine.useScriptMaster(d.approved.key); }
      state.reviewed=p.key;
      voiceJob.message=(d.approved?'선택한 성우의 음성을 적용했어요':'대본을 듣고 사진 배치를 확인해 주세요')+' · '+Number(master.full.duration.toFixed(1))+'초';
    }
    const player=ctx.createBufferSource(); player.buffer=master.full; player.connect(ctx.destination);
    player.onended=()=>{if(state.player===player){player.disconnect(); state.player=null; storyRender();}};
    player.start(); state.player=player; state.reviewed=p.key;
  } catch (e) { if(current()) state.message=/[가-힣]/.test(e.message)?e.message:'음성을 준비하지 못했어요. 다시 시도해 주세요.'; }
  finally { if(current()){state.busy=false; if(voiceJob){voiceJob.pending=false; if(state.message){voiceJob.failed=true; voiceJob.message=state.message;}} storyRender();} }
}
function storyPlaybackKey(lines,outro) {
  const spoken = lines.map(line => storyReadAloud(line,storyDraft()));
  return AudioEngine.scriptKeyFor(outro?[...spoken,outro]:spoken);
}
// 음성은 문장 전체로 재생한다. 자막은 녹음 구간에 속한 낱말을 한 번씩만 표시한다.
// 긴 자막은 앞 화면을 글자 수대로 채우지 않고, 가까운 구절 끝에서 다음 화면으로 넘긴다.
function storyCaptionCues(words,start) {
  const cues=[];
  const groups=[];
  for(let i=0;i<words.length;i++){
    const word=words[i];
    let text=word.text;
    while(i+1<words.length && gCaptionPredicateLink(words[i].text,words[i+1].text)) text+=' '+words[++i].text;
    groups.push({text,time:word.time,breath:word.breath});
  }
  for(let i=0;i<groups.length;){
    let stop=i+1, length=groups[i].text.length, clause=0;
    while(stop<groups.length){
      const previous=groups[stop-1].text;
      if(length>=10 && groups[stop].breath) break;
      if(length>=12 && /[.!?。！？,，]$/.test(previous)) break;
      if(length>=10 && gCaptionPhraseEnd(previous)) clause=stop;
      const nextLength=length+1+groups[stop].text.length;
      if(nextLength>29){ if(clause>i) stop=clause; break; }
      length=nextLength;
      stop++;
    }
    cues.push({start:i ? groups[i].time : start,text:groups.slice(i,stop).map(w=>w.text).join(' ')});
    i=stop;
  }
  return cues;
}
function storyCaptionTrack(legacy = false) {
  const draft = storyDraft();
  const a = draft?.approved;
  if (!a?.photosPerScene || campaign.noDefaultCaptions) return null;
  const state = storyState();
  const cached = state.captionTrack;
  if (!legacy && cached?.approval === a && cached.bounds === a.bounds) return cached.slots;
  const size = a.photosPerScene.reduce((n,k)=>n+k,0);
  const narration = a.transcript.split('\n');
  if (!size || size !== narration.length || a.bounds.length < size+1 ||
      !a.photosPerScene.every(k=>Number.isInteger(k) && k>=1)) return null;
  const sentences = narration.filter(Boolean);
  if (sentences.length !== a.photosPerScene.length) return null;
  const strip = s => s.replace(/\s+/g,'');
  const prefix = a.voice+'@'+a.speed+'|';
  const recorded = a.sourceLines || (a.canonical?.startsWith(prefix) ? a.canonical.slice(prefix.length).split('\n') : []);
  if (!a.sourceLines && a.closing) recorded.pop();
  const precise = a.sourceBounds?.length >= recorded.length+1 &&
    strip(recorded.join(' ')) === strip(sentences.join(' '));
  // 경계는 문장 녹음에서 받고, 문장 안에서만 낱말 길이로 보간한다.
  const anchors = [];
  let length=0;
  if (precise) recorded.forEach((line,i)=>{
    length+=strip(line).length;
    anchors.push({offset:length,time:a.sourceBounds[i+1]});
  });
  let slotIndex=0, offset=0, anchor=0;
  const slots=[];
  for (const [group,sentence] of sentences.entries()) {
    const count=a.photosPerScene[group], start=a.bounds[slotIndex], end=a.bounds[slotIndex+count];
    const groupOffset=offset, weight=strip(sentence).length;
    const words=sentence.trim().split(/\s+/).map(text=>{
      while(anchor<anchors.length-1 && offset>=anchors[anchor].offset) anchor++;
      const left=anchors[anchor-1], right=anchors[anchor];
      const time=right ? (left?.time || 0)+(right.time-(left?.time || 0))*
        (offset-(left?.offset || 0))/Math.max(1,right.offset-(left?.offset || 0))
        : start+(end-start)*(offset-groupOffset)/Math.max(1,weight);
      offset+=text.length;
      return {text,time};
    });
    let first=0;
    for(let j=0;j<count;j++){
      const stop=a.bounds[slotIndex+j+1];
      let last=first;
      while(last<words.length && (j===count-1 || words[last].time<stop-.001)) last++;
      if(words.length>=count) {
        const limit=words.length-(count-j-1);
        last=Math.min(limit,Math.max(first+1,last));
        if(j<count-1) {
          // '맞춰 | 운동 강도를'처럼 가까운 구절 경계가 있으면 명사구를 한 화면에 둔다.
          let distance=Math.min(.85,(stop-a.bounds[slotIndex+j])*.35);
          for(let k=Math.max(first+1,last-2),to=Math.min(limit,last+2,words.length-1);k<=to;k++){
            const gap=Math.abs(words[k].time-stop);
            if(gap<=distance && /(?:[,.!?，。！？]|맞춰|따라|위해|통해|하며|지만|면서|니까|하면)$/.test(words[k-1].text)){
              distance=gap; last=k;
            }
          }
        }
      }
      // 예전 프로젝트의 자동 자막만 식별할 때는 당시 사진 경계를 사용한다.
      if(!legacy && j<count-1 && last>first && last<words.length && words.length>=count) {
        const linked=k=>gCaptionPredicateLink(words[k-1].text,words[k].text);
        if(linked(last)){
          const limit=words.length-(count-j-1);
          let best=last, cost=Infinity;
          for(let k=Math.max(first+1,last-4);k<=Math.min(limit,last+4);k++){
            if(linked(k)) continue;
            const gap=Math.abs(words[k].time-stop);
            const score=gap+(gCaptionPhraseEnd(words[k-1].text)?0:.65);
            if(score<cost){best=k; cost=score;}
          }
          last=best;
        }
      }
      const part=words.slice(first,last);
      const cues=legacy ? [] : storyCaptionCues(part,a.bounds[slotIndex+j]);
      slots.push({original:sentence,caption:part.map(w=>w.text).join(' ') || ' ',cues});
      first=last;
    }
    slotIndex+=count;
  }
  if(!legacy) state.captionTrack={approval:a,bounds:a.bounds,slots};
  return slots;
}
function storySyncPhotoCaptions() {
  const slots=storyCaptionTrack(), a=storyDraft()?.approved;
  if (!slots || a.captionTimingVersion===2 || !Array.isArray(campaign.cutCaptions) || campaign.cutCaptions.length<slots.length) return slots;
  const previous=a.captionTimingVersion===1 ? storyCaptionTrack(true) : null;
  slots.forEach((slot,i)=>{
    const automatic=previous ? previous[i].caption : slot.original;
    if(campaign.cutCaptions[i]===automatic) campaign.cutCaptions[i]=slot.caption;
  });
  a.captionTimingVersion=2;
  return slots;
}
function storyFrameCaption(index,time) {
  const slot=storySyncPhotoCaptions()?.[index];
  if (!slot || campaign.cutCaptions[index]!==slot.caption) return null;
  const cues=storyDraft().approved.sentenceCues;
  if(cues?.length) {
    for(let i=cues.length-1;i>=0;i--) if(cues[i].start<=time) return cues[i].text;
    return ' ';
  }
  if(slot.cues.length<2) return null;
  for (let i=slot.cues.length-1;i>0;i--) if(slot.cues[i].start<=time) return slot.cues[i].text;
  return slot.cues[0].text;
}
function storySlotText({scenes, slots}) {
  const captions=slots.map(slot=>scenes[slot.scene].text);
  const lines=slots.map((slot,i)=>slot.scene===slots[i-1]?.scene ? '' : captions[i]);
  return {captions,lines};
}
function storySyncDraftPhotoSlots(d) {
  const plan=storyBuild(d);
  const {slots,wordTimes}=plan;
  if (!slots.length) return;
  const {lines,captions}=storySlotText(plan);
  if (campaign.cutCountOverride===slots.length && campaign.cutCaptions?.length===slots.length &&
      lines.join('\n')===campaign.ttsLines?.join('\n')) return;
  campaign.cutCountOverride=slots.length;
  campaign.ttsLines=lines;
  campaign.cutCaptions=slots.map((slot,i)=>{
    if(slot.scene!==slots[i-1]?.scene && slot.scene!==slots[i+1]?.scene) return captions[i];
    return wordTimes.filter(w=>w.start>=slot.start && w.start<slot.end).map(w=>w.text).join(' ');
  });
  AudioEngine.ttsDirty=true;
  applyVideoDurations();
}
function storyPlace(d,p,{retime=false}={}) {
  const prior=d.approved;
  const keepLayout=retime && prior && prior.transcript===campaign.ttsLines.slice(0,getTargetCutCount()).join('\n') &&
    prior.lengths.length===p.slots.length;
  const oldTrack=keepLayout ? storySyncPhotoCaptions() : null;
  const editedCaptions=oldTrack?.map((slot,i)=>campaign.cutCaptions[i]!==slot.caption ? campaign.cutCaptions[i] : null);
  const scenes=p.scenes, slots=p.slots;
  const {lines,captions}=storySlotText(p);
  const photosPerScene=scenes.map((_,i)=>slots.filter(slot=>slot.scene===i).length);
  const bounds=[0,...slots.map(s=>s.end)];
  if(p.outro) bounds.push(p.total);
  const key=storyPlaybackKey(lines,p.outro);
  campaign.cutCountOverride=slots.length;
  campaign.ttsLines=lines; campaign.cutCaptions=captions; campaign.cutLenScale=[];
  campaign.scenePlan=(campaign.scenePlan||[]).slice(0,slots.length);
  const photos=campaign.uploadedPhotos||[];
  d.count=slots.length;
  d.approved={key, canonical:p.key, voice:AudioEngine.ttsVoice,speed:AudioEngine.ttsSpeed,closing:p.outro,transcript:lines.join('\n'),
    sourceLines:p.sourceLines, photosPerScene, bounds, sourceBounds:[...p.phrases.map(s=>s.start),p.total], sentenceCues:p.sentenceCues,pauses:p.pauses,wordMarks:p.wordMarks,
    recordingId:crypto.getRandomValues(new Uint32Array(4)).join('-'), total:p.total,outro:p.total-p.end,lengths:slots.map(s=>s.end-s.start)};
  delete d.needsPronunciationReview;
  storySyncPhotoCaptions();
  storySaveAudio(d,p.master);
  if(editedCaptions) editedCaptions.forEach((caption,i)=>{if(caption!=null)campaign.cutCaptions[i]=caption;});
  if(!keepLayout) arMatchPhotosToCaptions();
  for(let i=0;!keepLayout && i<slots.length;i++) {
    const plan=campaign.scenePlan[i]||={cut:i+1};
    if(photos.length && (!plan.photoManual || !photos[plan.photoIdx])) plan.photoIdx=arDefaultCutPhotoIndex(i,photos.length,slots.length);
  }
  AudioEngine.scriptMasters.set(key,{...p.master,bounds});
  AudioEngine.masterWantKey=key; AudioEngine.useScriptMaster(key);
  arPendingExport=null; window.lastRecordedVideoBlob=null;
  applyVideoDurations(); syncDynamicCutCountAndPhotos(); saveAiScriptPrefs();
  storyById('cutMediaCardsContainer')?.dispatchEvent(new Event('change',{bubbles:true}));
}
function storyConfirm() {
  const d=storyDraft(); if(!d)return;
  const p=storyBuild(d);
  if (!p.master || storyState().reviewed!==p.key || !p.scenes.length) return;
  const alreadyApplied=storyState().voiceSelection?.draft===d && storyValidApproval() && d.approved.canonical===p.key;
  storyStop();
  if(!alreadyApplied) storyPlace(d,p,{retime:!!d.needsPronunciationReview});
  storyRender(); switchStudioTab('photo');
}
function storyMovePhoto(from,to) {
  const photos=campaign.uploadedPhotos||[], n=getTargetCutCount();
  if(!photos.length || from===to) return;
  const indices=Array.from({length:n},(_,i)=>campaign.scenePlan[i]?.photoIdx ?? arDefaultCutPhotoIndex(i,photos.length,n));
  indices.splice(to,0,indices.splice(from,1)[0]);
  indices.forEach((idx,i)=>Object.assign(campaign.scenePlan[i]||={}, {photoIdx:idx,photoManual:true}));
  arPendingExport=null; window.lastRecordedVideoBlob=null;
  syncDynamicCutCountAndPhotos(); saveAiScriptPrefs();
  storyById('cutMediaCardsContainer')?.dispatchEvent(new Event('change',{bubbles:true}));
}
async function storyCount(value) {
  const d=storyDraft(); if (!d || !Number.isFinite(value))return;
  const next=Math.max(1,Math.min(10,Math.round(value)));
  const state=storyState();
  const revision=state.countRevision=(state.countRevision || 0)+1;
  if(d.approved && !AudioEngine.scriptMasters.has(d.approved.canonical)) {
    await storyRestoreAudio(d); if (storyDraft()!==d || revision!==state.countRevision)return;
  }
  d.count=next; d.manualCount=true;
  const p=storyBuild(d);
  if(storyValidApproval() && p.master) storyPlace(d,p);
  else if(d.approved && d.approved.lengths.length!==p.slots.length) delete d.approved;
  storyRender(); saveAiScriptPrefs();
}
function storySetReading(written, reading) {
  const draft = storyDraft();
  if (!draft || !written) return;
  const rules = (draft.pronunciations || []).filter(rule => rule.written.toLowerCase() !== written.toLowerCase());
  if (reading) rules.push({written, reading});
  draft.pronunciations = rules;
  storyStop();
  storyState().voiceSelection = null;
  storyState().reviewed = '';
  storyState().message = '발음을 반영했어요. 음성을 다시 만들어 들어 보세요.';
  draft.needsPronunciationReview = true;
  arPendingExport = null;
  window.lastRecordedVideoBlob = null;
  arResetAndRebuildNarration();
  storyRender();
  saveAiScriptPrefs();
}
(function bindStoryReview(){
  storyById('storySaveReading').addEventListener('click', () => {
    const written = storyById('storyWritten'), reading = storyById('storyReading');
    if (!written.value.trim()) { written.focus(); return; }
    if (!reading.value.trim()) { reading.focus(); return; }
    storySetReading(written.value.trim(), reading.value.trim());
    written.value = reading.value = '';
  });
  const field=storyById('storyText'); if(!field)return;
  field.addEventListener('input',()=>{const d=storyDraft(); if(!d)return; storyStop(); storyState().reviewed=''; storyState().message=''; const invalidate=!!d.approved || !!AudioEngine.masterBuffer; d.text=field.value; delete d.approved; delete d.voiceLines; if(invalidate) arResetAndRebuildNarration(); storyRender(); saveAiScriptPrefs();});
  storyById('storyPhotoCount').addEventListener('change',e=>storyCount(Number(e.target.value)));
  const durEl=storyById('storyDuration');
  if (durEl) {
    durEl.value=Math.round(BASE_DURATION);
    durEl.addEventListener('change', e=>setVideoTotalDuration(Math.round(Number(e.target.value))));
  }
  if (typeof arSyncAllDurationControls === 'function') arSyncAllDurationControls(BASE_DURATION);
  storyById('storyLess').addEventListener('click',()=>storyCount(Number(storyById('storyPhotoCount').value)-1));
  storyById('storyMore').addEventListener('click',()=>storyCount(Number(storyById('storyPhotoCount').value)+1));
  storyById('storyListen').addEventListener('click',storyListen);
  storyById('storyConfirm').addEventListener('click',storyConfirm);
  storyById('storyVoicePhotos').addEventListener('click',storyConfirm);
  storyById('storyVoiceAction').addEventListener('click',()=>{
    if(storyState().player){storyStop();storyRender();} else storyApplySelectedVoice();
  });
})();

function storyAudioStore(action,value) {
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('autoreels-reviewed-narration',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('latest');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction('latest', action==='get'?'readonly':'readwrite');
      const store=tx.objectStore('latest'), owner=String(window.AR_SERVER?.me?.user?.id || 'guest');
      const request=action==='get'?store.get(owner):store.put(value,owner);
      tx.oncomplete=()=>{db.close();resolve(request.result);};
      tx.onabort=tx.onerror=()=>{db.close();reject(tx.error);};
    };
  });
}
function storySaveAudio(d,master) {
  const buffer=master.full;
  const data={id:d.approved.recordingId,rate:buffer.sampleRate,peak:master.peak,bounds:d.approved.sourceBounds,
    channels:Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i).slice())};
  storyAudioStore('put',data).catch(()=>{});
}
async function storyRestoreAudio(d) {
  const a=d?.approved;
  if (!a || storyDraft()!==d) return false;
  if (AudioEngine.scriptMasters.has(a.key) && AudioEngine.scriptMasters.has(a.canonical)) return true;
  const data=await storyAudioStore('get').catch(()=>null);
  if (!data || data.id!==a.recordingId || d.approved!==a || storyDraft()!==d) return false;
  const ctx=AudioEngine.ensureContext();
  const full=ctx.createBuffer(data.channels.length,data.channels[0].length,data.rate);
  data.channels.forEach((samples,i)=>full.copyToChannel(samples,i));
  AudioEngine.scriptMasters.set(a.canonical,{full,peak:data.peak,bounds:data.bounds});
  AudioEngine.scriptMasters.set(a.key,{full,peak:data.peak,bounds:a.bounds});
  return true;
}
// 현재 편집 세션에서 직접 옮긴 컷은 확인한 녹음의 같은 샘플 구간을 함께 옮깁니다.
// 한 문장에 여러 사진이 있는 경우, 전체 컷 이동은 문장 단위로 처리한다.
function storyCutMoveOrder(i,j,n) {
  const counts=storyDraft()?.approved?.photosPerScene;
  const order=Array.from({length:n},(_,k)=>k);
  if (!counts?.some(count=>count>1) || counts.reduce((sum,k)=>sum+k,0)!==n) {
    order.splice(j,0,order.splice(i,1)[0]);
    return order;
  }
  let start=0;
  const groups=counts.map(count=>{ const group=order.slice(start,start+count); start+=count; return group; });
  const from=groups.findIndex(group=>group.includes(i)), to=groups.findIndex(group=>group.includes(j));
  if(from===to) return null;
  groups.splice(to,0,groups.splice(from,1)[0]);
  return groups.flat();
}
function storyReorderAudio(order) {
  const d=storyDraft(), a=d?.approved;
  if(!a) return;
  const old=AudioEngine.scriptMasters.get(a.key);
  if(!old) {
    delete d.approved; d.text=campaign.ttsLines.join('\n');
    storyState().message='컷 순서가 바뀌었어요. 새 순서로 음성을 확인해 주세요.'; return;
  }
  const n=a.lengths.length, indices=[...order];
  if(a.outro>0)indices.push(n);
  const src=old.full, ctx=AudioEngine.ensureContext();
  const full=ctx.createBuffer(src.numberOfChannels,src.length,src.sampleRate);
  const bounds=[0]; let dst=0;
  for(const idx of indices) {
    const start=Math.round(a.bounds[idx]*src.sampleRate);
    const end=Math.min(src.length,Math.round(a.bounds[idx+1]*src.sampleRate));
    for(let c=0;c<src.numberOfChannels;c++) full.copyToChannel(src.getChannelData(c).subarray(start,end),c,dst);
    dst+=end-start; bounds.push(dst/src.sampleRate);
  }
  const reordered=campaign.ttsLines.slice(0,n);
  d.voiceLines=reordered.filter(Boolean); d.text=d.voiceLines.join('\n');
  const readingLines=d.voiceLines.map(line=>storyReadAloud(line,d));
  const spoken=a.closing?[...readingLines,a.closing]:readingLines;
  const canonical=AudioEngine.scriptKeyFor(spoken), key=storyPlaybackKey(reordered,a.closing);
  const groups=reordered.flatMap((line,k)=>line?[k]:[]);
  const sourceBounds=groups.map(k=>bounds[k]);
  if(a.outro>0) sourceBounds.push(bounds[n]);
  sourceBounds.push(full.duration);
  const photosPerScene=groups.map((k,i)=>(groups[i+1]??n)-k);
  // 확인된 어절의 시각도 문장 녹음과 같은 거리만큼 옮긴다.
  const oldLines=a.sourceLines ? [...a.sourceLines,...(a.closing?[a.closing]:[])] : a.canonical.slice((a.voice+'@'+a.speed+'|').length).split('\n');
  const marks=oldLines.flatMap((line,i)=>a.wordMarks?.[i] ?? line.split(/\s+/).map(()=>null));
  let firstWord=0;
  const previous=a.transcript.split('\n').map(line=>{
    const size=line ? line.split(/\s+/).length : 0;
    firstWord+=size;
    return marks.slice(firstWord-size,firstWord);
  });
  if(a.closing) previous.push(marks.slice(firstWord));
  const wordMarks=indices.flatMap((idx,i)=>{
    const group=previous[idx];
    if(!group?.length) return [];
    return [group.every(Number.isFinite) ? group.map(t=>bounds[i]+Math.max(0,t-a.bounds[idx])) : null];
  });
  const master={full,peak:old.peak,bounds:sourceBounds,wordMarks};
  a.wordMarks=wordMarks;
  delete a.pauses;
  Object.assign(a,{key,canonical,sourceLines:d.voiceLines,transcript:reordered.join('\n'),bounds,sourceBounds,photosPerScene,
    recordingId:crypto.getRandomValues(new Uint32Array(4)).join('-'),
    lengths:bounds.slice(1,n+1).map((t,k)=>t-bounds[k])});
  AudioEngine.scriptMasters.set(canonical,master);
  AudioEngine.scriptMasters.set(key,{...master,bounds});
  if(a.sentenceCues){
    const timing=storyBuild(d);
    a.sentenceCues=timing.sentenceCues;
    a.pauses=timing.pauses;
  }
  storySaveAudio(d,master); storyState().reviewed=canonical;
}
