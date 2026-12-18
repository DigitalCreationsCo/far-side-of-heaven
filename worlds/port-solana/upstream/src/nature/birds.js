import {Form,TAU,V} from './mesh.js';
import {surface} from './grove.js';

function bird(kind) {
  const f=new Form();
  const pelican=kind===1,ibis=kind===2,dove=kind===3;
  const color=pelican?0x9c8c7e:dove?0x89909b:0xe5e4db;
  const dark=dove?0x49466a:0x323235;
  f.ball(V(),.095,.096,.263,color,0,6,4);
  const neck=ibis?.45:.22;
  if(ibis)f.tube(V(0,.05,.13),V(0,.1,neck),.041,.033,color,0,5);
  f.ball(V(0,.097,neck),.064,.061,.083,pelican?0xddceae:color,0,6,4);
  f.tube(V(0,.087,neck+.04),V(0,ibis?.01:.068,neck+(pelican?.372:ibis?.24:.117)),pelican?.06:.024,.009,ibis?0xcc6241:0xc08d47,0,5);
  if(ibis)for(const s of [-1,1])f.tube(V(.04*s,0,-.14),V(.049*s,.02,-.57),.012,.008,0x9e6147,0,4);
  f.quad(V(-.1,.01,-.16),V(.1,.01,-.16),V(.145,.037,-.422),V(-.145,.037,-.422),color);
  for(const side of [-1,1]){
    const s=side*(dove?.65:pelican?1.23:1);
    const points=[[.042,.035,.15,-.126],[.34,.182,.164,-.142],[.535,.13,.133,-.18],[.74,.084,.077,-.15],[.876,.121,-.09,-.126]];
    for(let i=0;i<points.length;i++){
      const [x,y,z,back]=points[i], tint=i>2?dark:color;
      const j=f.point(V(x*s,y,z),tint,0,0,0,x);
      f.point(V(x*s,y,back),tint,0,1,1,x);
      if(i)f.face(j-2,j-1,j+1,j);
    }
  }
  return f.geometry();
}

export function rookeries(game,g,paint) {
  const material=surface(game,paint,'bird',.1),r=game.rng('gulls');
  for(let i=0;i<4;i++)g.species('bird'+i,[[bird(i),material,335,false,180]]);
  function flock(x,y,z,kind,count) {
    const h=[.86,1.27,.96,.57][kind];
    const a=r()*TAU;
    for(let j=0;j<count;j++) {
      const offset=(j%2===0?1:-1)*j*.77;
      g.add('bird'+kind,x+offset+r()*2,y+r()*2,z-j*.72+r(),a,h*(.85+r()*.36));
    }
  }
  for(let z=-1480;z<1490;z+=145+r()*182) {
    flock(1242+46*r(),7+r()*13,z,0,6);
    flock(576+r()*208,9+r()*18,z+36,1,4);
    flock(-1542-r()*47,9+r()*5,z,2,7);
  }
  for(let i=0;i<32;i++)flock(r()*1480-945,16+r()*25,r()*2630-1320,3,8);
  flock(1246,7,-22,0,4);
}
