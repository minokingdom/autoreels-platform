'use strict';
const igReelVideo = (() => {
  const width=720, height=1280, fps=24;
  function wrap(ctx, text, maxWidth) {
    const rows=[];
    let line='';
    for (const word of text.trim().split(/\s+/)) {
      const candidate = line ? line+' '+word : word;
      if (ctx.measureText(candidate).width <= maxWidth) { line=candidate; continue; }
      if (line) rows.push(line);
      line='';
      for (const ch of word) {
        if (line && ctx.measureText(line+ch).width > maxWidth) { rows.push(line); line=''; }
        line+=ch;
      }
    }
    if (line) rows.push(line);
    return rows;
  }

  function draw(canvas, scene, fraction=0) {
    const ctx=canvas.getContext('2d'), image=scene.photo;
    const zoom=Math.max(width/image.naturalWidth,height/image.naturalHeight)*(1+0.045*fraction);
    const w=image.naturalWidth*zoom, h=image.naturalHeight*zoom;
    ctx.drawImage(image,(width-w)/2,(height-h)/2,w,h);
    if (!scene.text.trim()) return;
    ctx.font='800 49px Pretendard, "Noto Sans KR", sans-serif';
    const lines=wrap(ctx,scene.text,width*0.78);
    const center={top:height*.24,middle:height*.49,bottom:height*.72}[scene.position] || height*.72;
    const depth=lines.length*32+85;
    const shade=ctx.createLinearGradient(0,center-depth,0,center+depth);
    shade.addColorStop(0,'rgba(0,0,0,0)'); shade.addColorStop(.34,'rgba(0,0,0,.57)');
    shade.addColorStop(.66,'rgba(0,0,0,.57)'); shade.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=shade; ctx.fillRect(0,center-depth,width,2*depth);
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle='#fff';
    ctx.save(); ctx.shadowBlur=6; ctx.shadowColor='rgba(0,0,0,.8)';
    lines.forEach((line,i)=>ctx.fillText(line,width/2,center+(i-(lines.length-1)/2)*60));
    ctx.restore();
  }

  function total(scenes) { return scenes.reduce((sum,s)=>sum+s.seconds,0); }
  function at(scenes, second) {
    let i=0;
    while (i<scenes.length-1 && second>=scenes[i].seconds) second-=scenes[i++].seconds;
    return {index:i,fraction:Math.min(1,second/scenes[i].seconds)};
  }

  async function encode(canvas, scenes, onProgress) {
    const config={codec:'avc1.42001f',width,height,bitrate:3500000,framerate:fps};
    if (globalThis.VideoEncoder && (await VideoEncoder.isConfigSupported(config)).supported) {
      const target=new Mp4Muxer.ArrayBufferTarget();
      const muxer=new Mp4Muxer.Muxer({target,video:{codec:'avc',width,height},fastStart:'in-memory'});
      let failure;
      const encoder=new VideoEncoder({output:(chunk,meta)=>muxer.addVideoChunk(chunk,meta),error:e=>{failure=e;}});
      try {
        encoder.configure(config);
        const count=Math.ceil(total(scenes)*fps);
        let prev=-1;
        for (let n=0;n<count;n++) {
          const {index,fraction}=at(scenes,n/fps);
          draw(canvas,scenes[index],fraction);
          const frame=new VideoFrame(canvas,{timestamp:Math.round(n*1000000/fps),duration:Math.round(1000000/fps)});
          try { encoder.encode(frame,{keyFrame:index!==prev || n%(fps*2)===0}); } finally { frame.close(); }
          prev=index;
          if (encoder.encodeQueueSize>=8) { await encoder.flush(); onProgress((n+1)/count); }
          if (failure) throw failure;
        }
        await encoder.flush(); muxer.finalize();
        return new Blob([target.buffer],{type:'video/mp4'});
      } catch (err) {
        if (!canvas.captureStream || !globalThis.MediaRecorder) throw err;
      } finally { if (encoder.state!=='closed') encoder.close(); }
    }
    const mime=globalThis.MediaRecorder && ['video/mp4','video/webm;codecs=vp9','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
    if (!mime || !canvas.captureStream) throw Error('이 브라우저는 영상 저장을 지원하지 않아요. 최신 Chrome 또는 Safari에서 열어 주세요.');
    draw(canvas,scenes[0]);
    const stream=canvas.captureStream(fps);
    try {
      return await new Promise((resolve,reject)=>{
        const chunks=[], recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3500000});
        let raf;
        recorder.ondataavailable=e=>{if(e.data.size) chunks.push(e.data);};
        recorder.onerror=e=>{cancelAnimationFrame(raf);reject(e.error || Error('영상 저장 실패'));};
        recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType}));
        recorder.start();
        const start=performance.now(),length=total(scenes);
        function tick(now) {
          const sec=(now-start)/1000;
          if(sec>=length){recorder.stop();return;}
          const {index,fraction}=at(scenes,sec);
          draw(canvas,scenes[index],fraction); onProgress(sec/length);
          raf=requestAnimationFrame(tick);
        }
        raf=requestAnimationFrame(tick);
      });
    } finally { stream.getTracks().forEach(track=>track.stop()); }
  }
  return {draw,at,total,encode};
})();
