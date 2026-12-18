import {TAU,trim,black,chrome,screen,steel,surface,leather,shadow,rubber} from './geometry.js';
import {label} from './atlas.js';

const saddle=surface(0x72523e,.66,0),suture=surface(0xa08e74,.69),dark=surface(0x202125,.82);

export function cabin(b,s,shape){
  const {seatY:y,seatZ:z,seatX:x,w,hip,coupe,bus,truck,van,height}=s;
  const upholstery=coupe||s.type==='sedan'||s.suv?saddle:leather;
  const floor=shape.floor+.115;
  const dashZ=z+(bus ? .675:van ? .519:.701);
  const rear=van||bus?s.cabin[0]+.12:truck?s.cabin[0]+.055:coupe?z-.72:z-1.29;
  const dashY=Math.min(hip-.069,y+.316);
  const seatHeight=Math.min(.714,height-y-.119);
  const cushion=(xx,zz,front)=>{
    b.move(16,xx,y,zz);
    b.box(xx,y-.056,zz+.068,.462,.136,.457,upholstery,-.083,0,0,.055);
    b.box(xx,y+.224,zz-.178,.463,.567,.139,upholstery,-.183,0,0,.061);
    b.box(xx,y+seatHeight-.096,zz-.223,.285,.185,.144,upholstery,-.069,0,0,.054);
    if(!b.high){b.move();return}
    for(const k of [-1,1]){
      b.rod([xx+.069*k,y+.46,zz-.207],[xx+.069*k,y+seatHeight-.144,zz-.209],.009,chrome,6);
      b.box(xx+k*.193,y+.24,zz-.113,.087,.51,.155,upholstery,-.194,k*.27,0,.041);
      b.line([[xx+k*.148,y+.051,zz-.05],[xx+k*.148,y+.451,zz-.122]],.0028,suture,4);
      if(front)b.box(xx+k*.183,y+.019,zz+.085,.068,.077,.389,upholstery,-.105,0,0,.026);
    }
    b.box(xx,y-.158,zz,.33,.16,.34,trim);
    for(let i=0;i<5;i++)b.box(xx,y+.09+.064*i,zz-.078-i*.012,.271,.056,.035,upholstery,-.182);
    b.box(xx-.259,y+.035,zz,.032,.084,.051,trim,-.135);
    b.box(xx-.259,y+.076,zz-.005,.029,.012,.043,surface(0xb83825));
    b.move();
  };
  if(!b.mid)return;
  b.box(0,floor+.016,(dashZ+rear)*.5,w*1.77,.068,dashZ-rear,shadow);
  for(const k of [-1,1]){
    if(!bus||k===1)cushion(k*x,z,true);
    if(!(coupe||van||bus))cushion(k*x,z-(truck ? .847:.911),false);
    if(bus)for(let i=0;i<9;i++){
      const a=z-.975-i*.91;
      b.box(k*x,y,a,.652,.14,.478,leather);
      b.box(k*x,y+.29,a-.204,.65,.59,.098,trim,-.086);
      b.rod([k*.48,y+.34,a-.176],[k*.48,height-.16,a-.183],.021,suture,6);
    }
    // Inner door card, armrest and pull follow the door hinge.
    if(b.high){
      b.move(k>0?5:6,k*shape.wide(s.door),0,s.door);
      b.box(k*(w-.165),hip-.167,z,.051,.14,.77,dark,0,0,0,.019);
      b.box(k*(w-.204),hip-.228,z,.134,.065,.542,leather,0,0,0,.026);
      b.box(k*(w-.196),hip-.132,z+.218,.023,.032,.145,chrome);
      b.move();
    }
    if(rear<shape.x0&&(!van||k>0))b.box(k*(w-(s.sport ? .16:.121)),hip-.226,(shape.x0+rear)/2,.074,.37,shape.x0-rear,dark);
  }
  if(van){
    b.box(0,1.34,.544,w*1.691,1.687,.083,dark);
    b.box(-w+.16,.366,-.219,.321,.065,1.638,trim);
    b.box(-w+.13,1.268,-1.084,.187,1.987,.084,dark);
    b.box(-w+.107,2.223,-.236,.123,.107,1.565,steel);
    for(let i=0;i<5;i++)b.box(.838,1.242,-2.273+i*.507,.067,1.74,.057,steel);
  }
  if(!bus)b.box(0,hip-.167,rear+.063,w*1.738,.237,.216,black);
  b.box(0,dashY-.154,dashZ+.13,w*1.702,.32,.408,dark,.028,0,0,.069);
  b.box(0,dashY-.115,dashZ-.084,w*1.628,.024,.026,steel);
  if(!b.high)return;
  const wheelY=y+.276,wheelZ=z+.486;
  b.rod([x,wheelY-.082,dashZ],[x,wheelY,wheelZ],.044,trim,10);
  b.move(9,x,wheelY,wheelZ);
  const rim=[];
  for(let i=0;i<=32;i++){
    const a=i*TAU/32;
    rim.push([x+.176*Math.cos(a),wheelY+.167*Math.sin(a),wheelZ+.053*Math.sin(a)]);
  }
  b.line(rim,.019,black,8);
  for(const i of [0,16,24])b.rod([x,wheelY,wheelZ],rim[i],.032,steel,6,.016);
  b.box(x,wheelY,wheelZ-.015,.154,.111,.071,trim,.23,0,0,.027);
  b.box(x,wheelY,wheelZ-.052,.054,.021,.013,chrome);
  b.move();
  b.box(x,dashY-.017,dashZ-.062,.384,.179,.212,black,.174,0,0,.042);
  for(const k of [-1,1]){
    const xx=x+k*.078;
    b.grid(1,1,screen,(u,v)=>[xx+(.5-u)*.139,dashY-.016+(v-.5)*.139,dashZ-.184+.026*v],false,label('dial'));
    b.box(k*w*.674,dashY-.076,dashZ-.081,.159,.093,.043,shadow);
    for(let i=0;i<4;i++)b.box(k*w*.674,dashY-.106+i*.019,dashZ-.107,.151,.005,.009,steel);
  }
  b.box(0,dashY-.022,dashZ-.134,.322,.186,.067,black,.101,0,0,.019);
  b.grid(1,1,screen,(u,v)=>[(.5-u)*.289,dashY-.024+(v-.5)*.144,dashZ-.18+.015*v],false,label('media'));
  b.box(0,y-.033,z+.186,.31,.229,.915,trim,0,0,0,.046);
  b.box(0,y+.097,z-.039,.258,.117,.389,upholstery,0,0,0,.04);
  b.box(0,y+.082,z+.422,.154,.021,.226,steel);
  b.rod([0,y+.085,z+.43],[0,y+.204,z+.406],.026,chrome);
  b.blob(0,y+.203,z+.397,.049,.036,.046,trim);
  const mirrorZ=s.cabin[2]+.102;
  b.rod([0,height-.088,mirrorZ],[0,height-.188,mirrorZ-.04],.017,trim);
  b.box(0,height-.191,mirrorZ-.045,.253,.081,.046,black,0,.084,0,.015);
  b.box(0,height-.191,mirrorZ-.07,.233,.066,.009,steel,0,.084);
  b.box(0,height-.121,(s.cabin[1]+s.cabin[2])/2,w*1.36,.05,s.cabin[2]-s.cabin[1],dark,0,0,0,.023);
}
