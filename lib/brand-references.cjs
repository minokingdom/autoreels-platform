'use strict';
const crypto=require('node:crypto');
const {readEmbed}=require('./instagram-popular.cjs');

const brands=[
  {name:'올리브영',handle:'oliveyoung_official',names:['oliveyoung','olive young']},
  {name:'스타벅스',handle:'starbuckskorea',names:['스타벅스 코리아','스타벅스 코리아 Starbucks Korea','starbucks korea']},
  {name:'무신사',handle:'musinsa.official',names:['musinsa','무신사 musinsa']}
];
const normalized=s=>s.normalize('NFKC').toLowerCase().replace(/[\s@_.-]/g,'');
function resolveBrand(value) {
  if(typeof value!=='string') return null;
  const q=value.normalize('NFKC').trim();
  if(!/^[\p{L}\p{N}@_. -]{1,50}$/u.test(q) || !/[\p{L}\p{N}]/u.test(q)) return null;
  const known=brands.find(b=>[b.name,b.handle,...b.names].some(x=>normalized(x)===normalized(q)));
  return known || {name:q.replace(/^@/,''),handle:/^@?[a-z\d._]{1,30}$/i.test(q)?q.replace(/^@/,'').toLowerCase():null,names:[]};
}
function mediaUrl(value) {
  try {const u=new URL(value);return u.protocol==='https:' && !u.username && !u.password && /\.(?:fbcdn\.net|cdninstagram\.com)$/i.test(u.hostname)?u.href:'';} catch{return '';}
}
async function reels(brand) {
  if(!brand.handle) return {items:[],status:'handle_needed'};
  const p=(await readEmbed(brand.handle+'/embed/')).context;
  if(p?.username?.toLowerCase()!==brand.handle || !Array.isArray(p.graphql_media)) throw Error('profile_unavailable');
  const posts=p.graphql_media.map(row=>row.shortcode_media).filter(m=>m?.is_video && m.owner?.username?.toLowerCase()===brand.handle && /^[\w-]{5,20}$/.test(m.shortcode)).slice(0,5);
  const details=await Promise.allSettled(posts.map(async m=>{
    const d=(await readEmbed('reel/'+m.shortcode+'/embed/captioned/')).gql_data?.shortcode_media;
    if(d?.shortcode!==m.shortcode || !d.is_video || d.owner?.username?.toLowerCase()!==brand.handle || !mediaUrl(d.video_url)) return null;
    const text=d.edge_media_to_caption?.edges?.[0]?.node?.text || '';
    return {id:'ig-'+m.shortcode,brand:brand.name,author:brand.handle,kind:'reel',title:text.trim().split(/\n/)[0]?.slice(0,120)||'@'+brand.handle+' 영상',url:'https://www.instagram.com/reel/'+m.shortcode+'/',media:mediaUrl(d.video_url),poster:mediaUrl(d.display_url),duration:Number(d.video_duration)||null,published:d.taken_at_timestamp?new Date(d.taken_at_timestamp*1000).toISOString().slice(0,10):'',collected:new Date().toISOString()};
  }));
  if(details.length && details.every(x=>x.status==='rejected')) throw Error('detail_unavailable');
  return {items:details.flatMap(x=>x.status==='fulfilled' && x.value?[x.value]:[]),status:'ready'};
}

let setup;
async function table(pool) {
  if(!pool) throw Error('database_unavailable');
  setup ||= pool.query("CREATE TABLE IF NOT EXISTS ar_brand_ad_search (brand text PRIMARY KEY, requested timestamptz NOT NULL DEFAULT now(), checked timestamptz, state text NOT NULL DEFAULT 'pending', lease text, until_at timestamptz, items jsonb NOT NULL DEFAULT '[]'::jsonb)").catch(e=>{setup=null;throw e;});
  await setup;
}
const publicKey=crypto.createPublicKey({format:'der',type:'spki',key:Buffer.from('MCowBQYDK2VwAyEAslZQ3NDDV0Ap5MlgAQcLK3j7C86DW94FyJhE96FrH10=','base64')});
function signed(body,key) {
  return Number.isSafeInteger(body.time) && Math.abs(Date.now()-body.time)<60000 && typeof body.signature==='string' &&
    crypto.verify(null,Buffer.from(JSON.stringify([body.time,body.job])),key,Buffer.from(body.signature,'base64'));
}
function safeAds(rows,brand) {
  if(!Array.isArray(rows))return [];
  return rows.slice(0,5).filter(a=>/^\d{6,24}$/.test(a.id) && mediaUrl(a.media) && typeof a.author==='string').map(a=>({
    id:'ad-'+a.id,brand,author:a.author.slice(0,80),kind:'ad',title:String(a.title||a.author).slice(0,160),url:'https://www.facebook.com/ads/library/?id='+a.id,media:mediaUrl(a.media),poster:mediaUrl(a.poster),published:String(a.published||'').slice(0,50),collected:new Date().toISOString(),otherIds:(a.otherIds||[]).filter(id=>/^\d{6,24}$/.test(id)).slice(0,20)
  }));
}
async function worker(req,res,pool,key) {
  const b=req.body||{};
  if(req.method!=='POST'||!signed(b,key))return res.status(403).json({ok:false});
  await table(pool);
  const job=b.job;
  if(job.action==='ping')return res.json({ok:true,worker:'brand-references'});
  if(job.action==='claim'){
    const lease=crypto.randomUUID();
    const result=await pool.query("UPDATE ar_brand_ad_search SET lease=$1,until_at=now()+interval '3 minutes' WHERE brand=(SELECT brand FROM ar_brand_ad_search WHERE state='pending' AND (until_at IS NULL OR until_at<now()) ORDER BY requested LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING brand",[lease]);
    return res.json({ok:true,brand:result.rows[0]?.brand,lease:result.rowCount?lease:undefined});
  }
  if(job.action!=='complete')return res.status(400).json({ok:false});
  const result=await pool.query("UPDATE ar_brand_ad_search SET items=$3::jsonb,checked=now(),state=$4,lease=NULL,until_at=NULL WHERE brand=$1 AND lease=$2 AND until_at>now()",[job.brand,job.lease,JSON.stringify(safeAds(job.items,job.brand)),job.failed?'unavailable':'ready']);
  return res.status(result.rowCount?200:409).json({ok:!!result.rowCount});
}
async function handle(req,res,{getPool,resolveSubject,consume,workerPublicKey=publicKey}) {
  res.setHeader('Cache-Control','no-store');
  try {
    if(req.query.collection==='brand-worker')return await worker(req,res,getPool(),workerPublicKey);
    const brand=resolveBrand(req.query.brand);
    if(!brand)return res.status(400).json({ok:false,message:'브랜드명이나 인스타 계정명을 입력해 주세요.'});
    if(req.method==='GET' && req.query.source==='reels'){
      const result=await reels(brand);
      if(result.status==='ready')res.setHeader('Cache-Control','public, s-maxage=300');
      return res.json({ok:true,...result});
    }
    if(!['GET','POST'].includes(req.method))return res.status(405).json({ok:false});
    const pool=getPool();await table(pool);
    let row=(await pool.query('SELECT state,checked,items,requested FROM ar_brand_ad_search WHERE brand=$1',[brand.name])).rows[0];
    const fresh=row?.checked && Date.now()-Date.parse(row.checked)<(row.state==='unavailable'?300000:1800000);
    if(req.method==='POST'&&!fresh && row?.state!=='pending'){
      if(!brands.includes(brand)){
        const who=await resolveSubject(req);
        if(who?.kind!=='user')return res.status(401).json({ok:false,message:'새 브랜드의 광고를 수집하려면 스튜디오에서 로그인해 주세요.'});
        const gate=await consume(req,'trends',1);
        if(!gate.ok)return res.status(gate.status).json(gate.body);
      }
      await pool.query("INSERT INTO ar_brand_ad_search(brand) VALUES($1) ON CONFLICT(brand) DO UPDATE SET state='pending',requested=now(),until_at=NULL,lease=NULL WHERE ar_brand_ad_search.state<>'pending'",[brand.name]);
      row={state:'pending'};
    }
    return res.json({ok:true,status:row?.state||'empty',items:fresh&&row.state==='ready'?row.items:[]});
  } catch {return res.status(503).json({ok:false,message:'수집처에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'});}
}
module.exports={handle,resolveBrand,brands,mediaUrl,safeAds};
