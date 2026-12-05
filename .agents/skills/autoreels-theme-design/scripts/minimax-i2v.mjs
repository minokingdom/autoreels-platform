import {readFile, stat, link, unlink, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {parseArgs} from 'node:util';

const {values, positionals} = parseArgs({
  allowPositionals: true,
  options: {image: {type:'string'}, prompt: {type:'string'}, task: {type:'string'}, out: {type:'string'}}
});
const apiRoot = 'https://api.minimax.io/v1/';

async function api(route, payload) {
  if (!process.env.MINIMAX_API_KEY) throw Error('MINIMAX_API_KEY가 필요합니다.');
  const res = await fetch(apiRoot + route, {
    method: payload ? 'POST' : 'GET',
    redirect: 'error', signal: AbortSignal.timeout(60000),
    headers: {Authorization:'Bearer ' + process.env.MINIMAX_API_KEY, 'Content-Type':'application/json'},
    body: payload ? JSON.stringify(payload) : undefined
  });
  if (!res.ok) throw Error('MiniMax HTTP ' + res.status);
  const data = await res.json();
  if (data.base_resp?.status_code !== 0) throw Error('MiniMax 응답 코드 ' + data.base_resp?.status_code);
  return data;
}

async function imageTask(image, prompt, submit) {
  if (!image || !prompt?.trim() || [...prompt].length > 2000) throw Error('--image와 1~2000자 --prompt가 필요합니다.');
  if ((await stat(image)).size >= 20_000_000) throw Error('20MB 미만 이미지를 선택하세요.');
  const probe = JSON.parse(execFileSync('ffprobe', ['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height','-of','json','-i',image], {encoding:'utf8'}));
  const {width,height,codec_name} = probe.streams[0] || {};
  const mime = {mjpeg:'jpeg',png:'png',webp:'webp'}[codec_name];
  if (!mime || Math.min(width,height) <= 300 || width/height < 0.4 || width/height > 2.5) throw Error('JPG·PNG·WebP, 짧은 변 300px 초과, 가로세로비 2:5~5:2가 필요합니다.');
  const plan = {model:'MiniMax-Hailuo-2.3-Fast',duration:6,resolution:'768P',prompt_optimizer:false,prompt:prompt.trim()};
  if (!submit) return {mode:'로컬 미리보기',width,height,...plan};
  const bytes = await readFile(image);
  const result = await api('video_generation',{...plan,first_frame_image:'data:image/'+mime+';base64,'+bytes.toString('base64')});
  if (!result.task_id) throw Error('작업 번호를 받지 못했습니다. 다시 생성하기 전에 제공사 기록을 확인하세요.');
  return {task_id:result.task_id};
}

async function collect(task, out) {
  if (!/^\d+$/.test(task || '') || !out) throw Error('--task와 --out이 필요합니다.');
  const job = await api('query/video_generation?task_id='+task);
  if (job.status === 'Fail') throw Error('영상 생성에 실패했습니다.');
  if (['Preparing','Queueing','Processing'].includes(job.status)) return {task_id:task,status:job.status};
  if (job.status !== 'Success' || !job.file_id) throw Error('작업 상태 또는 파일 ID를 확인할 수 없습니다.');
  const data = await api('files/retrieve?file_id='+encodeURIComponent(job.file_id));
  const url = new URL(data.file.download_url);
  if (url.protocol !== 'https:') throw Error('다운로드 주소를 확인하세요.');
  const res = await fetch(url,{signal:AbortSignal.timeout(120000)});
  if (!res.ok) throw Error('영상 다운로드 HTTP '+res.status);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.toString('ascii',4,8)!=='ftyp') throw Error('MP4 파일을 확인할 수 없습니다.');
  const temp = out+'.'+randomUUID()+'.part';
  try {
    await writeFile(temp,bytes,{flag:'wx'});
    await link(temp,out);
  } finally {
    await unlink(temp).catch(()=>{});
  }
  return {status:'Success',out};
}

try {
  const [mode='plan'] = positionals;
  if (!['plan','submit','collect'].includes(mode) || positionals.length>1) throw Error('plan, submit, collect 중 하나를 선택하세요.');
  const result = mode === 'collect' ? await collect(values.task,values.out) : await imageTask(values.image,values.prompt,mode==='submit');
  console.log(JSON.stringify(result,null,2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
