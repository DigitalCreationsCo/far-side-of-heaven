import { habitatLibrary,setback } from './ecology.js';
import { treeLibrary } from './trees.js';
import { Form, V, C, TAU, dir, stroke } from './mesh.js';
import { marsh,openWetland,inArcadePool } from './marsh.js';
import { registerBeds,strelitzia } from './gardens.js';
import { palmLibrary } from './palms.js';

function blade(c,x,y,angle,w,h,color) {
  c.save();c.translate(x,y);c.rotate(angle);
  c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-w,-h*.17,-w*.53,-h*.89,0,-h);
  c.bezierCurveTo(w,-h*.67,w,-h*.2,0,0);
  c.fillStyle=color;c.fill();
  c.beginPath();c.moveTo(0,0);
  c.bezierCurveTo(-w,-h*.17,-w*.53,-h*.89,0,-h);
  c.quadraticCurveTo(-w*.13,-h*.58,0,0);
  c.fillStyle=angle<0?'#f0efc035':'#242d1f4c';c.fill();
  stroke(c,'#fffad76b',Math.max(1,w*.086),0,0,0,-h*.89);
  if(w>11){
    for(let i=0;i<3;i++){
      const row=h*(.17+.15*i);
      stroke(c,'#e9f4b83f',1.03,-.58*w,-row-.14*h,-.038*w,-row,.55*w,-row-.17*h);
    }
  }
  c.restore();
}

function foliage(c,k,r) {
  if(k===11||k===12) {
    const oats=k===12;
    for(let i=0;i<(oats?91:116);i++) {
      const x=r()*336+88, y=505+r()*17, h=73+r()*(oats?191:318);
      const dx=(r()-.5)*158, l=89+Math.floor(149*r());
      c.fillStyle=`rgb(${l+7},${l+21},${l*.65})`;
      c.beginPath();c.moveTo(x,y);
      c.quadraticCurveTo(x+dx*.3,y-h*1.2,x+dx,y-h);
      c.quadraticCurveTo(x+dx*.28+2,y-h*1.15,x+4+r()*3,y);c.fill();
    }
    if(oats)for(let i=0;i<16;i++) {
      const x=r()*229+148, y=103+r()*143, dx=(r()-.5)*214;
      stroke(c,'#e2c88a',2.3,x,512,x+dx*.24,266,x+dx,y);
      for(let j=0;j<10;j++)blade(c,x+dx+dx*.012*j,y-j*7,j%2?.53:-.53,2+r()*1.5,12+r()*7,'#edd99e');
    }
    return;
  }
  if(k===14) {
    for(let i=0;i<170;i++) {
      const x=32+r()*448,l=85+398*r();
      for(let j=0;j<l;j+=9) {
        const v=140+Math.floor(74*r());
        const t=x+Math.sin(j*.066+x)*4;
        stroke(c,`rgb(${v},${v+4},${v*.9})`,1+r()*4,t,j,t+(r()-.5)*13,j+15);
      }
    }return;
  }
  if(k===15) {
    for(let i=0;i<16;i++) {
      blade(c,230+47*r(),503,(r()-.5)*1.28,12+r()*29,257+r()*215,i%2?'#93b772':'#d1e4ac');
    }
    for(let i=0;i<6;i++) {
      const x=r()*290+111, y=85+r()*172;
      stroke(c,'#a8c189',7,256,512,x,y);
      for(let j=0;j<4;j++)blade(c,x,y,.16+j*.38,10,35+r()*32,j===3?'#775b94':'#ff9823');
    }return;
  }
  if(k===13){
    for(let i=0;i<52;i++){
      const x=50+392*r(),y=60+r()*410;
      stroke(c,'#c8b278',3,x-44,y+27,x+32,y-45,x+50,y+25);
      for(let j=0;j<5;j++)blade(c,x+(r()-.5)*87,y+r()*23,r()*6,9+r()*10,r()*33+7,'#c8ca9b');
    }return;
  }
  const bloom=k===9, croton=k===10;
  const n=k===6?32:k===7?23:15;
  for(let i=0;i<n;i++){
    const a=i*2.4, rad=52+r()*113, x=256+rad*Math.sin(a),y=257+rad*Math.cos(a);
    stroke(c,'#8c7b51',3,256,490,252,y,x,y);
    for(let j=0;j<19;j++) {
      const px=x+(r()-.5)*86,py=y+(r()-.5)*76;
      const l=104+r()*148*(1-py/1150);
      const tint=croton?['#b09735','#ce5830','#8c9b36','#992f24','#7e942c'][j%5]:
          `rgb(${l},${l+13},${l*.8})`;
      blade(c,px,py,(r()-.5)*4.8,7+r()*(k===8?28:13),16+r()*(k===8?45:33),tint);
    }
    if(bloom)for(let j=0;j<7;j++){
      const X=x+r()*48-26,Y=y+r()*38-34;
      for(let n=0;n<5;n++)blade(c,X,Y,n*1.256,9,12+r()*9,i%2?'#f2405f':'#f96289');
      stroke(c,'#ffca6c',3,X,Y,X+8,Y-8);
    }
  }
}

function spray(f,p,a,size,tile,color,pitch=.37,flex=.42) {
  const width=dir(a,size*.52);
  const up=dir(a+Math.PI/2,Math.sin(pitch)*size*.45,Math.cos(pitch)*size*.5);
  const l=p.clone().sub(width),r=p.clone().add(width);
  f.quad(l.clone().sub(up),r.clone().sub(up),r.add(up),l.add(up),color,tile,flex);
}
function shrub(name,lod,r) {
  if(!lod && name==='paradise')return strelitzia(r);
  const f=new Form();
  const [tile,c,size,height]=({
    grape:[8,0x70932f,1.83,1.62],hedge:[6,0x6b932b,1.46,1.28],
    hibiscus:[9,0xcaaa78,1.46,1.43],croton:[10,0xe3d8b1,.94,.89],paradise:[15,0x9bbb74,1.4,1.4],
    oats:[12,0xb6af74,1.67,1.17],saw:[11,0x9da149,1.99,1.17],
    grass:[11,0x8caa4c,1.83,.26],weed:[11,0x9eae5d,.32,.27],
  })[name];
  const bush=tile<11;
  const grass=tile===11||tile===12;
  const n=lod?3:bush?15:grass?4:5;
  for(let i=0;i<n;i++){
    const a=i*2.4;
    const p=dir(a,size*r()*(lod?.1:.29),grass?-.12:-.066);
    const l=dir(a+1.57,size*(lod?.65:bush?.33:.48));
    const top=p.clone().add(dir(a,(r()-.5)*size*.52,height*(.69+r()*.39)));
    const col=C(c,.67+r()*.68);
    const lo=p.clone().sub(l),hi=top.clone().sub(l);
    f.quad(lo,p.add(l),top.add(l),hi,col,tile,.36);
  }
  if(lod&&name==='saw'){
    // Broad, curling blades fill the top of the clump from an air lane.
    for(let j=0;j<2;j++){
      const a=1.76*j,u=dir(a,size*.52,.14),v=dir(a+1.57,size*.43,.22);
      const p=dir(a,.17,.26);
      const q=(s,t)=>p.clone().addScaledVector(u,s).addScaledVector(v,t);
      f.quad(q(-1,-1),q(1,-1),q(1,1),q(-1,1),C(c,.78),8,.17);
    }
  }
  if(!lod&&bush)for(let i=0;i<8;i++){
    spray(f,dir(i*2.4,r()*size*.32,height*.69),i*2.4,size*.7,tile,c,1.21);
  }
  if(!lod&&grass)for(let j=0;j<(name==='grass'?84:116);j++){
    const a=j*2.4,p=dir(a,size*.44*r(),-.084),w=dir(a+1.57,.004+r()*.006);
    const len=height*(.34+r()*.78);
    const m=p.clone().add(dir(a,.077*r(),len*.68));
    const t=p.clone().add(dir(a,(.056+.34*r())*height,len));
    const leaf=C(c,.82+r()*.83);
    const k=f.point(p.clone().sub(w),C(c,.28),5,.1,0);
    f.point(p.add(w),C(c,.33),5,.8,0);
    f.point(m.clone().addScaledVector(w,.69),leaf,5,.8,.68,.11);
    f.point(m.clone().addScaledVector(w,-.69),leaf,5,.22,.68,.11);
    f.point(t,leaf.multiplyScalar(1.41),5,.5,1,.33);
    f.face(k,k+1,k+2,k+3);f.face(k+3,k+2,k+4);
  }
  return f.geometry();
}

export function nursery(game,grove) {
  const {mat}=palmLibrary(game,grove,foliage);
  treeLibrary(game,grove);
  habitatLibrary(game,grove,mat);
  for(const name of ['grape','hedge','hibiscus','croton','paradise','oats','saw','grass','weed']) {
    const model=lod=>shrub(name,lod,game.rng('bay:shrubs:'+name));
    const small=name==='grass'||name==='weed',wild=name==='oats'||name==='saw';
    grove.species(name,[[model(0),mat,small?14:wild?19:32,!small&&!wild,265],[model(1),mat,small?34:wild?160:192,false,2500]]);
  }
  registerBeds(game,grove,mat);
  marsh(game,grove,mat);
  const vine=new Form();
  for(let i=0;i<7;i++) {
    const a=i*2.4,x=dir(a,.43),z=dir(a+1.57,.42),p=dir(a,.66,.03);
    const u=p.clone().sub(z),v=p.clone().add(z);
    vine.quad(u.clone().sub(x),u.add(x),v.clone().add(x),v.sub(x),0x7d9e3c,13);
    for(let j=0;j<13;j++){
      const o=p.clone().add(dir(j*2.4,.27*j/13));
      const d=dir(j,.076,.017),w=dir(j+1.57,.048,.025);
      vine.quad(o.clone().sub(d),o.clone().sub(w),o.clone().add(d),o.clone().add(w),j%12===0?0xe296db:0x628735,5,.02);
    }
  }
  grove.species('vine',[[vine.geometry(),mat,72,false,380]]);
  return mat;
}

export function plantCity(game,grove,palm) {
  const city=game.city;
  if(!city)return;
  let r=game.rng('gardens');
  const bio=game.rng('groves:beds');
  function bed(x,y,z,count,lot=null) {
    const angle=bio()*TAU;
    for(let i=0;i<count;i++) {
      const a=i*2.4+angle,d=count<=2?.33:.62+1.14*bio();
      const X=x+d*Math.cos(a),Z=z+d*Math.sin(a);
      if(lot&&setback(game,lot,X,Z,2.65))continue;
      const size=count<=2?.52+.26*bio():.84+.6*bio();
      grove.add(count>2&&i%4===0?'canopyBed':'lily',X,y,Z,a,size);
    }
  }
  function plant(k,x,y,z,s=1) {
    grove.add('tree'+k,x,y,z,r()*TAU,s,s*(.87+.32*r()));
    game.physics.addCylinder({center:[x,y+1.7,z],halfHeight:1.76,radius:[.4,.5,.28,.25,.2][k]*s,tag:'tree'});
  }
  for(const list of [city.treeSlots,game.buildings?.gardens])if(list)for(const v of list) {
    const {x,y,z,kind}=v;
    const woodland=city.districtAt?.(x,z)==='groves';
    if(kind==='street_tree'||(woodland&&kind!=='hedge'&&bio()<.67))plant(r()<.35?0:2,x,y,z,(woodland?.93:.74)+.37*r());
    else if(kind==='hedge')grove.add('hedge',x,y,z,r()*TAU,.84+r()*.24);
    else palm(v);
    if(kind!=='hedge'&&(woodland||bio()<.52))bed(x,y,z,bio()<.61?1:2);
    if(r()<.62)grove.add('weed',x+.23,y,z+.18,r()*TAU,.43+r()*.74);
  }
  const gardens=['grape','canopyBed','lily','paradise','hibiscus'];
  for(const lot of city.lots) {
    if(!['park','plaza','vacant'].includes(lot.zoning))continue;
    const [a,b,,c]=lot.polygon, y=lot.groundY;
    const width=Math.hypot(a[0]-b[0],a[1]-b[1]),depth=Math.hypot(a[0]-c[0],a[1]-c[1]);
    const area=width*depth;
    r=game.rng('park:'+Math.round(a[0]*10)+':'+Math.round(a[1]*10));
    // Keep the central lawn at Bayfront open between the two specimen trees.
    const bayfront=Math.hypot((b[0]+c[0])*.5-505.65,(b[1]+c[1])*.5+427.89)<1;
    if(bayfront){
      plant(0,494,y,-431.46,1.16);
      plant(1,517.1,y,-421.43,1.11);
      plant(2,494.2,y,-423.1,1.22);
      // Approximate the pooled light from several ripe capsules.
      for(const [x,z] of [[494.68,-421.05],[491.7,-423.9]])game.render.lights?.addStatic({
        position:[x,y+3.62,z],color:0xffb66a,intensity:7.62,range:5.57,nightOnly:true});
      for(const [X,Z] of [[494,-431.46],[493.5,-423],[495.2,-418.6],[491,-427],[500.6,-417.6],[516.3,-421.4]])bed(X,y,Z,10,lot);
    }
    const plaza=lot.zoning==='plaza';
    for(let i=0;i<area/(plaza?264:149);i++) {
      const u=.12+.76*r(),v=.12+.76*r();
      if(plaza&&Math.abs(u-.5)<.29)continue;
      const x=a[0]+u*(b[0]-a[0])+v*(c[0]-a[0]),z=a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]);
      if(setback(game,lot,x,z,4.3))continue;
      if(bayfront&&Math.hypot(.54*(x-505),z+426)<12.7)continue;
      if(r()<.35)palm({x,y,z});else plant(i%3,x,y,z,.78+r()*.37);
      bed(x,y,z,lot.precinct==='groves'?9:5,lot);
      for(let j=0;j<5;j++) {
        const d=dir(j*2.4,1.53+1.35*r());
        if(setback(game,lot,x+d.x,z+d.z,2.65))continue;
        grove.add(gardens[(i+j)%5],x+d.x,y,z+d.z,r()*TAU,.75+r()*.51);
      }
    }
    if(!plaza)for(let i=0;i<area/7;i++) {
      const u=r(),v=r();
      const x=a[0]+u*(b[0]-a[0])+v*(c[0]-a[0]),z=a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]);
      if(!setback(game,lot,x,z))grove.add('grass',x,y,z,TAU*r(),.7+r()*.76);
    }
  }
  // Shared rear gardens join into continuous bands of engineered forest.
  // Keep the trunks outside the actual buildings and forward landing pads.
  const homes=new Map();
  for(const b of game.buildings?.footprints||[])if(b.zone==='house')homes.set(b.parcelId,b);
  r=game.rng('groves:woodlot');
  for(const lot of city.lots)if(lot.precinct==='groves')for(const parcel of lot.parcels){
    const b=homes.get(parcel.parcelId);
    if(!b||parcel.depth<14)continue;
    const [nx,nz]=parcel.front.dir,[X,Z]=parcel.front.point;
    const {depth,frontage}=parcel,y=parcel.groundY;
    const count=Math.max(1,Math.round(frontage/8.6));
    for(let i=0;i<count;i++){
      const u=frontage*((i+.34+r()*.32)/count-.5),v=depth-2.2-2.8*r();
      const x=X+u*nz-v*nx,z=Z-u*nx-v*nz;
      if((b.x-x)*nx+(b.z-z)*nz<b.d*.5+2.5||setback(game,parcel,x,z,5.6))continue;
      if(city.lotAt(x,z)?.id!==lot.id)continue;
      const k=r()<.57?2:0,s=.73+r()*.31;
      grove.add('tree'+k,x,y,z,TAU*r(),s,1.12+.54*r());
      game.physics.addCylinder({center:[x,y+1.64,z],halfHeight:1.7,radius:.36*s,tag:'tree'});
      bed(x,y,z,5,parcel);
    }
  }
  r=game.rng('estuary:vegetation');
  // Low riverbank thickets, bald cypress stands and ragged edges of sawgrass.
  for(let i=0;i<4300;i++) {
    const x=i<2650?-1514-r()*205:-1670+r()*861,z=i<2650?-1540+r()*3040:1404+r()*230;
    const y=city.groundHeight(x,z);
    if(y<-.35||!openWetland(city,x,z))continue;
    if(i%3===0) {
      plant(y<.25?4:3,x,y,z,.53+.88*r());
      if(y>=.25&&y<.84)grove.add('knees',x,y,z,i*.33,1,1,1,city.groundHeight);
    }
    for(let j=0;j<11;j++) {
      const X=x+r()*19-9.5,Z=z+r()*19-9.5;
      if(!openWetland(city,X,Z,5))continue;
      const h=city.groundHeight(X,Z);
      if(h<-.146)continue;
      const scale=1.15+r()*1.63,angle=TAU*r(),height=.51+r()*1.19;
      if(!inArcadePool(game,X,Z,1.65))grove.add(j%6?'saw':'oats',X,h-.046,Z,angle,scale,height,scale);
      if(j%2===0&&openWetland(city,X+1.3,Z+1.2)){
        const turn=TAU*r();
        if(!inArcadePool(game,X+1.3,Z+1.2,2.1))grove.add('grass',X+1.3,h-.023,Z+1.2,turn,3.35,1.92,3.1);
      }
    }
  }
  // Mature cypress beyond the colonnade, with shorter stilt roots towards
  // the flooded side. Keep the axial opening and narrow watercourse clear.
  for(const ruin of game.buildings?.ruins||[]){
    r=game.rng('wild:succession');
    for(let i=0;i<104;i++){
      const a=r()*TAU,d=21+r()*32;
      const x=ruin.x-6+d*1.19*Math.cos(a),z=ruin.z-8+d*.81*Math.sin(a);
      const y=city.groundHeight(x,z);
      if(z>ruin.z-8&&x>ruin.x-24&&x<ruin.x+21||y<-.35||!openWetland(city,x,z))continue;
      const k=y<.018||r()<.21?4:3;
      plant(k,x,y,z,.81+r()*.79);
      if(k===3)grove.add('knees',x,y,z,r()*TAU,1,1,1,city.groundHeight);
      if(i%3===0)grove.add('reeds',x,y-.01,z,r()*TAU,1.14,.96,1.12,city.groundHeight);
    }
  }
  r=game.rng('estuary:canals');
  // Follow each bank instead of extending new marsh polygons across
  // inland lots. Winding selects the wet side, including around bends.
  for(const canal of city.water.canals) {
    let area=0;
    for(let i=0;i<canal.length;i++){
      const a=canal[i],b=canal[(i+1)%canal.length];
      area+=a[0]*b[1]-a[1]*b[0];
    }
    let remaining=6+r()*17;
    for(let i=0;i<canal.length;i++){
      const a=canal[i],b=canal[(i+1)%canal.length],dx=b[0]-a[0],dz=b[1]-a[1];
      const len=Math.hypot(dx,dz);
      for(;remaining<len;remaining+=16+r()*29){
        const offset=Math.sign(area)*(.3+r()*.71);
        const x=a[0]+(dx*remaining-dz*offset)/len;
        const z=a[1]+(dz*remaining+dx*offset)/len;
        if(x<-1590||city.onLevee?.(x,z,4)||city.surfaceAt(x,z)!=='water')continue;
        plant(4,x,0,z,.7+r()*.45);
      }
      remaining-=len;
    }
  }
  for(const {x,y,z} of city.mangroves||[])plant(4,x,y,z,.74+.51*r());
  const west=city.shoreline.find(v=>v.kind==='seawall'&&v.length>200&&v[0][0]>770);
  if(west)for(const [x,z] of west) {
    if(Math.abs(z+500)<27||Math.abs(z-700)<25||Math.abs(z-65)<25)continue;
    if(Math.cos(z*.036)+r()>.65)plant(4,x-r()*.84,-.11,z,.75+r()*.45);
  }
}
