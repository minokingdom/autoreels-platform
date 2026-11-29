'use strict';
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { createWriteStream } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const { readEmbed, isPromotional } = require('./instagram-popular.cjs');

async function download(mediaUrl, target) {
  const url = new URL(mediaUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !['.cdninstagram.com','.fbcdn.net'].some(end => url.hostname.endsWith(end))) throw Error('media_host');
  const response = await fetch(url, { redirect:'error', signal:AbortSignal.timeout(10000) });
  if (!response.ok || !response.body) throw Error('media_unavailable');
  let bytes = 0;
  const limit = new Transform({ transform(chunk, enc, next) {
    bytes += chunk.length;
    next(bytes > 32 * 1024 * 1024 ? Error('media_too_large') : null, chunk);
  }});
  await pipeline(Readable.fromWeb(response.body), limit, createWriteStream(target, { flags:'wx' }));
}

async function sampleReference(input) {
  const match = /^https:\/\/(?:www\.)?instagram\.com\/(reels?|p|tv)\/([\w-]{5,20})\/?$/.exec(String(input));
  if (!match) throw Error('invalid_reference');
  const kind = match[1] === 'reels' ? 'reel' : match[1];
  const post = (await readEmbed(kind+'/'+match[2]+'/embed/captioned/')).gql_data?.shortcode_media;
  if (!post || post.shortcode !== match[2] || isPromotional(post)) throw Error('reference_unavailable');
  const slides = post.edge_sidecar_to_children?.edges?.map(edge=>edge.node) || [post];
  const duration = Number(post.video_duration);
  const isVideo = Boolean(post.is_video);
  if (isVideo && (!post.video_url || !(duration > 0 && duration <= 300))) throw Error('video_unavailable');
  const dir = await mkdtemp(join(tmpdir(), 'ig-reel-'));
  try {
    const ffmpeg = require('@ffmpeg-installer/ffmpeg').path;
    const shots = [];
    const timestamps = [];
    if (isVideo) await download(post.video_url, join(dir,'video'));
    const count = isVideo ? 6 : Math.min(slides.length, 6);
    for (let i=0; i<count; i++) {
      const second = isVideo ? duration * (0.02 + 0.94*i/(count-1)) : 0;
      const src = join(dir, isVideo ? 'video' : 'image'+i+'.jpg');
      if (!isVideo) await download(slides[i].display_url, src);
      const output = join(dir, i+'.jpg');
      await execFile(ffmpeg, ['-nostdin','-loglevel','error','-protocol_whitelist','file',...(isVideo?['-f','mov']:['-format_whitelist','image2,jpeg_pipe,png_pipe,webp_pipe']),
        ...(isVideo ? ['-ss',second.toFixed(3)] : []), '-i',src,'-frames:v','1','-vf','scale=320:480:force_original_aspect_ratio=decrease',
        '-threads','1','-q:v','5',output], {timeout:4500,windowsHide:true});
      shots.push((await readFile(output)).toString('base64'));
      timestamps.push(+second.toFixed(2));
    }
    return {shots,timestamps,isVideo,caption:String(post.edge_media_to_caption?.edges?.[0]?.node?.text || '').slice(0,1400)};
  } finally { await rm(dir,{recursive:true,force:true}); }
}
module.exports={sampleReference};
