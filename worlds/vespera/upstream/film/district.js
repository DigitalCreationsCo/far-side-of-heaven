import * as T from './vendor/three.module.js';
import {V,Kit,random as rand,pick,rot,polar,color,Q,X,Y,Z,TAU,PI,sin,cos,max,min,abs,sqrt,ice,gold,coral,ivory,steel,night,brass,glass} from './forms.js';
import {material,u,math} from './light.js';
import {tufts,arbor} from './canopy.js';

const pearl=0xc1cecf,copper=0xa26848,bronze=0x795f49,iron=0x303b45,slate=0x405360;
const ink=0x0b1b2a,opal=0x86c7e4;
const offset=(p,x,y,z)=>V(x,y,z).add(p);
const ring=(p,r,a,y)=>p.clone().add(polar(a,r,y));

// World-space ceramic lettering, made from a single small emissive atlas.
const labels=[];
const text=[
    ['VESPERA','HARBOUR AUTHORITY'],['03   /   EAST','WATER TAXI     •     ARRIVALS'],['SOLIS','OPERA   &   BALLET'],['MERIDIAN','ORBITAL OBSERVATORY'],
    ['07   /   NORTH','GLASSHOUSE    •    GARDENS'],['NAMI','PUBLIC BATHS'],['ALTIS','HOTEL   &   RESIDENCES'],['ORBIT','TRANSIT     /     01'],
    ['KAI','MARINE   SYSTEMS'],['AERIS','VERTICAL   FOREST'],['LUMEN','HALL   OF   LIGHT'],['VELA','SOUTH     TERMINAL'],
    ['01   ›   04','RIVERLINE      EXPRESS'],['ATLAS','HIGH   PORT'],['VESPERA','CITY    LINE'],['SORA','GARDEN    ARCADE']
];
export function sign(p,a,w,index,tone=ivory,h=w*.25,q=null){
    labels.push({p,q:q||rot(a),w,h,index,tone});
}
export function illuminate(scene){
    const canvas=document.createElement('canvas');canvas.width=4096;canvas.height=1024;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';ctx.textAlign='center';
    text.forEach(([large,small],i)=>{
        const x=(i%4)*1024+512,y=Math.floor(i/4)*256;
        ctx.font='600 126px Arial, sans-serif';ctx.letterSpacing='16px';
        ctx.fillText(large,x,y+151,955);
        ctx.font='500 39px Arial, sans-serif';ctx.letterSpacing='11px';
        ctx.fillText(small,x,y+217,904);
        ctx.fillRect(x-415,y+19,830,3);
    });
    const map=new T.CanvasTexture(canvas);map.anisotropy=8;
    const g=new T.PlaneGeometry(1,1);
    const mat=new T.ShaderMaterial({uniforms:{...u,logos:{value:map}},transparent:true,depthWrite:false,
        vertexShader:`attribute float label;
        varying vec2 st; varying vec3 p,c;
        void main(){
            p=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
            st=(vec2(mod(label,4.),3.-floor(label/4.))+uv)*.25;
            c=instanceColor;
            gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,fragmentShader:math+`
        varying vec2 st;varying vec3 p,c;uniform sampler2D logos;
        void main(){float v=texture2D(logos,st).a;gl_FragColor=vec4(mist(c*2.37,p,.00074),v);}
        `});
    const mesh=new T.InstancedMesh(g,mat,labels.length);
    const ids=[];
    labels.forEach(({p,q,w,h,index,tone},i)=>{
        mesh.setMatrixAt(i,new T.Matrix4().compose(p,q,V(w,h,1)));
        mesh.setColorAt(i,color(tone));ids.push(index);
    });
    g.setAttribute('label',new T.InstancedBufferAttribute(new Float32Array(ids),1));
    mesh.renderOrder=2;scene.add(mesh);
}

// HVAC cooling fans, dog-leg ductwork, mechanical penthouses and antenna cages.
export function plantRoom(k,p,w,d,h){
    const height=min(1.52,.33+h*.023),dx=.21*w;
    const base=offset(p,-.09*w,.06,-.1*d);
    k.box(offset(base,0,height*.46,0),w*.46,height,d*.35,slate);
    k.box(offset(base,0,height,0),w*.49,.09,d*.39,iron);
    for(let i=0;i<4;i++){
        k.box(offset(base,0,height*(.21+.14*i),d*.18),w*.39,.037,.07,ink);
    }
    for(let j=0;j<(w>4?3:2);j++){
        const C=offset(p,-w*.29+.83*j,.19,d*.269);
        k.box(C,.72,.38,.88,pearl);
        k.add('pipe',offset(C,0,.205,0),V(.305,.063,.305),ink);
        k.add('pipe',offset(C,0,.251,0),V(.071,.081,.071),slate);
        for(let z=0;z<3;z++)k.box(offset(C,0,.242,0),.51,.023,.033,steel,z*PI/3);
        k.beam(offset(C,0,.09,-.43),offset(C,0,.09,-.97),.063,steel);
    }
    if(h>10){
        const base=offset(p,w*.31,.11,-d*.21);
        const height=rand(1.3,5.9);
        k.box(base,.85,.39,.92,slate);
        for(const side of [-1,1]){
            k.beam(offset(base,side*.24,0,0),offset(base,side*.044,height*.72,0),.032,pearl);
            k.box(offset(base,.15*side,height*.61,.08),.09,.81,.199,pearl);
        }
        k.beam(base,offset(base,0,height,0),.035,iron);
        k.ball(offset(base,0,height,0),.079,coral,2,4.8);
        for(let i=0;i<5;i++)k.box(offset(base,0,.31+i*height*.112,0),.47-i*.07,.036,.08,slate);
    }
}

// The secondary skyline uses setbacks, clipped corner bays and structural sunshades.
export function quarter(k,p,w,d,h,variant){
    const trim=pick([0xa89682,0x657b85,0x977659,0x758393,0x4a5f6a,0x8a8e8d]);
    const tint=pick([0x254764,0x336578,0x254559,0x4c595e,0x193d52,0x22535b,0x654d42]);
    const accent=pick([0xf1b97c,0x98cef5,0xf28043,0xe8cca6,0xb4dedd]);
    const id=rand(10,899),floor=rand(.745,.97);
    const at=(x,y,z)=>offset(p,x,y,z);
    const lobby=min(h*.41,rand(1.22,2.11));
    k.box(at(0,lobby*.515,0),w+.17,lobby*1.03,d+.17,tint,0,1,id+21,.74);
    k.box(at(0,lobby,0),w+.71,.22,d+.65,trim);
    k.box(at(0,lobby-.142,0),w+.46,.04,d+.43,accent,0,2,1.09);
    const layers=h>21?3:h>11?2:1;
    let y=lobby,cx=0,cz=0;
    const side=p.x<0?1:-1;
    for(let b=0;b<layers;b++){
        const H=(h-lobby)*(layers===1?1:layers===2?[.64,.36][b]:[.45,.39,.16][b]);
        const inset=variant===1?.136:variant===3?.064:.103;
        const W=w*(1-inset*b),D=d*(1-.085*b);
        const pos=(i,v,j)=>at(cx+i,y+v,cz+j);
        const skin=(a,inset=0)=>{
            const x=W*.5+inset,z=D*.5+inset,r=min(w,d)*.092;
            return [[-x+r,z],[x-r,z],[x,z-r],[x,-z+r],[x-r,-z],[-x+r,-z],[-x,-z+r],[-x,z-r],[-x+r,z]].map(([u,v])=>pos(u,a,v));
        };
        k.strip(skin(0),skin(H),tint,1,id+37*b,floor,(_,__,v)=>[v.x+v.z,v.y],false);
        k.box(pos(0,H,0),W+.08,.184,D+.08,trim);
        k.box(pos(0,H+.108,0),W-.18,.08,D-.18,iron);
        for(const s of [-1,1]){
            k.box(pos(0,H+.235,s*(D*.5-.074)),W,.36,.101,slate);
            k.box(pos(s*(W*.5-.09),H+.235,0),.11,.36,D,slate);
            const count=variant===0?7:variant===1?3:variant===2?1:5;
            for(let j=0;j<count;j++){
                const t=(j+.5)/count-.5;
                const thick=variant===2?.20:.045;
                k.box(pos(W*t*.89,H/2,s*(D*.5+.051)),thick,H,.144,trim);
                k.box(pos(s*(W*.5+.062),H/2,D*t*.89),.142,H,thick,trim);
                if(variant===0&&j%3===0&&h>11){
                    k.box(pos(W*t*.89,H*.73,s*(D*.5+.139)),.043,H*.49,.036,accent,0,2,.91);
                }
            }
            if(variant===3||variant===2){
                const j=W*.32*s;
                k.box(pos(j,H*.52,D*.5+.063),.24,H*.96,.22,trim);
                k.box(pos(j,H*.57,D*.5+.19),.052,H*.84,.032,accent,0,2,1.32);
            }
            if(variant===2){
                // Inset residential balconies with staggered planters and tinted balustrades.
                for(let f=.72;f<H-.43;f+=floor*1.39){
                    const x=s*(W*.5+.162);
                    k.box(pos(x,f,0),.39,.066,D*.79,trim);
                    k.box(pos(x+s*.176,f+.137,0),.032,.24,D*.78,0x3c616e,0,5);
                    if(h>9&&rand()<.39)tufts(pos(x,f+.32,D*rand(-.29,.29)),.26,0x599054,2);
                }
            }
        }
        if(variant===1||variant===3)for(let f=floor*.76;f<H-.18;f+=floor*(variant===3?3:1)){
            k.box(pos(0,f,0),W+.24,.074,D+.26,variant===3?trim:slate);
        }
        if(b>0||variant===0){
            for(let j=0;j<4;j++)k.box(pos(0,.15+.118*j,0),W+.15,.043,D+.18,slate);
            k.box(pos(0,.062,0),W+.14,.044,D+.146,accent,0,2,1.1);
        }
        if(b===layers-1){
            plantRoom(k,pos(0,H+.16,0),W,D,h);
            if(h>11&&W>3.8&&variant!==1){
                const a=side*PI/2;
                const top=pos(side*(W*.5+.206),H-.71,0);
                const wide=.82*D;
                k.box(top,wide,1.03,.19,ink,a);
                sign(top.clone().add(polar(a,.1)),a,wide*.93,pick([5,6,8,10,13,15]),accent,.89);
            }
        }
        y+=H;
        cx+=w*rand(-.041,.041);cz+=d*rand(-.033,.033);
    }
    for(const q of [0,side*PI/2]){
        const len=q===0?w:d;
        const door=(x,y,z)=>V(x,y,z+(q===0?d:w)/2+.12).applyQuaternion(rot(q)).add(p);
        k.box(door(0,.77,.13),len*.78,.105,.68,iron,q);
        k.box(door(0,.70,.39),len*.77,.055,.071,accent,q,2,1.83);
        for(let i=-2;i<=2;i++){
            k.box(door(i*.18*len,.43,.046),.06,.78,.145,bronze,q);
        }
        for(let s of [-1,1])k.box(door(s*len*.35,.22,.426),.11,.43,.11,steel,q);
    }
}

export const special=[
    [-60,-9,6.1,54],[-51,-51,5.55,43],[-42,44,5.3,29],
    [51,4,5.5,49],[37,-55,6.1,46],[66,-32,4.61,36],
    [-26,-64,4.6,35],[53,43,4.73,31],[20,-69,4.5,28],
    [-79,19,4.1,29],[80,17,4.81,32]
];
export function needles(k){
    for(let j=0;j<special.length;j++){
        const [x,z,r,h]=special[j], p=V(x,1.16,z), direction=x>0?-1:1;
        const metal=[pearl,bronze,slate,steel][j%4];
        const shade=pick([0x285263,0x1e3c59,0x2c4350,0x55443e]);
        const tone=j%3===0?0xf4c37c:j%3===1?0xff8047:0xb1dafa;
        // Swept paired wings converge around a setback spine.
        for(let s of [-1,1]){
            const tall=h*(s>0?1:.63+.12*sin(j));
            const point=(t,a,o=0)=>{
                const shape=1.-t*(j%2?.35:.24)+.09*sin(PI*t);
                const dx=(s*.354+.19*sin(PI*t+j*.9))*r;
                const y=t*t*t*r*.4*cos(a)*direction+t*tall;
                const v=V(dx+sin(a)*(r*.47*shape+o),y,cos(a)*(r*.82*shape+o));
                return v.applyQuaternion(rot(.45*j+.45*t*direction)).add(p);
            };
            const ringAt=(t,o=0)=>Array.from({length:25},(_,i)=>point(t,i*TAU/24,o));
            let lower=ringAt(0);
            for(let m=1;m<=18;m++){
                const t=m/18,row=ringAt(t);
                k.strip(lower,row,shade,1,j*80+200+s,.85,(i,top,v)=>[i/24*TAU*r*.56,v.y]);
                if(m%4===0||m===18){
                    k.rail(ringAt(t,.044),.097,metal);
                    if(m===18||m===12)k.rail(ringAt(t-.004,.042),.037,tone,2,2.08);
                }
                lower=row;
            }
            const cap=point(1,0).lerp(point(1,PI),.5);
            k.strip(lower,lower.map(()=>cap),iron);
            for(let q=0;q<12;q++){
                let a=TAU*q/12;
                const points=Array.from({length:19},(_,m)=>point(m/18,a,q%3===0?.15:.057));
                k.rail(points,q%3===0?.112:.046,metal);
                if(q%4===0)k.rail(points.slice(12).map(v=>v.clone().add(polar(a+.45*j+.45*direction,.087))),.034,tone,2,1.86);
            }
            for(let i=0;i<3;i++){
                const P=offset(cap,.42*(i-1),0,0);
                const end=offset(P,0,(i===1?5.6:2.5)+1.3*sin(j),0);
                k.beam(P,end,.042,steel);
                k.ball(end,.078,coral,2,4.9);
            }
        }
        k.cyl(offset(p,0,1.4,0),r*.97,2.8,shade,0,1,j,.77);
        k.cyl(offset(p,0,2.83,0),r,.28,metal);
    }
}
