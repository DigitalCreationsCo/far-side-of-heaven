import * as T from 'three';
import {laboratory} from './lab.js';

// Only loaded by explicit materials_* bookmarks. Presentation fixtures are local
// to these shots. The lighting, tone mapping and shader hooks are the live game.
export function showroom(g) {
  if(g.params.shot?.endsWith('_10k'))return laboratory(g);
  const api=g.materials;
  const get=(name,options)=>api.get(name,{groundY:0,...options});
  const add=(geometry,mat,x,y,z,cast=true)=>{
    const mesh=new T.Mesh(geometry,mat);
    mesh.position.set(x,y,z); mesh.castShadow=cast&&!mat.transparent;
    mesh.receiveShadow=true;g.scene.add(mesh);return mesh;
  };
  const box=(m,x,y,z,w,h,d,cast=true)=>add(new T.BoxGeometry(d,h,w),m,-z,y,x,cast);
  const panel=(mat,x,y,z,w,h,rx=1,ry=1)=>{
    const geo=new T.PlaneGeometry(w,h);
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*rx,uv.getY(i)*ry);
    const mesh=add(geo,mat,-z,y,x,false);mesh.rotation.y=-Math.PI/2;
    return mesh;
  };
  const floor=(name,w,h,x,y=0,z=0,o={})=>{
    const geo=new T.PlaneGeometry(w,h);
    geo.rotateX(-Math.PI*.5);geo.rotateY(-Math.PI*.5);
    return add(geo,get(name,{world:true,...o}),-z,y,x,false);
  };
  const ball=(mat,x,y,z,r)=>add(new T.SphereGeometry(r,72,40),mat,-z,y,x);
  function labels(names){
    const c=document.createElement('canvas');c.width=2048;c.height=1024;
    const ctx=c.getContext('2d');ctx.fillStyle='#13232b';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle='#dacdb8';ctx.font='500 34px system-ui';
    names.forEach((n,i)=>ctx.fillText(n.replaceAll('_',' '),i%4*512+28,Math.floor(i/4)*64+42,460));
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const mat=new T.MeshBasicMaterial({map,toneMapped:false});
    return (i,x,y,w)=>{
      const item=panel(mat,x,y,.04,w,w/8);
      const uv=item.geometry.attributes.uv;
      for(let j=0;j<uv.count;j++)uv.setXY(j,(i%4+uv.getX(j))/4,(15-Math.floor(i/4)+uv.getY(j))/16);
    };
  }
  function gallery() {
    const variants=['mint','peach','lavender','lemon','sky','aqua'];
    const names=[...api.list().slice(0,54),...variants.map(v=>'stucco / '+v)],label=labels(names);
    const body=get('metal_painted',{color:0x273033,world:true});
    box(body,0,9,-.22,40,18.3,.32);
    names.forEach((name,i)=>{
      const x=(i%10-4.5)*4,y=16.54-Math.floor(i/10)*3;
      const paint=name.startsWith('stucco / ');
      const mat=paint?get('stucco',{tint:name.slice(9)}):get(name);
      const scale=api.texture(paint?'stucco':name).scale;
      const ballLike=['car_paint','chrome','metal_brushed','plastic','rubber','leather','glass_tinted','glass_clear','glass_mirror','carbon','rock','galvanized','tyre'];
      if(ballLike.includes(name)){
        const sample=name==='rock'?get(name,{triplanar:true}):mat;
        ball(sample,x*.957,y*.957+.61,.87,.846);
      }else if(name==='window_interior')panel(mat,x,y+.23,0,3.92,2.42,2,1);
      else if(name==='leaf')panel(mat,x,y+.23,0,2.31,2.42);
      else if(name==='neon'){
        for(let n=-1;n<=1;n++){
          const bar=add(new T.CylinderGeometry(.092,.092,3.42,32),get('neon',{color:[0xff175f,0x1bcbd2,0xffaa45][n+1]}),-.12,y+.23+n*.62,x);
          bar.rotation.x=Math.PI/2;
        }
      }else panel(mat,x,y+.23,0,3.92,2.42,3.92/scale,2.42/scale);
      label(i,x,y-1.23,3.92);
    });
    // Wash the night samples from the front so dark finishes remain legible.
    for(let col=-16;col<=16;col+=8) for(const y of [4,14]){
      g.render.lights.addStatic({position:[-6,y,col],color:y===4?0xffd9b6:0xc9e4ff,
        intensity:25,range:13,nightOnly:true});
    }
    floor('roof_gravel',110,60,0,-.2);
  }
  function street(){
    floor('asphalt',60,135,0);
    floor('concrete_sidewalk',5,132,-5.5,.151);
    box(get('curb',{world:true}),-2.95,.075,0,.25,.15,125);
    const line=get('road_paint_yellow',{world:true});
    for(const x of [1,1.25])box(line,x,.002,0,.117,.004,120,false);
    for(let n=-10;n<=10;n++)box(get('road_paint_white',{world:true}),4.65,.001,n*5,.13,.002,2.6,false);
    const rng=g.rng('proof:road');
    for(let i=0;i<92;i++){
      const x=rng()*9-4.1,z=rng()*56-32,kind=['crack','gum','oil','leaves'][i%4];
      api.decals.add(kind,[-z,x<-3.08?.151:.002,x],[0,1,0],kind==='gum'?.085:.38+rng()*1.28,rng()*6.28);
    }
    api.decals.add('skid',[1,0,-.74],[0,1,0],[.26,5],Math.PI/2+.12);
    api.decals.add('skid',[1,0,.78],[0,1,0],[.26,5],Math.PI/2+.12);
  }
  function wall(){
    floor('pavers',72,42,0);
    const trim=get('metal_painted',{world:true,color:0x61635d});
    const stone=get('stucco',{world:true,tint:'cream'});
    const white=get('stucco',{tint:'white',world:true});
    box(stone,0,7,-.99,38,14,1.84);
    for(let side=-1;side<=1;side+=2){
      const x=side*8.35;
      const mat=get('window_interior',{office:side>0,width:2,height:2.6,lit:.62,frame:.012});
      panel(mat,x,6.15,0,16,10.4,8,4);
      for(let i=0;i<9;i++)box(trim,x-8+i*2,6.15,.046,.066,10.43,.108);
      for(let i=0;i<5;i++){
        box(trim,x,.95+i*2.6,.08,16.1,.099,.19);
        if(side<0)box(white,x,.95+i*2.6-.128,.135,16.48,.17,.38);
      }
    }
    for(let j=0;j<4;j++)box(white,0,.91+j*2.6,.103,.71,.25,.44);
    box(get('neon',{color:0x40d5ee}),0,6.35,.148,.058,11.25,.1);
    box(get('neon',{color:0xfa375f}),0,11.84,.18,34.43,.063,.14);
    box(white,0,12,.018,35,.18,.67);
    const base=get('terrazzo',{world:true});
    box(base,0,.236,0,35,.472,.47);
  }
  function marks(){
    floor('concrete',64,40,0);
    box(get('concrete',{world:true}),0,4,-.55,18,8,1);
    api.decals.kinds.slice(0,12).forEach((name,i)=>{
      api.decals.add(name,[.05,5.59-Math.floor(i/6)*2.63,(i%6-2.5)*2.64],[-1,0,0],name==='poster'?[2.28,2.81]:2.62);
    });
  }
  function detail(){
    floor('boardwalk',60,70,0);
    const arr=['brick','stucco_dirty','plaster_peeling','painted_block','roof_barrel_tile','wood_planks','pavers','steel_rust','palm_bark','concrete','stucco','corrugated_metal'];
    arr.forEach((name,i)=>{
      panel(get(name,{world:true}),i%4*2.21-3.315,5.37-Math.floor(i/4)*2.13,.02,2.18,2.11);
    });
    const body=get('metal_painted',{color:0x3d403f});
    box(body,0,3.2,-.18,9.16,6.5,.35);
  }
  function blocks(){
    floor('pavers',35,12,0);
    const frame=get('stucco',{world:true,tint:'cream'});
    box(frame,0,2.5,-.43,12,5,.8);
    panel(get('glass_block'),0,2.09,.01,4.2,3.6,2.1,1.8);
    for(const s of [-1,1])box(frame,s*2.21,2.09,.07,.22,3.87,.2);
    box(frame,0,.21,.101,4.7,.17,.32);
  }
  function stucco(){
    floor('pavers',32,14,0);
    const white=get('stucco',{tint:'white',world:true});
    box(get('stucco',{tint:'mint',world:true}),0,3.3,-.3,16,6.6,.59);
    const glass=get('window_interior',{width:2.18,height:1.89,depth:3.62,frame:.024,tint:'green'});
    for(const x of [-4.42,-1.42,1.58,4.58]){
      panel(glass,x,2.08,.011,2.18,1.89);
      box(white,x,1.06,.093,2.46,.14,.26);
      for(const side of [-1,1])box(white,x+side*1.16,2.08,.044,.15,1.89,.15);
    }
    box(white,0,3.143,.128,16,.235,.44);
    box(white,0,4.25,.21,16,.18,.62);
    box(white,0,.088,.017,16,.176,.048);
  }
  function tiles(){
    floor('roof_gravel',20,26,0);
    const tile=panel(get('roof_barrel_tile'),0,1.84,0,8,4.62,2,1.155);
    tile.rotateX(-.98);tile.rotateOnWorldAxis(new T.Vector3(0,1,0),-.83);
  }
  function line(){
    floor('asphalt',22,55,0);
    box(get('road_paint_white',{world:true}),-.24,.001,0,.14,.002,14,false);
    box(get('road_paint_yellow',{world:true}),.24,.001,0,.125,.002,14,false);
    api.decals.add('leaves',[.1,.002,.11],[0,1,0],1.23,.7);
    api.decals.add('leaves',[.3,.002,-.57],[0,1,0],.91,2.71);
  }
  function paint(){
    floor('concrete_sidewalk',40,46,0);
    box(get('stucco',{world:true,tint:'mint'}),0,3.5,-4,31,7,.9);
    const arr=[0x16414c,0x86242a,0xcb7842,0xe3e0d2,0x2c3032];
    arr.forEach((color,i)=>{
      const mat=get('car_paint',{color,dirt:i*.12,flake:1.25});
      ball(mat,1.91*(i-2),1.066,0,.911);
      add(new T.CylinderGeometry(.58,.65,.383,72),get('metal_brushed'),0,.196,1.91*(i-2));
    });
  }
  const views={
    blocks:[[-1.76,1.59,-1.68],[0,1.85,-.6],blocks,16.3],
    stucco:[[-2.13,1.24,-2.61],[0,1.04,.06],stucco,17.65],
    tiles:[[-2.08,3.21,-1.7],[0,1.86,.14],tiles,16.8],
    line:[[-.78,.793,-.43],[.12,.0,.12],line,14],
    gallery:[[-19.94,9.17,0],[0,9.17,0],gallery,16.45],
    night:[[-19.94,9.17,0],[0,9.17,0],gallery,22],
    asphalt:[[-3,.98,-1.46],[0,.11,-.09],street,16.3],
    paving:[[-2.33,1.13,-4.17],[0,.03,-3.6],street,15.5],
    rain:[[-3,.98,-1.46],[0,.11,-.09],street,17.8,'rain'],
    windows:[[-6.43,4.67,-2.31],[0,5.11,-.4],wall,21.8],
    suites:[[-2.34,3.01,-7.16],[0,2.54,-5.96],wall,21],
    facade:[[-8.92,2.34,-5.51],[0,5.42,-.51],wall,16.7],
    marks:[[-8.13,4.25,0],[0,4.17,0],marks,16,'rain'],
    detail:[[-6.16,3.09,-.19],[0,3.1,0],detail,16.5],
    paint:[[-5.42,1.54,-.56],[0,1.04,0],paint,16]
  };
  for(const [name,[pos,target,setup,time,weather]] of Object.entries(views)){
    g.debug.addShot('materials_'+name,{pos,target,setup,time,weather});
  }
}