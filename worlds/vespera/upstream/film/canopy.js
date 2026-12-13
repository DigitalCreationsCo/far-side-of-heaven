import * as T from './vendor/three.module.js';
import {V,rot,X,Q,polar,TAU,color,pick,sin,cos,random as rnd} from './forms.js';
import {u,math} from './light.js';

// A canopy is made of radial forks, each with its own crossed, angled sprays.
// Alpha coverage retains sub-pixel clusters in the long views.
const sprays=[];
const colors=[0x396c4f,0x518258,0x8c994e,0x436f57,0x498268,0x68944c,0x235c45];
const blossom=[0xd67554,0xe6a17f,0xec8d8e,0xa45f50,0xc78537];
export function tufts(p,r,leaf,n=3,depth=1){
    for(let i=0;i<n;i++){
        let a=TAU*i/n+rnd(-.24,.24);
        let q=rot(a).multiply(Q(X,rnd(-.8,.8)));
        const m=new T.Matrix4().compose(p.clone().add(polar(a,.112*r,rnd(-.13,.13)*r)),
            q,V(r*rnd(1.72,2.34),r*rnd(1.61,2.26)*depth,1));
        sprays.push([m,color(leaf,rnd(.66,1.33)),Math.floor(rnd(0,4))]);
    }
}
export function arbor(k,p,h,flower=false){
    const tone=pick(flower?blossom:colors), bark=pick([0x41352d,0x5b5040,0x59524b]);
    const broad=rnd(.82,1.52),phase=rnd(0,TAU);
    const fork=p.clone().add(polar(phase,.046*h,.67*h));
    k.beam(p,fork,.043*h,bark);
    const n=h<.8?5:8;
    for(let i=0;i<n;i++){
        let a=phase+2.399*i;
        let q=i/n, spread=.42*(1.-q*q)*h*broad;
        const mid=fork.clone().add(polar(a,spread*.57,(.16+.42*q)*h));
        const tip=p.clone().add(polar(a+.22,spread,h*(.95+.69*q+rnd(-.14,.13))));
        k.beam(fork,mid,.022*h,bark);k.beam(mid,tip,.013*h,bark);
        if(h>.86)k.beam(mid,tip.clone().add(polar(a-.78,.17*h,-.12*h)),.009*h,bark);
        tufts(tip,.44*h*rnd(.76,1.21),color(tone,.82+.41*q),3,1.13/broad);
    }
}
function atlas(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
    const ctx=canvas.getContext('2d');
    for(let i=0;i<4;i++){
        ctx.save();ctx.translate(256+(i%2)*512,256+512*Math.floor(i/2));
        for(let j=0;j<197;j++){
            const a=j*2.399,r=Math.sqrt(rnd())*(169+22*sin(a*6+i)+14*sin(a*11));
            const x=r*cos(a),y=r*sin(a);
            const b=rnd(.44,.91);
            ctx.strokeStyle='#594232';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(0,20);
            ctx.quadraticCurveTo(x*.63,y*.28,x,y);ctx.stroke();
            for(let z=0;z<37;z++){
                const t=rnd(0,TAU),d=Math.sqrt(rnd())*rnd(21,46);
                const v=Math.min(255,(b*rnd(.55,1.4)-y*.00083)*255)|0;
                ctx.fillStyle=`rgb(${v},${v},${v})`;ctx.beginPath();
                ctx.ellipse(x+d*cos(t),y+d*sin(t),rnd(3,10),rnd(1.6,5.2),t+rnd(-.6,.6),0,TAU);ctx.fill();
            }
        }
        ctx.restore();
    }
    const image=new T.CanvasTexture(canvas);
    image.anisotropy=4;
    return image;
}
export function plant(scene){
    const geo=new T.PlaneGeometry(1,1);
    const material=new T.ShaderMaterial({uniforms:{...u,leaves:{value:atlas()}},side:T.DoubleSide,
        alphaToCoverage:true,
        vertexShader:math+`
        attribute float region;
        varying vec2 st;varying vec3 tint,p;
        void main(){
            st=(uv+vec2(mod(region,2.),floor(region*.5)))*.5;
            tint=instanceColor*(.48+.86*uv.y);
            p=(instanceMatrix*vec4(position,1.)).xyz;
            p.x+=.038*uv.y*length(instanceMatrix[1].xyz)*sin(p.y*2.+p.z*2.+clock*1.6);
            gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
        fragmentShader:math+`
        uniform sampler2D leaves,shade;uniform mat4 lightCam;
        varying vec2 st;varying vec3 tint,p;
        void main(){
            vec4 mask=texture2D(leaves,st);
            if(mask.a<.28)discard;
            vec3 uvw=(lightCam*vec4(p,1.)).xyz*.5+.5;
            float sun=step(uvw.z-.00037,texture2D(shade,uvw.xy).r);
            vec3 C=tint*(.17+mask.g*mask.g*1.52)*(vec3(.22,.37,.49)+sun*vec3(.92,.62,.31));
            C+=vec3(.056,.051,.017)*tint*(1.-smoothstep(1.,3.,p.y));
            gl_FragColor=vec4(mist(C,p,.00095),smoothstep(.23,.69,mask.a));
        }`});
    const mesh=new T.InstancedMesh(geo,material,sprays.length);
    const ids=new Float32Array(sprays.length);
    sprays.forEach(([m,c,n],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);ids[i]=n;});
    geo.setAttribute('region',new T.InstancedBufferAttribute(ids,1));
    mesh.name='Botanical canopy';scene.add(mesh);sprays.length=0;
}
