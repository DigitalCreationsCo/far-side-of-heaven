import {variation} from './forms.js';
import {crowd} from './quays.js';
import {quarter,needles,special,plantRoom,sign} from './district.js';
import {arbor,tufts} from './canopy.js';
import {V,Kit,random as rand,pick,rot,polar,color,Q,X,Y,Z,TAU,PI,sin,cos,max,min,abs,sqrt,ice,gold,coral,ivory,steel,night,brass,glass} from './forms.js';
import {material} from './light.js';
import {river,width} from './tide.js';

const stone=0x8496ab, pale=0xc0cfda, blue=0x31597c;
const facadeColors=[0x23486b,0x367594,0x467b8a,0x224766,0x695765,0x396988,0x1b4859];
const glow=[gold,gold,ice,0x83bfff,0xff8154,0x7cf3e2,0xeff7ff];
const origin=()=>V(0,0,0);
const outer=z=>65*sqrt(max(0,1-(z/94)**2));
const bank=(z,side)=>river(z)+side*width(z);
const point=(p,x,y=0,z=0)=>V(p.x+x,p.y+y,p.z+z);
const cycle=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(TAU*i/n,i));
let k;

function tree(p,s=1,bloom=false){arbor(k,p,s,bloom)}
function lamp(p,scale=1){
    k.add('pipe',point(p,0,.57*scale),V(.032,1.14*scale,.032),steel);
    k.add('pipe',point(p,0,1.23*scale),V(.069,.31*scale,.069),gold,0,2,4.4);
    k.add('pipe',point(p,0,1.43*scale),V(.103,.06,.103),night);
}
function land(){
    for(const side of [-1,1]){
        for(const outerBand of [false,true]){
            let bankA=[],bankB=[];
            for(let i=0;i<=154;i++){
                const z=-77+i;
                const lo=outerBand?outer(z)+6.85:side*bank(z,side);
                const hi=outerBand?sqrt(98**2-z*z):outer(z);
                const round=1-.68*max(0,(abs(z)-69)/8)**2;
                const t=side*(hi+lo)*.5, half=(hi-lo)*.5*round;
                bankA.push(V(t-half,1.14,z));
                bankB.push(V(t+half,1.14,z));
            }
            k.strip(bankA,bankB,outerBand?0x455970:0x597087,4,0,0,(_,__,p)=>[p.x*.47,p.z*.47]);
            const border=[...bankA,...bankB.slice().reverse(),bankA[0]];
            const contour=y=>border.map(p=>V(p.x,y,p.z));
            k.strip(contour(-.25),contour(1.12),night);
            for(const [h,r,c,mode] of [[.18,.09,steel,0],[.44,.017,brass,0],[.93,.061,stone,0],[1.10,.059,ivory,0]])
                k.rail(contour(h),r,c,mode,mode?1.56:0);
            for(let i=0;i<border.length-1;i+=2){
                const p=border[i];
                k.box(point(p,0,-.43),.28,.95,.34,steel);
                if(i%6===0&&(outerBand||abs(p.x-bank(p.z,side))>3))lamp(p,.91);
            }
        }
        for(const z of [-62,-31,-12,16,52,69]){
            const x=bank(z,side);
            const a=Math.atan((bank(z+2,side)-bank(z-2,side))/4);
            let at=(u,y,v)=>V(u*side,y,v).applyQuaternion(rot(a)).add(V(x,0,z));
            k.box(at(-1.45,.42,0),3,.36,7,stone,a);
            for(let j=0;j<16;j++)k.box(at(-1.45,.618,(j-7.5)*.42),2.91,.03,.38,brass,a);
            for(let j of [-3,0,3]){
                k.add('pipe',at(-2.9,.45,j),V(.108,1.44,.108),night);
                k.add('pipe',at(-2.9,1.15,j),V(.118,.13,.118),gold,0,2,2.85);
            }
            k.box(at(-1.14,1.52,-1.2),1.47,.12,3.24,ivory,a);
            for(const u of [-1.76,-.56])for(const v of [-2.6,.2])k.box(at(u,1.06,v),.065,.95,.065,steel,a);
        }
    }
    // Canal-end neighborhoods, with the inlet and outlet left clear.
    for(let s of [-1,1]){
        for(let side of [-1,1]){
            const c=V(side*26,1.15,s*82);
            k.cyl(point(c,0,-.64),10.8,1.29,steel);
            k.cyl(point(c,0,-.19),10.95,.12,ivory);
            k.loop(point(c,0,-.31),10.9,.063,ice,2,1.91);
            for(let i=0;i<29;i++){
                const p=c.clone().add(polar(i*TAU/29+.045*sin(i*7),9.41+.49*cos(1.8*i),0));
                tree(p,rand(.7,1.38),i%7===0);
            }
            if(side>0)resort(c,s>0?9:16);
            else if(s<0)resort(c,12);
            else beacon(c);
        }
    }
}
function beacon(p){
    const at=(a,r,y=0)=>p.clone().add(polar(a,r,y));
    k.cyl(point(p,0,.45),6.3,.9,0x8a8580);
    for(let m=0;m<6;m++){
        const h=m*.141;
        k.cyl(point(p,0,h+.066),7.81-.269*m,.153,0x767979);
        k.loop(point(p,0,h+.118),7.806-.269*m,.026,m%2?brass:steel,0,0,undefined,96);
    }
    for(let i=0;i<96;i++){
        const a=TAU*i/96;
        k.box(at(a,8.44,.012),.026,.032,1.43,0x5f6c74,a);
        k.box(at(a,10.59,.191),.031,.387,.042,0x28404a,a);
        if(i%3===0)k.box(at(a,7.81,.129),.237,.05,.079,gold,a,2,1.62);
        if(i%4===0){
            k.box(at(a,5.54,1.18),.043,.174,.591,steel,a);
            k.box(at(a,5.54,1.294),.066,.061,.42,gold,a,2,2.71);
        }
    }
    for(let h of [.172,.348])k.loop(point(p,0,h),10.59,.021,brass,0,0,undefined,96);
    variation(69902,()=>{
        for(let i=0;i<42;i++){
            const a=TAU*i/42;
            if(i%4!==0){
                crowd(k,at(a+.024*sin(37*i),8.26+.32*sin(i*39)),a+PI);
                if(i%3===0)crowd(k,at(a+.038,8.47),a+PI-.46);
            }
            if(i%7===0)continue;
            const r=9.43+.29*sin(i*3.1);
            k.box(at(a,r,.097),1.269,.21,.696,night,a);
            k.box(at(a,r,.234),1.347,.074,.746,0x937050,a);
            for(let j=0;j<4;j++)tufts(at(a+j*.038-.057,r,.39+.11*cos(i*6+j)),.371,pick([0x476829,0x30623e,0x819541,0x486e42]));
        }
    });
    k.cyl(point(p,0,1),5.3,.37,night);
    k.loop(point(p,0,1.27),4.89,.09,gold,2,2.8);
    for(let i=0;i<15;i++){
        const a=TAU*i/15;
        const foot=at(a,3.4,1.17),end=at(a+.47,1.07,7.6);
        k.beam(foot,end,.155,0x929d9e);
        k.beam(at(a,3.68,1.19),at(a+.47,1.25,7.59),.061,brass);
        k.beam(foot,at(a+.85,1.14,7.53),.049,steel);
        k.box(at(a,3.4,1.386),.714,.49,.683,steel,a);
        for(let j=0;j<5;j++){
            let m=(j+1)/6;
            const axis=foot.clone().lerp(end,m);
            k.beam(axis.clone().add(polar(a+m*.48,-.18)),axis.clone().add(polar(a+m*.48,.31)),.059,brass);
        }
    }
    for(let j=0;j<5;j++){
        k.cyl(point(p,0,7.47+j*.196),1.41-.174*j,.159,j%2?brass:night);
        k.loop(point(p,0,7.56+j*.196),1.406-.174*j,.026,gold,2,1.74);
    }
    const q=point(p,0,11.5);
    k.ball(q,1.21,0xffc66e,2,3.1);
    for(let j=0;j<22;j++){
        const a=j*TAU/22, path=[];
        for(let i=0;i<=24;i++){
            const t=i*PI/24;
            path.push(q.clone().add(polar(a+.86*t,1.8*sin(t),2.47*cos(t))));
        }
        k.rail(path,.057,j%3?brass:ivory);
    }
    for(let j=0;j<9;j++){
        const t=(j+1)*PI/10;
        k.loop(point(q,0,2.72*cos(t)),1.96*sin(t),.027,0xffc761,2,2.43);
    }
    for(let j=0;j<80;j++){
        const a=j*TAU/80;
        k.box(p.clone().add(polar(a,5.6,1.14)),.084,.226,.816,brass,a);
        if(j%5===0)k.box(p.clone().add(polar(a,5.64,1.266)),.123,.038,.81,gold,a,2,1.52);
    }
    for(let i=0;i<3;i++){
        const axis=Q(Y,i*1.02).multiply(Q(X,1.34-i*.46));
        k.loop(q,5.3+i*.7,.146,brass,0,0,axis);
        k.loop(q,5.013+i*.7,.062,steel,0,0,axis);
        for(let j=0;j<84;j++){
            const aim=(r,a)=>polar(a,r+i*.7).applyQuaternion(axis).add(q);
            k.beam(aim(5.013,TAU*j/84),aim(5.38,TAU*(j+.5)/84),.036,ivory);
            if(j%7===0)k.ball(aim(5.38,TAU*(j+.5)/84),.109,gold,2,2.24);
        }
        k.loop(q,5.46+i*.7,.041,ice,2,1.81,axis);
    }
}
function resort(p,h){
    k.cyl(point(p,0,h*.5),6.4,h,blue,0,1,rand(0,900),.85);
    for(let j=0;j<=h;j+=1.48){
        k.cyl(point(p,.44*sin(.5*j),j),6.98,.18,ivory);
        k.loop(point(p,.44*sin(.5*j),j-.14),6.88,.053,gold,2,1.6,undefined,36);
    }
    k.cyl(point(p,0,h),6.65,.38,0x397d66);
    k.cyl(point(p,0,h+.23),3.4,.35,0x4cd9ed,0,5);
    for(let i=0;i<14;i++)tree(p.clone().add(polar(i*TAU/14,5.45,h+.18)),.69);
}

function block(p,w,d,h){
    quarter(k,p,w,d,h,Math.floor(rand(0,4)));
}

const reserved=[...special,
    [-27,-5,13.7],[-18,48,13.6],[32,11,12.9],[21,-46,14.4],
    [-44,24,8.1],[-38,-42,9.7],[46,-26,9.6],[34,56,8.7],
    [-65,10,6.8],[70,-10,6.5]
];
function neighborhoods(){
    for(let side of [-1,1]){
        for(let z of [-72,-64.1,-56.2,-48.3,-40.4,-32.5,-14.9,-7.1,.7,8.5,16.3,24.1,38,45.8,53.6,61.4,69.2]){
            for(let x=6;x<94;x+=7.81){
                const px=x*side, pz=z+rand(-.47,.47);
                const edge=outer(pz);
                if(abs(pz-31)<4.35||abs(pz+22)<4.35)continue;
                const outerBand=x>edge;
                if(outerBand ? x<edge+10.21||x>sqrt(96**2-pz*pz)-3.9 :
                    x>edge-3.8 || x<side*bank(pz,side)+6.27)continue;
                if(reserved.some(([a,b,r])=>Math.hypot(px-a,pz-b)<r+3.25))continue;
                const p=V(px,1.16,pz);
                let dist=sqrt((px*.81)**2+(pz+9)**2);
                let high=max(0,1-dist/72);
                if(outerBand)high=0;
                const w=rand(4.96,7.12),d=rand(4.77,7.1);
                const h=rand(4.2,13.8)+high*rand(9,43);
                if(rand()<.061){
                    k.box(point(p,0,.1),7.12,.18,6.9,0x387568);
                    for(let j=0;j<14;j++)tree(point(p,rand(-3,3),.21,rand(-3,3)),rand(.9,2.2),j%6===0);
                    continue;
                }
                if(rand()<(outerBand?.56:.18)){
                    for(let j of [-1,1]){
                        block(point(p,j*1.88,0,0),3.02,d,rand(.64,1.12)*h);
                    }
                }else block(p,w,d,h,h>14);
                for(let j=0;j<4;j++){
                    tree(point(p,rand(-3.41,3.41),0,3.98),rand(.55,1.3),rand()<.13);
                }
                if(rand()<.53)lamp(point(p,3.78,0,3.7));
            }
        }
    }
}

// Elliptical cross sections twist, taper and offset independently along the building.
function spire(p,h,r,twist,style=0){
    const count=style===0?48:26, n=style===0?28:18, id=rand(1,297);
    const tint=style===0?0x387495:pick(facadeColors), light=style===0?ice:pick(glow);
    const shell=(t,a,offset=0)=>{
        const taper=style===0?1-.70*t+.12*cos(t*PI*2):.98-.31*t+.14*sin(4.5*t);
        let f=(r*taper+offset)*(1+.068*cos(3*a));
        const v=V(sin(a)*f,t*h,cos(a)*f*(style===2?.71:.88)).applyQuaternion(rot(t*twist));
        return v.add(p).add(V(sin(t*PI)*r*.16,0,0));
    };
    let row=cycle(count,a=>shell(0,a)),last=0;
    for(let j=1;j<=n;j++){
        let t=j/n;
        const next=cycle(count,a=>shell(t,a));
        k.strip(row,next,tint,1,id,.844,(i,upper,p)=>[i/count*TAU*r*.84,p.y]);
        if(j%3===0||j===n){
            k.rail(cycle(count,a=>shell(t,a,.085)),style===0?.16:.122,ivory);
            k.rail(cycle(count,a=>shell(t-.0035,a,.064)),.042,light,2,1.77);
        }
        row=next;last=t;
    }
    k.strip(row,cycle(count,()=>point(p,0,h)),pale);
    const fins=style===0?12:8;
    for(let i=0;i<fins;i++){
        const a=TAU*i/fins;
        const ribbon=[],edge=[],lit=[];
        for(let j=0;j<=n;j++){
            const t=j/n;
            const off=(i%3===0?.64:.15)+.09*sin(t*PI);
            ribbon.push(shell(t,a,off));
            edge.push(shell(t,a+(i%3===0?.113:.044),off));
            lit.push(shell(t,a-.029,off+.066));
        }
        k.strip(ribbon,edge,i%3===0?ivory:pale);
        k.rail(ribbon,i%3===0?.16:.085,ivory);
        if(i%3===0)k.rail(lit,.065,light,2,2.34);
    }
    if(style===0){
        for(let j=0;j<3;j++){
            const a=TAU*j/3;
            const arm=[];
            for(let i=0;i<=36;i++){
                const f=i/36;
                const v=shell(.57+.43*f,a+f*.87,1.35+1.8*sin(PI*f));
                v.y+=f**5*1.02;
                arm.push(v);
            }
            k.rail(arm,.217,ivory);
            const out=arm.map((v,i)=>v.clone().add(polar(a+i*.87/36,.63-i*.008)));
            k.rail(out,.103,brass);
            for(let z=0;z<36;z++){
                k.beam(out[z],arm[z+1],.058,steel);
                k.beam(out[z+1],arm[z],.037,ivory);
                if(z%3===0)k.ball(out[z],.089,gold,2,2.46);
            }
            const tip=arm.at(-1);
            const lock=point(p,0,h+1.08);
            const b=lock.clone().lerp(tip,.51).add(V(0,-.42,0));
            k.beam(tip,b,.172,steel);
            k.beam(b,lock,.184,steel);
            k.beam(out.at(-1),lock,.086,brass);
            k.beam(out.at(-1),arm.at(-2),.069,steel);
            k.ball(tip,.268,brass);
            k.ball(point(tip,0,.24),.112,gold,2,2.53);
            k.cyl(point(tip,0,-.135),.283,.178,night);
        }
        // The observatory is suspended between three white buttresses.
        for(let [j,rr] of [[.64,7.55],[.83,6.42],[.907,5.25]]){
            const c=point(p,0,h*j);
            k.cyl(c,rr,1.82,blue,0,1,18,.858);
            k.cyl(point(c,0,-.95),rr+.24,.36,ivory);
            k.cyl(point(c,0,1.01),rr+.19,.31,ivory);
            k.loop(point(c,0,.67),rr+.07,.053,gold,2,2.22);
        }
        const top=point(p,0,h+3.6);
        for(let i=0;i<2;i++){
            const axis=Q(X,.36+i*.13).multiply(Q(Z,.36-i*.79));
            const r=10.2+i*1.18;
            k.loop(top,r,.172,brass,0,0,axis,120);
            k.loop(top,r+.19,.061,gold,2,2.64,axis,144);
            k.loop(top,r-.48,.076,ivory,0,0,axis,144);
            k.loop(top,r+.61,.063,steel,0,0,axis,144);
            for(let j=0;j<144;j++){
                const a=TAU*j/144;
                const edge=(f,delta=0,h=0)=>polar(a+delta,f,h).applyQuaternion(axis).add(top);
                k.beam(edge(r+.57),edge(r-.46,.033),.038,brass);
                k.beam(edge(r+.57),edge(r+.18,.008),.024,pale);
                const angle=axis.clone().multiply(rot(a));
                k.box(edge(r-.376,0,.12),.091,.19,j%6?.317:.69,j%6?steel:ivory,angle);
                if(j%6===0){
                    k.box(edge(r+.46,0,.092),.315,.248,.7,night,angle);
                    k.box(edge(r+.46,0,.229),.206,.046,.498,0xffca89,angle,2,2.03);
                    k.ball(edge(r+.786,0,.138),.117,ice,2,3.54);
                }
            }
            for(let j=0;j<24;j++){
                const a=TAU*j/24;
                k.beam(polar(a,r-.48).applyQuaternion(axis).add(top),polar(a,r+.48).applyQuaternion(axis).add(top),.069,ivory);
            }
        }
        k.beam(point(p,0,h-.3),point(p,0,h+16),.22,ivory);
        k.beam(point(p,0,h+5),point(p,0,h+15),.179,ice,2,2.42);
        for(let m=0;m<13;m++){
            const radius=2.47*Math.exp(-m*.166)+.26;
            k.cyl(point(p,0,h+.276+m*.736),radius,.22,m%3===0?brass:steel);
            if(m%3===0)k.loop(point(p,0,h+.43+m*.736),radius+.033,.045,ice,2,1.76);
        }
        for(let m=0;m<12;m++){
            const a=TAU*m/12;
            const anchor=p.clone().add(polar(a,2.72,h+.1));
            const fin=p.clone().add(polar(a,.59,h+9.83));
            k.beam(anchor,fin,.076,m%2?ivory:brass);
            k.ball(fin,.103,0xff7345,2,3.46);
        }
        k.ball(point(p,0,h+16),.32,coral,2,6);
    }else{
        const top=point(p,0,h);
        plantRoom(k,top,r*.81,r*.81,h);
        if(style===1)k.loop(point(top,0,.6),r*.73,.11,light,2,2.9);
    }
}

function gardens(p){
    k.cyl(point(p,0,18.15),5.95,36.3,glass,0,1,49,.86);
    for(let j=0;j<8;j++){
        const y=2.8+j*4.67, a=j*.84;
        const r=9.2-.38*j;
        let cen=p.clone().add(polar(a,2.0,y));
        k.cyl(cen,r,.57,ivory);
        k.cyl(point(cen,0,.28),r-.18,.23,0x327b63);
        k.loop(point(cen,0,-.38),r-.06,.041,gold,2,2.1);
        for(let m=0;m<3;m++)k.loop(point(cen,0,.1-m*.12),r+.025,.031,m===1?brass:steel,0,0,undefined,88);
        for(let i=0;i<80;i++){
            let b=i*TAU/80;
            k.box(cen.clone().add(polar(b,r*.812,-1.42)),.041,1.67,.14,i%4?brass:ivory,b);
            if(i%3===0)k.beam(cen.clone().add(polar(b,r*.81,-.336)),cen.clone().add(polar(b,r-.18,-.336)),.042,steel);
        }
        k.cyl(point(cen,0,-1.22),r*.81,1.79,blue,0,1,65+j,1.23);
        for(let i=0;i<26;i++){
            const pos=cen.clone().add(polar(i*TAU/26,r-.79,.35));
            for(let b=0;b<4;b++){
                const a=(i+b/4)*TAU/26,leaf=pick([0x639343,0x396652,0x2d6941,0x8f924b]);
                if(Math.hypot(pos.x-p.x,pos.z-p.z)>5.28||j===7)
                    tufts(cen.clone().add(polar(a,r-.33,.56)),rand(.29,.56),leaf,3);
                if(rand()<.48){
                    const len=rand(.24,1.18);
                    for(let m=0;m<len;m+=.23)tufts(cen.clone().add(polar(a+m*.018,r+.05,.47-m)),.26-.054*m,leaf,2);
                }
            }
            if(Math.hypot(pos.x-p.x,pos.z-p.z)>6||j===7)tree(pos,rand(.74,1.63),rand()<.11);
        }
        for(let i=0;i<10;i++){
            let theta=i*TAU/10;
            k.beam(cen.clone().add(polar(theta,r-.5,-.21)),cen.clone().add(polar(theta,r*.62,-2.14)),.093,ivory);
        }
    }
    k.add('ball',point(p,0,36.4),V(4.8,3.36,4.8),0x63bcd1,0,5);
    for(let i=0;i<12;i++){
        const a=TAU*i/12;
        const arc=[];
        for(let j=0;j<=16;j++){
            const t=PI/2*j/16;
            arc.push(p.clone().add(polar(a,4.86*cos(t),36.41+3.39*sin(t))));
        }
        k.rail(arc,.075,ivory);
    }
}

function pavilion(p,dome){
    const r=dome?12.1:11.6;
    k.cyl(point(p,0,.48),r,1.,pale);
    k.cyl(point(p,0,1.94),r*.91,2.1,blue,0,1,355,.84);
    k.loop(point(p,0,2.91),r*.92,.042,gold,2,1.94);
    const center=point(p,0,3.04);
    for(let j=0;j<120;j++){
        const a=j*TAU/120;
        const at=(radius,y)=>p.clone().add(polar(a,radius,y));
        k.box(at(r*.911,1.89),.052,1.84,.134,j%3?brass:ivory,a);
        k.box(at(r-.04,.5),.044,.98,.158,steel,a);
        if(j%3===0){
            k.box(at(r*.921,2.69),.16,.258,.155,gold,a,2,1.17);
            k.beam(at(r*.921,2.91),at(r-.07,2.26),.041,steel);
        }
        if(j%2===0)k.box(at(r-.064,1.142),.029,.298,.037,steel,a);
    }
    for(let h of [.24,.46,.83,1.29])k.loop(point(p,0,h),r-.042,.031,h===1.29?brass:steel,0,0,undefined,112);
    for(let j=0;j<5;j++)k.loop(point(p,0,2.98+j*.044),r*.92+j*.11,.025,j%2?brass:steel,0,0,undefined,112);
    const heading=dome?-1.48:1.23;
    const placa=p.clone().add(polar(heading,r*.934,2.25));
    k.box(placa,5.6,1.24,.25,night,heading);
    sign(placa.clone().add(polar(heading,.14)),heading,5.33,dome?4:2,0xffcf92,1.108);

    if(dome){
        const node=(i,j)=>center.clone().add(polar((i+j*.5)*TAU/24,10.68*cos(PI*j/16),10.48*sin(PI*j/16)));
        for(let j=0;j<8;j++)for(let i=0;i<24;i++){
            let a=node(i,j);
            k.beam(a,node(i+1,j),.054,0x7c8c99);
            k.beam(a,node(i,j+1),.057,0x8799a4);
            k.beam(a,node(i-1,j+1),.057,0x8799a4);
            k.ball(a,.073,brass);
            if(i%3===0&&j%2===1)k.ball(a,.085,0x8ac9cd,2,1.13);
        }
    }else{
        k.cyl(point(center,0,2.2),5.19,4.42,blue,0,1,64,1.49);
        k.add('ball',point(center,0,4.31),V(5.16,3.69,5.16),0xb28c62,0,5);
        // Folded porcelain roofs curl up like open sails.
        for(let j=0;j<11;j++){
            let a=j*TAU/11;
            const sail=(t,s)=>{
                const rad=2.1+9.52*t-1.5*s*s*t;
                const h=(.87+.20*cos(2*a))*(1.47+9.85*t*t+2.1*sin(PI*t))*(1-s*s*.52);
                return center.clone().add(polar(a+.35*s+.31*t,rad,h));
            };
            for(let m=-5;m<5;m++){
                const a=[],b=[];
                for(let i=0;i<=16;i++){
                    a.push(sail(i/16,m/5));b.push(sail(i/16,(m+1)/5));
                }
                k.strip(a,b,m===-5?brass:ivory,8,j,.0,(i,up)=>[i/16,(m+5+(up?1:0))*.1]);
                k.rail(a,.024,m===-5?brass:0x8399a8);
                if(m%2===0){
                    const rib=a.map(v=>point(v,0,-.124));
                    k.rail(rib,.036,brass);
                    for(let i=1;i<=16;i+=2)k.beam(rib[i-1],a[i],.016,steel);
                }
                if(m===-5||m===0)k.rail(a,.049,m?gold:ivory,m?2:0,1.66);
            }
            const line=[];
            for(let u=-8;u<=8;u++)line.push(sail(1,u/8));
            k.rail(line,.089,pale);
            for(let i=1;i<12;i++){
                let seams=[];
                for(let v=-10;v<=10;v++)seams.push(sail(i/12,v/10));
                k.rail(seams,.018,i%4===0?brass:0x8299aa);
            }
        }
    }
    for(let i=0;i<28;i++){
        const a=i*TAU/28;
        const v=p.clone().add(polar(a,r-.49,1.02));
        if(i%4===0)lamp(v);else tree(v,.67,i%3===0);
    }
}
export function city(blocks){
    k=new Kit(material);
    land();needles(k);neighborhoods();k.finish(blocks);
    k=new Kit(material);
    const base=(x,z)=>V(x,1.16,z);
    spire(base(-27,-5),71,8.32,1.73,0);
    spire(base(-44,24),38,5.14,-1.18,2);
    spire(base(-38,-42),51,6.13,-1.05,1);
    spire(base(46,-26),56,6.33,1.35,2);
    spire(base(34,56),32,5.69,-.94,1);
    gardens(base(32,11));
    pavilion(base(-18,48),false);
    pavilion(base(21,-46),true);
    for(const [x,z,r] of reserved){
        if(abs(x)>60||r<7)continue;
        for(let i=0;i<36;i++){
            const a=i*TAU/36, p=base(x,z).add(polar(a,r-.62,.09));
            const dist=(p.x-river(p.z))*Math.sign(x);
            if(dist<width(p.z)+2.8||abs(p.x)>outer(p.z)-.5)continue;
            if(i%5===0)lamp(p);else tree(p,rand(.91,1.61),i%4===0);
        }
    }
    k.finish(blocks);
}
