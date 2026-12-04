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
      } else if(idx>0 && p<.46) {
        // 2컷 이후에도 셔터·와이프·조리개 변주가 리듬감 있게 이어집니다.
        const q=ease(p/.46);
        const phase=idx%4;
        if(phase===1) {
          const w=W*(.04+.96*q);
          rect((W-w)/2,0,w,H,current);
        } else if(phase===2) {
          const h=H*(.05+.95*q);
          rect(0,(H-h)/2,W,h,current);
        } else if(phase===3) {
          const edge=W*q;
          rect(0,0,edge,H,current);
          if(q<1){c.fillStyle='rgba(255,255,255,'+(.45*(1-q))+')';c.fillRect(edge-2,0,4,H);}
        } else {
          circle(W*.5,H*.48,Math.hypot(W,H)*.65*q,current);
        }
      } else current();
      if(idx===0 && titleText){overlay(.12*ease((p-.48)/.22));arReferenceCaption(c,titleText,W,H,H*.35,H*.30,{...r,captionSize:.115},ease((p-.50)/.20));}
      break;
    }
    case 'spectrum-slices': {
      if(idx>0) {
        // 후반부 컷마다 X자 창 · 3단 가로 슬라이드 · 사선 컬러 플래시를 번갈아 리듬감을 유지합니다.
        const phase=idx%3;
        const q=ease(p/.60);
        if(phase===1) {
          mask(()=>{
            quad(0,0,W*q,0,W*.5*q,H*.5,0,H*q);
            quad(W,H,W*(1-q),H,W*(1-.5*q),H*.5,W,H*(1-q));
          },current);
          if(p>.24){
            const width=W*ease((p-.24)/.45);
            rect((W-width)/2,0,width,H,current);
          }
        } else if(phase===2) {
          const dir=(Math.floor(idx/3)%2)?-1:1;
          for(let n=0;n<3;n++) {
            const slide=ease((p-n*.065)/.47),x=(1-slide)*W*(n%2?dir:-dir);
            rect(x,n*H/3,W,H/3+.5,current);
          }
        } else {
          const colors=['#338eef','#5cdb73','#f8ba33','#e66c52'];
          const slant=W*.32,width=(W+slant)/colors.length;
          for(let n=0;n<colors.length;n++) {
            const sq=ease((p-.04*n)/.50),x=n*width-slant;
            if(!sq)continue;
            mask(()=>quad(x+slant,0,x+slant+width*sq+1,0,x+width*sq+1,H,x,H),()=>{
              current();c.fillStyle=colors[(n+idx)%colors.length];
              c.globalAlpha*=.38*(1-ease((p-.28)/.38));c.fillRect(0,0,W,H);
            });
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
      const spread=ease(p/.74),radius=Math.hypot(W,H);
      const blades=[4,3,6,4][idx%4];
      const dir=idx%2?-1:1;
      const pivots=[[.45,.48],[.55,.42],[.48,.56],[.50,.48]][idx%4];
      const cx=W*pivots[0],cy=H*pivots[1];
      for(let n=0;n<blades;n++) {
        const step=Math.PI*2/blades;
        const angle=step*n-.65+(idx*.35);
        if(!spread)continue;
        mask(()=>{c.moveTo(cx,cy);c.arc(cx,cy,radius,angle,angle+step*spread+.004);c.closePath();},()=>{
          c.translate(W/2,H/2);c.rotate(dir*(1-spread)*.34);c.scale(1+.58*(1-spread),1+.58*(1-spread));c.translate(-W/2,-H/2);current();
        });
      }
      break;
    }
    case 'mirror-chevron': {
      current();
      const remaining=1-ease((p-.14)/.56);
      if(!remaining)break;
      const phase=idx%3;
      if(phase===0) {
        for(const side of [-1,1]){
          const edge=side===-1?0:W,x=edge-side*remaining*W*.57;
          mask(()=>{c.moveTo(edge,0);c.lineTo(x,H*.5);c.lineTo(edge,H);c.closePath();},()=>{
            c.translate(W,0);c.scale(-1,1);photo(prev,0,0,W,H,1.12);
          });
        }
      } else if(phase===1) {
        for(const side of [-1,1]){
          const edge=side===-1?0:H,y=edge-side*remaining*H*.57;
          mask(()=>{c.moveTo(0,edge);c.lineTo(W*.5,y);c.lineTo(W,edge);c.closePath();},()=>{
            c.translate(0,H);c.scale(1,-1);photo(prev,0,0,W,H,1.12);
          });
        }
      } else {
        const edge=W*remaining*1.15;
        mask(()=>{quad(0,0,edge,0,edge-W*.35,H,0,H);},()=>photo(prev,0,0,W,H,1.10));
      }
      break;
    }
    case 'orbit-strip': {
      const dir=(idx%4<2)?1:-1;
      if(idx%2){
        const open=ease((p-.12)/.54);
        overlay(.82*(1-open));
        const x=W*(.50+dir*.64*open),radius=W*.19;
        circle(x,H*.5,radius,()=>photo(prev,x-radius,H*.5-radius,radius*2,radius*2));
        if(open>0) {
          if(idx%4===3) rect(0,H*(1-open)/2,W,H*open,current);
          else rect(W*(1-open)/2,0,W*open,H,current);
        }
        break;
      }
      const expand=ease((p-.46)/.34),radius=W*.19;
      overlay(.87*(1-expand));
      for(let n=-2;n<=2;n++) {
        if(n===0)continue;
        const x=W*(.5+n*.34+dir*(1-ease(p/.42))*.92);
        circle(x,H*.5,radius,()=>photo(Math.max(0,Math.min(count-1,idx+n)),x-radius,H*.5-radius,radius*2,radius*2));
      }
      const x=W*(.5+dir*(1-ease(p/.42))*.92),rad=radius+Math.hypot(W,H)*.53*expand;
      circle(x,H*.5,rad,current);
      break;
    }
    case 'five-lenses': {
      if(idx%3!==0){
        const q=ease(p/.64);
        if(idx%3===1) {
          const horiz=(Math.floor(idx/3)%2)===1;
          const mid=horiz?W*(.42+.58*q):W*(.19+.81*q);
          if(q<1)overlay(.18*(1-q));
          const h=horiz?H*(.22+.78*q):H*(.46+.54*q);
          rect((W-mid)/2,(H-h)/2,mid,h,()=>photo(idx,(W-mid)/2,(H-h)/2,mid,h,1.03));
        } else {
          current();
          const flash=.45*(1-ease(p/.24));if(flash>0){c.fillStyle='rgba(255,255,255,'+flash+')';c.fillRect(0,0,W,H);}
        }
        break;
      }
      const open=ease((p-.38)/.40);
      overlay(.87*(1-open));
      [[.23,.27],[.77,.27],[.23,.63],[.77,.63],[.5,.45]].forEach(([x,y],n)=>{
        const radius=W*.18*ease((p-.035*((n+idx)%5))/.18);
        if(radius>0)circle(x*W,y*H,radius,()=>photo((idx+n)%count,x*W-radius,y*H-radius,2*radius,2*radius));
      });
      if(open>0)rect(W*(1-open)/2,0,W*open,H,current);
      break;
    }
    case 'focus-stack': {
      const open=ease((p-.26)/.46);
      if(open===1){current();break;}
      const dir=idx%3; // 0: 아래서 위로, 1: 왼쪽에서, 2: 오른쪽에서
      c.save();c.filter='blur('+Math.max(.1,W*.015*(1-open))+'px)';photo(prev,-W*.06,-H*.06,W*1.12,H*1.12);c.restore();
      for(let n=0;n<3;n++) {
        const enter=ease((p-.055*n)/.23);
        if(!enter)continue;
        const w=W*(.52+.48*open),h=H*(.39+.61*open);
        const sx=dir===1?-W*.18*(1-enter):dir===2?W*.18*(1-enter):0;
        const sy=dir===0?H*.12*(1-enter):0;
        const x=(W-w)/2+W*(n-1)*.13*(1-open)+sx,y=(H-h)/2+H*(n-1)*.08*(1-open)+sy;
        c.save();c.globalAlpha*=enter;
        if(open<1 && n<2){
          c.translate(x+w/2,y+h/2);c.rotate((n===0?-1:1)*(idx%2?1:-1)*.045*(1-open));c.translate(-(x+w/2),-(y+h/2));
        }
        photo(n===2?idx:prev,x,y,w,h);c.restore();
      }
      break;
    }
    case 'contact-title': {
      if(idx>0) {
        // 2컷 이후에도 컨택트 필름 감성의 3분할 슬라이드 · 프린트 확장 · 4분할 그리드가 교차로 이어집니다.
        if(p>=.56){current();break;}
        const q=ease(p/.56);
        const phase=idx%3;
        if(phase===1) {
          for(let n=0;n<3;n++) {
            const sq=ease((p-n*.05)/.42),x=(1-sq)*W*(n%2?-1:1);
            rect(x,n*H/3,W,H/3+.5,current);
          }
        } else if(phase===2) {
          const w=W*(.48+.52*q),h=H*(.42+.58*q);
          overlay(.45*(1-q));
          rect((W-w)/2,(H-h)/2,w,h,current);
        } else {
          for(let n=0;n<4;n++) {
            const sq=ease((p-n*.055)/.38);
            if(!sq)continue;
            const col=n%2,row=Math.floor(n/2);
            rect(col*W/2,row*H/2,W/2+.5,H/2+.5,()=>{
              c.save();c.globalAlpha*=sq;current();c.restore();
            });
          }
        }
        break;
      }
      if(p>=.9){current();break;}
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
      const q=ease((p-(idx===0?.45:0))/(idx===0?.35:.52));
      if(idx>0 && idx%2===0) {
        // 짝수 후속 컷은 세로 4기둥 상하 교차 슬라이드로 변주
        for(let n=0;n<4;n++) {
          const w=W/4,y=(n%2===0?-1:1)*H*(1-q);
          rect(n*w,y,w+.5,H,current);
        }
      } else {
        for(let n=0;n<4;n++) {
          const h=H/4,x=(n%2===0?-1:1)*W*(1-q);
          rect(x,n*h,W,h+.5,current);
        }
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
