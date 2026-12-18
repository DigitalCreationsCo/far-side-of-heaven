// Pressed glass masonry. Trace the viewing ray into an air-filled block,
// through ribbed inner faces. The backing is a procedural diffuse field,
// so the architectural batch can stay opaque and needs no screen copy.
export const glassBlock=Object.freeze({glsl:/* glsl */ `
void psGlassBlock(vec2 cells,vec3 P,inout vec3 albedo,inout vec3 slope,
                  inout float rough,inout float metal,inout vec3 glow){
  vec2 f=fract(cells)-.5,id=floor(cells);
  vec2 pen=fwidth(cells);
  float pitch=max(pen.x,pen.y);
  float aa=clamp(.53*pitch,.001,.068);
  vec3 V=normalize(cameraPosition-P);
  vec3 N=normalize(cross(dFdx(P),dFdy(P)));
  vec3 H=normalize(cross(vec3(.0,1.,.0),N)+vec3(1e-6,0.,0.));
  vec3 U=cross(N,H);
  vec3 hash=fract(id.xyx*vec3(.1031,.11369,.0737));
  hash+=dot(hash,hash.yzx+33.33);
  vec2 seed=fract((hash.xx+hash.yz)*hash.zy);
  vec2 corner=max(abs(f)-.385,0.);
  float d=.5-max(abs(f.x),abs(f.y));
  if(min(abs(f.x),abs(f.y))>.385)d=.115-length(corner);
  float body=smoothstep(.024-aa,.024+aa,d);
  float edge=smoothstep(.022,.047,d)*(1.-smoothstep(.067,.112,d));
  float seal=1.-smoothstep(.012,.025+aa,abs(d-.087));
  float lip=1.-smoothstep(.004,.015+aa,abs(d-.049));
  vec2 radial=normalize(f*pow(abs(f),vec2(6.))+vec2(.00000001));
  vec2 turn=sin(f.yx*7.+seed*6.3);
  vec2 bend=.083*sin(16.*f+.99*turn)+.035*cos(31.*f.yx+seed*9.);
  bend+=.048*sin(8.*f+seed*12.)+.78*radial*edge;
  vec3 deflect=H*bend.x+U*bend.y;
  vec3 G=normalize(N+deflect);
  vec3 ray=refract(-V,G,.662);
  vec2 back=f+.42*vec2(dot(H,ray),dot(U,ray))/max(.3,-dot(N,ray));
  back+=.014*sin(back.yx*33.+seed*7.)+.009*cos(bend*25.+seed);
  float ridges=.5+.5*cos((30.+9.*seed.x)*back.y+1.37*sin(back.x*8.+seed.y*5.)+bend.y*8.);
  float ripple=.5+.5*sin((23.+10.*seed.y)*back.x+1.76*cos(back.y*11.+seed.x*6.)-bend.x*11.);
  float focus=pow(max(.0,ridges*ripple),2.);
  float blur=1.-smoothstep(.061,.21,pitch);
  float water=.72+.25*seed.x+.235*(ridges+ripple-.96)*blur+.61*focus*blur;
  float path=.48+.52*smoothstep(.038,.21,d);
  vec3 tint=mix(vec3(.14,.399,.333),vec3(.46,.729,.659),path);
  vec3 pane=tint*water*(.56+.44*path)*(1.-.43*seal+.53*lip);
  float fresnel=pow(1.-max(.0,dot(G,V)),3.);
  pane+=vec3(.127,.159,.16)*fresnel;
  vec3 room=vec3(.492,.47,.432)*(.61+.39*(1.-smoothstep(.001,.024,d)));
  float range=1.-smoothstep(.23,.69,pitch);
  albedo=mix(vec3(.32,.49,.461),mix(room,pane,body),range)*mix(vec3(1.),albedo,.28);
  slope=deflect*range*body;
  rough=mix(.82,.124+.062*seed.y+.037*ridges,body);
  metal=mix(.02,.36+.22*edge,body);
  // Isolated glints track view direction and the pressed face relief.
  vec3 R=reflect(-V,G);
  float glint=pow(max(.0,dot(R,normalize(H*.51+N*.54+U*.68))),128.);
  glow+=(.038*focus+.51*glint+.054*lip)*body*blur*vec3(.8,.98,1.);
}
`});