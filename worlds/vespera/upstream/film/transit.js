import {sign} from './district.js';
import * as T from './vendor/three.module.js';
import {Kit,V,ice,ivory,gold,steel,glass,night,coral,brass,PI,TAU,cos,sin,abs,sqrt,polar,rot,color,random as rand} from './forms.js';
import {material} from './light.js';
import {river} from './tide.js';

const white=0xf1f6fc;
const pos=(p,x,y,z)=>V(x,y,z).add(p);
const up=V(0,1,0);

function viaduct(k,z,y,L,high){
    const o=river(z);
    // Cross braces and paired guideways over the central channel.
    k.box(V(0,y-.41,z),2*L,.57,3.24,steel);
    k.box(V(0,y-.76,z),2*L,.22,2.6,night);
    for(let i=-Math.floor(L/1.1);i<Math.floor(L/1.1);i++){
        const x=i*1.1;
        k.box(V(x,y-.923,z),.087,.14,3.23,0x5d707e);
        for(let s of [-1,1]){
            k.beam(V(x,y-.912,z+1.49*s),V(x+1.1,y-.913,z),.032,0x748e9d);
            k.beam(V(x,y-.281,z+1.77*s),V(x+.56,y-.83,z+1.5*s),.045,steel);
            k.beam(V(x+.56,y-.83,z+1.5*s),V(x+1.1,y-.281,z+1.77*s),.045,steel);
            k.box(V(x,y+.105,z+1.415*s),.043,.53,.047,steel);
            if(i%2===0)k.box(V(x,y-.978,z+1.47*s),.43,.028,.101,0xffc089,0,2,1.84);
        }
    }
    for(let j of [-1,1]){
        k.box(V(0,y+.345,z+1.42*j),2*L,.047,.065,steel);
        k.box(V(0,y+.227,z+1.42*j),2*L,.023,.024,steel);
        k.box(V(0,y-.97,z+.59*j),2*L,.09,.102,brass);
        if(high){
            const p=V(o+j*9.9,y-.283,z+1.907);
            k.box(p,4.64,.934,.187,night);
            k.box(pos(p,0,.471,.03),4.71,.05,.19,brass);
            sign(pos(p,0,0,.109),0,4.34,12,0xffc47e,.79);
        }
    }
    for(let sign of [-1,1]){
        const rail=z+sign*1.58;
        k.box(V(0,y-.14,rail),L*2,.39,.27,ivory);
        k.box(V(0,y-.26,rail+sign*.151),L*2,.025,.041,0x96c6cd,0,2,1.03);
        k.box(V(0,y-.045,z+sign*.694),L*2,.26,.34,night);
        k.box(V(0,y+.096,z+sign*.693),L*2,.021,.194,brass,0,0,.83);
        for(let x=-L;x<=L;x+=1.4){
            k.box(V(x,y-.12,rail+sign*.18),.044,.47,.054,steel);
            k.box(V(x,y-.83,z+sign*.89),1.02,.08,.098,x%4<2?ivory:ice,0,2,1.3);
        }
        for(let i=0;i<6;i++){
            const x=o+sign*((high?14:15)+i*13);
            if(abs(x)>L-2)continue;
            const p=V(x,0,z);
            k.cyl(pos(p,0,.76,0),1.24,1.52,steel);
            k.cyl(pos(p,0,1.56,0),1.06,.12,ice,0,2,2.3);
            k.cyl(pos(p,0,y*.44,0),.64,y*.86,ivory);
            for(let s of [-1,1]){
                k.beam(pos(p,0,y*.5,0),pos(p,2.39*s,y-.79,0),.29,ivory);
                k.beam(pos(p,0,y*.61,0),pos(p,0,y-.69,s*1.34),.196,steel);
                k.box(pos(p,.62*s,y*.38,0),.07,y*.28,.12,ice,0,2,2.4);
            }
        }
        if(high){
            const arch=(t,b=0)=>V(o+16.7*cos(t),y-.62+11.52*sin(t)+b,z+sign*(1.69+2.69*sin(t)**2));
            let a=[],b=[],c=[];
            for(let i=0;i<=64;i++){
                const t=PI*i/64;
                a.push(arch(t));b.push(arch(t,.34));c.push(arch(t,.59));
                if(i>2&&i<62&&i%2===0){
                    let v=arch(t);
                    k.beam(v,V(v.x*.91+o*.09,y+.02,rail),.037,ivory);
                    k.ball(v,.093,gold,2,2.89);
                }
            }
            k.rail(a,.201,ivory);k.rail(b,.052,gold,2,2.24);k.rail(c,.122,ivory);
            for(let i=0;i<64;i++){
                k.beam(a[i],c[i+1],.046,steel);
                k.beam(c[i],a[i+1],.038,brass);
                if(i%4===0)k.beam(c[i],a[i],.068,night);
            }
            for(let t=.34;t<PI-.33;t+=.12){
                const p=arch(t);
                k.beam(p,V(p.x,p.y,z),.087,steel);
            }
            const bottom=[];
            for(let i=0;i<=48;i++){
                const t=PI*i/48;
                bottom.push(V(o+14*cos(t),1+(y-2)*sin(t)**.65,rail));
            }
            k.rail(bottom,.259,ivory);
            k.rail(bottom.map(p=>pos(p,0,.43,0)),.105,steel);
            for(let j=2;j<46;j++){
                const P=bottom[j],E=bottom[j+1];
                k.beam(P,pos(E,0,.45,0),.058,brass);
                if(j%2===0){
                    k.beam(pos(P,0,.13,0),V(P.x,y-.64,P.z),.071,steel);
                    k.box(pos(P,0,-.271,.13),.113,.1,.227,steel);
                }
            }
            k.rail(bottom.map(p=>pos(p,0,-.264,0)),.029,ice,2,1.89);
        }
        for(const x of [sign*(L-5.1),sign*49]){
            const v=V(x,y,z);
            k.box(pos(v,0,-.57,0),9.13,.64,5.83,ivory);
            for(let s of [-1,1]){
                k.box(pos(v,0,.23,s*2.22),8.83,.21,1.46,steel);
                for(let j=-3;j<=3;j+=1.5)k.box(pos(v,j,1.19,s*2.68),.11,2.47,.12,ivory);
                k.box(pos(v,0,2.38,s*2.73),8.8,.096,.1,gold,0,2,2.28);
            }
            k.box(pos(v,0,2.66,0),9.1,.32,5.98,pale);
            k.box(pos(v,0,2.91,0),8.65,.21,3.14,glass);
            for(let j=-3.9;j<=4;j+=.53)k.box(pos(v,j,3,0),.068,.093,3.6,steel);
        }
    }
}
const pale=0xb5c9d9;
function trainModel(c){
    const k=new Kit(material);
    const b=(x,y,z,w,h,d,col,m=0,v=0)=>k.box(V(x,y,z),w,h,d,col,0,m,v);
    let index=c;
    const noise=()=>{index=(Math.imul(index,1664525)+1013904223)>>>0;return index/4294967296};
    for(let j=-2;j<=2;j++){
        const x=4.22*j;
        b(x,.653,0,4.11,.91,1.138,ivory);
        b(x,.956,0,4.051,.482,1.154,night);
        b(x,1.213,0,4.04,.145,1.091,white);
        b(x,1.325,0,2.64,.104,.82,steel);
        b(x,.231,0,3.77,.205,.91,night);
        b(x,.135,0,3.72,.138,.54,steel);
        if(j!==2)b(x+2.11,.73,0,.24,.94,.956,0x222730);
        for(let i=-8;i<=8;i++)b(x+i*.14,1.388,0,.051,.019,.714,pale);
        for(const s of [-1,1]){
            b(x,.565,s*.577,4.1,.099,.047,c);
            b(x,.423,s*.578,4.05,.021,.048,c,2,1.21);
            b(x,.733,s*.589,4.03,.035,.052,steel);
            b(x,1.164,s*.586,4.03,.027,.046,brass);
            for(let i=-4;i<=4;i++){
                const dx=x+i*.426;
                const light=.21+noise()*.35;
                b(dx,.951,s*.589,.372,.301,.028,i%4===0?0xe8b783:0x8ab4ce,2,light);
                b(dx,.811,s*.604,.36,.045,.012,0x244253);
                b(dx,1.077,s*.604,.36,.012,.012,0xffedd8,2,.59+noise()*.24);
                b(dx,.943,s*.607,.022,.32,.025,pale);
                const skip=noise()<.21;
                for(let q of [-1,1]){
                    if(skip||noise()<.34)continue;
                    const x1=dx+(.067+.029*noise())*q;
                    const top=.882+noise()*.129;
                    const tint=[0x534e4c,0x21405b,0x472a29,0x48505e,0x2b4754][Math.floor(noise()*5)];
                    k.add('gem',V(x1,(top+.808)*.5,s*.616),V(.035+noise()*.026,(top-.79)*.59,.016),tint);
                    k.add('gem',V(x1+noise()*.016-.008,top+.023,s*.619),V(.023+noise()*.009,.035,.017),noise()<.5?0x443f39:night);
                }
                b(dx,.947,s*.625,.304,.006,.011,0x5d7483);
            }
            for(let d of [-1,1]){
                const xx=x+d*1.398;
                b(xx,.79,.618*s,.414,.883,.04,steel);
                b(xx,.786,.645*s,.368,.823,.027,ivory);
                b(xx,.948,.665*s,.269,.271,.029,0x233f52);
                b(xx,.769,.68*s,.023,.812,.019,0x354455);
                b(xx,.266,.506*s,.622,.214,.132,0x364351);
                b(xx,.275,.585*s,.489,.023,.041,brass);
                b(xx,.324,.597*s,.082,.044,.037,gold,2,1.52);
            }
        }
        if(abs(j)===2){
            const d=j/2;
            k.add('ball',V(x+d*1.97,.733,0),V(1.37,.529,.581),0x97a9b3);
            k.add('ball',V(x+d*2.23,.908,0),V(1.04,.335,.577),glass,0,5);
            k.add('ball',V(x+d*2.3,.52,0),V(1.075,.096,.446),0x526574);
            k.add('ball',V(x+d*2.08,.691,0),V(1.274,.103,.601),c);
            k.add('ball',V(x+d*2.04,.316,0),V(1.078,.113,.496),night);
            for(let i=-2;i<=2;i++){
                const z=i*.174;
                k.beam(V(x+d*(3.254-.39*abs(z)),.81,z),V(x+d*(2.86-.49*abs(z)),1.168,z*.92),.017,steel);
            }
            for(let s of [-1,1]){
                k.beam(V(x+d*3.3,.69,s*.112),V(x+d*3.17,.724,s*.307),.047,d>0?white:coral,2,3.56);
                k.beam(V(x+d*2.87,1.156,.27*s),V(x+d*3.30,.769,.17*s),.024,steel);
            }
        }
    }
    return k.finish();
}
export function railways(blocks,world,updates){
    const k=new Kit(material);
    for(const [z,y,l,high] of [[31,10.55,88,true],[-22,7.2,91,false]]){
        viaduct(k,z,y,l,high);
        for(let s of [-1,1]){
            const train=trainModel(s>0?ice:coral);
            world.add(train);
            const phase=(high?20.94:30.1)+(s===1?0:5.27);
            updates.push(t=>train.position.set(s*(l-13)*sin((t-phase)*.117)+s*3.2,y,z+s*.694));
        }
    }
    // Longitudinal light rail follows the two outer waterways.
    for(let s of [-1,1]){
        const at=(z,y=4.71)=>V(s*(65*sqrt(1-(z/94)**2)+3.45),y,z);
        const arc=[];
        for(let z=-74;z<=74;z++){
            const p=at(z);
            arc.push(p);
            if(z%9===0&&abs(z-31)>3){
                k.cyl(at(z,2.26),.37,4.51,steel);
                k.cyl(at(z,.58),.68,1.16,ivory);
                k.cyl(at(z,4.05),.62,.26,gold,0,2,1.9);
            }
        }
        k.rail(arc,.36,steel);
        for(let m of [-1,1])k.rail(arc.map(p=>pos(p,m*.32,0,0)),.071,ice,2,2.84);
        for(let j=-2;j<=2;j++){
            const pod=new Kit(material);
            pod.add('ball',V(0,.87,0),V(.68,.68,2.36),ivory);
            pod.add('ball',V(0,1.03,0),V(.698,.42,2.09),glass);
            for(let e of [-1,1])pod.box(V(e*.675,1.04,0),.04,.106,2.27,gold,0,2,2.3);
            const mesh=pod.finish(world);
            updates.push(t=>{
                const z=64*sin(t*.086+1.36*s)+j*3.98;
                mesh.position.copy(at(z));mesh.lookAt(at(z+.42));
            });
        }
    }
    k.finish(blocks);
}
