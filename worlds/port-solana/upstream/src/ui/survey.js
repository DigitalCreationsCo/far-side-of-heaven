// The terrain renderers expose metres, x east and z south. Paint once at
// one pixel/metre, then choose a filtered overview when the radar zooms out.
export const sea='#124c60', land='#253843', extent=1664;
function path(c,points,fill,stroke,width=1) {
  if (!points?.length)return;
  c.beginPath();
  for(const p of points)c.lineTo(p[0],p[p.length-1]);
  if(fill){c.closePath();c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
function coast(c,city) {
  const water=city.water||{}, lines=city.shoreline||[];
  c.fillStyle=land;c.fillRect(-extent,-extent,extent+550,extent*2);
  const beach=lines.find(p=>p.kind==='beach')||water.ocean?.slice(0,-2);
  if(beach && water.bay){
    const west=water.bay.filter(p=>p[0]>770);
    path(c,[...beach,...west],land);
    const dunes=beach.map(([x,z])=>[city.beachStart?.(z)??x-110,z]);
    const wet=beach.map(([x,z])=>[x-14+2*Math.sin(z/14),z]);
    path(c,[...beach,...dunes.slice().reverse()],'#aa946e');
    path(c,[...beach,...wet.reverse()],'#c8b58f');
    const line=dunes.map(([x,z])=>[x+11+2*Math.sin(z/38),z]);
    path(c,line,null,'#708263',22);
    path(c,dunes.map(([x,z])=>[x+6,z]),null,'#e8d5aa',4.1);
    for(let z=-1440;z<1440;z+=128){
      const x=city.beachStart?.(z)??1130;
      const k=z+80;
      path(c,[[x-20,k],[x+15,k],[x+34,k+6],[x+61,k+6]],null,'#e9ce9d',3);
    }
  }
  for(const w of [water.bay,water.ocean,...water.canals||[],...water.marinaBasins||[]])path(c,w,sea);
  for(const w of water.islands||[])path(c,w,land);
  for(const s of lines){
    const sandy=s.kind==='beach';
    if(sandy) {
      for(const [d,col] of [[44,'#186377'],[25,'#247e88'],[8,'#3e9795']]){
        const contour=s.map(([x,z])=>[x+d+Math.sin(z/21)*d*.13,z]);
        path(c,[...s,...contour.reverse()],col);
      }
      path(c,s,null,'#99d0be',3);
    }else{
      path(c,s,null,'#77ebdf17',23);
      path(c,s,null,'#77ebdf20',9);
      path(c,s,null,'#80b6bd',2.7);
    }
  }
  // Match the seven main jetties and double-sided finger docks in marine.js.
  for(const polygon of water.marinaBasins||[]){
    const a=polygon[0],b=polygon[2];
    const x=Math.min(a[0],b[0]),z=Math.min(a[1],b[1]);
    const length=Math.min(56,Math.abs(b[0]-a[0])-6);
    c.fillStyle='#d7c296';
    for(let k=0;k<7;k++){
      const at=z+22+42*k;
      c.fillRect(x,at-2,length,4);
      for(let j=0;j<4;j++)c.fillRect(x+2.3+15.04*j,at-12,2.6,24);
    }
  }
}
function parcels(c,game) {
  const city=game.city, palette={
    park:'#416d58',plaza:'#68685f',parking:'#40505a',house:'#3d5b50',mansion:'#466454',
    marina:'#486761',vacant:'#354e49',container_yard:'#544f51',deco_hotel:'#495860'
  };
  for(const lot of city.lots||[]){
    path(c,lot.polygon,palette[lot.zoning]||'#3c4d58',land,1.5);
    if(lot.zoning==='park'){
      const [a,b,d,e]=lot.polygon;
      const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
      const center=mid(a,d);
      path(c,[mid(a,b),center,mid(d,e)],null,'#699577',3.7);
      path(c,[mid(e,a),center,mid(b,d)],null,'#699577',3.7);
    }
  }
  c.fillStyle='#588269';
  for(const t of game.buildings?.gardens||[]){
    if(t.kind==='hedge')continue;
    c.beginPath();c.arc(t.x,t.z,3.2,0,Math.PI*2);c.fill();
  }
  for(const f of game.buildings?.footprints||[]){
    const {x,z,w,d,rotY,height}=f;
    if(!(w>0&&d>0))continue;
    c.save();c.translate(x,z);
    const shade=Math.min(5,1.8+height*.038);
    // Map-space shadow is independent of the building's local axes.
    c.translate(1.5,shade);c.rotate(-rotY);
    c.fillStyle='#172734';c.fillRect(-w/2,-d/2,w,d);
    c.rotate(rotY);c.translate(-1.5,-shade);c.rotate(-rotY);
    c.fillStyle=height>56?'#82919a':height>18?'#738591':'#627784';
    c.fillRect(-w/2,-d/2,w,d);
    c.lineWidth=1.3;c.strokeStyle='#394d5b';c.strokeRect(-w/2,-d/2,w,d);
    if(w>19&&d>16){
      c.strokeStyle='#97a9b3a0';c.lineWidth=1.35;
      c.strokeRect(2.4-w/2,2.4-d/2,w-4.8,d-4.8);
    }
    c.restore();
  }
}
function streets(c,city) {
  const classes={alley:0,service:0,street:1,avenue:2,causeway:3,beach_drive:2,ramp:4,highway:5};
  const roads=Array.from({length:6},()=>new Path2D());
  const medians=new Path2D();
  for(const e of city.roads?.edges||[]){
    const k=classes[e.kind]??1,p=roads[k];
    for(let i=0;i<e.points.length;i++){
      const [x,,z]=e.points[i];
      if(i)p.lineTo(x,z);else p.moveTo(x,z);
      if(e.median&&k===2){if(i)medians.lineTo(x,z);else medians.moveTo(x,z)}
    }
  }
  c.lineCap='round';c.lineJoin='round';
  roads.forEach((p,k)=>{
    const w=[3.8,7.7,12.6,14.8,9.6,20][k];
    c.lineWidth=w+3.5;c.strokeStyle='#1b303c';c.stroke(p);
    c.lineWidth=w;c.strokeStyle=['#93a3ab','#bdc9c9','#f0eddc','#efe6cd','#edbc82','#ffc373'][k];c.stroke(p);
    if(k===2){c.lineWidth=2.6;c.strokeStyle='#63836f';c.stroke(medians)}
    if(k===5){c.lineWidth=3.75;c.strokeStyle='#805d49';c.stroke(p)}
  });
}
export function survey(game){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=extent*2;
  const c=canvas.getContext('2d',{alpha:false});
  c.translate(extent,extent);c.fillStyle=sea;c.fillRect(-extent,-extent,extent*2,extent*2);
  if(game.city){
    coast(c,game.city);parcels(c,game);streets(c,game.city);
  }
  const half=document.createElement('canvas');half.width=half.height=extent;
  const h=half.getContext('2d',{alpha:false});h.imageSmoothingQuality='high';
  h.drawImage(canvas,0,0,extent,extent);
  return {canvas,half};
}
