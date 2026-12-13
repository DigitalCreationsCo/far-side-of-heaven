import * as THREE from 'three';
import { canvas2d, canvasTexture, noiseField, randomStream } from '../procedural.js';
import { hash2, noise2, terrainY, pathX, pathDistance, trailWidth, smoothstep } from './trail.js';
import { sampleSteps, setDistantIndex } from './scene-detail.js';

function forestLoam() {
  const size = 512;
  const color = canvas2d(size), relief = canvas2d(size);
  const pixels = color.createImageData(size, size), heights = relief.createImageData(size, size);
  const field = noiseField(38129), other = noiseField(1607), random = randomStream(3771);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size, i = (x + y * size) * 4;
      const large = field(u, v, 5) * .4 + field(u, v, 11) * .36 + other(u, v, 17) * .24;
      const clod = field(u, v, 32) * .34 + other(u, v, 64) * .35 + field(u, v, 112) * .31;
      const pores = random();
      const silt = smoothstep(.43, .79, large * .55 + clod * .45);
      const fissure = Math.pow(1 - Math.min(1, Math.abs(other(u, v, 23) - .48) * 14), 3) * .2;
      const grain = (clod - .5) * 18 + (pores - .5) * 11 - fissure * 18;
      pixels.data[i] = 93 + silt * 20 + large * 11 + grain;
      pixels.data[i+1] = 81 + silt * 17 + large * 10 + grain * .94;
      pixels.data[i+2] = 68 + silt * 15 + large * 9 + grain * .89;
      const height = 59 + clod * 90 + large * 42 + pores * 23 - fissure * 50;
      heights.data[i] = heights.data[i+1] = heights.data[i+2] = height;
      pixels.data[i+3] = heights.data[i+3] = 255;
    }
  }
  color.putImageData(pixels, 0, 0);
  relief.putImageData(heights, 0, 0);
  // Water carries finer silt around compacted crumbs and strands of exposed fibre.
  for(let i=0;i<1650;i++) {
    const x=random()*size,y=random()*size,r=.5+Math.pow(random(),2.8)*5.2;
    const a=random()*Math.PI*2, t=69+Math.floor(random()*28);
    color.save();color.translate(x,y);color.rotate(a);
    color.fillStyle='rgba(48,44,36,.31)';
    color.beginPath();color.ellipse(.3,.55,r,r*(.29+random()*.42),0,0,Math.PI*2);color.fill();
    color.fillStyle='rgba('+(t+18)+','+(t+10)+','+t+',.57)';
    color.beginPath();color.ellipse(0,0,r*.92,r*.39,0,0,Math.PI*2);color.fill();
    color.restore();
  }
  for(let i=0;i<280;i++){
    const x=random()*size,y=random()*size,a=random()*Math.PI*2;
    const span=3+Math.pow(random(),2)*29,sway=(random()-.5)*span*.6;
    color.save();color.translate(x,y);color.rotate(a);
    color.lineWidth=.35+random()*.6;
    color.strokeStyle=random()<.62?'rgba(48,42,31,.50)':'rgba(158,143,109,.48)';
    color.beginPath();color.moveTo(0,0);
    color.bezierCurveTo(span*.34,sway,span*.69,-sway*.43,span,sway*.23);color.stroke();
    if(span>14){color.beginPath();color.moveTo(span*.3,sway*.35);color.quadraticCurveTo(span*.38,sway*.17,span*.57,sway*.74);color.stroke();}
    color.restore();
  }
  // Mineral chips break through a film of clay. The larger grains cast a tiny contact shadow.
  for (let i = 0; i < 2900; i++) {
    const x = random() * size, y = random() * size;
    const r = .22 + Math.pow(random(), 4) * 2.3, angle = random() * Math.PI;
    const tone = Math.floor(54 + random() * 75);
    color.fillStyle = 'rgba(28,23,17,.40)';
    color.beginPath(); color.ellipse(x, y+.55, r*1.4, r*.72, angle, 0, Math.PI*2); color.fill();
    color.fillStyle = 'rgb('+(tone+7)+','+(tone+1)+','+(tone-7)+')';
    color.beginPath(); color.ellipse(x, y, r*1.25, r*.66, angle, 0, Math.PI*2); color.fill();
    relief.fillStyle = 'rgb(173,173,173)';
    relief.beginPath(); relief.ellipse(x,y,r*1.25,r*.66,angle,0,Math.PI*2); relief.fill();
  }
  return { map: canvasTexture(color.canvas), bumpMap: canvasTexture(relief.canvas, false) };
}

function humusMap() {
  const size=896,ctx=canvas2d(size),rand=randomStream(7158);
  const tau=2*Math.PI;
  for(let i=0;i<7800;i++) {
    const x=rand()*size,y=rand()*size;
    const len=2+Math.pow(rand(),3.5)*32,w=len*(.11+rand()*.33);
    const a=rand()*tau,b=rand()-.5,shade=43+Math.floor(rand()*48);
    ctx.save();ctx.translate(x,y);ctx.rotate(a);
    const fragment=new Path2D();
    fragment.moveTo(-len*.55,0);
    const pieces=5+Math.floor(rand()*4);
    for(let j=1;j<pieces;j++){
      const t=j/pieces;
      fragment.lineTo((t-.55)*len,-w*Math.sin(t*Math.PI)**.68*(rand()*.48+.52)+b*t*w);
    }
    fragment.lineTo(len*.45,b*w);
    for(let j=pieces-1;j>0;j--){
      const t=j/pieces;
      fragment.lineTo((t-.55)*len,w*Math.sin(t*Math.PI)**.78*(rand()*.63+.37)+b*t*w);
    }
    fragment.closePath();
    ctx.fillStyle='rgba(30,26,20,.9)';ctx.translate(.33,.72);ctx.fill(fragment);ctx.translate(-.33,-.72);
    ctx.fillStyle='rgb('+(shade+13)+','+(shade+4)+','+(shade-8)+')';ctx.fill(fragment);
    if(len>9){
      ctx.strokeStyle='rgba(167,140,98,.50)';ctx.lineWidth=.45;
      ctx.beginPath();ctx.moveTo(-len*.52,.1);ctx.quadraticCurveTo(0,b*w*.3,len*.40,b*w);ctx.stroke();
      ctx.strokeStyle='rgba(189,163,116,.32)';
      for(let j=0;j<3;j++) {
        const mid=(j/4-.36)*len;
        ctx.beginPath();ctx.moveTo(mid,b*w*.4);ctx.lineTo(mid+len*.15,w*(.5+rand()*.22));ctx.stroke();
        ctx.beginPath();ctx.moveTo(mid+len*.025,b*w*.4);ctx.lineTo(mid+len*.19,-w*(.4+rand()*.3));ctx.stroke();
      }
    }
    ctx.restore();
  }
  return canvasTexture(ctx.canvas);
}

export function buildTerrain(scene) {
  const maps = forestLoam();
  const duff = humusMap();
  const material = new THREE.MeshStandardMaterial({
    ...maps, roughness: .85, bumpScale: .012, vertexColors: true, metalness: 0,
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.duffMap={value:duff};
    shader.vertexShader = 'attribute float saturation; attribute float debris; varying float vDamp; varying float vDebris; varying vec2 vSoil;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDamp=saturation;vDebris=debris;vSoil=position.xz;');
    shader.fragmentShader = 'uniform sampler2D duffMap; varying float vDamp; varying float vDebris; varying vec2 vSoil;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec2 at=vSoil*.33+vec2(sin(vSoil.y*.23)*.11,cos(vSoil.x*.53)*.08);
      vec4 decayed=texture2D(duffMap,at);
      diffuseColor.rgb=mix(diffuseColor.rgb,decayed.rgb,decayed.a*clamp(vDebris,0.,1.));
      float heldWater=smoothstep(.25,.79,vDamp+(.5-texture2D(map,vMapUv*.47+1.7).r)*.12);
      float granules=texture2D(bumpMap,vBumpMapUv*1.71+vec2(.19,.71)).r;
      float film=smoothstep(.56,.77,vDamp+.29*(.47-granules))*(1.-.63*decayed.a*vDebris);
      diffuseColor.rgb*=mix(vec3(1.025,.985,.938),vec3(.55,.58,.59),heldWater);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(.96,.39,heldWater),.083,film);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,normalize(mat3(viewMatrix)*vec3(0.,1.,0.)),film*.94));');
  };
  const color = new THREE.Color();
  // Subdivide in metres around the footpath, then coarsen beyond the banks.
  const columns = [];
  for (let x=-72; x < -13; x+=2) columns.push(x);
  for (let x=-13; x<13; x+=.27) columns.push(x);
  for (let x=13; x<=73; x+=2) columns.push(x);
  const meshes = [];
  for (let start=-28; start<156; start+=23) {
    const position=[], uv=[], colors=[], saturation=[], debris=[], indices=[];
    const rows=84, cols=columns.length;
    for (let row=0; row<=rows; row++) {
      const s=start+row*23/rows, z=-s;
      for (let col=0; col<cols; col++) {
        const x=columns[col], h=terrainY(x,z), d=pathDistance(x,z);
        const macro=noise2(x*.21+2,z*.27)*.55 + noise2(x*.92,z*.85+4)*.45;
        const disturbance=noise2(x*1.6+12,z*1.3)*.64 + noise2(x*.34,z*.54)*.36;
        const shoulder=smoothstep(trailWidth(s)*.55,trailWidth(s)+.8,d+(disturbance-.5)*1.4);
        const signed=x-pathX(s);
        const cell=Math.floor(s/3.4), centerS=(cell+.29+.42*hash2(41,cell))*3.4;
        const along=s-centerS;
        const across=signed-(hash2(43,cell)*2-1)*trailWidth(s)*.73-along*(hash2(44,cell)-.5)*.74;
        const basin=Math.hypot(along/(.3+.59*hash2(47,cell)),across/(.22+.55*hash2(48,cell)));
        const pooled=(1-smoothstep(.16,1.25,basin+(disturbance-.5)*.9))*(.58+.19*hash2(52,cell));
        const glade=smoothstep(59,73,s)*(1-smoothstep(101,122,s));
        // The run-off skirts the old flagging, then braids out across the
        // lower terrace. Individual rises dry ahead of the surrounding silt.
        const channel=signed-(1.53+.55*Math.sin(s*.24)+.57*Math.sin(s*.62+.4));
        const sidestream=Math.exp(-channel*channel/(.49+.39*disturbance));
        const seep=glade*(.13+.24*smoothstep(.34,.65,macro*.62+disturbance*.38)+.43*sidestream);
        const damp=Math.min(.95,smoothstep(.44,.76,macro*.65+disturbance*.35)*.43+pooled+seep);
        const moss=shoulder*smoothstep(.42,.73,macro);
        const brightness=1.16+macro*.31-damp*.26-shoulder*.50;
        color.setRGB(brightness*(1.02-moss*.24),brightness*(1.00+moss*.11),brightness*(.99-moss*.14));
        debris.push(.06+shoulder*.96+smoothstep(.54,.78,disturbance)*(.38-.32*shoulder));
        position.push(x,h,z); colors.push(color.r,color.g,color.b); saturation.push(damp);
        uv.push(x*.69 + noise2(x*.24,z*.21)*.28, s*.69+noise2(x*.22+4,z*.23)*.28);
        if (row<rows && col<cols-1) {
          const a=row*cols+col,b=a+1,c=a+cols;
          indices.push(a,b,c,b,c+1,c);
        }
      }
    }
    const geometry=new THREE.BufferGeometry();
    for (const [name,data,items] of [['position',position,3],['color',colors,3],['uv',uv,2],['saturation',saturation,1],['debris',debris,1]])
      geometry.setAttribute(name,new THREE.Float32BufferAttribute(data,items));
    geometry.setIndex(indices); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
    // Adjacent patches retain the same complete boundary even when only the
    // bank on one side is being viewed close enough to resolve individual ruts.
    const far=[],edge=sampleSteps(cols-1,cols-1),internal=sampleSteps(cols-1,Math.ceil((cols-1)/3));
    for(let row=0;row<rows;row+=3){
      const a=row===0?edge:internal,b=row+3===rows?edge:internal;
      const top=row*cols,bottom=(row+3)*cols;
      let i=0,j=0;
      while(i+1<a.length||j+1<b.length){
        if(j+1===b.length||(i+1<a.length&&a[i+1]<=b[j+1])){
          far.push(top+a[i],top+a[i+1],bottom+b[j]);i++;
        }else{
          far.push(top+a[i],bottom+b[j+1],bottom+b[j]);j++;
        }
      }
    }
    setDistantIndex(geometry,far);
    const mesh=new THREE.Mesh(geometry,material); mesh.name='Forest loam'; mesh.receiveShadow=true;
    scene.add(mesh); meshes.push(mesh);
  }
  return meshes;
}
