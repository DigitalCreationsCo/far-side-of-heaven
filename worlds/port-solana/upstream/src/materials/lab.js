import * as T from 'three';
import {futureSurfaces} from './future.js';

function studio(g){
  // Four physical softboxes and a black flag. Keep this probe local to the
  // lab so it never replaces the player's sky or city environment.
  const room=new T.Scene();
  room.background=new T.Color(.075,.089,.107);
  function card(x,y,z,w,h,r,g,b){
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
      color:new T.Color(r,g,b),side:T.DoubleSide,toneMapped:false
    }));
    panel.position.set(x,y,z);panel.lookAt(0,0,0);room.add(panel);
  }
  card(-3.5,3.8,-2.3,5.,3.7,6.7,6.8,7.);
  card(-1.9,.3,3.8,.85,6.,3.1,3.9,4.4);
  card(.11,4.6,.63,9.1,1.12,4.4,4.17,3.8);
  card(3.,1.6,-3.4,4.1,.71,1.68,1.32,.86);
  card(-4.,-2.,-.92,3.4,.72,.03,.031,.035);
  const gen=new T.PMREMGenerator(g.renderer);
  const target=gen.fromScene(room,.009,.1,32,{size:256});
  gen.dispose();
  for(const mesh of room.children){mesh.geometry.dispose();mesh.material.dispose();}
  return target.texture;
}

export function laboratory(g){
  const api=g.materials;
  // The fixture is approximately 3 m wide. Work in rack divisions, then
  // convert to metres so the normal close-range filters also operate here.
  const scale=.15;
  const stage=new T.Group();stage.scale.setScalar(scale);stage.position.y=5.6*(1-scale);
  g.scene.add(stage);
  function mark(name,point,size){
    const [x,y,z]=point;
    return api.decals.add(name,[scale*x,5.6+scale*(y-5.6),scale*z],[-1,0,0],size*scale);
  }
  const order=['smart_matter','compute_glass','pearl_ceramic','thin_film','alloy_glass',
    'carbon_weave','ceramic_weave','liquid_metal','grown_stone','bio_organic',
    'holo_lens','lane_beacon','field_panel','landing_pad','stencils'];
  const titles=['Smart matter','Compute glass','Pearl ceramic','Thin film','Alloy glass',
    'Carbon weave','Ceramic weave','Liquid metal','Grown stone','Bioluminescence',
    'Emitter lens','Lane beacon','Field panel','Landing pad','Transit stencils'];
  const labelCanvas=document.createElement('canvas');
  labelCanvas.width=2048;labelCanvas.height=256;
  const c=labelCanvas.getContext('2d');
  c.fillStyle='#13242b';c.fillRect(0,0,2048,256);
  titles.forEach((name,i)=>{
    let x=i%4*512,y=Math.floor(i/4)*64;
    c.font='600 28px Segoe UI';c.fillStyle='#91b6b8';c.fillText(String(i+1).padStart(2,'0'),x+19,y+42);
    c.font='600 33px Segoe UI';c.fillStyle='#e2e5de';c.fillText(name,x+80,y+43,420);
  });
  const texture=new T.CanvasTexture(labelCanvas);texture.colorSpace=T.SRGBColorSpace;
  const labels=new T.MeshBasicMaterial({map:texture,toneMapped:false});
  function add(geo,mat,x,y,z,shadow=true){
    const mesh=new T.Mesh(geo,mat);mesh.position.set(-z,y,x);
    mesh.castShadow=shadow&&!mat.transparent;
    mesh.receiveShadow=true;stage.add(mesh);return mesh;
  }
  const slab=(m,x,y,z,w,h,d)=>add(new T.BoxGeometry(d,h,w),m,x,y,z,false);
  const plane=(m,x,y,z,w,h)=>{
    const geo=new T.PlaneGeometry(w,h);geo.rotateY(-Math.PI*.5);
    return add(geo,m,x,y,z,false);
  };
  function lamp(pos,color,power){
    const l=new T.DirectionalLight(color,power);l.position.fromArray(pos);
    g.scene.add(l);
  }
  function build(mode){
    g.camera.fov=2*Math.atan(5.774/40)*180/Math.PI;
    g.camera.updateProjectionMatrix();
    const env=mode==='studio'?studio(g):null;
    if(env){
      lamp([-4.3,5.1,-4.4],0xfff6ed,2.23);
      lamp([-.31,2.,3.27],0xc5e7ff,1.4);
    }else if(mode==='night'){
      lamp([-4.,3.,-3.],0xb7ddff,.83);
      lamp([-.89,1.,3.],0xffc083,.49);
    }
    const panel=new T.MeshStandardMaterial({color:0x202d32,metalness:.12,roughness:.55});
    const metal=new T.MeshStandardMaterial({color:0x728286,metalness:.71,roughness:.32});
    const flag=new T.MeshStandardMaterial({color:0x152023,roughness:.69});
    const inset=new T.MeshStandardMaterial({color:0xa9865c,roughness:.47,metalness:.53});
    slab(flag,0,5.6,-.22,24,15,.26);
    for(let i=0;i<order.length;i++){
      const name=order[i],x=(i%5-2)*3.98,y=5.6+(1-Math.floor(i/5))*3.66;
      const Y=y+.27;
      slab(panel,x,y,-.04,3.9,3.57,.14);
      const label=plane(labels,x*.99875,y-1.39,.05,3.76,.476);
      const uv=label.geometry.attributes.uv;
      for(let n=0;n<uv.count;n++)uv.setXY(n,(i%4+uv.getX(n))*.25,(3-Math.floor(i/4)+uv.getY(n))*.25);
      if(!futureSurfaces[name]){
        slab(metal,x,Y,.055,3.64,2.48,.046);
        for(let j=0;j<6;j++){
          mark(['pad_marking','pad_number','lane_glyph','drone_perch','docking_axis','heritage_plaque'][j],
            [-.086,Y+.592-1.19*Math.floor(j/3),x-.019+1.125*(j%3-1)],1.09);
        }
        continue;
      }
      const m=api.make(name,name==='smart_matter'?{message:'MERIDIAN',color:0x678788}:{});
      if(env)m.envMap=env;
      if(['pearl_ceramic','thin_film','liquid_metal','alloy_glass'].includes(name)){
        // The same surface continues onto the backing swatch to show the
        // grazing-angle change in gloss, including the pearlescent edge.
        if(name==='alloy_glass'){
          for(const j of [-1,1])slab(inset,x+j*1.28,Y,.076,.053,2.33,.082);
          const seal=new T.MeshBasicMaterial({map:api.future.letters,color:0xc4e4da,transparent:true,depthWrite:false});
          const logo=plane(seal,x*.995,Y,.19,1.71,1.71);
          const tex=logo.geometry.attributes.uv;
          for(let j=0;j<tex.count;j++)tex.setXY(j,(tex.getX(j)+7)/8,tex.getY(j)/6);
          logo.renderOrder=-1;
        }else plane(m,x*.998,Y,.066,3.59,2.54);
        const k=1-1.31/40;
        add(new T.SphereGeometry(1.16,92,64),m,x*k,5.6+(Y-5.6)*k,1.31).rotation.y=Math.PI;
      }else if(name==='landing_pad'||name==='holo_lens'){
        const geo=new T.CircleGeometry(1.237,128);geo.rotateY(-Math.PI*.5);
        add(geo,m,x*.99675,5.6+(Y-5.6)*.99675,.13,false);
        const ring=new T.TorusGeometry(1.243,.028,10,120);
        ring.rotateY(-Math.PI*.5);add(ring,metal,x*.99675,5.6+(Y-5.6)*.99675,.128,false);
      }else{
        if(name==='field_panel'){
          for(const j of [-1,1]){
            slab(metal,x+j*1.56,Y,.061,.05,2.38,.037);
            for(let a=0;a<7;a++)slab(inset,x+j*1.42,Y-.95+a*.31,.073,.127,.02,.033);
          }
          mark('heritage_plaque',[-.086,Y,x-.01],1.57);
          m.depthWrite=false;
        }
        const k=.995;
        const sample=plane(m,x*k,5.6+(Y-5.6)*k,.2,3.58,2.51);
        if(name==='field_panel')sample.renderOrder=2;
        if(name==='carbon_weave'||name==='ceramic_weave'||name==='bio_organic'){
          const geo=new T.PlaneGeometry(3.47,2.48,90,32);
          const p=geo.attributes.position;
          for(let j=0;j<p.count;j++){
            const a=p.getX(j),b=p.getY(j);
            p.setZ(j,.125*Math.sin(a*3.8+b*.7)+.022*Math.sin(b*2.7));
          }
          geo.computeVertexNormals();geo.rotateY(-Math.PI*.5);
          sample.geometry.dispose();sample.geometry=geo;
        }
        if(name==='lane_beacon'){
          for(const j of [-1,1]){
            slab(flag,x*k,5.6+(Y-5.6)*k+.996*j,.239,3.57,.455,.149);
            for(let k2=-7;k2<=7;k2++)slab(metal,x*k+.199*k2,5.6+(Y-5.6)*k+.979*j,.32,.086,.127,.024);
          }
          for(const j of [-1,1])slab(metal,x*k,5.6+(Y-5.6)*k+.86*j,.217,3.47,.061,.103);
        }
      }
    }
  }
  for(const [mode,time] of [['studio',12],['gold',17.32],['night',22.4]]){
    g.debug.addShot('materials_'+mode+'_10k',{pos:[-40*scale,5.6,0],target:[0,5.6,0],time,setup:()=>build(mode)});
  }
}