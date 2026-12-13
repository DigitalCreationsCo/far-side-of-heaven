// Four independently plumbed vanes. The panels fan out in uneven lengths
// along two perforated longerons. Negative space separates the six leaves.
const signs=[-1,1];
const rad=Math.PI/180;
export function radiators(b) {
  for(const sx of signs) for(const sy of signs){
    const tilt=(sy>0?31.8:33.2)*rad, ca=Math.cos(tilt),sa=Math.sin(tilt);
    const rot=[0,0,tilt*sx*sy];
    const p=(u,v,z)=>[sx*(138+u*ca-v*sa),sy*(55+u*sa+v*ca),z];
    const plate=(m,u,v,z,w,h,l,t)=>b.block(m,p(u,v,z),[w,h,l],rot,t);
    const line=(m,a,c,r,t)=>b.rod(m,p(...a),p(...c),r,t);
    const burn=sy<0?2:4;
    // Two articulated roots, protected hinges and heat exchanger trunks.
    for(const z of [467,789]){
      const sign=z===467?1:-1;
      plate('slate',1,0,z,71,35,56);
      line('iron',[0,0,z-33],[0,0,z+33],23);
      for(const a of [-28,-18,18,28]) line('bronze',[0,0,z+a-3],[0,0,z+a+3],24);
      plate('iron',24,0,z,76,25,46);
      plate('copper',34,0,z,29,26,49);
      plate('black',41,0,z,11,27,50);
      for(const d of signs) {
        line('steel',[9,10*d,z],[54,10*d,z+30*sign],3.7,.67);
        line('slate',[35,11*d,z],[67,10*d,z+22*sign],5);
        // Terminate at a ferrule sitting on an actual leaf frame.
        const collar=sign===1?490+97*.177:704+97*.109;
        line('bronze',[50,6*d,z],[120,5.6*d,collar],3.75);
        plate('iron',120,d*4.7,collar,12,7.5,13);
        plate('steel',120,d*8.7,collar,6.2,1.3,7,.66);
        b.level=1;
        for(let i=0;i<7;i++)plate(i===3?'amber':'slate',34,13.15*d,z+i*5-15,19,1.1,2,.65);
        b.level=0;
      }
    }
    plate('slate',27,0,626,32,18,359);
    for(const v of [-1,1]){
      line('steel',[22,8*v,446],[22,8*v,813],4.7,.72);
      line('bronze',[30,9*v,449],[30,9*v,802],3.4);
    }
    // Each pressure leaf pitches back a little more, with broader roots and
    // progressively shorter cells. The far silhouette is a broken crescent.
    const widths=[40,51,59,60,56,43], tips=[269,353,411,431,396,344];
    let cursor=439;
    for(let j=0;j<6;j++){
      const w=widths[j],end=tips[j]-(sy<0?14:0)-(b.sister&&j===3?23:0);
      const z=cursor+w/2;
      const sweeps=[.19,.177,.155,.135,.109,.083];
      const r=sweeps[j], Z=u=>z+(u-23)*r;
      const W=u=>w*(1-.27*u/end);
      const p2=(u,v,e)=>[u,v,Z(u)+W(u)*e];
      for(const s of signs){
        const a=p2(28,0,s*.5),c=p2(end+2,0,s*.5);
        line('black',a,c,4.8);
        line(s<0?'copper':'iron',p2(28,2.6,s*.5),p2(end+2,2.6,s*.5),2.75);
        line('bronze',p2(34,-3,s*.5),p2(end+3,-3,s*.5),2.3);
      }
      plate('armor',55,0,Z(55),46,14,w+2,.63+b.rand()*.3);
      plate('bronze',63,0,Z(63),6.7,16,w+3,1.1);
      plate('slate',78,0,Z(78),10.2,12,w);
      // The inboard access plates are prominent in the corridor pass. Fit
      // them to the canted wing so their piping stays below the hot face.
      for(const v of signs){
        plate('iron',50,7.23*v,Z(50),17.6,1.4,w*.81,.58);
        plate('slate',50,8.02*v,Z(50),13.7,.69,w*.69,.47);
        plate('black',50,8.56*v,Z(50)-w*.105,11.1,.57,w*.34,.68);
        plate('bronze',49,8.65*v,Z(50)+w*.19,10,.94,w*.17,.71);
        plate(j%3===1?'crimson':'amber',49,9.27*v,Z(50)+w*.19,8.2,.41,1.37,.67);
        line('black',[70,5*v,Z(70)-w*.43],[70,5*v,Z(70)+w*.43],2.32);
        line('copper',[70,6.9*v,Z(70)-w*.45],[70,6.9*v,Z(70)+w*.45],1.15,.69);
        b.level=1;
        for(let k=-3;k<4;k++)plate(k===1?'bronze':'steel',50,9.01*v,Z(50)+w*(k*.043-.105),9.6,.53,.83,.44+b.rand()*.39);
        for(const a of signs){
          plate('armor',70,7.6*v,Z(70)+a*w*.36,4.9,2.8,3.86,.63);
          for(const f of signs){
            line('steel',[50+6*f,8.26*v,Z(50)+a*w*.28],[50+6*f,8.87*v,Z(50)+a*w*.28],.63,.75);
          }
        }
        b.level=0;
      }
      const n=Math.round((end-93)/17), span=(end-91)/n;
      for(let i=0;i<n;i++){
        const u=84+(i+.5)*span,t=Z(u),width=W(u)-6;
        const sag=.85+Math.sin(i*2.1+3*j)*.1;
        const strength=(1.45-1.08*i/n)*(.76+.42*b.rand())*sag*(j===burn?.63:1.03);
        const cold=j===burn&&i===n-3&&sx*sy>0;
        plate('black',u,0,t,span+.15,4,width+3,.5);
        // Cooler faces have a softer red colour. Only a rare dead cell breaks
        // the conduction gradient; bright lines run through the return headers.
        plate(cold?'slate':'heat',u,0,t,span-1.2,4.85,width-1,strength);
        if(i%4===0){
          plate(i%8===0?'slate':'bronze',u-span*.5,0,t,3.8,9.3,width+11,.74);
          for(const v of signs){
            plate('armor',u-span*.5,0,t+v*width*.5,7,11,6,.71);
            b.level=1;
            plate('steel',u-span*.5,5.51,t+v*width*.5,2,.69,2,.67);
            b.level=0;
          }
        }
        b.level=1;
        for(const v of signs){
          for(let k=-3;k<=3;k++){
            plate('slate',u,v*2.48,t+width*k/8,span-1,.34,.44,.41);
          }
          plate('bronze',u,2.53*v,t+width*.45,span-1.8,.72,1.5,.71);
        }
        b.level=0;
      }
      plate('iron',end,0,Z(end),20,12,W(end)+7);
      plate('copper',end+5,0,Z(end),5,13,W(end)+8);
      plate('black',end+11,0,Z(end),7,9,W(end)-4);
      plate(j===0||j===5?'crimson':'amber',end+14,0,Z(end),2.5,3.5,W(end)*.42,.88);
      if(j===0||j===5){
        const e=j===0?-.68:.68;
        line('armor',p2(39,0,e),p2(end,0,e),2.85,.82);
        for(let i=0;i<10;i++){
          const a=55+(end-72)*i/10,c=55+(end-72)*(i+1)/10;
          line('iron',p2(a,0,e),p2(c,0,e*.72),2.15);
          line('bronze',p2(a,0,e),p2(a,0,e*.72),1.75);
        }
      }
      cursor+=w+11;
    }
    // The aft longeron arcs toward the tip and is supported on the fourth leaf.
    for(const e of signs){
      line('slate',[4,0,789],[139,e*9,828],5.4);
      line('iron',[134,e*9,828],[317,e*4.6,848],4);
      for(let k=0;k<5;k++)line('bronze',[52+57*k,1,793+k*5],[90+57*k,e*7,815+k*6],2.25);
    }
  }
}
