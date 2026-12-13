import * as T from './vendor/three.module.js';
import {V,Kit,random as rand,pick,rot,Q,X,Y,Z,polar,color,TAU,PI,sin,cos,abs,ice,gold,coral,ivory,steel,night,brass,glass} from './forms.js';
import {material,u,math} from './light.js';
import {width,river} from './tide.js';
import {arbor,tufts} from './canopy.js';
import {sign} from './district.js';

const ink=0x16222b,iron=0x30404a,cedar=0xad683d,copper=0xb77a55,pale=0xa4b4b7,bone=0xc8ccc2;
const clay=0xbf5033,marine=0x16546d,leaf=0x46734c;
const bank=(s,t,x=0,y=1.144)=>V(river(t)+s*(width(t)+x),y,t);
const tangent=(s,z)=>Math.atan((bank(s,z+.15).x-bank(s,z-.15).x)/.3);
const piers=[-62,-31,-12,16,52,69];
const spots=[];

function human(k,p,a,sz,walk=0){
    const q=rot(a);
    const at=(x,y,z=0)=>V(x*sz,y*sz,z*sz).applyQuaternion(q).add(p);
    const coat=pick([0x9e4f33,ink,iron,0x31455f,0x854441,0x2a4035,0xe3c49c,0xbda889,0xda963f,0x544861]);
    const skin=pick([0xae7150,0xeab38a,0x855138,0xe1ad82,0x6c4a3b]);
    const trousers=pick([ink,0x19283c,0x444039,0x30353b]),hair=pick([0x231f1b,0x452c21,0x211b1b,0x936634]);
    const C=at(0,.261);
    k.add('pipe',C,V(.053,.148,.036).multiplyScalar(sz),coat,q);
    k.add('gem',at(0,.32),V(.067,.036,.042).multiplyScalar(sz),coat,q);
    k.beam(at(0,.32),at(0,.373),.021*sz,skin);
    k.add('gem',at(0,.384,.008),V(.034,.043,.036).multiplyScalar(sz),skin,q);
    k.add('gem',at(0,.403,.002),V(.036,.029,.037).multiplyScalar(sz),hair,q);
    for(let s of [-1,1]){
        const leg=s*.024;
        const knee=at(leg,.102,s*walk*.05+.016),ankle=at(leg,.016,s*walk*.063);
        k.beam(at(leg,.206),knee,.022*sz,trousers);k.beam(knee,ankle,.0162*sz,trousers);
        k.box(at(leg,.012,s*walk*.063+.011),.032*sz,.021*sz,.063*sz,ink,q);
        const elbow=at(.069*s,.251,-s*walk*.028);
        const hand=at(.067*s,.19,-s*walk*.04+.03);
        k.beam(at(.049*s,.32),elbow,.018*sz,coat);k.beam(elbow,hand,.015*sz,coat);
        k.add('stone',hand,V(.016,.021,.018).multiplyScalar(sz),skin);
    }
    if(rand()<.23)k.box(at(0,.264,-.045),.081*sz,.101*sz,.052*sz,0x544632,q);
}
export function crowd(k,p,a=0){human(k,p,a,rand(.89,1.12),rand(-.47,.57))}
function bench(k,p,a){
    const pt=(x,y,z)=>V(x,y,z).applyQuaternion(rot(a)).add(p);
    for(let s of [-1,1]){
        k.box(pt(0,.072,.41*s),.279,.14,.052,iron,a);
        k.box(pt(.112,.186,.41*s),.025,.308,.036,iron,a);
    }
    for(let i=0;i<4;i++)k.box(pt(i*.064-.097,.15,0),.05,.044,1.09,cedar,a);
    for(let i=0;i<3;i++)k.box(pt(.116,.234+.05*i,0),.038,.036,1.08,cedar,a);
}
function foodstall(k,s,z,idx){
    const a=tangent(s,z),q=rot(a),p=bank(s,z,3.91);
    const at=(x,y,t)=>V(s*x,y,t).applyQuaternion(q).add(p);
    const box=(x,y,t,w,h,d,c,m=0,f=0)=>k.box(at(x,y,t),w,h,d,c,q,m,f);
    const paint=[clay,marine,0xb69765,0x28705a][idx%4];
    box(0,.48,0,1.83,.93,3.71,ink);
    box(-.93,.505,0,.047,.655,3.43,0xffb462,2,.97);
    box(-1.066,.31,0,.33,.11,3.76,cedar);
    for(let i=-4;i<=4;i++){
        box(-.987,.516,i*.394,.071,.63,.049,bronze);
        if(i%2===1)box(-1.04,.57,i*.394,.085,.34,.29,paint);
    }
    box(0,.96,0,2.23,.143,3.95,pale);
    box(0,1.157,0,2.26,.346,4.04,paint);
    box(-1.148,1.157,0,.086,.351,2.64,ink);
    sign(at(-1.198,1.15,0),a-s*PI*.5,1.91,[15,5,10,11][idx%4],ivory,.359);
    for(let i=-7;i<=7;i++){
        const c=i%3===0?bone:paint;
        const axis=q.clone().multiply(Q(Z,.25*s));
        k.box(at(-1.47,.817,i*.261),.986,.068,.259,c,axis);
        box(-1.95,.68,i*.261,.048,.137,.26,c);
    }
    for(let t of [-1.7,1.7]){
        box(-1.75,.345,t,.054,.676,.043,iron);
        box(-1.687,.655,t,.127,.142,.112,gold,2,3.7);
    }
    for(let t of [-1.21,-.52,.36,1.14]){
        k.add('pipe',at(-1.452,.11,t),V(.047,.22,.047),iron);
        k.add('pipe',at(-1.452,.214,t),V(.114,.052,.114),cedar);
        if(rand()<.71)crowd(k,at(-1.822,0,t),a+s*PI*.5);
    }
    for(let j=-1;j<=1;j++)box(0,1.39,j*.87,.73,.102,.67,iron);
    spots.push([at(-1.65,.024,0),gold,1.6]);
}
const bronze=0x855f3f;
function marina(k,s,z,index){
    const a=tangent(s,z),q=rot(a),p=bank(s,z);
    const at=(x,y,t)=>V(s*x,y,t).applyQuaternion(q).add(V(p.x,0,z));
    const box=(x,y,t,w,h,d,c,m=0,f=0)=>k.box(at(x,y,t),w,h,d,c,q,m,f);
    // A floating pontoon, rubber fenders, safety rings and stair from the quay.
    for(let i=0;i<6;i++){
        box(-.192-.175*i,1.1-i*.086,1.72,.205,.117,1.48,steel);
        box(-.289-.175*i,1.139-i*.086,1.72,.032,.047,1.46,i%2?ivory:gold);
    }
    for(let j of [-1,1])k.beam(at(-.17,1.407,1.72+j*.715),at(-1.26,.94,1.72+j*.715),.025,pale);
    for(let t of [-2.42,-1.94,-.62,.58,1.73,2.49]){
        box(-2.94,.383,t,.171,.61,.209,ink);
        box(-3.03,.39,t,.047,.35,.156,0x46505b);
    }
    for(let x of [-2.68,-.43]){
        box(x,.813,-1.56,.06,.47,2.76,slate);
        for(let j=-2;j<=2;j++)box(x,-.12+j*.05+1,-1.56,.073,.021,2.76,cedar);
    }
    box(-1.13,1.669,-1.2,1.65,.188,3.49,ink);
    for(let i=0;i<10;i++)box(-1.19,1.785,-2.72+i*.33,1.68,.059,.292,i%3?0x35586e:steel);
    box(-1.14,1.595,-1.2,1.69,.041,3.57,0xffca8a,2,1.71);
    box(-1.993,1.5,-1.19,.087,.44,2.67,ink);
    sign(at(-2.044,1.52,-1.186),a-s*PI*.5,2.43,index%2?1:4,0xffd79f,.403);
    for(let j=-2;j<=2;j++){
        box(-.49,1.112,-1.19+j*.635,.064,.857,.045,bronze);
        if(rand()<.73)crowd(k,at(-1.41,.637,-1.22+j*.493),a-s*PI*.43);
    }
    for(const t of [-2.75,.33]){
        box(-2.1,1.07,t,.068,.88,.067,iron);
        k.loop(at(-2.145,1.06,t),.119,.026,0xec5727,0,0,q.clone().multiply(Q(Z,PI/2)),18);
        k.add('pipe',at(-2.37,.712,t),V(.084,.159,.082),iron);
    }
    box(-.46,1.1,-1.229,.08,.75,.492,0x92d3e0,2,.59);
    spots.push([at(-1.86,.649,-1.21),gold,1.34]);
}
const slate=0x5b6570;
function lamp(k,p,a,side){
    const head=p.clone().add(V(0,1.19,0)),tip=head.clone().add(polar(a-side*PI/2,.35,.09));
    k.beam(p,head,.024,iron);k.beam(head,tip,.019,iron);
    k.beam(p,p.clone().add(V(0,.234,0)),.049,iron);
    k.box(tip,.31,.061,.135,slate,a);
    k.box(tip.clone().add(V(0,-.043,0)),.29,.033,.104,0xffd5a3,a,2,4.1);
    spots.push([p.clone().add(V(0,.013,0)),0xffae5b,1.29]);
}
function pools(scene){
    const geometry=new T.PlaneGeometry();
    const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:u,
        vertexShader:`varying vec2 st;varying vec3 col;void main(){
            col=instanceColor;st=uv*2.-1.;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
        }`,fragmentShader:`varying vec2 st;varying vec3 col;void main(){
            float r=dot(st,st);gl_FragColor=vec4(col,exp(-r*4.)*.22*(1.-smoothstep(.57,1.,r)));
        }`});
    const mesh=new T.InstancedMesh(geometry,mat,spots.length);
    spots.forEach(([p,c,r],i)=>{
        mesh.setMatrixAt(i,new T.Matrix4().compose(p,Q(X,-PI*.5),V(2*r,2*r,1)));mesh.setColorAt(i,color(c));
    });
    scene.add(mesh);
}
export function quays(blocks,world,updates){
    const k=new Kit(material);
    const skip=(z,r)=>piers.some(d=>abs(d-z)<r);
    for(let s of [-1,1]){
        for(let z=-71;z<71;z+=.76){
            const a=tangent(s,z),edge=(t,h)=>bank(s,t,.147,1.145+h);
            if(!skip(z+.38,3.37)){
                k.beam(edge(z,0),edge(z,.323),.018,iron);
                for(let y of [.127,.21,.314])k.beam(edge(z,y),edge(z+.76,y),y>.3?.022:.009,y>.3?cedar:steel);
                if(Math.floor(z)%4===0){
                    k.box(bank(s,z,-.066,.963),.063,.09,.32,0xffc179,a,2,1.84);
                    k.box(bank(s,z,-.057,.648),.113,.42,.41,ink,a);
                }
            }
            if(Math.floor(z*1.32)%7===0&&!skip(z,3.25)){
                lamp(k,bank(s,z,1.91),a,s);
                if(rand()<.66)bench(k,bank(s,z-.95,1.89),a+(s<0?PI:0));
            }
            if(rand()<.206&&!skip(z,3.25)){
                const p=bank(s,z,2.48);
                k.box(p,.88,.27,1.54,steel,a);
                k.box(p.clone().add(V(0,.143,0)),.81,.05,1.43,0x304c3a,a);
                for(let j of [-.56,-.28,.28,.56])tufts(bank(s,z+j,2.48,1.44),.277,leaf);
                arbor(k,p.clone().add(V(0,.168,0)),rand(.68,1.59),rand()<.15);
            }
            if(rand()<.27&&!skip(z,3.12))crowd(k,bank(s,z,rand(.45,1.62)),a+rand(0,TAU));
        }
        piers.forEach((z,i)=>marina(k,s,z,i));
        const markets=s>0?[-53,-36,2,22,41,58]:[-53,-19,7,24,60];
        markets.forEach((z,i)=>foodstall(k,s,z,i+(s>0?2:1)));
        // Groups take slightly different paths and walk at their own speed.
        for(let i=0;i<24;i++){
            const walker=new Kit(material),d=i%2?1:-1;
            const start=-65+i*5.33,offset=rand(.53,1.47),speed=rand(.214,.374);
            human(walker,V(0,0,0),0,rand(.87,1.04),.68);
            const group=walker.finish(world);
            updates.push(t=>{
                const z=start+d*speed*(t-27);
                group.position.copy(bank(s,z,offset+.081*sin(.76*t+i)));
                group.rotation.y=tangent(s,z)+(d>0?0:PI);
                group.position.y+=.009*(1.+sin(t*10+i));
            });
        }
    }
    pools(world);k.finish(blocks);
}
