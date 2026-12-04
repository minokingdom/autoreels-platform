// 재생 속도와 인코더 준비 시간에 관계없이 편집 타임라인에 맞춰 프레임과 소리를 기록합니다.
import {
  ALL_FORMATS, Input, BlobSource, AudioBufferSink, CanvasSink, Output, BufferTarget,
  Mp4OutputFormat, CanvasSource, AudioBufferSource, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec
} from '../vendor/mediabunny-1.66.2/mediabunny.min.mjs';

const fps = 30;
const sampleRate = 48000;

async function readSource(url, file, signal, readAudio) {
  const blob = file || await (await fetch(url, {signal})).blob();
  const input = new Input({formats: ALL_FORMATS, source: new BlobSource(blob)});
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video || !await video.canDecode()) throw Error('원본 영상 디코더 미지원');
    const source = {
      input, origin: Math.max(0, await input.getFirstTimestamp()),
      video: new CanvasSink(video, {poolSize: 1}), firstVideo: await video.getFirstTimestamp()
    };
    const audio = readAudio && await input.getPrimaryAudioTrack();
    if (audio) {
      if (await audio.canDecode()) source.audio = new AudioBufferSink(audio);
      else {
        // 오디오 WebCodecs가 없는 브라우저에서도 작은 원본은 네이티브 디코더로 읽습니다.
        if (blob.size > 24 * 1024 * 1024 || await audio.computeDuration() > 120) throw Error('대용량 원본 오디오 디코더 미지원');
        source.decoded = await new OfflineAudioContext(2, 1, sampleRate).decodeAudioData(await blob.arrayBuffer());
      }
    }
    signal.throwIfAborted();
    return source;
  } catch (error) {
    input.dispose();
    throw error;
  }
}

function playBuffer(context, buffer, start, end, timestamp) {
  const from = Math.max(start - timestamp, 0);
  const until = Math.min(end - timestamp, buffer.duration);
  if (until <= from) return;
  const node = context.createBufferSource();
  node.buffer = buffer;
  node.connect(context.destination);
  node.start(Math.max(0, timestamp - start), from, until - from);
}

async function mixBlock(source, take, state, music, offset, start, length, samples, signal) {
  const context = new OfflineAudioContext(2, samples, sampleRate);
  if (music) {
    const player = context.createBufferSource(), gain = context.createGain();
    player.buffer = music;
    player.loop = true;
    player.connect(gain).connect(context.destination);
    for (let t = 0; t < length; t += 1 / fps) {
      gain.gain.setValueAtTime(quickMusicGain(take.owner, start + t * (take.owner.rate || 1)), t);
    }
    player.start(0, offset % music.duration);
  }
  scheduleSounds(state, context, context.destination, offset);
  if (!state.muteSource && take.owner.keepAudio !== false) {
    if (source.decoded) playBuffer(context, source.decoded, start, start + length, 0);
    else if (source.audio) {
      const first = source.origin + start;
      for await (const sample of source.audio.buffers(first, first + length)) {
        signal.throwIfAborted();
        playBuffer(context, sample.buffer, first, first + length, sample.timestamp);
      }
    }
  }
  return context.startRendering();
}

export async function renderTimedShorts(state, ranges, signal, onProgress) {
  if (!globalThis.VideoEncoder || !globalThis.OfflineAudioContext) return null;
  const videoConfig = {width: 1080, height: 1920, bitrate: 6000000};
  const audioConfig = {numberOfChannels: 2, sampleRate, bitrate: 128000};
  const aac = await globalThis.AudioDecoder?.isConfigSupported({codec: 'mp4a.40.2', numberOfChannels: 2, sampleRate}).catch(() => null);
  const [videoCodec, audioCodec] = await Promise.all([
    getFirstEncodableVideoCodec(['avc', 'vp9'], videoConfig),
    getFirstEncodableAudioCodec(aac?.supported ? ['aac', 'opus'] : ['opus'], audioConfig)
  ]);
  if (!videoCodec || !audioCodec) return null;
  const inputs = new Map();
  let output;
  try {
    for (const url of new Set(ranges.map(r => r.url))) {
      const audible = !state.muteSource && ranges.some(r => r.url === url && r.owner.keepAudio !== false);
      const source = await readSource(url, url === state.url && state.file, signal, audible);
      inputs.set(url, source);
      // 유성 배속 재생은 브라우저의 음높이 보존 기능으로 처리합니다.
      if ((source.audio || source.decoded) && ranges.some(r => r.url === url && r.owner.keepAudio !== false && (r.owner.rate || 1) !== 1)) return null;
    }
    const music = state.clip.music && !state.muteMusic ? await loadMixBuffer(state.clip.music, signal) : null;
    const canvas = document.createElement('canvas');
    canvas.width = videoConfig.width;
    canvas.height = videoConfig.height;
    const context = canvas.getContext('2d', {alpha: false});
    const videoOut = new CanvasSource(canvas, {codec: videoCodec, bitrate: videoConfig.bitrate});
    const audioOut = new AudioBufferSource({codec: audioCodec, bitrate: audioConfig.bitrate});
    output = new Output({format: new Mp4OutputFormat(), target: new BufferTarget()});
    output.addVideoTrack(videoOut, {frameRate: fps});
    output.addAudioTrack(audioOut);
    await output.start();
    let offset = 0, lastPercent = -1;
    const total = sequenceDuration(ranges);
    for (const take of ranges) {
      const rate = take.owner.rate || 1, duration = (take.end - take.start) / rate;
      const source = inputs.get(take.url);
      for (let block = 0; block < duration; block += 4) {
        signal.throwIfAborted();
        const length = Math.min(4, duration - block), start = take.start + block * rate;
        const blockTime = offset + block;
        const frames = Math.ceil(length * fps - 1e-8);
        const times = Array.from({length: frames}, (_, i) => Math.max(source.firstVideo, source.origin + start + i / fps * rate));
        let i = 0;
        for await (const frame of source.video.canvasesAtTimestamps(times)) {
          signal.throwIfAborted();
          if (!frame) throw Error('선택한 구간의 영상 프레임이 없습니다.');
          const time = i / fps, sourceTime = start + time * rate;
          paintClip(context, frame.canvas, activeCaption(take.owner, sourceTime), take.owner, blockTime + time, sourceTime);
          await videoOut.add(blockTime + time, Math.min(1 / fps, length - time));
          i++;
          const percent = Math.min(99, Math.floor(100 * (blockTime + Math.min(length, i / fps)) / total));
          if (percent !== lastPercent) { onProgress(percent); lastPercent = percent; }
        }
        const samples = Math.round((blockTime + length) * sampleRate) - Math.round(blockTime * sampleRate);
        if (samples > 0) await audioOut.add(await mixBlock(source, take, state, music, blockTime, start, length, samples, signal));
      }
      offset += duration;
    }
    signal.throwIfAborted();
    await output.finalize();
    return new Blob([output.target.buffer], {type: 'video/mp4'});
  } finally {
    if (output?.state === 'started') await output.cancel();
    for (const source of inputs.values()) source.input.dispose();
  }
}
