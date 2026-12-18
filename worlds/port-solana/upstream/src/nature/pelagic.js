import * as T from 'three';

// A directional wave spectrum on an integer Fourier lattice. R and G store
// the two components of the surface slope. The other channels encode height
// and compression at crests. A shorter cross sea breaks up the main fetch.
export function swellTexture(random){
  const n=256,size=n*n,field=new Float32Array(size*4);
  const cycle=2*Math.PI/n;
  const sine=new Float32Array(n),cosine=new Float32Array(n);
  for(let i=0;i<n;i++){sine[i]=Math.sin(i*cycle);cosine[i]=Math.cos(i*cycle);}
  for(let i=0;i<62;i++){
    const cross=i%4===0;
    const heading=(cross?1.02:-.23)+(random()-.5)*(cross?.81:.64);
    const k=3.4*Math.pow(17,random());
    const x=Math.round(Math.cos(heading)*k),y=Math.round(Math.sin(heading)*k),seed=Math.floor(random()*n);
    const a=(.55+.45*random())*(cross?.52:1);
    const dx=a*Math.cos(heading),dy=a*Math.sin(heading);
    for(let row=0,j=0;row<n;row++)for(let col=0;col<n;col++,j+=4){
      const h=(seed+x*col+y*row)&255;
      field[j]+=dx*cosine[h];field[j+1]+=dy*cosine[h];
      field[j+2]+=sine[h]*a*(11/k)**.65;
      field[j+3]+=sine[h]*a*(k/18)**.32;
    }
  }
  // Preserve the slope variance of the surviving swells at each scale.
  // Only the last, completely unresolved octave fades to the mean.
  const levels=[];
  let side=n,values=field;
  while(side>=1){
    const samples=new Uint16Array(side*side*4),rms=[0,0,0,0];
    for(let j=0;j<values.length;j++)rms[j%4]+=values[j]*values[j];
    const gain=rms.map(x=>Math.min(87,44*side/Math.sqrt(x+.0001))*Math.min(1,(side-1)/7));
    // Signed half floats preserve the tiny slopes around zero, particularly
    // after filtering on the last two levels. Neutral is exactly zero.
    for(let j=0;j<values.length;j++){
      const slope=values[j]*gain[j%4]/255;
      samples[j]=T.DataUtils.toHalfFloat(Math.min(.5,Math.max(-.5,slope)));
    }
    levels.push({width:side,height:side,data:samples});
    if(side===1)break;
    const next=new Float32Array(side*side);
    for(let y=0,j=0;y<side;y+=2)for(let x=0;x<side;x+=2){
      const k=(y*side+x)*4;
      for(let c=0;c<4;c++,j++)
        next[j]=.25*(values[k+c]+values[k+c+4]+values[k+c+4*side]+values[k+c+4*side+4]);
    }
    side>>=1;values=next;
  }
  const tex=new T.DataTexture(levels[0].data,n,n,T.RGBAFormat,T.HalfFloatType);
  tex.name='Lumen • ocean spectrum';tex.mipmaps=levels;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=false;
  tex.minFilter=T.LinearMipMapLinearFilter;tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

export const offshore=`
uniform highp sampler2D swellField;
// Choose the visible wavelengths by projected area. At a shallow grazing
// angle a single screen pixel may cover hundreds of metres along the ray.
vec4 seaState(vec2 p,float footprint,float axis,float t){
  // A slanted pixel can span several crests along its long axis. Blend in
  // that width progressively instead of aliasing the field into stripes.
  float grazing=smoothstep(4.,22.,axis);
  float m=log2(max(.125,mix(footprint,axis,.49*grazing)));
  // Slow irregular surface currents refract the incoming wave trains.
  vec2 bends=vec2(textureLod(ripple,p*.00031,1.).a,
                  textureLod(ripple,p.yx*.00059+vec2(.32,.57),1.).a)-.5;
  p+=bends*61.;
  // Break long parallel lines along the wind front. A secondary current
  // changes their phase over tens of metres, with its own footprint filter.
  if(grazing>0.){
    vec2 current=p+vec2(.86,.25)*t;
    vec2 offset=vec2(textureLod(ripple,current*.00263,max(0.,m+.37)).a,
                     textureLod(ripple,current.yx*.00312,max(0.,m+.63)).a)-.5;
    p+=offset*(39.*grazing);
  }
  vec4 swell=textureLod(swellField,(p+vec2(6.2,-1.7)*t)/1631.,max(0.,m-2.48));
  vec2 q=mat2(.937,.349,-.349,.937)*p;
  vec4 chop=textureLod(swellField,(q+vec2(3.07,.32)*t)/327.,max(0.,m-.29));
  vec4 curl=textureLod(swellField,(p+vec2(1.12,.41)*t)/68.4,max(0.,m+1.89));
  float middle=1.-smoothstep(7.,49.,footprint);
  float small=1.-smoothstep(.91,8.5,footprint);
  vec4 state=swell*(.57+.32*(1.-middle))+chop*.74*middle+curl*.61*small;
  // The long secondary fetch crosses the main wind train. Rotate the
  // slope vector back to world coordinates along with the texture.
  if(grazing>.0){
    mat2 turn=mat2(.337,.9415,-.9415,.337);
    vec4 crossSea=textureLod(swellField,(turn*p+vec2(4.56,.68)*t)/813.,max(0.,m-1.69));
    crossSea.xy=crossSea.xy*turn;
    state=state*(1.-.39*grazing)+crossSea*(.74*grazing);
  }
  return state;
}
// A shallow shelf and broken barrier banks run parallel to the open coast.
// The channels between banks remain blue. Only the seaward rim breaks.
vec3 shoalDepth(vec2 p,float edge,float bed,float t,float footprint){
  float width=clamp(footprint*.071,.018,1.9);
  vec4 basin=texture2D(ripple,p*.00041);
  vec4 banks=texture2D(ripple,mat2(.00115,.00069,-.00061,.00124)*p);
  vec4 outcrop=texture2D(ripple,(p+vec2(2.,.14)*t)*.00557);
  float contour=(basin.a-.5)*222.+(banks.a-.5)*95.+(outcrop.a-.5)*21.;
  float cut=edge-365.-contour;
  float passDist=edge-692.+1.24*contour-123.*sin(.0024*p.y+.63);
  float flank=abs(cut)<abs(passDist)?cut:passDist;
  float reef=abs(flank);
  float shoal=1.-smoothstep(16.,145.,reef);
  float barrier=shoal*smoothstep(.27,.71,basin.a+.46*(banks.a-.5));
  float sediment=clamp(.21+.82*basin.a+.54*(banks.a-.5)+.24*(outcrop.a-.5),0.,1.);
  float shelf=1.-smoothstep(81.,715.,edge+contour*.39);
  float waterDepth=mix(bed,min(bed,1.49+.021*edge+2.2*basin.a),shelf);
  waterDepth=mix(waterDepth,min(bed,1.21+4.71*(1.-sediment)),barrier);
  vec4 lace=texture2D(ripple,(p+vec2(.73,.08)*t)*.037);
  float distanceToLip=flank-16.+(outcrop.a-.5)*19.+(lace.a-.5)*7.;
  float breakLine=1.-smoothstep(.082,.61+width,abs(distanceToLip)*.115);
  float foamMask=smoothstep(.33,.68,outcrop.a+.27*(banks.r-.5)+.55*(lace.a-.5));
  float white=breakLine*barrier*foamMask*(.45+.93*lace.g)*.44/(.44+width);
  return vec3(waterDepth,white,sediment*(.65*barrier+.52*shelf));
}
`;
