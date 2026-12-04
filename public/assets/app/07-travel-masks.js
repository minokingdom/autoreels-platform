const AR_TRAVEL_MASK_LAYOUTS=new Set(['travel-aperture','spectrum-slices','pivot-fan','mirror-chevron','orbit-strip','five-lenses','focus-stack','contact-title','letter-trip']);
function arTravelHeading(hook,firstCaption) {
  const heading=gCleanCaption(hook||'');
  const duplicate=[firstCaption,campaign.ttsLines?.[0]].some(line=>heading===gCleanCaption(line||''));
  return duplicate?'':heading;
}
// 각 장면의 위치는 컷의 재생률에서 계산합니다. 되감기와 내보내기가 같은 장면을 사용합니다.
function arTravelMaskFrame(c,W,H,S,r,idx,p,count,titleText) {
  const scene=cut=>arReferenceFanScene({...S,cuts:count},cut);
  const photo=(cut,x=0,y=0,w=W,h=H,zoom=1)=>mPhoto(c,scene(cut),0,x,y,w,h,zoom);
  const ease=arReferenceFanEase;
  const prev=idx?idx-1:Math.min(1,count-1);
  const mask=(path,draw)=>{
    c.save();c.beginPath();path();c.clip();draw();c.restore();
  };
  const quad=(x1,y1,x2,y2,x3,y3,x4,y4)=>{
    c.moveTo(x1,y1);c.lineTo(x2,y2);c.lineTo(x3,y3);c.lineTo(x4,y4);c.closePath();
  };
  const overlay=opacity=>{c.fillStyle='rgba(10,12,17,'+opacity+')';c.fillRect(0,0,W,H);};
  const rect=(x,y,w,h,draw)=>mask(()=>c.rect(x,y,w,h),draw);
  const circle=(x,y,rad,draw)=>mask(()=>c.arc(x,y,rad,0,Math.PI*2),draw);
  const current=()=>photo(idx,0,0,W,H,1+.025*p);
  // 제목은 프로젝트의 훅을 사용합니다. 대사 자막의 시각이나 내용으로 사진 전환을 다시 시작하지 않습니다.
  photo(prev);

  switch(r.layout) {
    case 'travel-aperture': {
      if(idx===0 && p<.54) {
        c.fillStyle=r.background;c.fillRect(0,0,W,H);
        const open=.012+.988*ease(p/.54);
        const cuts=[idx,idx+1,idx+2,idx+3,idx+2,idx+1,idx];
        const cut=cuts[Math.min(cuts.length-1,Math.floor(p/.54*cuts.length))];
        rect(0,H*(1-open)/2,W,H*open,()=>photo(cut%count));
      } else current();
      if(idx===0 && titleText){overlay(.12*ease((p-.48)/.22));arReferenceCaption(c,titleText,W,H,H*.35,H*.30,{...r,captionSize:.115},ease((p-.50)/.20));}
      break;
    }
    case 'spectrum-slices': {
      if(idx>0) {
        // 원본 후반에는 단색 사진이 접히는 X자 창과 넓은 가로 면으로 이어집니다.
        const q=ease(p/.62);
        if(idx%2) {
          mask(()=>{
            quad(0,0,W*q,0,W*.5*q,H*.5,0,H*q);
            quad(W,H,W*(1-q),H,W*(1-.5*q),H*.5,W,H*(1-q));
          },current);
          if(p>.24){
            const width=W*ease((p-.24)/.45);
            rect((W-width)/2,0,width,H,current);
          }
        } else {
          for(let n=0;n<3;n++) {
            const slide=ease((p-n*.065)/.47),x=(1-slide)*W*(n%2?1:-1);
            rect(x,n*H/3,W,H/3+.5,current);
          }
        }
        break;
      }
      const colors=['#338eef','#5cdb73','#f8ba33','#e66c52','#ae80ec','#4ed7e0'];
      const slant=W*.38;
      const width=(W+slant)/colors.length;
      for(let n=0;n<colors.length;n++) {
        const q=ease((p-.035*n)/.57);
        const x=n*width-slant;
        if(!q)continue;
        mask(()=>quad(x+slant,0,x+slant+width*q+1,0,x+width*q+1,H,x,H),()=>{
          photo(idx,0,0,W,H,1+.12*(1-q));c.fillStyle=colors[n];
          c.globalAlpha*=.55*(1-ease((p-.35)/.43));c.fillRect(0,0,W,H);
        });
      }
      break;
    }
    case 'pivot-fan': {
      const spread=ease(p/.78),radius=Math.hypot(W,H);
      for(let n=0;n<4;n++) {
        const angle=Math.PI*n/2-.65;
        if(!spread)continue;
        mask(()=>{c.moveTo(W*.45,H*.48);c.arc(W*.45,H*.48,radius,angle,angle+Math.PI*.5*spread+.002);c.closePath();},()=>{
          c.translate(W/2,H/2);c.rotate((1-spread)*.38);c.scale(1+.7*(1-spread),1+.7*(1-spread));c.translate(-W/2,-H/2);current();
        });
      }
      break;
    }
    case 'mirror-chevron': {
      current();
      const remaining=1-ease((p-.18)/.58);
      if(!remaining)break;
      for(const side of [-1,1]){
        const edge=side===-1?0:W,x=edge-side*remaining*W*.57;
        mask(()=>{c.moveTo(edge,0);c.lineTo(x,H*.5);c.lineTo(edge,H);c.closePath();},()=>{
          c.translate(W,0);c.scale(-1,1);photo(prev,0,0,W,H,1.12);
        });
      }
      break;
    }
    case 'orbit-strip': {
      if(idx%2){
        const open=ease((p-.12)/.56);
        overlay(.82*(1-open));
        // 직전의 둥근 창 하나를 바깥으로 밀어내며 가운데 세로 면이 펼쳐집니다.
        const x=W*(.50+.64*open),radius=W*.19;
        circle(x,H*.5,radius,()=>photo(prev,x-radius,H*.5-radius,radius*2,radius*2));
        if(open>0)rect(W*(1-open)/2,0,W*open,H,current);
        break;
      }
      const expand=ease((p-.48)/.34),radius=W*.19;
      overlay(.87*(1-expand));
      for(let n=-2;n<=2;n++) {
        if(n===0)continue;
        const x=W*(.5+n*.34+(1-ease(p/.42))*.92);
        circle(x,H*.5,radius,()=>photo(Math.max(0,Math.min(count-1,idx+n)),x-radius,H*.5-radius,radius*2,radius*2));
      }
      const x=W*(.5+(1-ease(p/.42))*.92),rad=radius+Math.hypot(W,H)*.53*expand;
      circle(x,H*.5,rad,current);
      break;
    }
    case 'five-lenses': {
      if(idx%3!==0){
        const q=ease(p/.68);
        if(idx%3===1) {
          // 원본의 가운데 직사각형 사진 뒤에 좌우 도시 풍경이 이어지는 구간입니다.
          const mid=W*(.19+.81*q);
          if(q<1)overlay(.18*(1-q));
          const h=H*(.46+.54*q);
          rect((W-mid)/2,(H-h)/2,mid,h,()=>photo(idx,(W-mid)/2,(H-h)/2,mid,h,1.03));
        } else {
          current();
          const flash=.5*(1-ease(p/.23));if(flash>0){c.fillStyle='rgba(255,255,255,'+flash+')';c.fillRect(0,0,W,H);}
        }
        break;
      }
      const open=ease((p-.38)/.40);
      overlay(.87*(1-open));
      [[.23,.27],[.77,.27],[.23,.63],[.77,.63],[.5,.45]].forEach(([x,y],n)=>{
        const radius=W*.18*ease((p-.035*n)/.18);
        if(radius>0)circle(x*W,y*H,radius,()=>photo((idx+n)%count,x*W-radius,y*H-radius,2*radius,2*radius));
      });
      if(open>0)rect(W*(1-open)/2,0,W*open,H,current);
      break;
    }
    case 'focus-stack': {
      const open=ease((p-.28)/.48);
      if(open===1){current();break;}
      c.save();c.filter='blur('+Math.max(.1,W*.015*(1-open))+'px)';photo(prev,-W*.06,-H*.06,W*1.12,H*1.12);c.restore();
      for(let n=0;n<3;n++) {
        const enter=ease((p-.055*n)/.23);
        if(!enter)continue;
        const w=W*(.52+.48*open),h=H*(.39+.61*open);
        const x=(W-w)/2+W*(n-1)*.13*(1-open),y=(H-h)/2+H*(n-1)*.08*(1-open)+H*.11*(1-enter);
        c.save();c.globalAlpha*=enter;photo(n===2?idx:prev,x,y,w,h);c.restore();
      }
      break;
    }
    case 'contact-title': {
      if(idx>0 || p>=.9){current();break;}
      const expand=ease((p-.6)/.30);
      c.fillStyle=r.background;c.fillRect(0,0,W,H);
      const letters=Array.from(titleText.replace(/\s+/g,'')).slice(0,6);
      for(let n=0;n<6;n++) {
        const enter=ease((p-n*.082)/.11);
        if(!enter)continue;
        const x=W*(.07+(n%3)*.29),y=H*(.16+Math.floor(n/3)*.31);
        c.save();c.globalAlpha*=enter;
        photo((idx+n)%count,x,y,W*.265,H*.23);
        c.fillStyle=r.foreground;c.textAlign='center';c.textBaseline='middle';
        c.font=gFont(800,W*.072,KIT_FONTS[r.font].f);c.fillText(letters[n]||'',x+W*.1325,y+H*.263);c.restore();
      }
      if(expand){c.save();c.globalAlpha*=expand;current();c.restore();}
      break;
    }
    case 'letter-trip': {
      if(idx===0 && titleText && p<.80) {
        c.fillStyle=r.background;c.fillRect(0,0,W,H);
        // 단색 바탕과 사진 글씨를 분리해 사용자가 입력한 긴 한글 문구도 같은 방식으로 합성합니다.
        const matte=arTravelTitleCanvas||(arTravelTitleCanvas=document.createElement('canvas'));
        if(matte.width!==W || matte.height!==H){matte.width=W;matte.height=H;}
        const ink=matte.getContext('2d');ink.clearRect(0,0,W,H);ink.save();
        arReferenceCaption(ink,titleText,W,H,H*.32,H*.34,{...r,captionSize:.16},1);
        ink.globalCompositeOperation='source-in';mPhoto(ink,scene(idx),0,0,0,W,H,1.15);ink.restore();
        c.drawImage(matte,0,0,W,H);
      }
      const q=ease((p-(idx===0?.45:0))/(idx===0?.35:.55));
      for(let n=0;n<4;n++) {
        const h=H/4,x=(n%2===0?-1:1)*W*(1-q);
        rect(x,n*h,W,h+.5,current);
      }
      break;
    }
  }
}
function arTravelSubtitle(c,W,H,caption,r,boxes) {
    if(!caption)return;
    c.save();
    const shade=c.createLinearGradient(0,H*.63,0,H*.94);shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(.65,'rgba(0,0,0,.31)');shade.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=shade;c.fillRect(0,H*.63,W,H*.31);arReferenceCaption(c,caption,W,H,H*.73,H*.16,r,1,boxes);c.restore();
}
let arTravelTitleCanvas;
