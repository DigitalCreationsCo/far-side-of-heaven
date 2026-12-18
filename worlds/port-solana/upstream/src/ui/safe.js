// All extents are CSS pixels. Keep the entire box and its direction marker
// inside the display, including on fractional device scale factors.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function placePanel(w,h,boxW,boxH,u,v,out={}){
  const ix=Math.ceil(.04*w)+12,iy=Math.ceil(.04*h)+12;
  const right=w-ix-boxW,bottom=h-iy-boxH;
  const x=u-boxW*.5,y=v-18-boxH;
  const outside=u<0||u>w||v<0||v>h;
  let left=clamp(x,ix,right),top=clamp(y,iy,bottom),onVerticalEdge=false;
  if(outside){
    const dx=u-w*.5,dy=v-h*.5;
    const sx=Math.max(0,(right-ix)/2)/Math.max(.001,Math.abs(dx));
    const sy=Math.max(0,(bottom-iy)/2)/Math.max(.001,Math.abs(dy));
    const scale=Math.min(sx,sy);
    onVerticalEdge=sx<sy;
    left=(w-boxW)*.5+dx*scale;top=(h-boxH)*.5+dy*scale;
  }
  left=Math.round(left);top=Math.round(top);
  const dx=u-left-boxW*.5,dy=v-top-boxH*.5;
  // On a wide card the nearest corner can otherwise point up even though
  // the anchor went out of view to the left.
  const horizontal=outside?onVerticalEdge:Math.abs(dx)*boxH>Math.abs(dy)*boxW;
  out.left=left;out.top=top;
  out.side=horizontal?(dx<0?'left':'right'):(dy<0?'top':'bottom');
  out.tip=Math.round(horizontal?clamp(v-top,9,boxH-9):clamp(u-left,12,boxW-12));
  out.outside=outside;
  return out;
}

// ResizeObserver covers content, font and scale changes. A synchronous
// size query is only needed for the first visible frame of a new title.
export function panelLayout(){
  const sizes=new WeakMap(),position={};
  const watch=new ResizeObserver(entries=>{
    for(const e of entries){
      const n=e.borderBoxSize?.[0],size=sizes.get(e.target);
      if(!size||!n?.inlineSize||!n.blockSize)continue;
      const width=Math.ceil(n.inlineSize),height=Math.ceil(n.blockSize);
      if(size.w===width&&size.h===height)continue;
      // A line break or font change must be reflected before the next paint.
      size.w=width;size.h=height;place(e.target,size.u,size.v);
    }
  });
  function place(el,u,v){
    let size=sizes.get(el);
    if(!size){
      size={w:el.offsetWidth,h:el.offsetHeight};sizes.set(el,size);
      watch.observe(el);
    }
    size.u=u;size.v=v;
    const a=placePanel(innerWidth,innerHeight,size.w,size.h,u,v,position);
    const transform='translate3d('+a.left+'px,'+a.top+'px,0)';
    if(el.style.transform!==transform)el.style.transform=transform;
    if(el.dataset.side!==a.side)el.dataset.side=a.side;
    if(el.classList.contains('ma-docked')!==a.outside)el.classList.toggle('ma-docked',a.outside);
    const tip=a.tip+'px';
    if(el.style.getPropertyValue('--tip')!==tip)el.style.setProperty('--tip',tip);
  }
  function reset(el){
    watch.unobserve(el);sizes.delete(el);el.style.removeProperty('transform');el.style.removeProperty('--tip');
    delete el.dataset.side;el.classList.remove('ma-docked');
  }
  return {place,reset,dirty:el=>sizes.delete(el)};
}
