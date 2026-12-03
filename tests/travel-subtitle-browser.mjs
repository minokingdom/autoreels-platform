import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';

const browser=await chromium.launch();
try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.host!=='studio.test')return route.abort();
    const file=path.join(process.cwd(),'public',url.pathname==='/studio'?'studio.html':url.pathname);
    return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file}):route.fulfill({status:404,body:''});
  });
  await page.goto('https://studio.test/studio');
  const checks=await page.evaluate(()=>{
    setIndustry('cafe');
    const phrase='고정된 자막';
    const photos=['#245870','#914724'].map(color=>{
      const photo=document.createElement('canvas');photo.width=160;photo.height=240;
      const brush=photo.getContext('2d');brush.fillStyle=color;brush.fillRect(0,0,160,240);
      return photo;
    });
    Object.assign(campaign,{isUserCustomPhotos:true,cutCountOverride:2,uploadedPhotos:photos,scenePlan:[],hook:'여행 제목',cutCaptions:[phrase,phrase],cutDesigns:null});
    const cut=getMainDuration()/2;
    const frames=[];
    const fill=ctx.fillText;
    ctx.fillText=function(text,x,y,...rest){
      if(text===phrase){
        const m=this.getTransform(),point=new DOMPoint(x,y).matrixTransform(m);
        frames.push([point.x,point.y,m.a,m.b,m.c,m.d,this.font,this.globalAlpha]);
      }
      return fill.call(this,text,x,y,...rest);
    };
    const render=t=>{frames.length=0;window.__realTimelineT=toRealTime(t);renderHyperFramesComposition(t);return JSON.stringify(frames);};
    let checked=0;
    try {
      for(const scale of [1,2]){
        canvas.width=540*scale;canvas.height=960*scale;window.__exportingVideo=scale===2;
        for(const ref of AR_REFERENCE_STYLES.filter(row=>AR_TRAVEL_MASK_LAYOUTS.has(row.layout))){
          campaign.designStyle=ref.id;cutElementOverrides=[];
          campaign.cutTransitions=['none','none'];
          const base=render(.95);
          if(frames.length!==1||frames[0].at(-1)!==1)throw Error('자막 누락 또는 중복 '+ref.name);
          const textRegion=()=>ctx.getImageData(0,Math.floor(.73*canvas.height),canvas.width,Math.floor(canvas.height*.16)).data;
          const ink=data=>{
            let n=0;for(let i=0;i<data.length;i+=4)if(Math.min(data[i],data[i+1],data[i+2])>(scale===2?115:245) && Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2])<18)n++;
            return n;
          };
          if(ink(textRegion())<10)throw Error('자막이 캔버스에서 잘림 '+[ref.name,scale,base,ink(textRegion()),evaluateDealerDrmStatus(getSelectedDealer())]);
          cutElementOverrides=[{caption:{customPos:true,x:.5,y:.8,color:'#ffffff',anim:'default'}}];
          const custom=render(.95);if(frames.length!==1)throw Error('편집 자막 개수');
          for(const trans of ['zoomOut','pushLeft','morphOrbit','blinds']){
            campaign.cutTransitions=[trans,trans];cutElementOverrides=[];
            for(const t of [.03,.24,.70,cut+.07,cut+.45]){
              if(render(t)!==base||ink(textRegion())<10)throw Error(ref.name+' 자막 이동 또는 잘림 '+trans+' '+t);
              checked++;
            }
            cutElementOverrides=[{caption:{customPos:true,x:.5,y:.8,color:'#ffffff',anim:'default'}}];
            if(render(.06)!==custom)throw Error(ref.name+' 편집 자막 이동 '+trans);
          }
          cutElementOverrides=[{caption:{hidden:true}}];render(.4);
          if(frames.length)throw Error('숨긴 자막이 남음');
        }
      }
    } finally {ctx.fillText=fill;window.__exportingVideo=false;}
    return checked;
  });
  assert.equal(checks,360);console.log('9개 테마 자막의 화면 좌표·크기·불투명도·가시성 검증',checks,'프레임');
} finally {await browser.close();}
