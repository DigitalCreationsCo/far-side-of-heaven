import * as T from 'three';
import {form,finishMaterial} from './forms.js';
import {drawType,drawSigil} from '../ui/meridian.js';
import {brands,drawBrand,plaques} from '../ui/content.js';
const pearl=0xd6d6c9,ink=0x132e37,bronze=0xbb7543,steel=0x64808a,sea=0x4de3da,amber=0xffae45;
const sides=[-1,1];
export function streetProps(game,api){
  const models={},free={},held=new Set();
  const f=form(),l=form(),mat=finishMaterial(game,{metalness:.29,roughness:.41});
  const gl=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(4.6,4.6,4.6)});
  const {box,oval,tube,ring,part}=f;
  function bake(name,hasLights=true){
    const body=new T.Mesh(f.finish(),mat);body.castShadow=body.receiveShadow=true;
    const g=new T.Group();g.add(body);
    if(hasLights)g.add(new T.Mesh(l.finish(),gl));
    models[name]=g;return g;
  }
  function sign(parent,text,x,y,z,w,color='#cefff3',brand=null){
    const c=document.createElement('canvas');c.width=768;c.height=133;
    const ctx=c.getContext('2d');
    if(brand)drawBrand(ctx,brand,9,8,116);else drawSigil(ctx,9,8,116,color);
    const size=Math.min(50,565/(text.length*1.19));drawType(ctx,text,159,(133-size)/2,size,color);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const m=new T.Mesh(new T.PlaneGeometry(w,w*.173),new T.MeshBasicMaterial({map,color:new T.Color(2.37,2.37,2.37),transparent:true,depthWrite:false,side:T.DoubleSide}));
    m.position.set(x,y,z);parent.add(m);
  }
  // Hydroponic night market and a scratch-resistant glazed counter.
  box(ink,0,.502,0,2.56,.966,.789);box(bronze,0,.959,0,2.73,.102,.946);
  box(steel,0,.546,.382,2.24,.617,.041);
  l.box(sea,0,.851,.41,2.44,.024,.026);
  for(const s of sides){
    tube(steel,[s*1.24,.14,-.35],[s*1.24,2.74,-.31],.055);
    tube(ink,[s*1.244,1.83,-.295],[s*1.332,2.73,.667],.034);
    box(ink,s*1.12,.153,0,.211,.295,.92);
    l.box(amber,s*1.19,1.652,-.322,.021,1.09,.023);
  }
  for(let i=0;i<15;i++){
    const x=(i-7)*.208;
    box(i%4?0x335859:bronze,x,2.697,.063,.198,.091,1.762,.11);
    l.box(0xffcba4,x,2.641,.14,.03,.02,1.02,.11);
  }
  box(ink,0,2.397,.74,2.69,.38,.081);
  for(let i=-2;i<=2;i++){
    const x=i*.48;
    tube(0x314846,[x,1.002,0],[x,1.151,0],.143,.218,16);
    for(let j=0;j<12;j++){
      const a=j*2.4,h=j>7?.078:0;
      oval([0xef8a39,0x869348,0xc63729,0x72aa4e,0xeeb139][i+2],x+Math.cos(a)*(.125-h),1.167+h,Math.sin(a)*(.125-h),.065,.078,.064);
    }
  }
  const stall=bake('market');sign(stall,brands[17].name,0,2.405,.785,2.04,'#dcffef',brands[17]);
  sign(stall,'LOT 31',0,.557,.41,1.21);
  tube(ink,[0,0,0],[0,.123,0],1.159,1.13,48);
  for(let i=0;i<4;i++)l.ring(i%2?sea:amber,0,.132,0,.75+i*.114,.012,Math.PI/2);
  for(let i=0;i<12;i++){
    const a=i*.523599,x=Math.cos(a),z=Math.sin(a);
    tube(steel,[x,.042,z],[x,.182,z],.091,.074);
    l.oval(sea,x,.187,z,.041,.023,.041);
  }
  bake('stage');
  tube(0x596262,[0,0,0],[0,.065,0],.773,.748,36);
  l.ring(sea,0,.069,0,.712,.009,Math.PI/2);bake('mat');
  box(ink,0,-.281,0,27,.526,5.96);
  for(let i=-13;i<=13;i++){
    box(pearl,i,-.04,0,.988,.087,5.91);
    box(0xb99257,i,.011,2.47,.968,.018,.231);
    for(let j=-3;j<=3;j++)box(ink,i+j*.105,.019,2.463,.054,.012,.161);
  }
  l.box(amber,0,.009,2.89,27,.029,.078);
  for(let i=-2;i<=2;i++){
    box(ink,i*6,1.634,-2.77,.19,3.32,.25);
    tube(steel,[i*6,2.46,-2.73],[i*6,3.51,1.76],.092);
    box(steel,i*6,3.464,-.31,.27,.132,4.71);
  }
  box(ink,0,3.65,-.311,26.94,.12,4.844);
  for(let i=-1;i<=1;i++)l.box(sea,0,3.544,i*1.54,26.8,.027,.082);
  box(ink,0,2.83,-.568,4.08,.709,.14);
  const station=bake('station');
  sign(station,'SPINE 01',0,2.83,.67,3.71,'#e6fffb',brands[8]);
  sign(station,'SPINE 01',0,2.83,-.67,3.71,'#e6fffb',brands[8]);station.children.at(-1).rotation.y=Math.PI;
  // Archival guide and delivery capsule.
  box(ink,0,.377,0,.28,.756,.28);
  box(pearl,0,.838,0,1.054,.544,.173,-.18);
  l.box(sea,0,.519,.121,.267,.019,.017);
  const lectern=bake('plaque'),card=document.createElement('canvas');
  card.width=1024;card.height=512;
  const inkCard=card.getContext('2d'),topic=plaques[0];
  inkCard.fillStyle='#132b2f';inkCard.fillRect(0,0,1024,512);
  drawSigil(inkCard,32,25,91,'#acffcf');drawType(inkCard,'HERITAGE   01',149,48,41);
  drawType(inkCard,topic.title,33,158,54,'#ffdc97');
  inkCard.fillStyle='#e5f1f1';inkCard.font='400 40px "Segoe UI",sans-serif';
  let line='',row=286;
  for(const word of topic.text.split(' ')){
    if(inkCard.measureText(line+word).width>949){inkCard.fillText(line,36,row);line='';row+=52}
    line+=word+' ';
  }
  inkCard.fillText(line,36,row);
  const atlas=new T.CanvasTexture(card);atlas.colorSpace=T.SRGBColorSpace;
  const label=new T.Mesh(new T.PlaneGeometry(1.021,.51),new T.MeshBasicMaterial({map:atlas}));
  label.position.set(0,.855,.097);label.rotation.x=-.18;lectern.add(label);
  box(bronze,0,.165,0,.537,.33,.49);box(ink,0,.162,0,.183,.334,.496);
  box(0xceb28b,0,.331,0,.475,.024,.385);
  for(const s of sides){
    box(steel,s*.238,.178,.213,.043,.29,.072);
    box(ink,s*.26,.221,.016,.018,.043,.281);
    box(0x302d2d,s*.152,.07,.246,.088,.022,.009);
  }
  l.box(sea,0,.169,.255,.129,.039,.011);
  sign(bake('parcel'),'014',.148,.24,.25,.169,'#cdeade',brands[11]);
  models.courier=api.aviation.object('courier');
  // Warm the extra pieces needed by a group in the same district.
  for(const name of Object.keys(models))free[name]=Array.from({length:name==='mat'?12:2},(_,i)=>i?models[name].clone():models[name]);
  function take(name,parent=game.scene){
    const o=free[name].pop()||models[name].clone();o.position.set(0,0,0);o.scale.setScalar(1);o.rotation.set(0,0,0);
    o.name='City life / '+name;o.visible=true;o.userData.kind=name;parent.add(o);held.add(o);return o;
  }
  function drop(o){if(held.delete(o)){o.removeFromParent();free[o.userData.kind].push(o)}}
  return {take,drop,held};
}
