import * as T from 'three';

// Low-poly radiance proxy. No draw of the world, recursive materials,
// traffic simulation, shadow maps, labels or image assets are required.
export function survey(game){
  const api=game.buildings;
  const towers=api.tiles.flatMap(t=>t.lots.filter(p=>p.spire)).slice(0,18);
  const positions=[],metadata=[],indices=[];
  function ring(x,z,turn,bands,n,kind,flat=false){
    const c=Math.cos(turn),s=Math.sin(turn);
    let j=0;
    for(const [y,w,d=w,dx=0,dz=0,angle=0,exponent=.65] of bands){
      const C=Math.cos(turn+angle),S=Math.sin(turn+angle);
      const offset=positions.length/3;
      for(let i=0;i<n;i++){
        const t=2*Math.PI*i/n+(flat?Math.PI*.25:-Math.PI*.25);
        const u=Math.sin(t),v=Math.cos(t);
        const a=w*Math.sign(u)*Math.pow(Math.abs(u),exponent);
        const b=d*Math.sign(v)*Math.pow(Math.abs(v),exponent);
        positions.push(x+c*dx+s*dz+a*C+b*S,y,z+c*dz-s*dx+b*C-a*S);
        metadata.push(x,z,kind);
        if(j){
          const l=offset+i,r=offset+(i+1)%n;
          indices.push(l-n,r-n,r,l-n,r,l);
        }
      }
      if(++j===bands.length)for(let i=2;i<n;i++)indices.push(offset,offset+i-1,offset+i);
    }
  }
  function deck(a,b,width,kind){
    const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz);
    if(l<2)return;
    const start=positions.length/3;
    for(const point of [a,b])for(const s of [-1,1]){
      positions.push(point[0]-s*dz*width/l,point[1],point[2]+s*dx*width/l);
      metadata.push(a[0]+.3,a[2]+.1,kind);
    }
    indices.push(start,start+1,start+3,start,start+3,start+2);
  }
  for(const p of towers){
    const kind=1+p.tone,ground=p.baseY??0;
    for(const stations of p.reflectionSections??[]){
      // Identical cross sections and split points to the visible shell.
      // Eight sides retain the major facets without duplicating its detail.
      const bands=stations.map(q=>[ground+q[0],...q.slice(1)]);
      if(bands.length<2)continue;
      const base=bands[0];
      bands.unshift([Math.max(0,base[0]-23.),base[1]*.78,base[2]*.78,...base.slice(3)]);
      ring(p.x,p.z,p.rotY,bands,8,kind);
    }
    for(const [x,y,z] of p.links??[])deck([p.x,y,p.z],[x,y,z],3.3,10);
  }
  for(const f of api.footprints){
    if(f.height>465||f.height<18||f.w<2||f.d<2||f.zone==='highrise')continue;
    const y=f.baseY??2;
    ring(f.x,f.z,f.rotY,[[y,f.w*.5,f.d*.5,0,0,0,0],[y+f.height,f.w*.5,f.d*.5,0,0,0,0]],4,7,true);
  }
  // The Core and its open axle. Preserve the sky through the aperture.
  const [cx,,cz]=game.uniforms.uMeridianPulse.value.toArray();
  ring(cx,cz,0,[[0,195],[60,193],[207,131],[432,91],[980,84],[1710,108],[2090,82],[2370,49]],16,8);
  for(const sign of [-1,1]){
    ring(cx,cz,0,[[2110,48,63,sign*42],[2490,32,46,sign*170],[2700,31,54,sign*169],[2890,24,32,sign*18]],8,8);
  }
  ring(cx,cz,0,[[2780,41],[2990,22],[3198,2]],8,8);
  for(const e of game.city.airways?.edges??[]){
    if(e.kind==='queue'||e.kind==='ramp')continue;
    const stride=Math.max(1,Math.ceil(e.points.length/8));
    for(let i=0;i<e.points.length-1;i+=stride){
      deck(e.points[i],e.points[Math.min(i+stride,e.points.length-1)],1.18,9);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('psBlock',new T.Float32BufferAttribute(metadata,3));
  geometry.setIndex(indices);
  return {towers,geometry};
}

export function radiance(game){
  const u=game.uniforms;
  return new T.ShaderMaterial({
    name:'District radiance',side:T.DoubleSide,depthWrite:true,depthTest:true,
    uniforms:{psSun:u.uSunDir,psKey:u.uSunColor,psAmbient:u.uSkyAmbient,psNight:u.uNight},
    vertexShader:/* glsl */ `
      attribute vec3 psBlock;
      varying vec3 positionPS,blockPS;
      void main(){
        positionPS=position;blockPS=psBlock;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        if(distance(cameraPosition.xz,psBlock.xy)<.04&&psBlock.z<8.5)
          gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:/* glsl */ `
      varying vec3 positionPS,blockPS;
      uniform vec3 psSun,psKey,psAmbient;
      uniform float psNight;
      void main(){
        vec3 p=positionPS;
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        vec3 delta=p-cameraPosition;
        float travel=length(delta);
        float ndotl=max(0.,dot(n,psSun));
        float tier=floor(blockPS.z+.5);
        vec3 ink=vec3(.189,.271,.306);
        if(tier==2.)ink=vec3(.276,.169,.116);
        if(tier==3.)ink=vec3(.38,.398,.356);
        if(tier==4.)ink=vec3(.06,.11,.15);
        if(tier==5.)ink=vec3(.162,.315,.235);
        if(tier==6.)ink=vec3(.319,.41,.445);
        if(tier==7.)ink=vec3(.393,.339,.275);
        if(tier==8.)ink=vec3(.105,.17,.213);
        float bay=fract((p.y-111.)/150.);
        float deck=1.-smoothstep(.026,.093,abs(bay-.053));
        float u=p.x*.8+p.z*.61;
        float fin=1.-smoothstep(.071,.152,abs(fract(u*.058)-.5));
        vec2 cell=floor(vec2(u*.087,p.y*.092));
        float address=fract(dot(cell,vec2(.169,.723))+fract(cell.x*.0023)*cell.y);
        vec3 env=reflect(normalize(delta),n);
        vec3 key=psKey*(ndotl*.47+.81*pow(max(0.,dot(env,psSun)),64.));
        vec3 lit=ink*(.66+address*.37)*(psAmbient*.56+key*.76);
        lit+=mix(vec3(.27,.238,.17),vec3(.43,.47,.46),step(2.5,tier))*
          (.51*fin+.87*deck)*(psAmbient+key);
        float light=psNight*(.49*step(.687,address)+.34*deck+.062*fin);
        lit+=light*mix(vec3(1.,.48,.181),vec3(.29,.743,1.),step(.875,address));
        if(tier>8.5)lit=tier==9.?vec3(.19,.53,.66)*(.51+psNight):vec3(.3,.26,.184)*(.6+psNight);
        lit=mix(lit,psAmbient*.91,1.-exp(-travel*.00065));
        // Square-root HDR encoding, with fractional coverage at silhouettes. Empty
        // texels leave the engine's real-time sky and cloud PMREM untouched.
        gl_FragColor=vec4(sqrt(clamp(lit*.31,0.,1.)),1.);
      }`
  });
}