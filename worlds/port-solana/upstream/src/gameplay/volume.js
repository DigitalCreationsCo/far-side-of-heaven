import * as T from 'three';
import {clamp,prepare} from './common.js';

// Tileable 3D value-noise octaves. The coarse channels advect larger lobes,
// the other two break up their surfaces. The same volume feeds the flipbook.
export function turbulence(rng){
  const size=64,buf=new Uint8Array(size**3*4);
  for(let band=0;band<4;band++){
    const n=4<<band,values=Float32Array.from({length:n**3},rng),f=n/size,m=n-1;
    const smooth=x=>x*x*(3-2*x);
    for(let z=0;z<size;z++)for(let y=0;y<size;y++){
      const iy=Math.floor(y*f),iz=Math.floor(z*f),b=smooth(y*f-iy),c=smooth(z*f-iz);
      const i=n*(iy+n*iz),j=n*(((iy+1)&m)+n*iz);
      const k=n*(iy+n*((iz+1)&m)),l=n*(((iy+1)&m)+n*((iz+1)&m));
      for(let x=0;x<size;x++){
        const u=Math.floor(x*f),v=(u+1)&m,a=smooth(x*f-u);
        const low=(values[i+u]*(1-a)+values[i+v]*a)*(1-b)+(values[j+u]*(1-a)+values[j+v]*a)*b;
        const high=(values[k+u]*(1-a)+values[k+v]*a)*(1-b)+(values[l+u]*(1-a)+values[l+v]*a)*b;
        buf[((z*size+y)*size+x)*4+band]=255*(low*(1-c)+high*c);
      }
    }
  }
  const tex=new T.Data3DTexture(buf,size,size,size);
  tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.format=T.RGBAFormat;tex.needsUpdate=true;
  return tex;
}

export function boilAtlas(tex){
  const buf=tex.image.data,size=112,w=size*8,h=size*4;
  const data=new Uint8Array(w*h*4),field=new Float32Array(size*size);
  function fieldAt(x,y,z){
    const i=((x&63)+((y&63)<<6)+((z&63)<<12))*4;
    return (buf[i]*.42+buf[i+1]*.31+buf[i+2]*.18+buf[i+3]*.09)/255;
  }
  // Four independent forms, each evolving over eight slices. Integrate optical
  // depth through a sphere and encode its front gradient for moving sun light.
  for(let form=0;form<4;form++)for(let frame=0;frame<8;frame++){
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const a=(x+.5)*2/size-1,b=(y+.5)*2/size-1,r=1-a*a-b*b;
      const i=4*((form*size+y)*w+frame*size+x);
      field[x+y*size]=0;
      if(r<=0)continue;
      const z=form*17+frame*2,dx=x*.5+form*19,dy=y*.5+form*27;
      const fx=dx+12*fieldAt(dx+20,dy,z),fy=dy+15*fieldAt(dx,dy-8,z);
      let optical=0,front=0,heat=0;
      for(let j=4;j>=-4;j--){
        const n=fieldAt(fx,fy,z+3*j);
        const v=clamp((r-.057*j*j-.34+(n-.5)*2.7)*2.6);
        const contribution=v*(1-front);
        heat+=contribution*n;
        front+=contribution;optical+=v;
      }
      const alpha=clamp(1-Math.exp(-optical*.52))*clamp(r*5);
      field[x+y*size]=.42*Math.sqrt(r)+optical*.049+heat*.27;
      data[i+2]=255*clamp(heat*.95+optical*.04);
      data[i+3]=255*alpha;
    }
    for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
      const i=4*((form*size+y)*w+frame*size+x),k=y*size+x;
      const dx=(field[k-1]-field[k+1])*5,dy=(field[k-size]-field[k+size])*5;
      const s=126/Math.sqrt(1+dx*dx+dy*dy);
      data[i]=128+dx*s;data[i+1]=128+dy*s;
    }
  }
  const map=new T.DataTexture(data,w,h);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

const vertex=`
  varying vec3 world;
  void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;
const fragment=`
  precision highp sampler3D;
  uniform sampler3D volume;
  uniform sampler2D sceneDepth;
  uniform vec2 screen,lens,wind;
  uniform vec3 centre,sun,solar,ambient;
  uniform float size,age;
  varying vec3 world;
  float turbulence(vec3 p){
    vec4 textureA=texture(volume,p*.22);
    vec4 detail=texture(volume,p*.42+textureA.rgb*.29);
    return dot(textureA,vec4(.24,.19,.155,.085))+dot(detail,vec4(.13,.10,.065,.035));
  }
  void main(){
    vec3 d=normalize(world-cameraPosition);
    vec3 origin=(cameraPosition-centre)/size;
    float b=dot(origin,d);
    float disc=b*b-dot(origin,origin)+1.;
    if(disc<=0.)discard;
    float enter=max(0.,-b-sqrt(disc)),exitT=-b+sqrt(disc);
    float raw=texture2D(sceneDepth,gl_FragCoord.xy/screen).x;
    float depth=lens.x*lens.y/(lens.y-raw*(lens.y-lens.x));
    exitT=min(exitT,depth/(size*max(.001,-(mat3(viewMatrix)*d).z)));
    if(exitT<=enter)discard;
    float stepLen=(exitT-enter)/40.;
    vec3 hash=fract(gl_FragCoord.xyx*vec3(.1031,.11369,.13787));
    hash+=dot(hash,hash.yzx+19.19);
    float jitter=.32+.36*fract((hash.x+hash.y)*hash.z);
    vec3 p=origin+d*(enter+jitter*stepLen);
    vec3 radiance=vec3(0.);
    float trans=1.;
    float cool=smoothstep(.18,1.68,age);
    float fade=1.-smoothstep(1.1,2.55,age);
    for(int i=0;i<40;i++){
      vec3 v=p;
      v.xz*=1.+.22*v.y;
      float r=length(v);
      if(r<.997){
        vec3 q=v*2.4+vec3(.17,-age*1.12,.92);
        q.xz*=1.2-.29*p.y;
        q.y+=dot(v.xz,v.xz)*.65;
        float f=turbulence(q);
        float body=.61-r+(f-.49)*1.95;
        float density=smoothstep(-.09,.19,body)*(1.-smoothstep(.81,1.,r));
        float heat=clamp(.16+body*1.38+(f-.44)*1.4-cool*.94-p.y*.12,0.,1.);
        // The mushroom cap cools first. At two seconds only the source burns.
        heat*=1.-smoothstep(.82,1.74,age+.26*p.y);
        vec3 fire=mix(vec3(.21,.006,.001),vec3(2.95,.16,.004),smoothstep(0.,.45,heat));
        fire=mix(fire,vec3(7.4,1.85,.043),smoothstep(.34,.80,heat));
        fire=mix(fire,vec3(13.,8.,2.8),smoothstep(.72,1.,heat));
        float shadow=clamp(.59+dot(p,sun)*.71-body*.66,.09,1.);
        vec3 soot=(ambient*.072+solar*.042*shadow)*(.42+f*.44)*shadow;
        vec3 col=mix(soot,fire,smoothstep(.035,.29,heat));
        float opacity=1.-exp(-density*stepLen*mix(5.,11.,cool)*fade);
        radiance+=trans*opacity*col;
        trans*=1.-opacity;
        if(trans<.014)break;
      }
      p+=d*stepLen;
    }
    if(trans>.999)discard;
    gl_FragColor=vec4(radiance/max(.00001,1.-trans),1.-trans);
  }`;

// Raymarch each expanding volume in world coordinates, clipped to scene depth.
export function fireballs(game,scene,base,tex){
  const items=[],geo=new T.BoxGeometry(2,2,2);
  for(let i=0;i<3;i++){
    const u={...base,volume:{value:tex},centre:{value:new T.Vector3()},size:{value:1},age:{value:0}};
    const mat=prepare(game,new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:u,
      side:T.BackSide,depthTest:false,depthWrite:false,transparent:true}));
    const mesh=new T.Mesh(geo,mat);mesh.visible=false;mesh.renderOrder=6;
    scene.add(mesh);items.push({mesh,u,source:new T.Vector3(),age:10});
  }
  function add(p,s){
    const a=items.reduce((a,b)=>a.age>b.age?a:b);
    a.age=0;a.scale=s;a.source.copy(p);
  }
  function update(dt){
    let live=false;
    for(const a of items){
      const t=a.age+=dt;
      if(t>2.55){a.mesh.visible=false;continue}
      const r=(.27+2.29*(1-Math.exp(-t*8.3))+t*.94)*a.scale;
      const p=a.mesh.position.copy(a.source);
      p.y+=a.scale*(.14+1.98*t+.44*t*t);
      const w=base.wind.value;p.x+=w.x*t*t*.04;p.z+=w.y*t*t*.04;
      a.mesh.visible=live=true;a.mesh.scale.setScalar(r);
      a.u.centre.value.copy(p);a.u.size.value=r;a.u.age.value=t;
    }
    return live;
  }
  return {add,update};
}
