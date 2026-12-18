import * as T from 'three';

// Three 256² slices per room. The front slice separates leaves, lamps and
// chairs from the furniture behind them without adding a texture sampler.
export function roomAtlas(rng) {
  const sheet=document.createElement('canvas');
  sheet.width=3072; sheet.height=1024;
  let c=sheet.getContext('2d');
  const front=document.createElement('canvas');
  front.width=front.height=256;
  const frontCtx=front.getContext('2d');
  function nearer(draw){
    const save=c;
    c=frontCtx;
    draw();
    c=save;
  }
  function rect(x,y,w,h,col) {c.fillStyle=col;c.fillRect(x,y,w,h);}
  function line(x,y,u,v,w,col){
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  function bloom(x,y,r,color) {
    const g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'rgba(255,223,172,0)');
    rect(x-r,y-r,2*r,2*r,g);
  }
  function plant(x,y,h){
    c.save();c.translate(x,y);c.scale(h/100,h/100);
    for(let k=0;k<17;k++){
      const angle=(rng()-.5)*2.9,len=41+rng()*44;
      const dx=Math.sin(angle)*len*.66,dy=-Math.cos(angle)*len-15;
      c.strokeStyle='#322d1d';c.lineWidth=1.1;
      c.beginPath(); c.moveTo(0,-8);c.quadraticCurveTo(dx*.47,dy-4,dx,dy);c.stroke();
      for(let m=0;m<9;m++){
        const t=.36+.065*m, u=t*dx,v=dy+(1.-t)**2*(-8-dy);
        const side=m%2?1:-1, leaf=6+9*rng();
        c.save();c.translate(u,v);c.rotate(angle+side*.84);
        c.fillStyle=['#162118','#24311e','#354025','#414628'][k%4];
        c.beginPath();c.moveTo(0,0);
        c.quadraticCurveTo(-5,-leaf*.72,0,-leaf);
        c.quadraticCurveTo(4,-leaf*.42,0,0);c.fill();c.restore();
      }
    }
    const terracotta=c.createLinearGradient(-14,0,14,0);
    terracotta.addColorStop(0,'#402e24');terracotta.addColorStop(.38,'#785840');terracotta.addColorStop(1,'#33251f');
    c.beginPath();c.moveTo(-14,-24);c.lineTo(14,-24);c.lineTo(11,-1);
    c.quadraticCurveTo(0,2,-11,-1);c.closePath();c.fillStyle=terracotta;c.fill();
    rect(-15,-24,30,5,terracotta);rect(-14,-19,28,1.5,'#211714a0');c.restore();
  }
  function chair(x,y,w){
    c.save();c.translate(x,y);c.scale(w/50,1);
    const vinyl=c.createLinearGradient(0,-76,0,-39);
    vinyl.addColorStop(0,'#5c4e44');vinyl.addColorStop(.1,'#443b36');vinyl.addColorStop(1,'#241e1a');
    line(0,-43,0,-6,5,'#342c24');
    for(const dir of [-1,1]){
      line(0,-10,dir*24,-4,3.3,'#322921');
      line(dir*23,-5,dir*23,-1,5,'#211b17');
      line(dir*23,-46,dir*23,-56,3,'#27231f');
      line(dir*19,-56,dir*27,-56,2.5,'#352c25');
    }
    c.fillStyle=vinyl;c.beginPath();c.roundRect(-21,-74,42,33,5);c.fill();
    c.strokeStyle='#675645';c.lineWidth=.78;c.stroke();
    c.fillStyle='#3d322b';c.beginPath();c.roundRect(-26,-46,52,8,3);c.fill();
    rect(-23,-43,46,2,'#21191577');c.restore();
  }
  function lamp(x,y){
    line(x,y,x,y-58,2,'#392a1b');rect(x-9,y-3,18,3,'#403525');
    bloom(x,y-49,62,'rgba(255,227,167,.93)');
    c.beginPath();c.moveTo(x-16,y-43);c.lineTo(x-11,y-65);c.lineTo(x+11,y-65);c.lineTo(x+16,y-43);
    c.fillStyle='#fff2ce';c.fill();
    rect(x-14,y-44,28,2,'#f1ca87');
  }
  function consoleTable(x,y,w) {
    rect(x,y-29,w,24,'#604737');rect(x-2,y-32,w+4,4,'#413025');
    rect(x+3,y-5,5,5,'#342c22');rect(x+w-8,y-5,5,5,'#342c22');
    for(let k=1;k<=3;k++){
      rect(x+w*k/3-2,y-27,1,21,'#362721');rect(x+w*(k-.5)/3-4,y-21,8,1,'#a2805a');
    }
  }
  function books(x,y) {
    rect(x,y-168,62,168,'#463327');
    for(let j=1;j<=5;j++){
      let i=x+4;
      while(i<x+52){
        const w=3+rng()*5,h=13+rng()*16;
        rect(i,y-j*32+30-h,w,h,['#ab9074','#7a5c4c','#544f46','#b6aa96','#856b4d'][Math.floor(rng()*5)]);
        i+=w+1;
      }
      rect(x,y-j*32-1,62,4,'#31251f');
    }
  }
  for(let i=0;i<16;i++){
    frontCtx.clearRect(0,0,256,256);
    c.save();c.translate((i%4)*768,Math.floor(i/4)*256);
    c.beginPath();c.rect(0,0,256,256);c.clip();
    const office=i>=12;
    rect(0,0,256,256,office?'#b2b6b6':['#ab927d','#c0aa89','#969e95','#b7a391'][i%4]);
    const shade=c.createLinearGradient(0,0,0,256);
    shade.addColorStop(0,'#221b163e');shade.addColorStop(.38,'#221b1600');shade.addColorStop(1,'#161212a8');
    rect(0,0,256,256,shade);rect(0,244,256,12,'#57463a');
    if(office){
      for(let j=0;j<5;j++){
        rect(7+j*49,34,42,213,'#73777b');rect(10+j*49,39,36,155,'#4a5156');
        for(let l=0;l<19;l++)rect(10+j*49,40+6*l,36,3,'#abb4b7');
      }
      plant(i%2?31:205,254,152);
    }else{
      const door=i%2?5:183;
      rect(door,49,65,206,'#504436');rect(door+4,53,57,203,'#88674d');
      rect(door+9,59,47,189,'#816147');rect(door+12,148,9,3,'#d3ad73');
      if(i%3===0)books(189,256);
      if(i%3===1)plant(210,256,122);
      if(i%4===3){
        rect(91,77,86,68,'#45352d');rect(96,82,76,58,'#dac992');
        rect(100,87,68,48,'#637575');rect(100,112,68,23,'#828c77');
        c.fillStyle='#f1b479';c.beginPath();c.arc(122,103,10,0,Math.PI*2);c.fill();
      }else{
        rect(81,96,95,58,'#191918');rect(85,100,87,50,'#273340');
        rect(87,102,82,4,'#344554');
        consoleTable(75,253,106);
      }
      if(i%3===2)lamp(153,220);
      bloom(115,1,183,'rgba(255,219,170,.55)');
    }
    c.restore();
    c.save();c.translate((i%4)*768+256,Math.floor(i/4)*256);
    c.beginPath();c.rect(0,0,256,256);c.clip();
    if(office){
      for(let j=0;j<3;j++){
        let x=6+j*92;
        line(x,256,x,188,4,'#27241f');rect(x,188,87,6,'#423933');
        rect(x+12,150,42,26,'#212627');rect(x+32,170,3,19,'#292a28');
        nearer(()=>chair(x+27,256,41));
      }
      if(i%2)nearer(()=>plant(220,256,129));
    }else{
      const x=i%2?15:74;
      if(i%3===1){
        // Desk, chair, laptop and a plant.
        line(x+10,255,x+10,178,5,'#402d20');line(x+142,255,x+142,178,5,'#402d20');
        rect(x,176,152,8,'#503828');rect(x+13,177,53,2,'#ad8e66');
        rect(x+25,145,44,31,'#242a31');rect(x+28,148,38,22,'#4b7082');
        nearer(()=>chair(x+55,256,50));
        plant(x+124,177,72);nearer(()=>plant(i%2?210:39,256,133));
      }else{
      rect(x,191,161,57,i%3?'#463833':'#776555');
      rect(x+5,245,5,10,'#231d19');rect(x+151,245,5,10,'#231d19');
      for(let j=0;j<3;j++){
        rect(x+2+j*53,186,51,40,i%3?'#51413a':'#897662');
        rect(x+2+j*53,186,51,2,'#97806d');
      }
      rect(x-5,203,14,42,'#483a32');rect(x+149,203,14,42,'#453831');
      const piping=c.createLinearGradient(0,186,0,245);
      piping.addColorStop(0,'#e7cf9f24');piping.addColorStop(.4,'#00000008');piping.addColorStop(1,'#130e0a8f');
      rect(x,186,161,59,piping);
      nearer(()=>{
        if(i%2)plant(213,256,119+rng()*73);
        else{consoleTable(10,255,52);lamp(36,222);}
      });
      }
      if(i%3!==2){
        const lx=i%2?146:92;
        line(lx,0,lx,29,1.7,'#211c18');bloom(lx,49,39,'rgba(255,237,201,.87)');
        rect(lx-16,29,32,16,'#6a4930');
        rect(lx-16,44,32,3,'#ffdeb4');
      }
    }
    c.restore();
    c.drawImage(front,(i%4)*768+512,Math.floor(i/4)*256);
  }
  const tex=new T.CanvasTexture(sheet);tex.colorSpace=T.SRGBColorSpace;tex.name='PS rooms';
  return tex;
}

export const roomShader = /* glsl */ `
uniform sampler2D psRooms;
uniform vec4 psVolume; // width height depth frame
uniform vec3 psStyle; // lit fraction, office, salt
uniform float psDayFade;
uniform float psClock,psCivilHour;

vec4 psAtlas(vec2 origin,vec2 uv,float lay,float lod){
  vec2 margin=vec2(.006*exp2(lod));
  vec2 cell=vec2(origin.x+lay,origin.y);
  return textureLod(psRooms,(cell+clamp(uv,margin,1.-margin))/vec2(12.,4.),lod);
}
vec3 psRoom(vec2 uv,vec3 V,out float frame,out float reflectivity) {
  // Reconstruct the pane's two axes from UV derivatives. This survives merging,
  // instancing and nonuniform scale without per-instance seed attributes.
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  float det=dx.x*dy.y-dx.y*dy.x;
  float inv=sign(det)/max(abs(det),1e-14);
  vec3 vx=-dFdx(V),vy=-dFdy(V);
  vec3 U=(vx*dy.y-vy*dx.y)*inv,W=(vy*dx.x-vx*dy.x)*inv;
  vec2 st=fract(uv);
  vec3 center=cameraPosition+(-V+U*(.5-st.x)+W*(.5-st.y))*mat3(viewMatrix);
  // Continuous phase avoids an unstable floor() at integer world coordinates.
  vec3 phase=vec3(dot(center,vec3(1.294,3.213,-1.734)),
                  dot(center,vec3(-2.631,1.864,.853)),
                  dot(center,vec3(.736,-1.736,2.653)))+psStyle.z;
  vec3 rand=.5+.5*sin(phase+sin(phase.yzx)*1.66);
  vec3 key=.5+.5*cos(phase.zxy*1.72+rand*2.);
  float office=psStyle.y;
  float index=mix(floor(min(rand.x,.999)*12.),12.+floor(min(rand.x,.999)*4.),office);
  vec2 origin=vec2(3.*mod(index,4.),3.-floor(index/4.));
  vec3 u=U*inversesqrt(max(dot(U,U),.00001));
  vec3 v=W*inversesqrt(max(dot(W,W),.00001));
  vec3 ray=-normalize(V);
  float grazing=max(.04,abs(dot(ray,cross(u,v))));
  vec2 slope=vec2(dot(u,ray),dot(v,ray))*psVolume.z/(psVolume.xy*grazing);
  vec2 edge=(mix(st,1.-st,step(vec2(0.),slope)))/max(abs(slope),vec2(.0001));
  float t=min(1.,min(edge.x,edge.y));
  vec2 hit=st+t*slope;
  float px=max(length(dx),length(dy));
  float lod=clamp(log2(max(px*320.,1.)),0.,3.8);
  float hour=psCivilHour<9.?psCivilHour+24.:psCivilHour;
  float late=mix(22.4+key.z*4.1,18.5+rand.x*3.2,office);
  float occupied=max(.22*step(.838,key.x),1.-smoothstep(late-.26,late+.32,hour));
  // Preserve the scheduled-glass substitution point in Buildings.
  float lit=1.-smoothstep(psStyle.x-.012,psStyle.x+.012,acos(clamp(rand.z*1.998-.999,-1.,1.))*.31830989)-(1.-occupied);
  vec3 lamp=mix(vec3(1.,.493,.183),vec3(.53,.782,1.),max(smoothstep(.59,.97,key.x),office*.57));
  lit=max(0.,lit);
  vec3 back=psAtlas(origin,hit,0.,lod).rgb;
  vec3 inside=back;
  float edgeAO=smoothstep(.0,.12,min(min(hit.x,1.-hit.x),min(hit.y,1.-hit.y)));
  inside*=.56+.44*edgeAO;
  float fixture=0.;
  if(t<.9999) {
    float reveal=smoothstep(0.,.085,t);
    if(edge.x<edge.y) {
      inside=vec3(.249,.213,.175)*(.32+.59*hit.y)*(.713+.287*sin(3.14159*t));
      float base=1.-smoothstep(.034,.048,hit.y);
      inside*=1.-.54*base;
      vec2 picture=abs(vec2(t,hit.y)-vec2(.625,.565));
      float border=max(picture.x*.9,picture.y);
      if(key.z<.49){
        inside*=.263+.737*smoothstep(.121,.127,border);
        inside+=vec3(.052,.078,.094)*(1.-smoothstep(.104,.109,border));
      }else{
        vec3 side=psAtlas(origin,vec2(t,hit.y),0.,lod).rgb;
        inside=mix(inside,side,.72)*.7;
      }
    }else if(slope.y>0.) {
      vec2 grid=abs(fract(vec2(hit.x*3.,t*5.))-.5);
      float lens=max(grid.x,grid.y);
      float sheen=1.-smoothstep(.44,.5,lens);
      float tile=1.-smoothstep(.24,.29,lens);
      fixture=mix(1.-smoothstep(.042,.067,length(vec2(hit.x-.5,(t-.51)*1.44))),tile,office);
      float gridLine=(1.-smoothstep(.031,.049+px,min(.5-grid.x,.5-grid.y)))*office;
      inside=vec3(.167+.079*sheen-.046*gridLine)*(.67+.33*sin(hit.x*3.14159));
    }else{
      float panel=smoothstep(.01,.04,fract(hit.x*11.));
      inside=vec3(.125,.079,.047)*(.72+.28*panel);
    }
    inside*=reveal*(1.-.25*t);
  }
  // Intersect a narrow partition at the return. Its leading edge occludes
  // distant art while desk and chair planes remain on the viewer side.
  float along=mix(.13,.87,step(.5,key.x));
  float split=(along-st.x)/(abs(slope.x)>.00001?slope.x:.00001);
  if(split>.57&&split<t&&key.z>.45){
    float y=st.y+slope.y*split;
    float trim=1.-smoothstep(.014,.019+px,abs(split-.592));
    float reveal=1.-smoothstep(.09,.1+px,abs(split-.789));
    float door=reveal*(1.-smoothstep(.76,.77+px,y));
    inside=mix(vec3(.251,.214,.178)*(.41+.59*y),vec3(.085,.067,.048),door)*(1.-.46*trim);
    inside+=vec3(.72,.57,.35)*(1.-smoothstep(.007,.011+px,abs(y-.932)));
    fixture=0.;
    t=split;
  }
  float zDesk=.396+key.x*.092;
  float zFront=.197+.058*rand.y;
  vec2 fg=st+slope*zDesk;
  vec4 obj=psAtlas(origin,fg,1.,lod);
  float layer=step(zDesk,t);
  if(hit.y<.045){
    float facing=mod(index,2.);
    float rearShade=length(vec2((hit.x-mix(.589,.355,facing))*2.4,(t-zDesk)*5.));
    float seatShade=length(vec2((hit.x-mix(.504,.275,facing))*6.,(t-zFront)*9.));
    float potShade=length(vec2((hit.x-mix(.15,.829,facing))*9.,(t-zFront)*14.));
    float shadow=.59*(1.-smoothstep(.07,1.,min(rearShade,min(seatShade,potShade))));
    inside*=1.-shadow*(1.-smoothstep(.0,.044,hit.y));
  }
  inside=mix(inside,obj.rgb*(.49+.63*fg.y),obj.a*layer);
  // The near slice moves independently of the rear object hit. Occlude it
  // when the ray exits through a side wall or the floor first.
  if(t>zFront){
    vec2 closeUV=st+slope*zFront;
    vec4 front=psAtlas(origin,closeUV,2.,lod);
    inside=mix(inside,front.rgb*(.45+.66*closeUV.y),front.a);
  }
  float tv=step(.67,key.z)*smoothstep(.96,1.,t)*(1.-smoothstep(.15,.18,max(abs(hit.x-.5),abs(hit.y-.51)*1.56)));
  float flicker=.8+.135*sin(psClock*9.+phase.x)+.065*sin(psClock*21.+phase.z);
  inside+=vec3(.036,.098,.22)*tv*flicker;
  // Roller blinds and paired pleated curtains sit just behind the reveal.
  float fabric=1.-smoothstep(.46,.48,rand.y);
  vec2 clothUV=st+slope*.022;
  float fabricDetail=1.-smoothstep(.003,.021,px);
  float folds=.414+fabricDetail*(.163*cos(clothUV.x*148.)+.058*cos(clothUV.x*317.));
  folds*=.63+.36*sin(3.14159*st.y);
  float curtain=1.-smoothstep(.07+.39*key.y,.083+.39*key.y,min(clothUV.x,1.-clothUV.x)+sin(clothUV.y*3.14)*.065);
  float shade=smoothstep(.18+.78*key.y,.192+.78*key.y,st.y);
  float slats=(.67+.26*cos(clothUV.y*192.)*(1.-smoothstep(.006,.027,px)));
  float hem=1.-smoothstep(.007,.009+px,abs(clothUV.y-(.18+.78*key.y)));
  slats-=.16*hem;
  vec3 curtainTone=mix(vec3(.17,.139,.123),vec3(.47,.414,.326),key.z);
  inside=mix(inside,curtainTone*mix(slats,folds,fabric),mix(shade,curtain,fabric)*.91);
  fixture*=1.-.97*mix(shade,curtain,fabric);
  float border=min(min(st.x,st.y),min(1.-st.x,1.-st.y));
  frame=psVolume.w<=0.?0.:1.-smoothstep(psVolume.w-px*.52,psVolume.w+px*.52,border);
  frame*=1.-smoothstep(.12,.85,px);
  reflectivity=mix(.9,.23,lit*psDayFade);
  vec3 ambient=mix(vec3(.056,.064,.067),vec3(.01226,.0142,.01562),psDayFade);
  inside=mix(vec3(dot(inside,vec3(.24,.65,.11))),inside,.61+.39*psDayFade);
  vec3 powered=lamp*(1.56+key.y*2.79)*lit*psDayFade;
  float spill=.71+.29*smoothstep(.0,.112,border);
  float transmission=.39+.36*key.z;
  vec3 light=(inside*(ambient+powered*transmission)+fixture*powered*.92)*smoothstep(.03,.68,grazing)*spill;
  return light*(1.-frame);
}`;
