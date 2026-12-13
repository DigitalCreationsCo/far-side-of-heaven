import * as T from './vendor/three.module.js';
import {V} from './forms.js';

export const sun=V(-.57,.285,-.82).normalize();
const loader=new T.TextureLoader();
const [skyMap,rocks,rockNormals,relief]=await Promise.all([
    loader.loadAsync(new URL('./assets/sky.jpg',import.meta.url).href),
    loader.loadAsync(new URL('./assets/Diffuse.jpg',import.meta.url).href),
    loader.loadAsync(new URL('./assets/nor_gl.jpg',import.meta.url).href),
    loader.loadAsync(new URL('./assets/Displacement.jpg',import.meta.url).href)
]);
for(let tx of [rocks,rockNormals,relief]){
    tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=4;
}
export const reliefImage=relief.image;
skyMap.wrapS=T.RepeatWrapping;
const n=256, clouds=new Uint8Array(n*n*4);
let seed=12409;
for(let i=0;i<n*n;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    clouds[i*4]=seed>>>24;
}
for(let i=0;i<n*n;i++){
    clouds[4*i+1]=clouds[4*((((i>>8)+17)&255)*n+((i+37)&255))];
}
const lut=new T.DataTexture(clouds,n,n);
lut.magFilter=lut.minFilter=T.LinearFilter;
lut.wrapS=lut.wrapT=T.RepeatWrapping;lut.needsUpdate=true;
export const u = {
    clock:{value:0}, sundir:{value:sun}, lightCam:{value:new T.Matrix4()},
    shade:{value:null}, mirror:{value:null}, res:{value:new T.Vector2()},
    reflected:{value:0},rocks:{value:rocks},rockNormals:{value:rockNormals},skyMap:{value:skyMap}, cloudLUT:{value:lut},
    cityProbe:{value:null},probing:{value:1},heights:{value:null}
};
export const math=`
uniform float clock;
uniform vec3 sundir;
uniform float reflected;
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
    float a=.5,s=0.;
    for(int i=0;i<5;i++){
        s+=a*noise(p);
        p=mat2(1.66,-1.18,1.18,1.66)*p+8.1;
        a*=.5;
    }
    return s;
}
uniform sampler2D skyMap;
vec3 heavens(vec3 d){
    // Reproject the upper hemisphere of the photographic environment at blue hour.
    float h=clamp(d.y,-.037,1.);
    vec2 st=vec2(.692+atan(d.x,-d.z)/6.2831853,1.-(.5-asin(h)*.31831)*1.882353);
    vec3 s=textureLod(skyMap,st,.4).rgb;
    float lum=dot(s,vec3(.267,.642,.091));
    float west=pow(sat(dot(d,normalize(vec3(-.57,.065,-.82)))),5.);
    float air=exp(-max(0.,h)*4.2);
    float cloud=smoothstep(.38,.83,lum);
    vec3 sky=mix(vec3(.005,.027,.076),vec3(.14,.267,.48),air);
    sky*=.29+1.52*pow(lum,2.);
    sky+=vec3(.078,.101,.16)*cloud*cloud;
    vec3 blush=mix(vec3(.14,.064,.067),vec3(.87,.244,.067),west);
    sky+=blush*(.13+cloud*1.44)*air*pow(max(0.,lum),1.6);
    sky+=pow(sat(dot(d,normalize(vec3(-.57,.075,-.82)))),120.)*vec3(.39,.17,.046)*cloud;
    return sky*vec3(.62,.52,.68);
}
vec3 mist(vec3 col,vec3 pt,float density){
    vec3 ray=pt-cameraPosition;
    float dist=length(ray);
    float fall=1.-smoothstep(-83.,-16.,pt.y);
    float west=pow(sat(dot(normalize(ray),sundir)),6.);
    vec3 fog=mix(vec3(.043,.096,.167),vec3(.267,.124,.081),west);
    float amt=1.-exp(-density*max(0.,dist-5.)-fall*fall*.67);
    return mix(col,fog,amt);
}
`;

export function sky(){
    const m=new T.ShaderMaterial({
        side:T.BackSide, depthWrite:false, uniforms:u,
        vertexShader:`varying vec3 dir;
        void main(){
            dir=position;
            gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
            gl_Position.z=gl_Position.w;
        }`,
        fragmentShader:math+`
        varying vec3 dir;
        uniform sampler2D cloudLUT;
        float volume(vec3 p){
            vec3 i=floor(p);
            vec3 f=fract(p);f=f*f*(3.-2.*f);
            vec2 uv=i.xy+vec2(37.,17.)*i.z+f.xy;
            vec2 rg=textureLod(cloudLUT,(uv+.5)/256.,0.).rg;
            return mix(rg.r,rg.g,f.z);
        }
        float vapor(vec3 p){
            vec3 q=p*vec3(.008,.016,.008);
            q.x+=clock*.0035;
            float t=.54*volume(q)+.255*volume(q*2.04+15.8)+.138*volume(q*4.14)+.067*volume(q*8.51);
            return t-.50-(p.y+148.)*.0054;
        }
        vec3 seaOfClouds(vec3 d,vec3 c){
            vec3 eye=vec3(cameraPosition.x,abs(cameraPosition.y),cameraPosition.z);
            float west=pow(sat(dot(d,normalize(vec3(-.57,0.,-.82)))),4.);
            float s=max(.035,-d.y);
            float jitter=.26+.48*hash(gl_FragCoord.xy);
            float start=(eye.y+54.)/s;
            float stepLength=6.7/pow(s,.92);
            vec3 glow=mix(vec3(.18,.24,.35),vec3(.7,.345,.19),west);
            vec4 sum=vec4(0.);
            for(int i=0;i<34;i++){
                vec3 p=eye+d*(start+stepLength*(float(i)+jitter));
                float den=vapor(p);
                if(den>0.){
                    float direct=sat((den-vapor(p+sundir*19.))*5.);
                    vec3 fog=vec3(.011,.023,.052)+vec3(.046,.066,.12)*sat((p.y+235.)/123.);
                    fog+=glow*(.036+direct*.54)*sat((p.y+242.)/104.);
                    float a=(1.-sum.a)*(1.-exp(-den*stepLength*.29));
                    sum+=vec4(fog*a,a);
                    if(sum.a>.994)break;
                }
            }
            return mix(c,sum.rgb+(1.-sum.a)*vec3(.041,.077,.117),smoothstep(.022,.24,s)*.93);
        }
        void main(){
            vec3 d=normalize(dir);
            vec3 c=heavens(d);
            if(d.y<-.022)c=seaOfClouds(d,c);
            // A small satellite in high haze, clear of the skyline.
            vec3 moon=normalize(vec3(.43,.376,-1.));
            vec3 off=(d-moon)*23.;
            float r=length(off);
            c+=vec3(.05,.09,.15)*exp(-1.35*r);
            if(r<1.01){
                vec3 n=normalize(off-moon*sqrt(max(0.,1.-r*r)));
                float f=sat(dot(n,normalize(vec3(-1.,.33,-.12))));
                float basins=fbm(n.xy*6.+fbm(n.xy*19.));
                vec3 disc=c*.90+vec3(.94,.83,.69)*(.58+.71*basins)*pow(f,1.32);
                c=mix(c,disc,1.-smoothstep(.99,1.,r));
            }
            gl_FragColor=vec4(c,1.);
        }`
    });
    const bg=new T.Mesh(new T.SphereGeometry(8,36,24),m);
    bg.frustumCulled=false;bg.renderOrder=900;
    return bg;
}

const vs=`
attribute vec3 info;
#ifndef USE_INSTANCING
    attribute vec3 tint;
#endif
varying vec3 wp,wn,base,prop;
varying vec2 tex;
void main(){
    mat4 M=modelMatrix;
    base=vec3(1.);
    #ifdef USE_INSTANCING
        M*=instanceMatrix;
        base=instanceColor;
    #else
        base=tint;
    #endif
    wp=(M*vec4(position,1.)).xyz;
    mat3 tr=mat3(M);
    vec3 scale2=vec3(dot(tr[0],tr[0]),dot(tr[1],tr[1]),dot(tr[2],tr[2]));
    wn=normalize(tr*(normal/max(scale2,vec3(.0000001))));
    prop=info;
    tex=uv;
    #ifdef USE_INSTANCING
        vec3 sz=sqrt(scale2);
        tex*=vec2(abs(normal.x)>.98?sz.z:sz.x,abs(normal.y)>.98?sz.z:sz.y);
        if(abs(info.x-7.)<.5){ tex.x*=6.283185;prop.x=1.; }
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;

const fs=math+`
varying vec3 wp,wn,base,prop;
varying vec2 tex;
uniform sampler2D shade;
uniform mat4 lightCam;
float shadeAt(vec3 p){
    vec3 uvw=(lightCam*vec4(p,1.)).xyz*.5+.5;
    vec2 dx=vec2(1./float(textureSize(shade,0).x),0.);
    vec4 sd=vec4(texture2D(shade,uvw.xy+dx.xy).x,texture2D(shade,uvw.xy-dx.xy).x,
                 texture2D(shade,uvw.xy+dx.yx).x,texture2D(shade,uvw.xy-dx.yx).x);
    return dot(smoothstep(vec4(uvw.z-.00074),vec4(uvw.z-.00030),sd),vec4(.25));
}
uniform samplerCube cityProbe;
uniform sampler2D heights,rocks,rockNormals;
uniform float probing;
vec3 env(vec3 r){
    return mix(vec3(.022,.046,.076),heavens(r),smoothstep(-.27,.011,r.y));
}
float cover(vec2 p,float elev){
    float h=124.-textureLod(heights,vec2(p.x,-p.y)/216.+.5,0.).r*256.;
    return smoothstep(.11,3.,h-elev);
}
float occlusion(vec3 p,vec3 N){
    // A skyline visibility buffer gives the lower streets cool indirect shadow.
    vec2 b=p.xz+.46*N.xz;
    float o=cover(b,p.y)+cover(b+vec2(1.8,0),p.y)+cover(b-vec2(1.8,0),p.y)
       +cover(b+vec2(0,1.8),p.y)+cover(b-vec2(0,1.8),p.y);
    return 1.-.64*o*.2;
}
float aaBox(float pos,float width,float pixel){
    return 1.-smoothstep(width-pixel*.51,width+pixel*.51+.0001,abs(pos-.5));
}
vec3 reflectedCity(vec3 R,vec3 sky,float rough,float bend){
    if(probing>.5)return sky*vec3(.62,.52,.68);
    vec3 dir=R;
    dir.y+=bend;
    vec3 foot=wp-vec3(4.,11.,5.);
    vec3 offset=vec3(foot.x*.16,foot.y*.44,foot.z*.08);
    vec3 rc=textureLod(cityProbe,normalize(dir+offset*.035),rough).rgb;
    float height=smoothstep(.28,.88,dir.y+max(0.,wp.y-6.)*.013);
    return mix(rc,sky,.09+.91*height);
}
vec3 facade(vec3 col,vec3 N,vec3 V,vec3 R,float lit){
    if(abs(N.y)>.82)return col*.61;
    float id=floor(prop.y+.5);
    float fl=max(.2,prop.z);
    vec2 uv=tex*vec2(2.28,1.)/fl+vec2(id,0.);
    vec2 dp=max(vec2(.0002),fwidth(uv));
    vec2 i=floor(uv), f=fract(uv);
    vec2 unit=floor(i/vec2(4.,1.));
    float room=hash(unit+id);
    float suite=hash(i+id);
    float floorId=hash(vec2(id,i.y));
    float bank=hash(vec2(id,.81));
    float pane=aaBox(f.x,.471,dp.x)*aaBox(f.y,.384+.059*bank,dp.y);
    float fine=1.-smoothstep(.70,1.78,max(dp.x,dp.y));
    float lamp=smoothstep(.747,.863,room*.72+suite*.088+floorId*.26+bank*.148);
    float warm=hash(unit+id*4.1)*.8+bank*.2;
    vec3 bulb=mix(vec3(.62,1.,1.28),vec3(1.29,.922,.637),smoothstep(.15,.44,warm));
    bulb=mix(bulb,vec3(1.6,.762,.28),smoothstep(.47,.81,warm));
    float shine=pow(sat(1.-abs(dot(N,V))),3.);
    float h=clamp(.36+wp.y*.021,.27,1.);
    float bend=(suite-.5)*.011+sin(f.x*3.14159)*sin(f.y*6.28318)*.004;
    vec3 sky=reflectedCity(R,env(R),.64+suite*.59,bend);
    float low=smoothstep(.0,1.,1.-wp.y/14.);
    sky*=1.-.24*low;
    vec3 win=sky*(.38+.56*shine)*(.57+.43*h)*(.68+suite*.34)+base*(.063+suite*.097)*h;
    win+=vec3(.15,.48,.72)*.015*step(.952,floorId);
    // Directional ray intersection with the interior of each four-bay module.
    vec3 dir=vec3(dot(V,normalize(vec3(N.z,0.,-N.x)))*.57,V.y,abs(dot(N,V)));
    vec3 origin=vec3(fract(uv.x*.25),f.y,.0001);
    vec3 ray=vec3(-dir.xy,dir.z)+.000012;
    vec3 bounds=(step(vec3(0.),ray)-origin)/ray;
    float entry=min(min(bounds.x,bounds.y),bounds.z);
    vec3 hit=clamp(origin+entry*ray,0.,1.);
    float ceiling=step(.997,hit.y),wall=max(step(.998,hit.x),1.-step(.002,hit.x));
    float fixture=aaBox(fract(hit.x*2.),.29,dp.x)*aaBox(fract(hit.z*3.),.114,dp.y);
    float back=.32+.19*wall+.35*hit.y+ceiling*(.21+fixture*2.3);
    float shelves=step(.78,suite)*step(.72,hit.y)*step(.76,fract(hit.x*9.));
    float divider=step(.94,fract(hit.x*4.+room))*step(.44,room);
    float items=step(hit.y,.17+.34*hash(vec2(floor(hit.x*7.),room)));
    back*=1.-.64*max(shelves,divider);
    back+=.35*step(.84,hash(i+982.))*aaBox(hit.x,.16,dp.x)*aaBox(hit.y,.124,dp.y);
    back*=1.-items*.80;
    float slats=.64+.21*sin(6.28318*14.*f.y)*(1.-smoothstep(.009,.08,dp.y));
    back=mix(back,slats,step(.967-.56*suite*suite,f.y));
    back*=.58+.42*step(.11,fract(f.x+suite*.67));
    vec3 interior=bulb*(back*.9+.05)*(.084+1.38*pow(hash(unit+id*7.),2.))*(.84+floorId*.47);
    interior*=1.-.39*low;
    float rail=aaBox(f.y,.48,dp.y);
    vec3 spandrel=col*(.43+rail*.34)+sky*(.044+.054*rail);
    vec3 skin=mix(spandrel,win,pane);
    skin+=interior*lamp*pane*(1.-.38*shine);
    skin+=vec3(1.,.82,.65)*lamp*pane*smoothstep(.769,.85,f.y)*.11;
    skin+=col*max(0.,.027-abs(f.y-.893))*11.*lit;
    float macro=hash(floor(i/vec2(10.,3.))+id);
    return mix(spandrel*.28+win*.72+vec3(.79,.64,.47)*(.018+.047*macro),skin,fine);
}
void main(){
    if(reflected>.5 && wp.y<-.006)discard;
    vec3 N=normalize(wn);
    vec3 V=normalize(cameraPosition-wp);
    if(dot(V,N)<0.)N=-N;
    vec3 R=reflect(-V,N);
    float ndl=max(dot(N,sundir),0.);
    float lit=shadeAt(wp+.043*N);
    float h=smoothstep(-1.,23.,wp.y);
    float ao=(.75+.25*h)*occlusion(wp,N);
    float hemi=sat(N.y*.5+.5);
    float fres=pow(sat(1.-abs(dot(N,V))),4.);
    vec3 amb=mix(vec3(.035,.054,.09),vec3(.218,.29,.404),hemi)*ao;
    vec3 key=vec3(.96,.434,.22)*ndl*lit;
    vec3 c=base*(amb+key);
    float kind=prop.x;
    if(kind<.5){
        if(length(wp.xz-vec2(-26.,82.))<10.95&&wp.y<2.76){
            float r=length(wp.xz-vec2(-26.,82.));
            float footShadow=1.-smoothstep(.16,1.3,abs(r-9.38));
            c*=1.-.42*footShadow;
            c+=vec3(.079,.032,.015)*exp(-abs(r-7.684)*2.);
        }
        if(wp.y>45.){
            float exposed=smoothstep(45.,60.,wp.y);
            c*=1.-exposed*.37;
            c+=reflectedCity(R,env(R),2.8,0.)*(.071+.18*fres)*exposed;
        }
        c+=env(R)*(.033+.11*fres)*ao;
        c+=vec3(1.,.76,.53)*pow(sat(dot(R,sundir)),42.)*.94*lit;
        c*=.94+.09*noise(wp.xz*13.+wp.y*21.);
    }else if(kind<1.5){
        c=facade(c,N,V,R,lit);
    }else if(kind<2.5){
        c=base*prop.y*(1.-.28*smoothstep(45.,63.,wp.y))*(.54+.46*smoothstep(2.,5.,prop.y))*(1.+prop.z*sin(clock*3.6+wp.y*.8));
    }else if(kind<3.5){
        vec2 st=vec2(atan(wp.x,wp.z)*4.615493,wp.y*.048);
        vec3 tri=pow(abs(N),vec3(5.));
        tri/=max(.001,tri.x+tri.y+tri.z);
        vec3 albedo=texture2D(rocks,wp.zy*.048).rgb*tri.x+
            texture2D(rocks,wp.xz*.048).rgb*tri.y+texture2D(rocks,wp.xy*.048).rgb*tri.z;
        vec2 dx=texture2D(rockNormals,wp.zy*.048).rg*2.-1.;
        vec2 dy=texture2D(rockNormals,wp.xz*.048).rg*2.-1.;
        vec2 dz=texture2D(rockNormals,wp.xy*.048).rg*2.-1.;
        vec3 mapN=vec3(0.,dx.y,dx.x)*tri.x+vec3(dy.x,0.,dy.y)*tri.y+vec3(dz,0.)*tri.z;
        vec3 rockN=normalize(.99*N+1.23*mapN);
        float dusk=sat(dot(rockN,normalize(vec3(-.47,.62,.8))));
        vec3 cool=vec3(.096,.164,.256)*(.29+dusk);
        float streak=noise(wp.xy*.24+wp.z*.113);
        float sheen=pow(sat(dot(reflect(-V,rockN),sundir)),13.);
        c=pow(albedo,vec3(2.1))*(cool+vec3(1.,.61,.34)*lit*sat(dot(rockN,sundir)))*(.24+streak*1.04);
        c+=vec3(.09,.16,.21)*sheen*.26;
        c+=vec3(.002,.034,.048)*exp(-abs(wp.y+5.7)*.69)*(dusk*.78+.22)*(.2+streak);
        c+=vec3(.045,.14,.19)*(1.-smoothstep(-72.,-36.,wp.y))*(.29+dusk);
    }else if(kind<4.5){
        vec2 lane=tex*3.;
        vec2 f=abs(fract(lane)-.5);
        vec2 e=smoothstep(.46-fwidth(lane)*.49,.48+fwidth(lane)*.49,f);
        float damp=noise(wp.xz*2.)*.76+noise(wp.xz*21.)*.24;
        c*=(.49+.48*damp+.22*hash(floor(lane)))*(1.-.32*max(e.x,e.y));
        c+=reflectedCity(R,env(R),3.5+damp*2.,.0)*(.042+.36*fres)*damp*ao;
        float viaduct=min(abs(wp.z+22.),abs(wp.z-31.));
        c*=1.-.54*(1.-smoothstep(.26,4.3,viaduct));
        float spot=length(fract(vec2(wp.x*.283,wp.z*.21))-.5);
        c+=vec3(.084,.045,.018)*exp(-12.*spot);
    }else if(kind<5.5){
        c=mix(c,reflectedCity(R,env(R),.84,0.)*(.28+.72*base),.79)+base*fres*.24;
        c+=vec3(1.3,.81,.46)*pow(sat(dot(R,sundir)),130.)*lit;
    }else if(kind<6.5){
        c*=.63+.56*noise(wp.xz*9.+wp.y*13.);
        c+=base*(.16+.27*max(0.,dot(-N,sundir)))*(.48+hemi);
    }
    if(kind>7.5){
        vec2 st=tex*vec2(38.,16.);
        vec2 e=abs(fract(st)-.5);
        float seam=smoothstep(.435,.488,max(e.x,e.y));
        float tile=hash(floor(st)+prop.y);
        c*=.81+.27*tile-.23*seam;
        c+=reflectedCity(R,env(R),2.1,.01)*(.095+.17*fres);
        c+=vec3(.62,.216,.064)*pow(1.-sat(tex.x),4.);
    }
    gl_FragColor=vec4(mist(c,wp,.00062),1.);
}
`;
export const material=new T.ShaderMaterial({uniforms:u,vertexShader:vs,fragmentShader:fs,side:T.DoubleSide});
export function shadows(renderer,blocks,quality){
    const n=quality?4096:2048;
    const target=new T.WebGLRenderTarget(n,n,{depthTexture:new T.DepthTexture(n,n)});
    const light=new T.OrthographicCamera(-121,121,121,-121,1,480);
    light.position.copy(sun).multiplyScalar(218);
    light.lookAt(0,0,0);light.updateMatrixWorld();
    const depth=new T.MeshBasicMaterial({side:T.DoubleSide});
    const s=new T.Scene();
    s.overrideMaterial=depth;s.add(blocks);
    renderer.setRenderTarget(target);renderer.render(s,light);renderer.setRenderTarget(null);
    u.lightCam.value.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse);
    u.shade.value=target.depthTexture;
    const aerial=new T.OrthographicCamera(-108,108,108,-108,1,257);
    aerial.position.set(0,125,0);aerial.up.set(0,0,-1);aerial.lookAt(0,0,0);
    const m=quality?2048:1024;
    const atlas=new T.WebGLRenderTarget(m,m,{depthTexture:new T.DepthTexture(m,m)});
    renderer.setRenderTarget(atlas);renderer.render(s,aerial);renderer.setRenderTarget(null);
    u.heights.value=atlas.depthTexture;
    return target;
}

export function reflections(renderer,world,quality){
    const cube=new T.WebGLCubeRenderTarget(quality?512:256,{
        generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,type:T.HalfFloatType});
    const probe=new T.CubeCamera(.18,440,cube);
    probe.position.set(4,11,5);
    probe.update(renderer,world);
    u.cityProbe.value=cube.texture;
    u.probing.value=0;
}
