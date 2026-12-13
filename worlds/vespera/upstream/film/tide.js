import {sign} from './district.js';
import * as T from './vendor/three.module.js';
import {V,Kit,polar,random as ran,pick,TAU,cos,sin,sqrt,max,min,color,night,steel,ice,gold,brass,rot,Y,ivory} from './forms.js';
import {u,math,material,reliefImage} from './light.js';

const R=104;
// Coastal survey shared by the water fan, the rock apron, the spillways and their spray.
function coast(a){
    const cape=(center,breadth)=>Math.exp((cos(a-center)-1)/(breadth*breadth));
    return 102.8+2.1*sin(5*a+.8)+1.09*sin(11*a+.11)+.73*cos(19*a)
        +24.*cape(1.24,.21)+15.*cape(2.71,.16)+21.*cape(-1.29,.185)
        +12.*cape(-.812,.132)+6.4*cape(.568,.113)+14.*cape(-2.39,.27);
}
export const river=z=>9*sin((z+2)*.049);
export const width=z=>10.8+1.9*cos(.095*z)+.005*max(0,Math.abs(z)-47)**2;
const falls=[[-.38,4.8,36],[-.319,11.4,67],[-.229,1.14,28],[.082,2.75,42],[.19,21.5,79],[.31,1.36,54],[.47,4.31,39],[.95,6.78,54],[1.24,2.4,39],
    [1.43,1.44,28],[1.86,16.22,67],[2.59,5.84,48],[2.96,20,82],[3.19,3.1,47],[3.3,1.82,38],[3.72,6.79,43],
    [4.48,13,59],[4.69,2.11,28],[5.15,5,45],[5.46,18.94,73],[5.82,2.26,40]];
export function foundation(blocks){
    const k=new Kit(material);
    // Wrap sampled cliff relief around a hanging, undercut bedrock shelf.
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(reliefImage,0,0,1024,1024);
    const data=ctx.getImageData(0,0,1024,1024).data;
    const sample=(u,v)=>data[4*((Math.floor(u*1024)&1023)+1024*(Math.floor(-v*1024)&1023))]/255;
    const n=1152,depth=78,pos=[],ix=[];
    const bed=(a,v)=>{
        const t=.5+.5*cos(a*19+cos(a*8));
        let y=-.29-v*(62+8.5*sin(5*a)+4.8*t+6.7*sin(11*a)+5.1*sin(3*a+1));
        const detail=sample(a*29/TAU,y*.048)-.5;
        const broken=4.8*sin(a*15+1.3*v)+3.2*cos(a*26)+3.1*sin(51*a-3*v)+1.7*sin(113*a);
        const rib=sample(a*13/TAU,y*.018)-.5;
        const lip=coast(a);
        const r=min(lip-1.23+v*4,102.5+(lip-R)*(1.-v**1.5)-85*v**1.54+Math.min(1,v*5.8)*(broken+rib*18+7.1*sin(4*a+v))+detail*(3.3+v*7.2));
        return polar(a,r,y);
    };
    for(let i=0;i<=n;i++){
        for(let j=0;j<=depth;j++){
            pos.push(...bed(i*TAU/n,j/depth).toArray());
            let t=i*(depth+1)+j;
            if(i<n&&j<depth)ix.push(t,t+1,t+depth+1,t+depth+1,t+1,t+depth+2);
        }
    }
    const cliff=new T.BufferGeometry();
    cliff.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    const info=new Float32Array(pos.length);
    for(let i=0;i<info.length;i+=3)info[i]=3;
    cliff.setAttribute('info',new T.BufferAttribute(info,3));
    cliff.setAttribute('tint',new T.BufferAttribute(new Float32Array(pos.length).fill(1),3));
    cliff.setIndex(ix);cliff.computeVertexNormals();
    blocks.add(new T.Mesh(cliff,material));
    for(let i=0;i<1300;i++){
        let a=ran(0,TAU),q=ran(.19,.99),p=bed(a,q);
        const d=ran(.36,2.17),len=ran(1.22,4.96);
        if(Math.hypot(p.x,p.z)>coast(a)-5)p.multiplyScalar(.91);
        k.add('gem',p,V(d,len,d*1.7),night,rot(a),3);
        if(i%6===0){
            const f=ran(.12,.72);
            k.add('stone',p.clone().add(polar(a,ran(3,12),-len-ran(2.3,9))),V(f,f*1.32,f),steel,rot(a*8),3);
        }
    }
    // Buttresses break the horizon of the shelf. The teeth are cut across
    // the radial rings, with major spurs and small neighboring scree spires.
    for(let i=0;i<94;i++){
        const a=i*TAU/94+.018*sin(i*12.01);
        const spur=.5+.5*sin(a*9+1.67*sin(a*5));
        const foot=bed(a,.52+.108*sin(i*3.442));
        const r=Math.hypot(foot.x,foot.z)-7.54;
        const len=12+spur*spur*16+6.21*sin(i*.37);
        const topY=min(foot.y+len*.76,-4.-len*.28);
        for(let j=0;j<5;j++){
            const scale=1-j*.135;
            const base=polar(a+.026*j,r+j*1.8,topY-len*.86);
            const high=len*scale;
            const lo=[],hi=[],mid=[];
            for(let m=0;m<=9;m++){
                const t=m*TAU/9;
                const rad=2.2*scale*(1+.28*cos(3*t+i))*(1.56+spur);
                hi.push(base.clone().add(polar(t,rad*1.24,high*1.14)));
                mid.push(base.clone().add(polar(t+.16,rad,high*.12)));
                lo.push(base.clone().add(polar(t+.06,rad*.31,-high*(.72+.17*cos(t)))));
            }
            k.strip(lo,mid,steel,3,0,0,null,false);k.strip(mid,hi,steel,3,0,0,null,false);
            k.strip(lo,lo.map(()=>base.clone().add(V(0,-high*.85,0))),night,3);
        }
        const nearFall=falls.some(([angle,w])=>Math.abs(Math.atan2(sin(a+.052-angle),cos(a+.052-angle)))*R<w*.54+10.);
        if(!nearFall&&spur>.3){
            const x=3.5+3.1*spur;
            for(let j=0;j<5;j++){
                const d=1-j*.11, radius=coast(a)-3+5*spur+j*.5;
                k.add('gem',polar(a+j*.016,radius,-8.3-5.8*spur),V(d*x,6.9+spur*5.4,d*x*1.42),steel,rot(a+i*.3),3);
                k.add('stone',polar(a+j*.024,radius+1,-16.3-6.2*spur),V(1.59*d,5.2*d,3.2*d),steel,rot(a*.3),3);
            }
        }
    }
    const rim=y=>Array.from({length:1153},(_,i)=>polar(i*TAU/1152,coast(i*TAU/1152)-.17,y));
    k.strip(rim(-2.2),rim(-.042),night);
    for(let i=0;i<216;i++){
        const a=i*TAU/216, r=coast(a);
        if(r<106.75||Math.cos(a)>.943||falls.some(([b,w])=>Math.abs(Math.atan2(sin(a-b),cos(a-b)))*R<w*.62+2.))continue;
        const d=r-103, spike=1.23+.83*sin(i*.32)+.46*sin(i*4.25);
        for(let m=0;m<4;m++){
            const u=a+.019*sin(m*4.71+i),len=d*(.31+.046*m),height=spike*(.18*d+.52)*(1.-m*.123);
            k.add('gem',polar(u,r-3+m,-len+.33*height),V(4.3+1.8*sin(9*i),len+height*.21,len),steel,rot(u),3);
            k.add('gem',polar(u,r+1+m,-len*1.26),V(2.9+.092*d,len*1.19,len*.74),night,rot(u),3);
            for(let t=0;t<7;t++){
                const rad=r+sin(t*.42+i)*len*.74;
                const pos=polar(u+.028*sin(i*37+t*1.31),rad,-len*.48+height*.25);
                k.add('gem',pos,V(1.38+.61*cos(t*21),len*.63,2.82),night,rot(t*.287),3);
            }
            if(m===0&&r>111){
                k.add('gem',polar(u,r-3,.51*height),V(4.13,1.04,len*.89),0x304831,rot(u),6);
                for(let j=0;j<13;j++){
                    const rad=r-2+sin(i*j*.3)*len*.78;
                    const crown=1.08+.75*sin(j*3.8)+.34*sin(i);
                    k.add('leaf',polar(u+.022*sin(j),rad,.53*height+.82),V(1.09,crown,1.07),j%3===0?0x4a7138:0x244d39,rot(u),6);
                }
            }
        }
    }
    for(let a of [-1.28,1.23,2.74]){
        const p=polar(a,coast(a)-4,4.4);
        k.cyl(p,2.31,1.8,steel);
        k.cyl(p.clone().add(V(0,2.92,0)),1.07,5.62,0x98a3a1);
        for(let j=0;j<6;j++){
            k.cyl(p.clone().add(V(0,1.07+j*.82,0)),1.104,.22,j%2?0xa64528:night);
        }
        for(let [r,h,y,c] of [[1.41,.32,5.72,steel],[.91,1.09,6.3,0xffcd6f],[1.11,.39,7.01,0x8e391b],[.3,.67,7.52,steel]]){
            k.cyl(p.clone().add(V(0,y,0)),r,h,c,0,c===0xffcd6f?2:0,3.2);
        }
        for(let j=0;j<12;j++)k.beam(p.clone().add(polar(j*TAU/12,.94,5.74)),p.clone().add(polar(j*TAU/12,.94,6.81)),.053,steel);
    }
    // Segmented caissons, drain channels, service catwalks and shiplights.
    const N=124;
    for(let i=0;i<N;i++){
        const a=TAU*(i+.5)/N;
        const place=(x,y,r=103.74)=>polar(a+x/104,r+coast(a+x/104)-R,y);
        const panel=(x,y,r,w,h,d,c,mode=0,l=0)=>k.box(place(x,y,r),w,h,d,c,a+x/104,mode,l);
        const gate=falls.some(([angle,w])=>Math.abs(Math.atan2(sin(a-angle),cos(a-angle)))*R<w*.48+1.);
        const c=pick([0x394553,0x344457,0x566472,0x3b454c,0x454951]);
        panel(0,-.62,103.09,5.31,1.13,1.71,night);
        if(!gate){
            const h=ran(2.8,5.22);
            panel(0,-h/2-.17,102.78,5.23,h,2.32,c);
            panel(0,-.22,103.97,5.27,.32,.29,steel);
            panel(0,-.43,104.07,5.1,.068,.21,0xffc079,2,.84);
            panel(0,-1.17,104.04,4.65,1.13,.24,night);
            panel(0,-1.84,104.1,5.17,.17,.63,steel);
            for(let m=-6;m<=6;m++){
                panel(m*.352,-1.11,104.19,.291,.61,.12,m%2?0x344557:0x283139);
                panel(m*.352,-.9,104.26,.212,.15,.053,m%4?0xffb568:ice,2,ran(.34,2.38));
                panel(m*.352,-1.66,104.37,.021,.36,.047,0x7a7774);
            }
            for(let m=0;m<4;m++)panel(0,-2.28-.202*m,104.08,4.41,.101,.27,steel);
            for(let side of [-1,1]){
                panel(side*2.33,-h*.52,104.12,.31,h*.97,.62,0x80858a);
                panel(side*2.33,-1.89,104.43,.22,1.82,.093,brass);
                panel(side*2.33,-1.62,104.5,.101,.81,.043,ice,2,2.);
                k.beam(place(side*2,-h-.66,102.32),place(side*2.27,-1.99,104.21),.118,brass);
            }
            if(i%13===0)sign(place(0,-3.63,104.17),a,3.74,0,0xffcc96);
        }
        for(let j=0;j<2&&!gate;j++){
            const r=100.6-j*.25;
            k.beam(place(-2.7,-5.97-.47*j,r),place(2.7,-5.97-.47*j,r),.216,steel);
            k.beam(place(-2.7,-5.61-.47*j,r),place(2.4,-5.61-.47*j,r),.044,ice,2,.91);
        }
    }
    // An overflow weir and a pair of harbor lights guard the outer turnaround.
    for(let j=-29;j<=29;j++){
        const a=Math.PI+j*.01387, r=99.31+.11*sin(j*.4);
        const at=(x,y)=>polar(a,r+x,y);
        k.box(at(0,.09),1.405,.37,.41,0x33414e,a);
        k.box(at(0,.287),1.39,.067,.51,0x94a9ad,a);
        k.box(at(-.183,.049),1.35,.127,.164,0x121f2b,a);
        if(j%3===0){
            k.add('pipe',at(-.045,.50),V(.079,.46,.079),night);
            k.ball(at(-.045,.78),.082,j%6?0x68c6e4:gold,2,2.29);
            k.box(at(-.322,.168),.79,.08,.08,j%6?steel:gold,a,2,1.27);
        }
        if(j%7===0){
            k.cyl(at(-1.11,.172),.236,.34,0xcd6128);
            k.cyl(at(-1.11,.38),.161,.134,ivory);
        }
    }
    for(let s of [-1,1]){
        const a=Math.PI+s*.152,o=polar(a,99.43,.31);
        const pt=(x,y,z)=>V(x,y,z).applyQuaternion(rot(a)).add(o);
        k.cyl(o,1.49,.68,steel);
        k.cyl(pt(0,.563,0),1.33,.48,0x8a9293);
        k.cyl(pt(0,1.87,0),.671,2.45,0xc4c9c3);
        k.cyl(pt(0,2.24,0),.68,.61,s>0?0x18846f:0xae4032);
        k.cyl(pt(0,3.17,0),.89,.213,night);
        k.cyl(pt(0,3.551,0),.523,.55,s>0?0x65f6bb:0xff4828,0,2,3.21);
        k.cyl(pt(0,3.946,0),.681,.257,night);
        k.beam(pt(0,4,0),pt(0,5.811,0),.042,steel);
        k.loop(pt(0,.98,0),1.26,.031,brass);
        for(let m=0;m<18;m++)k.beam(o.clone().add(polar(m*TAU/18,1.26,.72)),o.clone().add(polar(m*TAU/18,1.26,.99)),.021,steel);
    }
    // A recessed levitation hub and six outriggers under the rock.
    for(let j=0;j<7;j++){
        const p=polar(TAU*j/6, j===6?0:49,j===6?-57:-39);
        let r=j===6?16:7.9;
        for(const [y,scale,h,c] of [[6,.92,14,steel],[0,1.04,2.4,night],[-1.3,.93,1.1,ice],[-2.4,1,1.3,steel],[-3.4,.8,1.05,night],[-4.1,.64,.63,ice]]){
            k.cyl(p.clone().add(V(0,y,0)),r*scale,h,c,0,c===ice?2:0,3.5);
        }
        for(let t=0;t<30;t++){
            const a=TAU*t/30;
            k.box(p.clone().add(polar(a,r,1)),r*.109,ran(1,4),1.38,t%3?steel:brass,rot(a));
        }
    }
    for(let i=0;i<24;i++){
        const a=i*TAU/24;
        for(let j=0;j<6;j++){
            const r=82-j*10;
            const v=-25-j*5.4;
            const upper=polar(a,r,v),lower=polar(a+.01,r-10,v-5.8);
            k.beam(upper,lower,.94,night);
            k.beam(upper.clone().add(V(0,-.8,0)),lower.clone().add(V(0,-.8,0)),.146,i%3===0?ice:gold,2,1.65);
            k.box(upper,1.96,2,2.73,steel,a);
        }
    }
    k.finish(blocks);
}
const worldVS=`
varying vec3 wp;
varying vec2 tex;
void main(){
    wp=(modelMatrix*vec4(position,1.)).xyz;
    tex=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;

export function ocean(scene){
    u.mirrorVP={value:new T.Matrix4()};
    const fan=new T.CircleGeometry(R,1152);
    const pos=fan.getAttribute('position');
    for(let i=1;i<pos.count;i++){
        const a=Math.atan2(pos.getX(i),-pos.getY(i)), r=coast(a);
        pos.setXYZ(i,r*sin(a),-r*cos(a),0);
    }
    const water=new T.Mesh(fan,new T.ShaderMaterial({
        uniforms:u,vertexShader:worldVS,fragmentShader:math+`
        varying vec3 wp;
        uniform sampler2D mirror;
        uniform mat4 mirrorVP;
        uniform vec2 res;
        vec2 ripple(vec2 p){
            float t=clock;
            float a=noise(p*vec2(.77,2.4)-vec2(t*.65,t*.87));
            float b=noise(p*vec2(2.4,6.)+vec2(-t*1.02,t*1.24));
            return vec2(a*.73+b*.27,noise(p*vec2(1.2,3.5)+vec2(t*.98,a*2.+t*.58)))-.5;
        }
        void main(){
            vec3 view=normalize(cameraPosition-wp);
            float dist=length(cameraPosition-wp);
            vec4 clip=mirrorVP*vec4(wp,1.);
            vec2 coord=.5+.5*clip.xy/clip.w;
            vec2 p=wp.xz;
            vec2 d=.72*ripple(p)+.28*ripple(p*2.9)+.087*ripple(p*8.4);
            float far=1.-smoothstep(52.,370.,dist);
            float edge=max(4.,138.-length(p));
            float ripples=smoothstep(.03,.9,edge);
            vec2 uv=coord+d*vec2(.008,.058)*(.22+.78*far);
            vec2 offset=vec2(.00046,.0009)*(.58+.42*far);
            vec3 reflection=texture2D(mirror,uv).rgb*.52+
                .24*(texture2D(mirror,uv+offset).rgb+texture2D(mirror,uv-offset).rgb);
            vec3 N=normalize(vec3(d.x*.19,1.,d.y*.21));
            float fres=pow(1.-sat(dot(N,view)),3.);
            vec3 deep=vec3(.004,.024,.044);
            vec3 sea=deep+vec3(.003,.045,.058)*(d.x+.35)*(.4+.6*far);
            sea+=vec3(.001,.054,.071)*exp(-edge*.38);
            vec3 c=mix(sea,reflection*vec3(.8,.938,.98),.39+.52*fres);
            c+=vec3(.13,.45,.51)*(1.-ripples)*(.55+d.y);
            c+=vec3(1.5,.94,.59)*pow(sat(dot(reflect(-view,N),normalize(vec3(-.72,.06,-.57)))),550.);
            gl_FragColor=vec4(mist(c,wp,.0006),1.);
        }`
    }));
    water.rotation.x=-Math.PI/2;
    scene.add(water);
    return water;
}
export function cascades(scene){
    const waterfall=new T.ShaderMaterial({uniforms:u,transparent:true,side:T.DoubleSide,depthWrite:false,
        vertexShader:worldVS,fragmentShader:math+`
        varying vec2 tex;
        varying vec3 wp;
        void main(){
            float y=tex.y;
            float x=tex.x;
            float flow=sqrt(y+.015)*17.-clock*2.22;
            x+=.004*sin(flow*1.45+x*23.)+.019*y*noise(vec2(x*17.,flow));
            float distort=(.025+.13*y)*noise(vec2(x*4.,flow*.33));
            float a=noise(vec2(x*53.+distort,flow*.34));
            float b=noise(vec2(x*128.+distort,flow*.78));
            float f=noise(vec2(x*28.,flow*1.44));
            float grain=fbm(vec2(x*93.+.3*f,flow*3.+a));
            float wide=noise(vec2(x*13.+.12*b,flow*.13));
            float silk=.26*a+.24*b+.16*f+.28*grain+.24*wide-.12;
            float foam=smoothstep(.24,.85,silk);
            vec3 c=mix(vec3(.008,.083,.16),vec3(.66,.895,1.12),foam);
            c+=vec3(.076,.135,.14)*exp(-y*42.)*(.2+f);
            float ragged=.018+.081*y+.024*noise(vec2(flow*1.52,x*4.8));
            float edge=smoothstep(-.01,.054,min(1.-x,x)-ragged*(1.18-.74*grain));
            edge*=mix(.67,1.11,smoothstep(.12,.84,wide));
            float breakup=fbm(vec2(24.*x+2.*f,flow*.92));
            float alpha=edge*(.17+.82*foam+.19*wide)*(1.-smoothstep(.26+.17*a,.65+.45*breakup,y));
            alpha*=mix(1.,smoothstep(.23,.62,breakup),smoothstep(.14,.7,y));
            gl_FragColor=vec4(mist(c,wp,.00135),alpha);
        }`
    });
    const sprayPos=[],sprayData=[];
    let phase=170977;
    const sprayRandom=(a,b)=>{phase=(Math.imul(phase,1664525)+1013904223)>>>0;return a+(b-a)*phase/4294967296};
    for(const [a,w,h] of falls){
        const positions=[],uv=[],ix=[];
        const W=104,H=48;
        for(let j=0;j<=H;j++){
            let v=j/H;
            for(let i=0;i<=W;i++){
                const x=i/W;
                const angle=a+(x-.5)*w/R*(1+v*v*.56)+.018*v*v*sin(30*x+12*a);
                const r=coast(a+(x-.5)*w/R)-.4+(1-Math.exp(-j*1.6))*1.56+sqrt(v)*6.27+(.056+2.53*v)*sin(21*x)+.34*sin(x*71)*sqrt(v);
                const p=polar(angle,r,.06-v**1.55*h*(.927+.088*sin(x*21+a)));
                positions.push(...p.toArray());uv.push(x,v**1.55);
                if(i<W&&j<H){
                    const k=j*(W+1)+i;
                    ix.push(k,k+1,k+W+1,k+1,k+W+2,k+W+1);
                }
            }
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
        g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);
        const mesh=new T.Mesh(g,waterfall);mesh.renderOrder=3;scene.add(mesh);
        // Small detached ribbons on either side of the main spillway split into spray.
        for(let j=0;j<8;j++){
            const roll=(j%2?-1:1)*(.414+j*.014);
            const b=a+roll*w/R;
            const high=h*(.38+.41*sprayRandom(0,1)),run=sprayRandom(.8,3.6);
            const verts=[],st=[],tri=[];
            for(let m=0;m<=32;m++){
                let q=m/32;
                for(let t=0;t<=4;t++){
                    const u=t/4,angle=b+(u-.5)*w*(.073+.093*q)/R+q*q*.014*sin(j*45);
                    const radius=coast(b)+.38+sqrt(q)*run+.11*sin(q*31+j)*q;
                    verts.push(...polar(angle,radius,.018-high*q*q).toArray());
                    st.push(u,q*q);
                    if(m<32&&t<4){const i=5*m+t;tri.push(i,i+1,i+5,i+1,i+6,i+5);}
                }
            }
            const g2=new T.BufferGeometry();
            g2.setAttribute('position',new T.Float32BufferAttribute(verts,3));
            g2.setAttribute('uv',new T.Float32BufferAttribute(st,2));g2.setIndex(tri);
            const thread=new T.Mesh(g2,waterfall);
            thread.renderOrder=3;scene.add(thread);
        }
        for(let i=0;i<w*97;i++){
            const t=a+sprayRandom(-.56,.56)*w/R;
            sprayPos.push(t,h,sprayRandom(0,1));
            sprayData.push(sprayRandom(.5,1.5),sprayRandom(-1.,1.),sprayRandom(0,1),coast(t)+1);
        }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(sprayPos,3));
    g.setAttribute('info',new T.Float32BufferAttribute(sprayData,4));
    const spray=new T.Points(g,new T.ShaderMaterial({
        transparent:true,depthWrite:false,uniforms:u,blending:T.AdditiveBlending,
        vertexShader:math+`
        attribute vec4 info;
        varying float fade;
        uniform vec2 res;
        void main(){
            float t=fract(position.z+clock*.18*info.x);
            float a=position.x+info.y*t*t*.106;
            vec3 p=vec3(sin(a)*(info.w+t*8.),.23-t*t*position.y,cos(a)*(info.w+t*8.));
            vec4 pos=viewMatrix*vec4(p,1.);
            gl_Position=projectionMatrix*pos;
            float wisps=step(.73,info.z);
            gl_PointSize=clamp(res.y*projectionMatrix[1][1]*(.085+t*t*.24+wisps*t*t*13.5)/(-pos.z),1.,760.);
            fade=(1.-smoothstep(.73,1.,t))*mix(.137,.016,wisps)*smoothstep(.0,.32,t);
        }`,
        fragmentShader:`varying float fade;
        void main(){
            float r=distance(gl_PointCoord,vec2(.5));
            gl_FragColor=vec4(.46,.68,.81,fade*(1.-smoothstep(.02,.48,r)));
        }`
    }));
    spray.frustumCulled=false;spray.renderOrder=4;scene.add(spray);
}
