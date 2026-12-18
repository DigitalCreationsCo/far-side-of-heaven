// Both architecture and stand-alone panel materials use the same cloth.
// UV boundaries come from the tailoring pattern. Derivatives turn the
// seam allowances and thread pitches into metres, even on a shaped panel.
export function cloth(g){
  const uniforms={psClothSun:g.uniforms.uSunDir,psClothNight:g.uniforms.uNight};
  const glsl=/* glsl */ `
uniform vec3 psClothSun;
uniform float psClothNight;
float psYarn(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec4 x=i.x+vec4(0.,1.,0.,1.),y=i.y+vec4(0.,0.,1.,1.);
  vec4 h=fract(x*.1031+y*.0913);
  h=fract(h*(h+37.61)*(h+5.7));
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
void psCanvas(vec2 pattern,vec3 P,inout vec3 color,inout vec3 slope,inout float rough,inout vec3 glow){
  vec3 dx=dFdx(P),dy=dFdy(P),N=normalize(cross(dx,dy));
  vec2 a=dFdx(pattern),b=dFdy(pattern);
  float inv=1./max(.00000001,abs(a.x*b.y-a.y*b.x));
  vec3 T=(dx*b.y-dy*a.y)*inv,B=(dy*a.x-dx*b.x)*inv;
  vec2 size=clamp(vec2(length(T),length(B)),.055,4.);
  T/=size.x;B/=size.y;
  float dist=length(cameraPosition-P);
  float local=1.-smoothstep(6.,16.,dist);
  vec2 uv=fract(pattern),m=uv*size;
  vec2 hem=min(uv,1.-uv)*size;
  float edge=min(hem.x,hem.y);
  float aa=max(.00035,min(.019,.42*(length(dx)+length(dy))));
  float seam=1.-smoothstep(.004-aa,.007+aa,edge);
  float stitch=1.-smoothstep(.0005,.00165+aa,abs(edge-.011));
  float along=hem.x<hem.y?m.y:m.x;
  stitch*=mix(.49,step(.31,fract(along*132.)),1.-smoothstep(.002,.006,aa));
  vec2 path=(P.xz+vec2(.33,-.77)*P.y);
  float fade=psYarn(path*2.03),spot=psYarn(path*13.7+.62*fade);
  float grit=psYarn(path*63.+spot);
  float low=1.-smoothstep(.0,.093+.071*spot,hem.y);
  float wick=smoothstep(.33,.78,.46*grit+.54*spot+.14*fade);
  float stain=low*(.26+.74*wick)+.38*seam*wick;
  // Alternating warp and weft. Filter out threads below screen resolution.
  vec2 weave=path*vec2(366.,309.);
  float yarn=1.-smoothstep(.21,.68,max(fwidth(weave.x),fwidth(weave.y)));
  vec2 strand=sin(weave*6.283185);
  vec2 fuzz=(.064*strand+.04*cos(weave*3.14159).yx)*yarn;
  float crown=1.-smoothstep(.002,.014+aa,edge);
  float rise=.117*sin(274.*edge)*crown;
  vec2 threadNormal=fuzz+(.16*stitch+rise)*sign(uv-.5)*(hem.x<hem.y?vec2(1.,0.):vec2(0.,1.));
  slope=(threadNormal.x*T+threadNormal.y*B+(grit-.5)*.064*(T+B))*local;
  rough=clamp(.776+.126*grit+.07*stain,.59,.96);
  vec3 dye=color;
  float top=smoothstep(-.06,.76,N.y);
  float density=dot(dye,vec3(.26,.65,.09));
  color=mix(dye,vec3(density*.86+.277,density*.86+.231,density*.86+.18),top*(.11+.245*fade));
  color*=1.-.238*stain-.29*seam-.13*stitch+.057*(spot-.5)+(.14*(grit-.5)+.06*yarn*strand.x*strand.y)*local;
  color+=vec3(.098,.082,.061)*stitch*local;
  // Fibres forward scatter sunlight. Folded hems transmit less.
  float sun=max(.0,dot(-N,psClothSun));
  float angle=clamp(dot(normalize(P-cameraPosition),psClothSun),0.,1.);
  float shine=sun*(.34+1.14*angle*angle)*(1.-psClothNight)*smoothstep(-.02,.12,psClothSun.y);
  glow+=color*vec3(1.4,.879,.491)*shine*(1.-.69*seam-.26*stitch-.32*stain);
}`;
  return {uniforms,glsl};
}