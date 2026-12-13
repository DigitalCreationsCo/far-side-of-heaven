import * as T from './vendor/three.module.js';
import {u} from './light.js';
import {V} from './forms.js';

const quadVS=`varying vec2 v;
void main(){
    v=uv;gl_Position=vec4(position.xy,0.,1.);
}`;
const blur=`
varying vec2 v;
uniform sampler2D src;
uniform vec2 stepUV;
uniform float threshold;
vec3 tap(vec2 uv){
    vec3 c=clamp(texture2D(src,uv).rgb,0.,12.);
    float y=max(c.r,max(c.g,c.b));
    return c*mix(1.,smoothstep(.57,1.64,y),threshold);
}
void main(){
    vec3 c=tap(v)*.227027;
    c+=.316216*(tap(v+stepUV*1.384615)+tap(v-stepUV*1.384615));
    c+=.070270*(tap(v+stepUV*3.230769)+tap(v-stepUV*3.230769));
    gl_FragColor=vec4(c,1.);
}`;

const combine=`
varying vec2 v;
uniform sampler2D src,level0,level1,level2,level3,level4;
uniform vec2 pixel,frustum;
uniform sampler2D depth;
uniform float focal;
float linearDepth(vec2 xy){
    float d=texture2D(depth,xy).r;
    return (frustum.x*frustum.y)/(frustum.y-d*(frustum.y-frustum.x));
}
vec3 eye(vec2 uv){
    return vec3((uv-.5)*vec2(1.777778,1.)*2./focal,-1.)*linearDepth(uv);
}
float contact(vec2 uv){
    vec3 p=eye(uv);
    if(-p.z>590.)return 1.;
    vec3 dx1=eye(uv+vec2(pixel.x,0))-p,dx2=p-eye(uv-vec2(pixel.x,0));
    vec3 dy1=eye(uv+vec2(0,pixel.y))-p,dy2=p-eye(uv-vec2(0,pixel.y));
    vec3 norm=normalize(cross(abs(dx1.z)<abs(dx2.z)?dx1:dx2,abs(dy1.z)<abs(dy2.z)?dy1:dy2));
    float rad=clamp(-p.z*.019,.75,3.);
    float r=clamp(rad*focal/(-p.z*pixel.y*2.),4.,42.);
    float phase=fract(dot(floor(gl_FragCoord.xy),vec2(.25,.4375)))*6.28318;
    vec2 dir=vec2(sin(phase),cos(phase));
    float sum=0.;
    for(int j=0;j<16;j++){
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        vec3 d=eye(uv+pixel*round(dir*(1.45+r*(float(j)+.5)/16.)))-p;
        float len=max(.00001,length(d));
        sum+=max(0.,dot(norm,d)/len-.132)*max(0.,1.-len/rad);
    }
    return max(.38,1.-sum*.154);
}
vec3 display(vec3 x){
    x=max(x,vec3(0.));
    vec3 s=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
    return pow(clamp(s,0.,1.),vec3(.45455));
}
void main(){
    vec2 p=v-.5;
    float r=dot(p,p);
    vec3 c=texture2D(src,v).rgb;
    vec3 glow=.24*texture2D(level0,v).rgb+.26*texture2D(level1,v).rgb+
        .30*texture2D(level2,v).rgb+.39*texture2D(level3,v).rgb+.37*texture2D(level4,v).rgb;
    c=c*contact(v)+glow*.49;
    c*=vec3(1.04,1.025,1.012)*(1.06-.79*r);
    c=display(c*.97);
    c=mix(vec3(dot(c,vec3(.23,.69,.08))),c,1.04);
    c=(c-.24)*1.068+.238;
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
    gl_FragColor=vec4(c+vec3(.007,.015,.023)+grain*.009,1.);
}`;

export class Lens{
    constructor(renderer,width,height,hq){
        this.ren=renderer;
        this.mirror=new T.PerspectiveCamera();
        this.screen=new T.Camera();
        this.blur=new T.ShaderMaterial({vertexShader:quadVS,fragmentShader:blur,
            uniforms:{src:{value:null},stepUV:{value:new T.Vector2()},threshold:{value:0}}});
        this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.blur);
        this.quad.frustumCulled=false;
        this.combine=new T.ShaderMaterial({vertexShader:quadVS,fragmentShader:combine,
            uniforms:{src:{value:null},pixel:{value:new T.Vector2()},depth:{value:null},frustum:{value:new T.Vector2()},focal:{value:1}}});
        this.hq=hq;
        this.resize(width,height);
    }
    resize(w,h){
        if(this.main)[this.main,this.ref,...this.chain.flat()].forEach(t=>t.dispose());
        this.ren.setSize(w,h,false);
        u.res.value.set(w,h);
        const make=(d,depth=false,aa=0)=>new T.WebGLRenderTarget(Math.max(1,Math.floor(w/d)),Math.max(1,Math.floor(h/d)),
            {type:T.HalfFloatType,depthBuffer:depth,samples:aa});
        this.main=make(1,true,this.hq?4:0);
        this.main.depthTexture=new T.DepthTexture(w,h);
        this.combine.uniforms.depth.value=this.main.depthTexture;
        this.ref=make(this.hq?1.5:2.6,true);
        this.chain=[];
        for(let i=0;i<5;i++){
            const d=2**(i+1);
            const pair=[make(d),make(d)];
            this.chain.push(pair);
            this.combine.uniforms['level'+i]={value:pair[1].texture};
        }
        this.combine.uniforms.src.value=this.main.texture;
        this.combine.uniforms.pixel.value.set(1/w,1/h);
    }
    draw(world,cam,surface){
        const rc=this.mirror, r=this.ren;
        cam.updateMatrixWorld();
        rc.copy(cam);
        rc.position.y=-cam.position.y;
        const dir=cam.getWorldDirection(V());
        dir.y*=-1;
        rc.up.setFromMatrixColumn(cam.matrixWorld,1);rc.up.y*=-1;
        rc.lookAt(dir.add(rc.position));rc.updateMatrixWorld();
        u.mirrorVP.value.multiplyMatrices(rc.projectionMatrix,rc.matrixWorldInverse);
        u.reflected.value=1;surface.visible=false;
        r.setRenderTarget(this.ref);r.render(world,rc);
        u.mirror.value=this.ref.texture;
        u.reflected.value=0;surface.visible=true;
        r.setRenderTarget(this.main);r.render(world,cam);
        let input=this.main.texture;
        this.quad.material=this.blur;
        const b=this.blur.uniforms;
        for(let i=0;i<this.chain.length;i++){
            for(let j=0;j<2;j++){
                const rt=this.chain[i][j];
                b.src.value=input;
                b.stepUV.value.set(j?0:1/rt.width,j?1/rt.height:0);
                b.threshold.value=i===0&&j===0?1:0;
                r.setRenderTarget(rt);r.render(this.quad,this.screen);input=rt.texture;
            }
        }
        this.combine.uniforms.frustum.value.set(cam.near,cam.far);
        this.combine.uniforms.focal.value=cam.projectionMatrix.elements[5];
        this.quad.material=this.combine;
        r.setRenderTarget(null);r.render(this.quad,this.screen);
    }
}
