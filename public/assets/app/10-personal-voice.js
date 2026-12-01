// Fish Audio는 녹음과 같은 내용의 문장을 함께 받아 내레이션을 합성합니다.
function arPersonalPreviewUrl(id) {
  const text = '반갑습니다. 지금 들으시는 건 제 목소리로 읽은 새 문장이에요. 오늘의 이야기를 시작할게요.';
  return '/api/tts?' + new URLSearchParams({provider:'fish',ref:id,text,speed:'1.1'});
}

async function arPersonalWav(blob) {
  const context = new OfflineAudioContext(1,1,16000);
  const audio = await context.decodeAudioData(await blob.arrayBuffer());
  if (audio.duration < 5 || audio.duration > 30) throw Error('5~30초 길이로 다시 녹음해 주세요.');
  const renderer = new OfflineAudioContext(1,Math.round(audio.duration*16000),16000);
  const source = renderer.createBufferSource();
  source.buffer = audio;
  source.connect(renderer.destination);
  source.start();
  const samples = (await renderer.startRendering()).getChannelData(0);
  const bytes = new Uint8Array(44+samples.length*2);
  const view = new DataView(bytes.buffer);
  const tag = (offset, name) => bytes.set(new TextEncoder().encode(name),offset);
  tag(0,'RIFF'); view.setUint32(4,bytes.length-8,true); tag(8,'WAVEfmt ');
  view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,1,true);
  view.setUint32(24,16000,true); view.setUint32(28,32000,true); view.setUint16(32,2,true);
  view.setUint16(34,16,true); tag(36,'data'); view.setUint32(40,bytes.length-44,true);
  for (let i=0;i<samples.length;i++) view.setInt16(44+i*2,Math.max(-1,Math.min(1,samples[i]))*32767,true);
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(Error('녹음을 읽지 못했습니다.'));
    reader.readAsDataURL(new Blob([bytes]));
  });
}

function arPersonalVoiceControls(details,player,changed) {
  details.insertAdjacentHTML('beforeend',`
    <div class="personal-voice-body">
      <p class="pv-prompt"></p>
      <div class="pv-actions">
        <span class="pv-live" hidden><span class="pv-dot" aria-hidden="true"></span>녹음 중 <span class="pv-time" role="timer" aria-label="녹음 시간">00:00</span></span>
        <button type="button" class="btn-secondary pv-record" hidden>녹음 시작</button>
        <button type="button" class="btn-secondary pv-listen" hidden>녹음 듣기</button>
        <button type="button" class="btn-primary pv-save" hidden>등록하고 사용</button>
        <button type="button" class="btn-secondary pv-preview" hidden>내 목소리 미리듣기</button>
        <button type="button" class="btn-secondary pv-delete" hidden>삭제</button>
      </div>
      <p class="pv-status" role="status"></p>
    </div>`);
  const get = name => details.querySelector('.pv-'+name);
  const record=get('record'), listen=get('listen'), save=get('save'), preview=get('preview'), remove=get('delete');
  const status = get('status'), live = get('live'), elapsed = get('time');
  const limitSeconds = 25;
  let clock = 0, permissionRequest = 0;
  const url = '/api/tts-voices?action=personal-voice';
  let id=null, accountId=null, recorder=null, stream=null, timer=0, sample=null, sampleUrl='', disposed=false, busy=false, loaded=false;
  const account = typeof AR_SERVER !== 'undefined' ? AR_SERVER.me?.user?.id : null;
  const active = () => !disposed && details.isConnected && account === (typeof AR_SERVER !== 'undefined' ? AR_SERVER.me?.user?.id : null);
  function hideRecording() {
    clearInterval(clock);
    live.hidden = true;
    record.classList.remove('is-recording');
  }
  function stopRecording() {
    if (recorder?.state !== 'recording') return;
    recorder.stop();
    record.disabled = true;
    hideRecording();
  }
  function stopTracks() {
    hideRecording();
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    clearTimeout(timer);
  }
  function clearSample() {
    if (sampleUrl) URL.revokeObjectURL(sampleUrl);
    sampleUrl=''; sample=null; listen.hidden=save.hidden=true;
  }
  function lock(value) {
    busy=value;
    for (const button of [record,listen,save,preview,remove]) button.disabled=value;
  }
  async function request(method,body) {
    const res=await fetch(url,{method,cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
    const data=await res.json();
    if (!res.ok || !data.ok) throw Error(data.message || '내 목소리를 불러오지 못했습니다.');
    return data;
  }
  details.addEventListener('toggle',async()=>{
    if (!details.open) {
      permissionRequest++;
      stopRecording();
      return;
    }
    if (loaded || busy || !active()) return;
    lock(true);
    try {
      const data=await request('GET');
      if (!active()) return;
      id=data.id; accountId=data.accountId; loaded=true;
      record.hidden=!data.canSave; preview.hidden=!id || !data.canSave; remove.hidden=!id;
      get('prompt').textContent=data.canSave ? data.prompt : '';
      status.textContent=data.canSave ? '본인 목소리로 위 문장을 읽어 주세요. 등록하면 합성할 때 녹음이 Fish Audio에 전달됩니다.' : data.message;
    } catch(error) { status.textContent=error.message; }
    finally { lock(false); }
  });
  record.onclick=async()=>{
    if (recorder?.state === 'recording') {stopRecording();return;}
    if (!active() || busy) return;
    lock(true);
    const attempt = ++permissionRequest;
    status.textContent='마이크 권한을 확인하고 있어요.';
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw Error('마이크 녹음을 지원하는 브라우저에서 열어 주세요.');
      player.pause();
      stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
      if (!active() || !details.open || attempt !== permissionRequest) {
        stopTracks(); lock(false);
        if (active()) status.textContent='녹음하려면 시작 버튼을 눌러 주세요.';
        return;
      }
      recorder=new MediaRecorder(stream);
      const chunks=[];
      recorder.ondataavailable=e=>{if(e.data.size) chunks.push(e.data);};
      let failed = false;
      recorder.onerror=()=>{
        failed = true;
        stopTracks();
        if (active()) status.textContent='녹음이 중단됐어요. 마이크를 확인하고 다시 녹음해 주세요.';
      };
      recorder.onstop=()=>{
        stopTracks();
        if (!active()) return;
        const clip=new Blob(chunks,{type:recorder.mimeType});
        recorder=null; record.textContent='다시 녹음'; lock(false);
        clearSample();
        if (failed) return;
        if (!clip.size) {status.textContent='녹음이 비어 있습니다. 다시 녹음해 주세요.';return;}
        sample=clip; sampleUrl=URL.createObjectURL(clip);
        listen.hidden=save.hidden=false;
        status.textContent='녹음을 들어 보고 등록하세요. 기존 녹음이 있으면 교체됩니다.';
      };
      recorder.start();
      const started = performance.now();
      elapsed.textContent = '00:00';
      live.hidden = false;
      record.classList.add('is-recording');
      clearSample(); record.disabled=false; record.textContent='녹음 종료';
      status.textContent='녹음 중입니다. 문장을 다 읽으면 종료해 주세요. 25초 후 자동으로 멈춥니다.';
      clock=setInterval(()=>{
        const seconds=Math.min(limitSeconds,Math.floor((performance.now()-started)/1000));
        elapsed.textContent='00:'+String(seconds).padStart(2,'0');
      },1000);
      timer=setTimeout(stopRecording,limitSeconds*1000);
    } catch(error) {
      stopTracks(); lock(false);
      status.textContent=error.name==='NotAllowedError'?'마이크 권한을 허용한 뒤 다시 눌러 주세요.':error.message;
    }
  };
  function play(src) {
    player.pause(); player.src=src; player.playbackRate=1;
    player.play().catch(()=>{if(active()) status.textContent='미리듣기에 실패했습니다. 다시 시도해 주세요.';});
  }
  listen.onclick=()=>play(sampleUrl);
  preview.onclick=()=>play(arPersonalPreviewUrl(id));
  async function update(deleting) {
    if (!active() || busy) return;
    if (deleting && !confirm('등록한 내 목소리를 삭제할까요?')) return;
    player.pause(); lock(true);
    try {
      const body={accountId,previous:id};
      if (!deleting) {body.audio=await arPersonalWav(sample);body.consent=true;}
      if (!active()) return;
      const data=await request(deleting?'DELETE':'POST',body);
      if (!active()) {
        AudioEngine.voiceListRevision++;
        AudioEngine.voiceListRequest=null;
        AudioEngine.voiceListLoaded=false;
        return;
      }
      const previous=id; id=data.id;
      clearSample(); preview.hidden=remove.hidden=!id;
      changed(id,previous);
      status.textContent=id?'내 목소리를 적용했습니다.':'내 목소리를 삭제했습니다.';
    } catch(error) {status.textContent=error.message;}
    finally {lock(false);}
  }
  save.onclick=()=>update(false);
  remove.onclick=()=>update(true);
  return ()=>{
    disposed=true;
    stopRecording();
    stopTracks(); clearSample();
  };
}
