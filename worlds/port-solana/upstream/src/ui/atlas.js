import {guidance} from './route.js';

// Cache the survey once. Both views use the same projection (east/right,
// south/down) and vector overlays, so a pin never drifts between them.
import {survey,extent,land,sea} from './survey.js';

function inside(x,z,poly) {
  let ok=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if ((a[1]>z)!==(b[1]>z) && x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])ok=!ok;
  }
  return ok;
}
export function district(game,p) {
  const city=game.city,at=city?.districtAt?.(p.x,p.z);
  if(at)return city.precincts?.find(d=>d.id===at)?.name||at.replaceAll('_',' ').toUpperCase();
  const d=city?.districts?.find(d=>inside(p.x,p.z,d.polygon));
  return ({deco_beach:'Heritage Quarter',bay:'Lumen Bay',downtown:'The Spires',las_palmas:'The Terraces',port:'Orbital Port',
    suburb:'The Groves',wetland:'The Wild',midtown:p.x< -45?'Holo Arts':'Core Precinct',highway:'Maglev Spine'})[d?.id]||d?.name||'Port Solana';
}
export function player(game) {
  return game.player?.vehicle?.position || game.player?.position || game.city?.spawns?.player || game.camera.position;
}
const arrow=new Path2D('M0 -14 L10 10 L0 6 L-10 10 Z');
const mark=new Path2D('M0 -9 L9 0 L0 9 L-9 0 Z');
const bag=new Path2D('M-6 -3H6L7 6H-7ZM-3 -2V-4A3 3 0 0 1 3 -4V-2');
export function atlas(game,mini) {
  const base=survey(game), custom=new Map(), gps=guidance(game);
  const c=mini.getContext('2d');
  const shops=[];
  for (const lot of game.city?.lots||[]) {
    if (!['shop','gas_station','beach_club'].includes(lot.zoning))continue;
    const [x,z]=lot.front.point;
    if(shops.every(o=>(o.x-x)**2+(o.z-z)**2>155**2))shops.push({x,z,kind:'shop'});
  }
  function draw(c,w,h,x,z,scale,angle,full=false) {
    const p=player(game);
    const safe=game.ui?.settings.palette==='safe';
    const mint=safe?'#72d5ff':'#82ffe0',mission=safe?'#ffe365':'#ffdb88',policeColor=safe?'#ff96dd':'#ff8a77';
    const sin=Math.sin(angle),cos=Math.cos(angle);
    const X=(a,b)=>w/2+scale*((a-x)*cos+(b-z)*sin);
    const Y=(a,b)=>h/2+scale*((b-z)*cos-(a-x)*sin);
    c.fillStyle=sea;c.fillRect(0,0,w,h);
    c.save();c.translate(w/2,h/2);c.rotate(-angle);c.scale(scale,scale);
    if(game.city){
      // The survey ends in wetlands on the western edge. Continue the
      // mainland behind the sheet so the city never looks like a box at sea.
      c.fillStyle=land;c.fillRect(-12000-x,-12000-z,12550,24000);
    }
    c.imageSmoothingQuality=full?'high':'medium';
    // At motorway speeds ease through the resolution change. A hard cut
    // would cause the roofs to sparkle when speed hovers near the boundary.
    const mix=full ? +(scale>=.71) : Math.min(1,Math.max(0,(scale*2-.65)/.13));
    if(mix<1)c.drawImage(base.half,-extent-x,-extent-z,extent*2,extent*2);
    if(mix>0) {
      c.globalAlpha=mix;
      c.drawImage(base.canvas,-extent-x,-extent-z,extent*2,extent*2);
    }
    c.restore();
    if(full) {
      c.save();
      if(game.city){
        c.lineWidth=1;
        const west=X(-1510,0),east=X(1250,0);
        for(const side of [1,-1]){
          const edge=side>0?east:west;
          c.strokeStyle=side>0?'#8be6d61c':'#9cd8ae12';
          for(let j=1;j<25;j++){
            c.beginPath();
            for(let v=0;v<=h+6;v+=6){
              const a=(v-h/2)/scale+z;
              const curl=(Math.sin(a/76+j*.44)*7+Math.sin(a/148+j*.34)*25+Math.sin(a/38)*5)*(side<0?1.3:1);
              c.lineTo(edge+side*scale*(j*59+curl),v);
            }
            c.stroke();
          }
        }
      }
      c.beginPath();c.lineWidth=.75;c.strokeStyle='#cbe2de20';
      for(let i=-2800;i<=2800;i+=400){
        c.moveTo(X(i,0),0);c.lineTo(X(i,0),h);c.moveTo(0,Y(0,i));c.lineTo(w,Y(0,i));
      }
      c.stroke();c.lineJoin='round';c.lineWidth=4;c.strokeStyle='#162830c9';c.textAlign='center';c.textBaseline='middle';
      const occupied=[];
      function reserve(u,v,a,b){
        if(occupied.some(q=>Math.abs(u-q.u)<a+q.a && Math.abs(v-q.v)<b+q.b))return false;
        occupied.push({u,v,a,b});return true;
      }
      reserve(X(p.x,p.z),Y(p.x,p.z),16,16);
      const districts=game.city?.precincts||game.city?.districts||[];
      for(const d of districts){
        if(!d.polygon?.length||['highway','spine'].includes(d.id))continue;
        const poly=d.polygon, center=poly.reduce((a,p)=>[a[0]+p[0]/poly.length,a[1]+p[1]/poly.length],[0,0]);
        const [a,b]=({deco_beach:[1040,-817],bay:[689,406],ocean:[1470,-270],suburb:[-1150,-341],
          downtown:[236,-563],midtown:[-73,804],las_palmas:[-358,-414],port:[90,-1107],wetland:[-1210,1430]})[d.id]||center;
        const wet=d.id==='bay'||d.id==='ocean'||d.id==='lumen';
        c.save();c.translate(X(a,b),Y(a,b));if(wet)c.rotate(-Math.PI/2);
        c.font=wet?'italic 17px Georgia':'bold '+Math.min(19,12+scale*7)+'px Segoe UI';
        c.letterSpacing=wet?'3px':'1.15px';
        const name=wet?d.name:d.name.toUpperCase();
        c.fillStyle=wet?'#a0d7dd':'#fff7e6';
        const half=c.measureText(name).width/2+7;
        if(reserve(X(a,b),Y(a,b),wet?11:half,wet?half:12)){c.strokeText(name,0,0);c.fillText(name,0,0)}
        c.restore();
      }
      c.font='600 13px Segoe UI';c.fillStyle='#eff4ea';
      for(const a of game.city?.landmarks||[]) {
        if(scale<.46 && !['stadium','cruise','island','marina','beach_club','hospital','las_palmas'].includes(a.id))continue;
        if(scale<.83 && a.id==='beach_drive')continue;
        const u=X(a.x,a.z),v=Y(a.x,a.z);
        if(u<-90||v<-48||u>w+90||v>h+48)continue;
        if(!reserve(u,v+10,c.measureText(a.name).width/2+7,17))continue;
        c.beginPath();c.arc(u,v,4,0,7);c.stroke();c.fill();
        c.strokeText(a.name,u,v+16);c.fillText(a.name,u,v+16);
      }
      if(scale>1.04){
        const streets=new Set();
        c.font='600 12px Segoe UI';c.fillStyle=land;c.strokeStyle='#edf2dfb5';c.lineWidth=2.5;
        for(const e of game.city?.roads?.edges||[]){
          if(!e.name||streets.has(e.name)||e.length*scale<124||e.kind==='alley')continue;
          const [a,,b]=e.points[0],[d,,f]=e.points.at(-1);
          const u=X((a+d)/2,(b+f)/2),v=Y((a+d)/2,(b+f)/2);
          if(u<60||u>w-60||v<60||v>h-60)continue;
          const wide=Math.abs(d-a)>Math.abs(f-b),half=c.measureText(e.name).width/2+6;
          if(!reserve(u,v,wide?half:10,wide?10:half))continue;
          c.save();c.translate(u,v);c.rotate(Math.atan((f-b)/(d-a)));c.strokeText(e.name,0,0);c.fillText(e.name,0,0);c.restore();
          streets.add(e.name);
        }
      }
      if(scale>.48)for(const a of shops){
        if(reserve(X(a.x,a.z),Y(a.x,a.z),11,11))blip(a,'shop');
      }
      c.restore();
    }
    if(gps.point){
      c.save();c.lineJoin='round';c.lineCap='round';
      const route=gps.path;
      c.beginPath();c.moveTo(X(p.x,p.z),Y(p.x,p.z));
      for(const pt of route)c.lineTo(X(pt.x,pt.z),Y(pt.x,pt.z));
      const target=gps.point,last=route.at(-1)||p;
      const foot=Math.hypot(last.x-target.x,last.z-target.z)>20;
      if(!foot)c.lineTo(X(target.x,target.z),Y(target.x,target.z));
      c.lineWidth=8;c.strokeStyle='#042729c9';c.stroke();
      c.lineWidth=full?4.5:5.5;c.strokeStyle=mint;c.stroke();
      if(foot) {
        c.beginPath();c.moveTo(X(last.x,last.z),Y(last.x,last.z));
        c.lineTo(X(target.x,target.z),Y(target.x,target.z));
        c.setLineDash([2,6]);c.lineWidth=3.5;c.stroke();
      }
      c.restore();
    }
    const g=game.gameplay;
    if(g?.police?.searching && g.police.lastSeen) {
      const a=g.police.lastSeen;
      c.beginPath();c.arc(X(a.x,a.z),Y(a.x,a.z),scale*(g.police.searchRadius||120),0,2*Math.PI);
      c.fillStyle=safe?'#ff96dd37':'#ff766233';c.fill();c.strokeStyle=policeColor;c.lineWidth=1;c.stroke();
    }
    for(const a of g?.police?.cones||[]) {
      const dir=Math.PI/2-a.heading-angle;
      const u=X(a.x,a.z),v=Y(a.x,a.z);
      c.beginPath();c.moveTo(u,v);c.arc(u,v,a.range*scale,dir-a.angle,dir+a.angle);
      c.fillStyle=safe?'#ff96dd80':'#ff846b83';c.fill();
      c.beginPath();c.arc(u,v,4.5,0,7);c.fillStyle=policeColor;c.fill();
    }
    function blip(a,kind) {
      let u=X(a.x,a.z),v=Y(a.x,a.z);
      if(!full && (kind==='mission'||kind==='waypoint')) {
        const r=Math.max(1,Math.abs(u-w/2)/(w/2-14),Math.abs(v-h/2)/(h/2-14));
        u=w/2+(u-w/2)/r;v=h/2+(v-h/2)/r;
      } else if(u<-12||v<-12||u>w+12||v>h+12)return;
      if(kind==='mission'||kind==='waypoint'){
        // A job can start within ten metres of spawn. Pull a close blip
        // along its bearing just enough that the player arrow can't bury it.
        const px=X(p.x,p.z),py=Y(p.x,p.z),range=Math.hypot(u-px,v-py);
        if(range<23) {
          u=px+(range?(u-px)*23/range:0);
          v=py+(range?(v-py)*23/range:-23);
          c.beginPath();c.moveTo(px,py);c.lineTo(u,v);
          c.lineWidth=1.5;c.strokeStyle=kind==='mission'?mission:mint;c.stroke();
        }
      }
      c.save();c.translate(u,v);c.lineWidth=2;c.strokeStyle='#0b212c';c.lineJoin='round';
      if(kind==='shop') {
        c.beginPath();c.arc(0,0,10,0,7);c.fillStyle='#143337';c.fill();
        c.strokeStyle='#b2e3d0';c.lineWidth=1.5;c.stroke(bag);
      } else if(kind==='landmark'){
        c.beginPath();c.arc(0,0,4,0,7);c.fillStyle='#fff7ea';c.fill();c.stroke();
      } else {
        c.fillStyle=kind==='waypoint'?mint:kind==='police'?policeColor:mission;
        c.fill(mark);c.stroke(mark);
        c.fillStyle='#152a32';c.fillRect(-2,-2,4,4);
      }
      if(full&&a.label) {
        c.font='600 13px Segoe UI';c.textAlign='center';c.fillStyle='#fff7ea';c.lineWidth=3;
        c.strokeText(a.label,0,25);c.fillText(a.label,0,25);
      }
      c.restore();
    }
    if(!full)for(const a of shops)blip(a,'shop');
    for(const a of custom.values())blip(a,a.kind);
    for(const a of g?.missions?.markers||[])blip(a,'mission');
    if(g?.missions?.current?.target)blip(g.missions.current.target,'mission');
    if(gps.point)blip(gps.point,'waypoint');
    c.save();c.translate(X(p.x,p.z),Y(p.x,p.z));
    c.rotate(Math.PI-(game.player?.vehicle?.heading??game.player?.heading??Math.PI-angle)-angle);
    c.strokeStyle='#0a2327';c.fillStyle=mint;c.lineWidth=4;c.lineJoin='round';c.stroke(arrow);c.fill(arrow);c.restore();
    if(!full){
      const r=Math.min((w/2-14)/Math.abs(sin),(h/2-14)/Math.abs(cos));
      c.save();c.translate(w/2-sin*r,h/2-cos*r);
      c.fillStyle='#0b2028';c.beginPath();c.arc(0,0,9,0,7);c.fill();
      c.fillStyle='#f9f4e7';c.font='bold 11px Arial';c.textAlign='center';c.fillText('N',0,4);c.restore();
    }
  }
  let angle,range=.76,elapsed=1,lastX=Infinity,lastZ=Infinity,lastHeading,mode;
  function radar(dt,orientation) {
    const d=game.camera.matrixWorld.elements,p=player(game);
    const target=orientation==='north-up'?0:Math.atan2(-d[8],d[10]);
    if(mode!==orientation){angle=target;mode=orientation;elapsed=1}
    elapsed+=dt;
    const delta=Math.atan2(Math.sin(target-angle),Math.cos(target-angle));
    const heading=game.player?.vehicle?.heading??game.player?.heading;
    const zoom=.76/(1+Math.min(1.48,(game.player?.vehicle?.speed||0)/31));
    const moving=Math.abs(delta)>.0008||(Math.abs(p.x-lastX)+Math.abs(p.z-lastZ))*range>.26||
      Math.abs(zoom-range)>.0012||heading!==lastHeading;
    if(elapsed<(moving?.014:.088))return;
    // Interpolate on the shortest angular arc even across 359° / 0°.
    angle+=Math.abs(delta)<.001?delta:delta*(1-Math.exp(-elapsed*21));
    range+=Math.abs(zoom-range)<.0012?zoom-range:(zoom-range)*(1-Math.exp(-elapsed*4.9));
    elapsed=0;lastX=p.x;lastZ=p.z;lastHeading=heading;
    c.setTransform(2,0,0,2,0,0);
    draw(c,mini.width/2,mini.height/2,p.x,p.z,range,angle);
  }
  return {radar,draw,custom,gps};
}
