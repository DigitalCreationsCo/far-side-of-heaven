import * as T from './vendor/three.module.js';
import {Kit,V,X,Y,Z,Q,ice,gold,coral,ivory,steel,glass,night,brass,PI,TAU,cos,sin,abs,sqrt,polar,rot,color,random as rand} from './forms.js';
import {material,math,u} from './light.js';
import {quays} from './quays.js';
import {details} from './details.js';
import {railways} from './transit.js';
import {river} from './tide.js';

function boat(col,large){
    const k=new Kit(material);
    const charcoal=0x132636,alloy=0xaac2cc,teak=0x896342;
    // Loft two knife-edged hulls along shaped chines. Positive Z is the bow.
    function hull(x){
        const line=(rad,h)=>Array.from({length:37},(_,i)=>{
            const a=i*TAU/36;
            return V(x+rad*sin(a)*(1-.43*cos(a)),h+.104*Math.max(0,cos(a))**4,2.24*cos(a));
        });
        const edge=line(.243,.344);
        k.strip(line(.138,-.148),line(.226,.163),charcoal);
        k.strip(line(.226,.163),edge,col);
        k.strip(edge,edge.map(()=>V(x,.344,0)),alloy);
        k.rail(line(.245,.306),.027,charcoal);
        k.rail(line(.243,.244),.011,ivory);
    }
    for(let s of [-1,1])hull(s*.537);
    const box=(x,y,z,w,h,d,c,m,l)=>k.box(V(x,y,z),w,h,d,c,0,m,l);
    box(0,.266,-.119,1.41,.167,3.55,alloy);
    box(0,.358,-.124,1.36,.045,3.47,teak);
    const cabin=(y,w,front,rear)=>{
        const x=w/2;
        return [[-x+.12,front],[x-.12,front],[x,front-.11],[x,rear+.12],[x-.12,rear],[-x+.12,rear],[-x,rear+.12],[-x,front-.11],[-x+.12,front]].map(([x,z])=>V(x,y,z));
    };
    const base=cabin(.36,1.318,1.29,-1.49),rail=cabin(.574,1.414,1.3,-1.52);
    const roof=cabin(1.031,1.19,.94,-1.391);
    k.strip(base,rail,ivory,0,0,0,null,false);
    k.strip(rail,roof,0x245168,5,0,0,null,false);
    k.rail(rail,.041,col);k.rail(roof,.04,ivory);
    k.strip(roof,roof.map(()=>V(0,1.031,-.17)),ivory);
    for(let i=0;i<8;i++)k.beam(rail[i],roof[i],.028,ivory);
    box(0,1.091,-.26,.94,.115,1.766,alloy);
    for(let i=0;i<8;i++)box(0,1.154,-.962+.197*i,.778,.017,.166,0x28435a,5);
    box(0,1.112,.639,1.03,.104,.14,col);
    k.beam(V(0,1.147,-.86),V(0,1.578,-1.08),.026,steel);
    box(0,1.426,-1,.57,.039,.094,ivory);
    k.add('pipe',V(0,1.563,-1.081),V(.122,.069,.122),ivory);
    k.ball(V(0,1.62,-1.079),.045,white,2,4.9);
    for(let s of [-1,1]){
        for(let j=0;j<7;j++){
            const z=-1.229+j*.329;
            k.beam(V(.703*s,.585,z),V(.59*s,1.018,z-.02),.018,charcoal);
            const q=Q(Z,s*.245);
            k.box(V(.663*s,.786,z+.154),.019,.314,.268,j===5?0x43819a:0x44647a,q,5,0);
            k.box(V(.651*s,.854,z+.15),.027,.141,.256,j%3===1?0xa6d1dd:0xffc87b,q,2,.39+.21*sin(j*1.472));
            k.box(V(.673*s,.701,z+.15),.024,.144,.189,charcoal,q);
            k.add('gem',V(.676*s,.77+.04*sin(j*9),z+.142),V(.028,.038,.032),charcoal);
        }
        for(let i=0;i<=3;i++){
            const z=-1.921+i*1.148;
            k.beam(V(.742*s,.337,z),V(.742*s,.516,z),.013,ivory);
            if(i<3)k.beam(V(.742*s,.516,z),V(.742*s,.516,z+1.148),.013,ivory);
        }
        k.beam(V(.739*s,.519,1.53),V(.52*s,.559,2.034),.015,ivory);
        k.beam(V(.52*s,.559,2.034),V(0,.559,1.686),.014,ivory);
        k.ball(V(s*.548,1.081,.652),.043,s>0?coral:0x54ff8f,2,4.4);
        k.beam(V(.36*s,.529,1.31),V(.57*s,.529,1.297),.033,white,2,3.02);
        k.beam(V(.207*s,.488,-1.538),V(.51*s,.488,-1.538),.025,coral,2,2.);
        k.beam(V(.301*s,.581,1.296),V(.301*s,1.021,.952),.014,charcoal);
        k.loop(V(.379*s,.746,-1.509),.116,.025,0xf7601e,0,0,Q(X,PI*.5),20);
        box(s*.542,.258,-1.94,.23,.25,.42,night);
    }
    k.beam(V(0,.57,1.31),V(0,1.02,.955),.014,steel);
    // Dark boot stripe, foam against both bows and twin propeller boils.
    for(let s of [-1,1]){
        for(let d of [-1,1]){
            const line=[],froth=[];
            for(let j=0;j<=23;j++){
                const a=j*PI/23;
                const x=s*.537+d*.217*sin(a)*(1-.43*cos(a));
                const z=2.225*cos(a);
                line.push(V(x,.105,z));
                froth.push(V(x+d*.04,.095+.036*Math.max(0.,cos(a))+.006*sin(a*19),z));
                if(j<9){
                    const size=.035+.021*sin(j*17);
                    k.add('gem',V(x+d*.061,.148+.022*sin(j*7),z),V(size,.017,.146),0x94b8c2);
                }
            }
            k.rail(line,.043,0x0b1e29);
            k.rail(froth,.022,0x86aeba);
        }
    }
    const obj=k.finish();
    obj.scale.setScalar(large?1.06:.75);
    return obj;
}
const white=0xffffff;
function wake(world){
    const n=57, g=new T.BufferGeometry();
    const pos=new T.BufferAttribute(new Float32Array(n*2*3),3);
    const tex=[],ix=[];
    for(let j=0;j<n;j++){
        const i=j*2;
        tex.push(0,j/(n-1),1,j/(n-1));
        if(j)ix.push(i-2,i-1,i,i,i-1,i+1);
    }
    g.setAttribute('position',pos);g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));g.setIndex(ix);
    const m=new T.ShaderMaterial({uniforms:u,transparent:true,side:T.DoubleSide,depthWrite:false,
        vertexShader:`varying vec2 v;
        void main(){v=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
        fragmentShader:math+`
        varying vec2 v;
        void main(){
            if(reflected>.5)discard;
            float x=sat(abs(v.x-.5)*2.);
            float t=v.y;
            float f=noise(vec2(v.x*23.,t*64.-clock*6.));
            float rip=fbm(vec2(x*29.+f*3.,t*107.-clock*14.7));
            float edge=1.-smoothstep(.016,.26,abs(x-.72+.046*sin(t*28.-clock*4.)+.26*(f-.5)));
            float crest=pow(sat(.5+.5*cos(92.*x-183.*t+3.7*rip)),4.);
            float foam=exp(-4.*x)*.89+edge*(.34+.53*crest)+.071*(1.-x);
            gl_FragColor=vec4(.47,.72,.79,foam*(.16+1.43*rip)*pow(sat(1.-t),1.26)*smoothstep(.0,.065,t));
        }`});
    const ribbon=new T.Mesh(g,m);
    ribbon.frustumCulled=false;ribbon.renderOrder=1;world.add(ribbon);
    return (sample,f,scale)=>{
        let prev=sample(f+.0008);
        for(let j=0;j<n;j++){
            const p=sample(f-.046*j/(n-1)*scale);
            const right=prev.clone().sub(p).cross(Y).normalize().multiplyScalar((.71+j*.065)*scale);
            pos.setXYZ(2*j,p.x+right.x,.055,p.z+right.z);
            pos.setXYZ(2*j+1,p.x-right.x,.055,p.z-right.z);
            prev=p;
        }
        pos.needsUpdate=true;
    };
}
function taxis(world,updates){
    const path=[];
    for(let z=-73;z<=73;z+=4)path.push(V(river(z)+4.4,0,z));
    path.push(V(4,0,83),V(6,0,91),V(1,0,95),V(-8,0,93),V(-9,0,86));
    for(let z=73;z>=-73;z-=4)path.push(V(river(z)-4.4,0,z));
    path.push(V(-4,0,-84),V(-6,0,-92),V(0,0,-95),V(8,0,-90),V(9,0,-84));
    const riverRun=new T.CatmullRomCurve3(path,true);
    riverRun.arcLengthDivisions=900;
    const sample=f=>riverRun.getPointAt(((f%1)+1)%1);
    for(let i=0;i<9;i++){
        const group=boat([0xff6a29,0x26c6cf,0xe64220,0xffa825][i%4],i%3!==0);
        world.add(group);
        const follow=wake(world);
        const contact=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
            transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:u,
            vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
            fragmentShader:math+`varying vec2 st;void main(){
                if(reflected>.5)discard;
                vec2 f=st*2.-1.;
                float chop=noise(f*vec2(17.,44.)-clock*3.);
                float r=length(f*vec2(1.,.92))+.056*chop;
                float edge=1.-smoothstep(.0,.19,abs(r-.69));
                float crest=smoothstep(.37,.86,chop)*edge*smoothstep(.29,.83,abs(f.y));
                gl_FragColor=vec4(mix(vec3(.003,.014,.021),vec3(.8,.93,1.),crest),.83*(1.-smoothstep(.61,1.,r)));
            }`}));
        contact.rotation.x=-PI/2;contact.position.y=.019;
        contact.scale.set(2.22*group.scale.x,5.42*group.scale.x,1);
        world.add(contact);
        updates.push(t=>{
            const f=(t*.0112+i/9+.049)%1,p=sample(f);
            group.position.copy(p);group.lookAt(sample(f+.0021));
            group.position.y=-.089+.0116*sin(3.12*t+i*6.82);
            group.rotateX(.0065*sin(3.31*t+i*1.15));
            group.rotateZ(.013*sin(t*2.+i));
            contact.position.set(p.x,.012,p.z);
            contact.rotation.set(-PI/2,Math.atan2(sample(f+.0021).x-p.x,sample(f+.0021).z-p.z),0,'YXZ');
            follow(sample,f,group.scale.x);
        });
    }
}
function flyer(c){
    const k=new Kit(material);
    // Twin nacelles with swept canards, navigation lamps and a wraparound cabin.
    k.add('ball',V(0,0,0),V(.525,.422,1.82),ivory);
    k.add('ball',V(0,.215,.178),V(.474,.31,1.281),glass,0,5);
    k.add('ball',V(0,.318,-.419),V(.38,.231,.86),c);
    for(let s of [-1,1]){
        k.box(V(.89*s,.084,-.29),1.2,.137,.48,ivory,rot(s*.48));
        k.add('ball',V(1.35*s,.11,-.57),V(.231,.219,.93),c);
        k.cyl(V(1.35*s,.11,-1.37),.156,.198,steel,Q(X,PI/2));
        k.cyl(V(1.35*s,.11,-1.491),.136,.078,ice,Q(X,PI/2),2,6.21);
        k.box(V(1.56*s,.12,-.64),.041,.062,.84,ice,0,2,3.);
        k.beam(V(.35*s,.14,-.81),V(.64*s,.73,-1.49),.093,ivory);
        k.beam(V(.32*s,.017,1.28),V(.77*s,.011,1.064),.056,ivory);
        k.ball(V(1.41*s,.167,.191),.078,s===1?coral:0x37ff9e,2,6.7);
        k.ball(V(.277*s,-.082,1.46),.102,gold,2,6.8);
    }
    k.add('ball',V(0,-.17,-1.48),V(.216,.16,.38),ice,0,2,3.);
    return k.finish();
}
function air(world,updates){
    const amber=flyer(0xdd531f),pearl=flyer(0xe9dcbc);
    function squad(lane,count,speed,offset,size){
        const path=new T.CatmullRomCurve3(lane.map(p=>V(...p)),true);
        path.arcLengthDivisions=640;
        const sample=t=>path.getPointAt(((t%1)+1)%1);
        for(let i=0;i<count;i++){
            const group=(i%2?pearl:amber).clone();
            group.scale.setScalar(size*(1-(i%3)*.11));world.add(group);
            updates.push(t=>{
                const f=i/count+speed*t+offset;
                const p=sample(f),front=sample(f+.0014),back=sample(f-.0014);
                const turn=front.clone().sub(p).normalize().cross(p.clone().sub(back).normalize());
                group.position.copy(p);group.lookAt(front);
                group.rotateZ(T.MathUtils.clamp(turn.y*9,-.43,.43));
            });
        }
    }
    squad([[4,20,96],[10,23,51],[7,26,30],[4,14,11],[-5,15,-12],[-10,19,-36],
        [-6,24,-78],[34,24,-97],[81,32,-45],[88,27,35],[64,21,79]],6,.026,.301,.82);
    squad([[-19,38,84],[-64,32,44],[-88,22,10],[-78,24,-54],[-31,30,-94],
        [63,26,-80],[91,24,-12],[75,28,73]],8,.022,.04,.96);
    squad([[-27,53,-28],[-6,53,-22],[-4,49,6],[-30,52,17],[-51,58,-1],[-45,57,-21]],3,.058,.16,.68);
}
export function traffic(blocks,world){
    const updates=[];
    railways(blocks,world,updates);
    details(blocks,world,updates);
    quays(blocks,world,updates);
    taxis(world,updates);
    air(world,updates);
    return t=>updates.forEach(f=>f(t));
}
