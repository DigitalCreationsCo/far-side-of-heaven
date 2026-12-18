import * as T from 'three';

// Local coordinates keep the ceramic panel seams attached through the pitch
// manoeuvre. Integrate narrow channels over a pixel to avoid distance shimmer.
// Exterior drainage, oxide runoff and mineral tide marks are outside the
// floor and vane shader owned by Materials. Use object coordinates so the
// same streaks line up on the two distant rail silhouettes.
const patina=`
  float runoff(vec2 p){
    vec2 c=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(plateHash(c),plateHash(c+vec2(1.,0.)),u.x),
      mix(plateHash(c+vec2(0.,1.)),plateHash(c+1.),u.x),u.y);
  }
`;
const outside=`
  #ifndef USE_INSTANCING
    vec3 sp=skinPoint;
    if(abs(sp.z)>14.5&&sp.y<42.&&(abs(sp.x)>30.74||sp.y>=13.94)){
      float stone=1.-smoothstep(12.4,13.2,sp.y);
      float wall=1.-smoothstep(.19,.92,abs(skinNormal.y));
      float u=mix(sp.x,sp.z,step(.7,abs(skinNormal.x)));
      vec2 uvw=vec2(u,sp.y);
      float m=max(.002,length(fwidth(uvw)));
      float detail=1.-smoothstep(.09,.43,m);
      float stain=runoff(uvw*vec2(.86,.22));
      float w=runoff(uvw*vec2(6.,.37)+stain*.37);
      float dark=runoff(uvw*vec2(2.18,.084)+stain);
      float grain=mix(.48,plateHash(floor(uvw*17.)),1.-smoothstep(.016,.11,m));
      float line=mix(.53,runoff(uvw*vec2(34.,.64)),detail);
      float cover=smoothstep(.47,.84,.38*stain+.32*w+.16*dark+.14*line);
      float rust=smoothstep(.54,.94,.36*dark+.29*w+.16*stain+.19*line);
      float foot=1.-smoothstep(.65,4.+stain*3.,sp.y);
      float lip=1.-smoothstep(.37,2.1+dark,abs(sp.y-11.77));
      float fade=wall*(.13+.36*stone+.32*foot+.16*lip);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.39,.36),cover*fade);
      diffuseColor.rgb*=1.+(.27*grain+.09*line+.2*w+.16*stain-.36)*(.37+stone*.42);
      diffuseColor.rgb*=1.-.39*foot;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.173,.063,.019),rust*fade*.52);
      roughnessFactor=mix(roughnessFactor,.9,clamp(.5*cover*fade+.18*stone,0.,.7));
    }
  #endif
`;
export function portFinish(game,props,rail=false){
  const material=new T.MeshStandardMaterial({vertexColors:true,...props});
  game.render?.prepareMaterial?.(material,{wetness:false,key:rail?'port exterior 7':'port ceramic 6',onBeforeCompile(shader){
    const vary='varying vec3 skinPoint,skinNormal;\n';
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      skinPoint=position;skinNormal=normal;
    `);
    shader.fragmentShader=vary+`
      float plateHash(vec2 p){
        vec3 p3=fract(p.xyx*vec3(.11369,.13787,.10991));
        p3+=dot(p3,p3.yzx+19.19);
        return fract((p3.x+p3.y)*p3.z);
      }
      vec3 ceramic(vec2 uv){
        vec2 pitch=vec2(1.46,2.71);
        vec2 f=uv/pitch;
        f.x+=step(.5,fract(f.y*.5))*.5;
        vec2 j=floor(f),v=fract(f);
        vec2 d=min(v,1.-v)*pitch;
        float px=max(.002,max(fwidth(uv.x),fwidth(uv.y)));
        float edge=min(d.x,d.y);
        float seal=(1.-smoothstep(.009,.009+px,edge))*min(1.,.034/px);
        float rim=1.-smoothstep(.014,.014+px,abs(edge-.075));
        float tile=plateHash(j)-.5;
        float vein=plateHash(floor(uv*vec2(22.,.62)))-.5;
        float pin=length(d-vec2(.132));
        float rivet=(1.-smoothstep(.019,.019+px,pin))*min(1.,.038/px);
        float fine=1.-smoothstep(.03,.32,px);
        return vec3(1.+tile*.085+fine*(.041*vein+.098*rim)-.56*seal-.62*rivet,
          .21*tile+.14*seal+.08*vein*fine,seal);
      }
    `+(rail?patina:'')+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 skinAxis=abs(skinNormal);
      vec2 panelST=skinAxis.y>.745?skinPoint.xz:(skinAxis.x>.71?skinPoint.zy:skinPoint.xy);
      vec3 panelState=ceramic(panelST);
      diffuseColor.rgb*=panelState.x;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+panelState.y,.21,.84);
      ${rail?outside:''}
    `);
  }});
  return material;
}
