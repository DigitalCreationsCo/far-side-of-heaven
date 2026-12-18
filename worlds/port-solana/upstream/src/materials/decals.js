import * as T from 'three';
import {stencils,stencil} from './stencils.js';
import {inHeritage} from './heritage.js';
import {litter} from './litter.js';
import {shadeMarks} from './markShading.js';

const names=['oil','crack','tyre','skid','graffiti','poster','gum','leaves','sand','puddle','bullet','scorch',
             'graffiti_alt','poster_alt','crack_alt','oil_alt','repair','flyer','throwup','stain',
             'tread','flyer_alt','tag_alt','gum_cluster','buff','stickers','cup','receipt','caps','seal','runoff','rust_trail',...stencils];
const aliases={oil_stain:'oil',cracks:'crack',tyre_mark:'tyre',tire:'tyre',tire_mark:'tyre',skid_mark:'skid',
  skid_marks:'skid',graffiti_tag:'graffiti',tag:'graffiti',gum_spot:'gum',leaf:'leaves',sand_drift:'sand',
  puddle_mask:'puddle',bullet_hole:'bullet',bulletHole:'bullet',scorch_mark:'scorch',burn:'scorch'};

function paintAtlas(rand) {
  const sheet=document.createElement('canvas');
  sheet.width=2048;sheet.height=4096;
  const g=sheet.getContext('2d'),tau=Math.PI*2;
  function dot(x,y,r,color,aspect=1,angle=0){
    g.fillStyle=color;g.beginPath();g.ellipse(x,y,r,r*aspect,angle,0,tau);g.fill();
  }
  function stroke(x,y,x1,y1,width,col){
    g.strokeStyle=col;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(x1,y1);g.stroke();
  }
  function blob(x,y,r,col,irregular=.16){
    g.beginPath();g.fillStyle=col;
    let phase=rand()*tau;
    for(let j=0;j<140;j++){
      const a=j*tau/140;
      const d=r*(1+irregular*(.42*Math.sin(8*a+phase)+.5*Math.sin(5*a+phase)+.46*Math.sin(3*a-phase)+rand()*.27));
      g.lineTo(x+d*Math.cos(a),y+d*Math.sin(a));
    }
    g.closePath();g.fill();
  }
  function crack(x,y,angle,step,width,depth){
    for(let i=0;i<step;i++){
      const a=angle+(rand()-.5)*1.33,len=4+rand()*8;
      const x1=x+len*Math.cos(a),y1=y+len*Math.sin(a),w=width*(1-i/step)**.6;
      if(Math.abs(x1)>232||Math.abs(y1)>232)break;
      stroke(x,y,x1,y1,w*2.6,'#49393049');
      stroke(x,y,x1,y1,w,'#231e1ae1');
      if(depth&&rand()>.82)crack(x,y,a+(rand()>.5?1:-1),Math.floor(step*.32),w*.56,depth-1);
      x=x1;y=y1;angle+=(rand()-.5)*.31;
    }
  }
  function spray(paths){
    // Atomised paint feathering past the opaque nozzle centre.
    g.save();
    for(let k=0;k<18;k++){
      const t=rand()*6.283,s=rand()*16;
      g.save();g.translate(s*Math.cos(t),s*Math.sin(t));
      g.strokeStyle=k<6?'#1d16210a':'#28212611';g.lineWidth=22+rand()*30;
      for(const p of paths)g.stroke(p);
      g.restore();
    }
    for(let j=0;j<31;j++){
      const x=rand()*312-158,y=53+rand()*29-.12*x;
      const h=rand()**2*93+4,w=.71+rand()*2.4;
      stroke(x,y,x+.65,y+h,w,'#271b2593');dot(x+.65,y+h,w*.67,'#281d29af',1.54);
    }
    g.restore();
  }
  for(let i=0;i<names.length;i++){
    g.save();g.scale(1,8/10);g.translate((i%4)*512+256,Math.floor(i/4)*512+256);
    if(i>=32){stencil(g,i,rand,dot,stroke);g.restore();continue;}
    g.beginPath();g.rect(-242,-242,484,484);g.clip();
    g.lineCap='round';g.lineJoin='round';
    switch(i){
      case 0:case 15:case 9:{
        const pool=i===9;
        g.rotate(rand()*tau);g.scale(1,.57+rand()*.33);
        blob(0,0,151,pool?'#7f949d89':'#3226185f',.31);
        blob(-9,1,112,pool?'#677d809c':'#1b1a1979',.43);
        for(let j=0;j<130;j++){
          const a=rand()*tau,r=rand()*201;
          dot(Math.cos(a)*r,Math.sin(a)*r,.38+Math.pow(rand(),5)*17,pool?'#899b9e46':'#20181357');
        }
        break;
      }
      case 1:case 14:
        crack(-220,-81,.23+rand()*.24,64,4.1,2);
        if(i===14)crack(-148,150,-.68,47,4,2);
        break;
      case 2:case 3:
        for(let k=0;k<265;k++){
          const x=-202+rand()*404;
          if(i===2&&Math.sin(x*.073)>.75)continue;
          const y=-237+rand()*95;
          stroke(x,y,x+rand()*4-2,y+370+rand()*82,1+rand()*6,i===3?'#17141043':'#302c291f');
        }
        for(let j=-218;j<226;j+=26)for(let k=-184;k<201;k+=82){
          stroke(k,j,k+42,j+(k>0?9:-9),i===3?4:13,i===3?'#1918163b':'#1c19165e');
        }
        break;
      case 4:case 12:{
        // Two hand-built spray scripts. Outlines, overspray, pinlines and runs.
        const paths=i===4?[
          'M-204 71 Q-181 -124 -141 -66 Q-74 19 -176 9 M-133 59 L-65 -85 L-79 58 M-138 23 L-47 -14',
          'M-42 -57 L-19 37 Q-92 78 -119 85 Q-88 39 -4 3 L30 -49 L11 32 L81 -70 L45 46 L123 -93 L90 32 L170 -76 L129 39',
          'M-169 108 Q-36 22 190 50 L144 104 Q205 61 201 7 M119 -106 L176 -145 L162 -97 L200 -119'
        ]:[
          'M-179 97 Q-182 2 -144 -82 Q-117 -132 -108 -87 L-126 71 L-54 -68 L-79 61 L12 -79 L-15 75',
          'M-202 -4 L-124 -27 M20 76 L62 -95 L94 33 L135 -104 L99 44 L182 -74 L141 64 Q166 76 206 10',
          'M-206 127 Q-17 35 152 100 Q107 114 96 146 M63 -97 L98 -143 L103 -117 L142 -140'
        ];
        g.transform(1,-.08,0,1,0,0);
        for(let j=0;j<1200;j++){
          const x=rand()*425-212,y=rand()*242-121;
          dot(x,y,rand()**3*4,'#17132139');
        }
        spray(paths.map(p=>new Path2D(p)));
        for(const [width,color] of [[38,'#201e2c66'],[27,'#1b1729'],[13,i===4?'#8ed3cd':'#eda058'],[4,'#e9debf']]){
          g.lineWidth=width;g.strokeStyle=color;
          for(const path of paths)g.stroke(new Path2D(path));
        }
        for(let j=0;j<16;j++){
          const x=rand()*293-157;
          stroke(x,44,x,46+rand()*113,.8+rand()*2.8,'#231b2bbd');
        }
        break;
      }
      case 5:case 13:{
        const alt=i===13;
        g.rotate(rand()*.075-.03);
        g.fillStyle='#dfd4b6';g.fillRect(-170,-222,340,444);
        g.fillStyle=alt?'#bb5a37':'#255b64';g.fillRect(-156,-206,312,412);
        dot(0,-15,119,alt?'#e2c677':'#e99668');
        for(let j=0;j<13;j++){
          g.fillStyle=j%2?'#e2d6ae':'#152f32';
          g.beginPath();g.moveTo(-156,117-j*5);
          g.quadraticCurveTo(-64,-55-j*4,48,54-j*8);g.lineTo(156,9+j*7);
          g.lineTo(156,128);g.lineTo(-156,128);g.fill();
        }
        g.fillStyle='#f4e6c7';g.textAlign='center';g.font='900 61px sans-serif';
        g.fillText(alt?'MIRAMARÉ':'ORA BAY',0,-131,295);
        g.font='bold 28px sans-serif';g.fillText(alt?'SOLANA LIVE':'LOW TIDE SETS',0,164,289);
        g.font='15px sans-serif';g.fillText(alt?'NIGHT SWIM   /   FRI  10 PM':'SUNSET CLUB   /   SAT  07 PM',0,189,274);
        g.globalCompositeOperation='destination-out';
        for(let j=0;j<480;j++)dot((rand()-.5)*337,(rand()-.5)*445,rand()**5*4,'#bbb7');
        for(let j=0;j<73;j++)dot(rand()>.5?-171:171,(rand()-.5)*445,rand()**3*12,'#000');
        break;
      }
      case 6:
        blob(0,0,149,'#372c21cc',.31);blob(4,-9,129,'#675749cc',.18);break;
      case 7:case 24:case 25:case 26:case 27:case 28:case 29:
        litter(g,i,rand,dot,stroke);break;
      case 10:
        blob(0,0,128,'#70635797',.39);blob(0,0,84,'#393228e6',.25);
        blob(1,3,49,'#151314',.13);
        for(let j=0;j<6;j++)crack(0,0,j*tau/6,19,5,1);
        break;
      case 16:{
        // Uneven saw-cut edge with a hot pour tar seam and oxidised infill.
        const edge=new Path2D();
        for(let k=0;k<4;k++){
          for(let j=0;j<71;j++){
            const a=k*Math.PI*.5,x=j/71*404-202,y=-202+(rand()-.5)*5;
            edge.lineTo(x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a));
          }
        }
        edge.closePath();
        g.fillStyle='#2523238a';g.fill(edge);g.strokeStyle='#1d1917d4';g.lineWidth=7;g.stroke(edge);
        for(let j=0;j<12490;j++)dot(rand()*413-207,rand()*413-207,.5+rand()*1.2,rand()>.52?'#a99b7d50':'#20181664');
        break;
      }
      case 17:case 21:{
        const alt=i===21;
        g.fillStyle='#cfc6a4';g.fillRect(-171,-221,342,442);
        g.fillStyle=alt?'#ae4051':'#1c5650';g.fillRect(-160,-210,320,420);
        for(let j=0;j<6;j++)dot(8*j-23,14-j*7,119-15*j,j%2?'#242130':alt?'#f3ad83':'#dba753',.68,-.49);
        g.textAlign='center';g.fillStyle='#f7ddae';g.font='900 67px sans-serif';g.fillText(alt?'MALVA':'MANGLE',0,-131,299);
        g.font='bold 33px sans-serif';g.fillText(alt?'VINYL NIGHT':'FIESTA DEL SOL',0,135,294);
        g.font='bold 20px sans-serif';g.fillText(alt?'SALA 8   /   10 PM':'SÁBADO   •   6 PM',0,175);
        g.globalCompositeOperation='destination-out';
        for(let j=0;j<92;j++){
          const x=rand()>.5?170:-170;
          dot(x,rand()*447-224,rand()**3*29,'#000',.59,rand());
        }
        for(let j=0;j<9;j++)blob(rand()*336-168,220,rand()*58,'#000',.42);
        for(let j=0;j<1200;j++)dot(rand()*337-168,rand()*440-220,rand()**5*4,'#0008');
        break;
      }
      case 18:case 22:{
        const alt=i===22;
        const tag=new Path2D(alt?
          'M-177 81 Q-224 -105 -108 -54 L-198 -3 Q-110 -41 -165 74 L-70 -94 L-97 61 L-141 17 L-53 1 M-57 78 L-16 -91 Q62 -72 -40 1 Q-2 -29 -9 64 L54 -70 L24 38 L123 -72 L55 73 L181 -66 Q198 15 128 51 M-185 145 Q-38 79 172 63 L99 109 M105 -94 L83 -156 L132 -115 L187 -153 L184 -104':
          'M-191 78 L-161 -67 L-139 28 L-78 -74 L-104 58 M-68 54 L-45 -65 Q52 -84 -40 1 L-6 44 L81 -73 L58 52 M43 -1 L93 -9 M137 -62 Q79 20 120 57 Q188 33 191 -52 Q151 -121 133 -47 M-175 129 Q17 72 201 73 L130 122');
        g.transform(1,-.108,.03,1,0,0);
        spray([tag]);
        for(const [w,col] of [[55,'#211d2394'],[43,alt?'#381e38':'#263234'],[26,alt?'#d88746':'#a1b7af'],[9,alt?'#f7cc83':'#d3d1bb']]){
          g.lineWidth=w;g.strokeStyle=col;g.stroke(tag);
        }
        for(let j=0;j<12;j++){
          let x=rand()*365-185;stroke(x,88,x,103+rand()*69,rand()*3.5,'#1c1d205e');
        }
        g.globalCompositeOperation='destination-out';
        for(let j=0;j<1450;j++)dot(rand()*400-200,rand()*337-165,rand()*2.3,'#0009');
        break;
      }
      case 19:
        for(let j=0;j<65;j++)blob((rand()-.5)*176,(rand()-.5)*83,21+rand()*97,'#56382309',.44);
        for(let j=0;j<341;j++)dot(rand()*406-203,rand()*317-158,rand()**4*10,'#3f312029');
        break;
      case 20:
        for(let j=0;j<36;j++){
          for(const side of [-1,1]){
            const y=j*12.7-227;
            stroke(side*35,y,side*(125+rand()*48),y+11,8,'#2521195e');
          }
        }
        break;
      case 23:
        for(let j=0;j<18;j++){
          const x=rand()*411-205,y=rand()*411-205,r=3+rand()**2*9;
          blob(x,y,r*1.25,'#382b219b',.29);
          blob(x+1,y-1,r,rand()>.71?'#978675cf':'#55483ea6',.2);
        }
        break;
      case 11:
        for(let j=0;j<61;j++)blob(0,0,rand()**.78*169,'#18100c0d',.26);
        for(let j=0;j<1740;j++){
          const a=rand()*tau,r=rand()*221;
          dot(Math.cos(a)*r,Math.sin(a)*r,rand()*4,'#29190f5e',.42,a);
        }
    }
    if([5,13,17,21].includes(i)){
      g.globalCompositeOperation='source-over';
      // Thin curl and a narrow glueline behind the lifted paper.
      g.shadowColor='#261916ac';g.shadowBlur=7;g.shadowOffsetY=4;
      g.fillStyle='#dcd0b8';g.fill(new Path2D('M-164 155 L-102 193 L-143 202 L-161 185 Z'));
      g.shadowColor='transparent';
      for(let j=0;j<33;j++){
        const x=rand()*286-143;
        stroke(x,-188,x+3,183,.41+rand()*.98,j%2?'#ece0bf35':'#2e24171a');
      }
    }
    g.restore();
  }
  const texture=new T.CanvasTexture(sheet);
  texture.name='PS street marks';texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}

function vector(dst,p) {
  if(p.x==null)return dst.fromArray(p);
  return dst.copy(p);
}
export function decals(game,library) {
  const random=game.rng('materials:decals');
  const atlas=paintAtlas(random);
  game.renderer.initTexture(atlas);
  const material=game.render.prepareMaterial(new T.MeshStandardMaterial({
    map:atlas,transparent:true,depthWrite:false,alphaTest:.023,roughness:.86,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }),{key:'ps:marks',wetness:false,onBeforeCompile(shader) {
    shadeMarks(shader,game,library);
  }});
  const pools=[];
  function pool(capacity,name){
    const geometry=new T.PlaneGeometry(1,1);
    const kind=new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage);
    const route=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('psSlot',kind);
    geometry.setAttribute('psRoadFrame',route);
    const mesh=new T.InstancedMesh(geometry,material,capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;mesh.name=name;mesh.frustumCulled=false;mesh.renderOrder=1;
    mesh.receiveShadow=true;mesh.userData.shadow='receive';game.scene.add(mesh);
    const result={mesh,kind,route,capacity,next:0,ids:new Uint32Array(capacity)};
    pools.push(result);return result;
  }
  let permanent,temporary;
  const up=new T.Vector3(0,1,0),north=new T.Vector3(0,0,-1);
  const pos=new T.Vector3(),n=new T.Vector3(),x=new T.Vector3(),y=new T.Vector3();
  const transform=new T.Matrix4(),hidden=new T.Matrix4().makeScale(0,0,0);
  function add(kind,position,normal=up,size=1,rotation=0){
    kind=aliases[kind]??kind;
    let id=names.indexOf(kind);
    if(id<0)return null;
    if([7,26,27,28].includes(id)&&!inHeritage(game,position.x??position[0],position.z??position[2]))return null;
    if([0,1,4,5].includes(id)&&random()<.5)id=({0:15,1:14,4:12,5:13})[id];
    const p=[2,3,10,11].includes(id)?temporary??=pool(4096,'Road wear'):permanent??=pool(16384,'Street decals');
    const {mesh,ids}=p,slot=p.next,version=++ids[slot];
    p.next=(slot+1)%p.capacity;
    vector(n,normal).normalize();
    vector(pos,position).addScaledVector(n,.004);
    const width=size[0]??size.width??size.x??size, height=size[1]??size.height??size.y??width;
    x.crossVectors(Math.abs(n.y)>.98?north:up,n).normalize().applyAxisAngle(n,rotation);
    y.crossVectors(n,x);
    transform.makeBasis(x.multiplyScalar(width),y.multiplyScalar(height),n).setPosition(pos);
    mesh.setMatrixAt(slot,transform);mesh.instanceMatrix.needsUpdate=true;
    p.kind.setX(slot,id);p.kind.needsUpdate=true;
    mesh.count=Math.max(mesh.count,slot+1);
    return {remove(){
      if(ids[slot]!==version)return;
      mesh.setMatrixAt(slot,hidden);mesh.instanceMatrix.needsUpdate=true;ids[slot]++;
    }};
  }
  return {add,kinds:names.slice(),worldBatch:()=>pool(6144,'Street dressing'),dispose(){
    for(const {mesh} of pools){mesh.removeFromParent();mesh.geometry.dispose();mesh.dispose();}
    material.dispose();atlas.dispose();
  }};
}