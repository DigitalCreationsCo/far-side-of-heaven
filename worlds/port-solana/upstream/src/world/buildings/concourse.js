import {CERAMIC,BRONZE,STONE,SMART,COMPUTE,RAIL,STRIP,ION,ink} from './geometry.js';
import {part,pearl,bone,brass,onyx,ice,sun,tau,garden,bench} from './forms.js';

// Shared pictograms. An open diamond with wings marks a flight berth. A
// split tram with two headlamps marks the local exchange on the lower level.
function symbol(a,pad,col=ice,size=1){
  const line=(x,y,u,v,w=.066)=>a.beam([x*size,y*size,0],[u*size,v*size,0],w*size,.037,col,STRIP);
  for(const sign of [-1,1]){
    if(pad){
      line(0,.43,sign*.39,0);
      line(sign*.39,0,0,-.25);
      line(sign*.23,-.31,sign*.59,.04,.044);
      line(0,.117,sign*.139,-.023,.055);
    }else{
      line(sign*.3,.26,sign*.3,-.22);
      line(sign*.3,-.22,0,-.22);
      line(sign*.11,-.23,sign*.29,-.411);
      line(sign*.3,.27,sign*.18,.39);
      line(sign*.19,.39,0,.39);
      line(sign*.32,.024,0,.024);
      line(sign*.21,-.094,sign*.12,-.094,.094);
    }
  }
  if(!pad)line(0,.036,0,.39,.033);
}
function directions(a,glow){
  a.box(0,0,0,1.21,2.39,.32,0x273638,BRONZE);
  a.box(0,.13,.158,1.095,2.122,.073,onyx,SMART);
  a.box(0,.26,.188,.947,.061,.054,glow,STRIP);
  a.box(0,.935,.197,.91,.034,.056,0x9b9172,BRONZE);
  a.box(-.578,0,0,.052,2.413,.36,brass,BRONZE);
  for(const s of [-1,1]){
    const p=a.at(0,0,0,s>0?0:Math.PI);
    symbol(p.at(-.156,1.593,.228),true,glow,.683);
    symbol(p.at(-.154,.617,.228),false,pearl,.597);
    for(const k of [-1,1]){
      p.beam([.19,1.63+k*.084,.229],[.312,1.63,.229],.046,.039,glow,STRIP);
      p.beam([.28,.614+k*.08,.225],[.168,.614,.225],.042,.041,pearl,STRIP);
    }
  }
}
// Fine leaves share the same unit-box stream as the planter. Reserve them
// for walking distance, where a single simplified canopy reads as a solid.
function rosette(f,x,y,z,k,scale=1){
  const a=f.at(x,y,z,k*1.236);
  for(let i=0;i<11;i++){
    const t=(i*.61803399+k*.176)%1,L=(.38+.56*t)*scale;
    const g=a.at(0,0,0,i*2.39996);
    const rise=(.98-.53*t)*scale;
    const col=[0x718e46,0x4c7947,0x264f3a,0x628048,0x426144][(k+i)%5];
    g.beam([0,-.08,0],[0,rise*.76,L*.34],.112*scale,.026*scale,col,STONE);
    g.beam([0,rise*.717,L*.319],[0,rise,L],.098*scale,.022*scale,col,STONE);
  }
}
function waitingArea(a,W,L,design,glow){
  // Two low lounges flank the circulation axis. Inset copper lines are
  // level with the floor so they lead to the lifts through the glass.
  const side=design===1?-1:1;
  for(const sign of [-1,1]){
    const q=a.at(sign*W*.374,.064,-L*.79);
    part(q,'pod',0,0,0,1.28,.672,1.38,0x997a51,BRONZE);
    part(q,'pod',0,.675,0,1.193,.075,1.291,0x382b24,STONE);
    if(a.near)rosette(q,0,.72,0,3,1.96);
    const x=sign*W*.146;
    for(let j=0;j<6;j++){
      const u=a.at(x+(j-2.5)*.298,.073,1.244-L);
      u.box(0,0,0,.079,6.92,.25,0x906b45,BRONZE);
      u.box(0,.45,.148,.038,5.96,.039,j%3?brass:glow,j%3?BRONZE:STRIP);
    }
    for(let j=0;j<5;j++){
      const x=sign*(3.4+j*2.181);
      if(x*sign<W*.49)a.box(x,.067,-L*.485,.019,.005,L*.922,0x736555,STONE);
    }
  }
  for(let j=0;j<5;j++)a.box(0,.067,-L*(j+.28)/5,W*.963,.005,.022,0x786c5d,STONE);
  const g=a.at(side*(W*.36),.083,-L*.197,side*.152);
  const width=Math.min(4.2,W*.171);
  part(g,'pod',0,.01,0,width,.923,.959,0x7b553b,STONE);
  g.box(0,.067,.441,width*.84,.698,.088,0xb9986f,STONE);
  g.box(0,.764,.484,width*.86,.041,.084,glow,STRIP);
  part(g,'pod',0,.913,0,width+.19,.132,1.139,0x51463d,BRONZE);
  for(let j=-1;j<=1;j++){
    const t=g.at(j*width*.27,1.05,0);
    t.box(0,0,0,.126,.409,.206,ink,BRONZE);
    t.box(0,.239,0,.685,.394,.122,onyx,SMART);
    t.box(0,.363,.063,.414,.044,.035,j===0?glow:sun,STRIP);
  }
}
function planting(a,p,w,hand){
  garden(a,p,0,.717,0,w,1.41);
  for(let j=0;j<6;j++){
    const g=a.at(w*((j+.5)/6-.5),0,.24*Math.sin(j*11));
    part(g,'canopy',0,.51,0,w*.228,.443+.304*p.r(j+910),1.166,j%2?0x638547:0x2f5542,STONE);
    if(a.near)rosette(g,0,.639,.343,j,.74+.42*p.r(667+j));
  }
  const t=a.at(w*hand*.271,.61,0);
  for(let j=0;j<3;j++){
    const b=t.at(0,0,0,tau*j/3+.49);
    const h=2.46+p.r(j+38)*1.52;
    b.beam([0,0,0],[0,h*.7,.22],.18,.21,0x544a39,BRONZE);
    b.beam([0,h*.65,.206],[0,h,1.18],.12,.12,0x46372b,BRONZE);
    part(b,'canopy',0,h-.29,.98,2.03,1.21,2.17,j%2?0x2b614a:0x55703e,STONE);
    if(a.near){
      rosette(b,0,h-.29,1.23,j,1.569);
      for(let k=0;k<6;k++){
        const f=b.at(0,h,1.01,k*tau/6);
        part(f,'canopy',0,.22,.84,1.02,.85,1.24,k%2?0x598540:0x639a56,STONE);
      }
    }
  }
  a.box(0,.057,.962,w*.93,.073,.061,0xffcb78,STRIP);
}
function lift(a,pad,trim,glow){
  a.box(0,0,0,4.36,6.77,.81,trim,BRONZE);
  a.box(0,0,.42,3.08,3.92,.17,onyx,SMART);
  for(const s of [-1,1]){
    a.box(s*.705,.06,.515,1.381,3.71,.069,0x787870,BRONZE);
    a.box(s*1.57,.02,.496,.09,3.91,.045,glow,STRIP);
    a.box(s*1.848,1.04,.447,.14,.71,.052,ink,SMART);
    a.box(s*1.848,1.57,.489,.093,.088,.028,glow,STRIP);
  }
  a.box(0,4.018,.511,3.39,.104,.136,glow,STRIP);
  symbol(a.at(0,5.12,.47),pad,glow,1.511);
}
function pendant(a,design,glow){
  // Three incomplete pendants surround a circular seat island. Separate
  // support wires catch the roof light from the opening at the mezzanine.
  const count=design===1?5:design===2?2:3;
  for(let k=0;k<count;k++){
    const r=1.01+k*.354,h=4.57+k*.829;
    const turn=(k+1)*1.37;
    const point=t=>[Math.cos(t)*r,h+Math.sin(t+turn)*.527,Math.sin(t)*r];
    for(let j=0;j<18;j++){
      const t=tau*(j+2*k)/20;
      a.beam(point(t),point(t+.323),.088,.105,k%2?glow:0xffcd84,STRIP);
    }
    for(let j=0;j<3;j++){
      const A=point(tau*j/3);
      a.beam(A,[A[0],11.76,A[2]],.027,.027,brass,BRONZE);
    }
  }
  part(a,'dish',0,.076,0,3.81,.32,3.81,ink,SMART);
  part(a,'dish',0,.39,0,3.91,.169,3.91,0xcb9567,STONE);
  part(a,'dish',0,.56,0,2.72,.351,2.72,0x76513c,BRONZE);
  part(a,'dish',0,.92,0,2.28,.042,2.28,0xb8955b,STRIP);
}
function hall(a,W,L,trim,glow,design,glass,finish){
  // A glazed vestibule, full-depth waiting hall, real ceiling and occupied
  // gallery. The two ingress lanes remain clear past the island.
  const half=W*.5,roof=11.85,liftX=W*.251;
  a.box(0,-.026,-L*.5,W,.091,L+.28,0xb0a28f,STONE);
  if(a.near)waitingArea(a,W,L,design,glow);
  a.box(0,0,-L,W,roof,.39,0xab8b66,STONE);
  a.box(0,roof,-L*.5,W,1.19,L+.38,0x6a503a,BRONZE);
  for(let j=-4;j<=4;j++){
    const x=j*W*.107;
    a.box(x,11.706,-L*.5,.38,.219,L,0xcaad82,STONE);
    a.box(x,11.681,-L*.5,.078,.1,L-.04,j%2?sun:glow,STRIP);
  }
  a.box(0,7.133,1.17-L,W,.552,2.97,trim,BRONZE);
  a.box(0,7.32,2.72-L,W,.086,.131,0xffc384,STRIP);
  a.wall(0,7.691,2.44-L,W,1.43,0x89bab5,RAIL);
  a.box(0,9.13,2.43-L,W,.084,.116,brass,BRONZE);
  // Only the bays beyond the public hall are virtual. Its own glass,
  // furnishings, stair landing and passenger lifts stay at true depth.
  a.wall(0,7.822,.364-L,W,3.671,glass,finish);
  for(const s of [-1,1]){
    const bay=W*.249,edge=W*.251+2.16;
    const span=W*.495-edge;
    if(span>1.8)a.wall(s*(edge+span*.5),.166,.226-L,span,6.945,glass,finish);
    const centre=bay-5.27;
    if(centre>1.52)a.wall(s*(3.067+centre*.5),.166,.226-L,centre,6.945,glass,finish);
  }
  for(let j=-6;j<=6;j++)a.box(j*W*.074,7.683,.45-L,.181,4.01,.234,j%2?brass:0xffda8b,j%2?BRONZE:STRIP);
  for(const sign of [-1,1]){
    const x=sign*liftX;
    lift(a.at(x,.057,.457-L),sign>0,trim,sign===1?glow:sun);
    a.box(sign*half,0,-L*.5,.43,roof,L,0x87684d,STONE);
    const partition=a.at(sign*(half-.234),0,-L*.5,-sign*Math.PI*.5);
    partition.wall(0,.18,0,L-.82,11.37,glass,finish);
    const lounge=a.at(sign*W*.393,0,-L*.451);
    part(lounge,'pod',0,.12,0,2.02,.35,4.11,design===2?0x8c4341:0x926f50,STONE);
    lounge.box(sign*.8,.42,0,.41,.68,3.98,0xab6341,STONE);
    part(lounge,'dish',-sign*1.83,.07,0,1.09,.571,1.09,0x50443b,BRONZE);
    part(lounge,'dish',-sign*1.83,.605,0,1.398,.091,1.398,bone,CERAMIC);
    for(let j=0;j<6;j++){
      const z=-.72-j*(L-1.11)*.174;
      a.box(sign*(half-.34),.07,z,.39,11.52,.198,trim,BRONZE);
      a.box(sign*(half-.582),.54,z,.105,9.92,.061,0xffbd76,STRIP);
    }
    a.box(sign*2.39,.069,-L*.106,.071,.013,L*.24,glow,STRIP);
    a.beam([sign*2.39,.075,-L*.224],[x,.075,-L*.677],.071,.016,glow,STRIP);
    a.box(x,.069,-L*.782,.069,.014,L*.21,glow,STRIP);
    if(a.near)for(let j=0;j<3;j++){
      const y=2.88+j*.473,z=-L*.66+j*1.32;
      const X=sign*W*.421;
      a.box(X,y,z,.027,roof-y,.027,brass,BRONZE);
      part(a,'dish',X,y-.19,z,.916,.188,.916,0xffc16b,ION);
    }
  }
  a.box(0,0,.45-L,5.88,6.99,.46,onyx,COMPUTE);
  if(design===0)a.sign('sigil',0,2.011,.71-L,3.74,3.74,glow);
  else for(let j=-5;j<=5;j++){
    const span=2.84+Math.sin(j*.84+design)*1.36;
    a.box(j*.431,3.48-span*.5,.767-L,.178,span,.099,trim,BRONZE);
    a.box(j*.431,3.48-span*.473,.836-L,.061,span*.946,.049,j%3?glow:sun,STRIP);
  }
  pendant(a.at(0,0,-L*.513),design,glow);
  // Walkable opening with two sliding leaves parked in the side pockets.
  for(const s of [-1,1]){
    const span=half-2.63;
    a.wall(s*(2.63+span*.5),.062,.013,span,11.791,0x719592,RAIL);
    a.box(s*2.595,.03,.022,.23,5.16,.331,trim,BRONZE);
    a.box(s*2.445,.03,.211,.051,4.91,.047,glow,STRIP);
    a.wall(s*3.867,.07,.251,2.414,4.84,0x72949a,RAIL);
    a.box(s*3.112,.974,.33,.061,1.02,.066,brass,BRONZE);
    const panes=Math.ceil(span/3.27);
    for(let j=0;j<=panes;j++){
      const x=s*(2.66+span*j/panes);
      a.box(x,.07,.136,.097,11.751,.193,trim,BRONZE);
      if(a.near)a.box(x,.072,.241,.037,11.74,.031,0xbdab97,BRONZE);
    }
    a.box(s*(2.63+span*.5),1.45,.147,span,.048,.061,pearl,CERAMIC);
  }
  a.wall(0,4.979,.014,5.25,6.82,0x618a8c,RAIL);
  a.box(0,4.929,.083,W,.26,.303,trim,BRONZE);
  a.box(0,9.17,.09,W,.117,.23,trim,BRONZE);
}

function canopy(a,W,glow,trim,kind){
  const width=kind===2?W*.894:Math.min(19.8,W*.805);
  const bend=kind===0?.46:kind===1?1.682:.287;
  const point=(t,z)=>[t*width*.5,5.19+bend*(kind===2?Math.sin(t*9.86):Math.abs(t)**1.81)+z*.071,z];
  for(let i=0;i<14;i++){
    const t=(i-7)/7,u=t+1/7;
    const tip=kind===0?5.257+.748*Math.cos(t*3.14):kind===1?5.627:.967*(4.71+Math.cos(t*9.86));
    const P=point(t,tip),Q=point(u,tip);
    const mid=(t+u)/2,A=point(mid,-.29),B=point(mid,tip);
    a.beam(A,B,width/14+.065,.33,kind===1?brass:pearl,kind===1?BRONZE:CERAMIC);
    a.beam(P,Q,.27,.497,trim,BRONZE);
    a.beam([P[0],P[1]-.182,P[2]+.157],[Q[0],Q[1]-.182,Q[2]+.157],.076,.156,glow,STRIP);
    if(a.mid){
      a.beam(point(t,0),P,.115,.622,trim,BRONZE);
      a.beam([A[0],A[1]-.211,.14],[B[0],B[1]-.211,B[2]-.12],.085,.071,0xebb267,STRIP);
    }
  }
  for(const s of [-1,1]){
    const x=width*.361*s;
    a.beam([x,11,-.16],point(s*.676,4.68),.098,.116,brass,BRONZE);
    a.box(x,10.55,.169,.422,1.303,.42,trim,BRONZE);
  }
}

export function concourse(p,f,palette){
  const {w,d,brand}=p,[glass,stone,mat,trim]=palette[p.tone];
  const finish=46+p.tone;
  const W=w*.704,L=Math.min(11.91,d*.406),side=(w-W)*.5;
  const design=(p.survey??brand)%3,glow=[ice,0xffb676,0xffe6c2,0x85eaea,0xd6f1ac,0x9cd2ff][p.tone];
  const a=f.at(0,0,d*.5);
  // Separate collision wings leave a genuine five metre doorway, two
  // walkable lift approaches and a sheltered waiting area to either side.
  f.rect(0,0,-L*.5,w*.98,20,d-L);
  a.rect(0,11.86,-L*.5,w,8.12,L);
  a.rect(0,0,-L+.39,W,7.52,1.44);
  for(const s of [-1,1]){
    a.rect(s*(W+side)*.5,0,-L*.5,side,12,L);
    a.rect(s*(W*.25+1.304),0,.047,W*.5-2.58,5.14,.303);
    a.rect(s*W*.39,.03,-L*.44,2.13,1.08,4.15);
    a.rect(s*w*.323,0,1.96,w*.20,.73,1.59);
    a.lamp(s*4.28,4.77,2.414,0xffd199,56,9.64);
    a.lamp(s*W*.249,4.291,2.87-L,0xffbb7d,72,9.73);
  }
  a.rect(0,.04,-L*.513,3.29,.891,3.29);
  a.surface(0,.064,-L*.5,W,L,'terrace');
  a.lamp(0,4.08,-L*.497,0xffc78b,119,14.38);
  f.surface(0,20,0,w*.89,d*.89);
  const pad=f.b.api.game.city.pads?.[p.lot.padId];
  if(f.plan&&pad){
    (f.b.api.transit??=[]).push({lotId:p.lot.id,padId:pad.id,entry:a.point(0,.067,1.03),
      padLift:a.point(W*.251,.067,2.26-L),tramLift:a.point(-W*.251,.067,2.26-L)});
  }
  if(!f.mid){
    part(f,'pod',0,.01,0,w,19.1,d,glass,finish);
    part(f,'bud',0,13.67,0,w+1.6,6.28,d+1.6,stone,mat);
    a.box(0,5.09,2.09,W*.74,.61,5.52,trim,BRONZE);
    a.box(0,5.05,4.81,W*.762,.137,.24,glow,STRIP);
    return;
  }
  // The occupied hall replaces the front part of the podium. Connect
  // the curtain behind the lift bank to both sealed wings.
  f.box(0,0,-L*.5-.17,w,18.16,d-L-.34,glass,finish);
  f.box(0,11.89,.081,w,7.18,d+.24,stone,mat);
  part(f,'pod',0,17.411,0,w+1.73,2.63,d+1.91,stone,mat);
  part(f,'pod',0,17.913,0,w+1.81,.237,d+2.04,glow,STRIP);
  for(const s of [-1,1]){
    a.box(s*(W+side)*.5,0,-L*.5,side,12,L+.059,stone,mat);
    a.box(s*(W+side)*.5,.09,.04,side*.77,11.7,.5,glass,finish);
    const offset=w*.423*s;
    a.beam([offset,.038,.26],[w*.343*s,17,.41],2.41,2.09,stone,mat);
    a.beam([offset,.036,1.36],[w*.343*s,17,1.511],.47,.25,trim,BRONZE);
    a.beam([offset,.036,1.47],[w*.343*s,17,1.63],.081,.12,glow,STRIP);
    for(let j=0;j<6;j++){
      const x=s*(w*.361+side*j*.138);
      a.box(x,.097,.44,.182,11.8,.381,brass,BRONZE);
    }
    const b=f.at(s*w*.5,0,0,s*Math.PI*.5);
    b.wall(0,2.39,.17,d*.893,9.12,glass,finish);
    b.box(0,1.971,.217,d*.91,.401,.32,trim,BRONZE);
    for(let j=-4;j<=4;j++){
      b.box(j*d*.105,.03,.237,.232,13.61,.581,stone,mat);
      if(f.near)b.box(j*d*.105,2.13,.535,.079,9.78,.063,s>0?glow:sun,STRIP);
    }
  }
  hall(a,W,L,trim,glow,design,glass,finish);
  canopy(a,W,glow,trim,design);
  a.box(0,12.59,.322,w*.904,3.63,.71,0x304249,SMART);
  a.box(0,12.54,.706,w*.937,.148,.159,glow,STRIP);
  a.wall(0,12.737,.763,w*.603,3.33,onyx,62,1,1);
  a.sign('sigil',0,7.286,.352,2.734,2.734,glow);
  for(const s of [-1,1]){
    const t=a.at(s*w*.325,.013,1.962);
    planting(t,p,w*.198,s);
    bench(t,0,.013,1.477,w*.142);
    if(f.near)directions(a.at(s*5.76,.017,4.025,-s*.28),glow);
    const z=p.front-.096;
    a.box(s*2.639,.014,z*.5,.268,.035,z,0x725640,BRONZE);
    a.box(s*2.639,.048,z*.5,.059,.013,z,glow,STRIP);
    if(f.near)for(let j=0;j<9;j++){
      const x=s*(2.836+j*.083);
      a.box(x,.024,z*.48,.026,.012,z*.953,brass,BRONZE);
    }
  }
  // The visible rails terminate at the existing aerial boarding bridge.
  if(pad){
    const height=pad.y-f.y;
    for(const s of [-1,1]){
      const P=[s*2.81,16,.6],Q=[s*2.81,height-2,.6];
      a.beam(P,Q,.423,.588,trim,BRONZE);
      a.beam([s*2.81,16,1],[s*2.81,height-2,1],.143,.154,glow,STRIP);
    }
    const car=a.at(0,24+8*design,.187);
    part(car,'pod',0,0,0,5.03,5.37,2.47,glass,SMART);
    part(car,'pod',0,.48,0,5.12,.184,2.53,glow,STRIP);
    symbol(car.at(0,3.01,1.291),true,glow,1.943);
    a.box(0,height-1.82,.38,6.1,6.55,1.57,ink,COMPUTE);
    symbol(a.at(0,height+2.13,1.194),true,glow,2.67);
  }
}

// Ground exchanges occupy the quieter blocks between the spire podia.
// Keep a straight centre route between the two pavements. The planted
// waiting areas, change of level and the narrow runnels are outside it.
export function exchange(p,f){
  const {w,d}=p,light=p.brand%3?ice:sun;
  const stone=[0xc2b49b,0xb8b0a4,0xb1b7ad][p.brand%3];
  p.actual=Math.min(w,d)>16?7.7:4.4;
  f.box(0,0,0,w,.049,d,stone,STONE);
  f.surface(0,.049,0,w,d,'terrace');
  if(w<20||d<15){
    const planter=f.at(0,.064,-d*.211);
    planting(planter,p,w*.768,p.brand%2?1:-1);
    if(f.mid)bench(planter,0,0,1.48,3.35);
    return;
  }
  const wide=w>36,pass=wide?4.46:3.06;
  const C=Math.min(w*.262,19.89),L=d*.829;
  const pos=(pass+w*.5)*.497;
  for(const s of [-1,1]){
    const g=f.at(s*pos,.055,0,s>0?0:Math.PI);
    const A=f.at(s*pass,.055,0);
    A.box(0,0,0,.484,.025,d,0x66574a,BRONZE);
    A.box(0,.024,0,.051,.026,d,light,STRIP);
    g.box(0,-.019,0,C+.816,.452,L+.911,0x847765,STONE);
    g.box(0,.397,0,C+.99,.174,L+1.03,0xd4c9b3,STONE);
    g.box(0,.568,0,C,.068,L,0x658e76,SMART);
    g.surface(0,.628,0,C,L,'terrace');
    const count=wide?3:2;
    for(let j=0;j<count;j++){
      const t=g.at(0,.642,((j+.5)/count-.5)*L);
      const plot=t.at(C*.076,0,0);
      plot.box(0,0,0,C*.73,.077,L*.64/count,0x627741,STONE);
      if(f.mid){
        planting(plot.at(0,.073,-.46),p,C*.579,j%2?1:-1);
        bench(t,0,.037,1.796,Math.min(C*.68,6.31));
      }else part(plot,'canopy',0,.11,0,C*.754,2.09,L*.65/count,0x487147,STONE);
    }
    if(!f.mid)continue;
    for(const sign of [-1,1]){
      g.box(0,.204,L*.5*sign,C*.626,.146,1.94,0xb4a792,STONE);
      g.box(0,.074,(L*.5+1.041)*sign,C*.692,.144,.792,0xb4a792,STONE);
      const A=g.at(0,.67,L*.426*sign);
      A.box(-C*.441,0,0,.077,.984,1.522,ink,BRONZE);
      A.box(-C*.441,.886,0,.092,.116,1.589,sun,STRIP);
    }
    const stop=f.at(-s*(pass+.725),.077,s*d*.31,s>0?0:Math.PI);
    directions(stop,light);
    const width=Math.min(11,L*.423),r=Math.min(4.14,C*.291);
    const arms=wide?2:1;
    for(let j=0;j<arms;j++){
      const canopy=g.at(-C*.51,0,(j-(arms-1)*.5)*L*.41,Math.PI*.5);
      const cover=canopy.at(0,.051,0);
      for(let i=-4;i<=4;i++){
        const x=i*width/9,y=4.511+.711*Math.cos(i*.693);
        cover.beam([x,y,-r],[x,y+.476,r],width*.113,.105,i%2?0xb7ac90:pearl,CERAMIC);
        cover.beam([x,y-.082,-r],[x,y+.393,r],.079,.102,brass,BRONZE);
        if(i%2===0)cover.beam([x,y-.142,-r],[x,y+.331,r],.026,.056,sun,STRIP);
        if(Math.abs(i)===3){
          cover.beam([x,0,.074],[x,y,.028],.24,.28,ink,BRONZE);
          cover.beam([x,2.524,.087],[x,y+.16,r*.759],.17,.17,brass,BRONZE);
        }
      }
      cover.box(0,3.24,-.47,3.36,.976,.245,onyx,SMART);
      symbol(cover.at(0,3.739,-.308),false,sun,.898);
      bench(cover,0,.015,-.487,width*.578);
    }
  }
  if(f.mid){
    for(let j=-6;j<=6;j++)f.box(0,.054,d*j/13,pass*1.78,.012,.059,brass,BRONZE);
    for(let j=0;j<6;j++){
      const s=j%2?1:-1,x=s*(pass-.781),z=d*(.163*j-.413);
      f.box(x,.052,z,.297,1.03,.31,onyx,SMART);
      f.box(x,.838,z,.319,.166,.336,sun,STRIP);
    }
  }
  for(const s of [-1,1])f.lamp(s*pass,3.737,0,0xffc391,84,9);
}
