import {signs} from './plating.js';

// Lateral outriggers leave sunlight between the hull and their long vented
// casing. Different flight groups carry different lengths and offsets.
export function outriggers(k,i,s,age){
  const x=[28.28,34.24,32.1,35.8,27.4,39.7][i]+s*[.47,5.1,-2.35,-6.68,1.34,-3.09][i];
  const y=[1.4,6.5,-4.2,-2.2,3.21,4.9][i]+s*[1.1,2.62,2.06,6.37,1.08,8.84][i];
  const z=[-44.1,-46.35,-48,-42.1,-49,-47][i]+s*[1,4,7,-6,-4,5][i];
  const P=(a,b,t)=>[s*(x+a),y+b,z+t];
  const chip=(a,b,t,w,h,d,c,gain)=>k.chip(P(a,b,t),[w,h,d],c,null,gain);
  const hull=(arr,c,cut=.38)=>k.hull(arr.map(([t,w,h,a,b])=>[z+t,w,h,s*(x+a),y+b]),c,cut);
  for(const d of [2.6,24.7]){
    const foot=(y>0?1:-1)*7.7;
    const start=[16*s,foot,z+d-7.9],end=P(-.8,.2,d);
    k.beam(start,end,3.5,4.22,'slate');
    k.beam([17.5*s,foot*1.12,z+d-7.7],P(-1.28,.8,d),1.74,3.03,'ivory');
    k.pipe([16.5*s,foot*.52,z+d+4.8],P(-2,-1.14,d+1),.83,'ti');
    k.pipe([16.9*s,-foot*.96,z+d+7.2],P(-.69,-.7,d+1.84),.611,'cobalt');
    k.pipe([16.9*s,-foot*.96,z+d+5.2],P(-1.11,-.62,d+.99),.218,'copper');
    k.cyl(P(-1.03,0,d+.23),1.87,4.12,'steel');
    k.cyl(P(-1.03,0,d+.78),1.99,.63,'ochre');
  }
  hull([[-14,.52,1.5,-2.88,1.53],[-7,1.25,2.49,-1.27,1.22],
    [0,2.36,3.915,0,0],[27,2.36,3.915,0,0],[35,1.67,2.34,.21,-.92],[44,.57,.617,-.16,-1.183]],'iron');
  for(const u of signs){
    const level=u*(u>0?3.362:3.46);
    const col=u>0?'ivory':'mist';
    hull([[-12,.51,.443,-2.37,level*.761+1.27],[-6,1.52,1.06,-1.02,level*.71+.94],
      [.01,2.704,1.281,0,level],[27,2.704,1.281,0,level],[35,1.56,.714,.14,level*.621-.96],[41.22,.77,.392,.08,level*.26-1.16]],col,.47);
    hull([[-6,.59,.54,-.43,level*.71+1.11],[1,1.11,.411,1.096,level+u],
      [17.12,1.11,.411,1.096,level+u],[25.1,.62,.21,.18,level+u],[31.11,.55,.13,-.19,level*.918-.49]],'cobalt',.42);
    k.pipe(P(2.616,u*2.07,0),P(2.616,u*2.07,27),.171,'ti');
    k.pipe(P(2.477,u*1.75,0),P(2.477,u*1.75,27),.124,'copper');
    for(let j=0;j<14;j++){
      const t=.97+j*1.925;
      chip(-.746,u*4.728,t,1.178,.277,1.819,j%4?col:'slate');
      chip(-.746,u*4.873,t,.73,.111,1.313,'iron');
      if(j%4===1){
        chip(-.746,u*4.974,t,.653,.137,1.059,'ti');
        chip(-.746,u*5.054,t,.194,.073,.74,'ochre');
      }else for(let m=0;m<5;m++){
        chip(-.746,u*4.966,t+.245*(m-2),.563,.127,.178,m===0?'silver':'steel');
      }
      for(const a of signs)for(const b of signs)
        chip(-.746+a*.496,u*4.916,t+b*.749,.102,.115,.102,'steel');
      // Side access doors, double flange and riveted windows. One in four is
      // a heavily reinforced cassette rather than a luminous observation slit.
      for(const a of signs){
        const color=a===1?'slate':'iron';
        chip(a*2.409,u*.869,t,.253,1.561,1.863,color);
        chip(a*2.538,u*.874,t,.164,1.303,1.58,'black');
        if((j+i)%4===0){
          chip(a*2.647,u*.871,t,.239,1.037,1.33,j%3?'mist':'gold');
          for(let m=-1;m<=1;m++)chip(a*2.782,u*(.851+m*.263),t,.106,.121,1.19,'steel');
        }else{
          const light=k.rand()>age*.31;
          chip(a*2.616,u*.87,t,.135,.87,1.321,light?(u===1?'ice':'lamp'):'glass',.19+.28*k.rand());
          chip(a*2.719,u*.831,t,.153,.141,1.402,'ti');
          for(const t2 of signs)chip(a*2.721,u*.87,t+t2*.612,.146,.914,.114,'iron');
        }
        chip(a*2.697,u*1.493,t,.18,.171,1.744,'steel');
        for(const b of signs){
          chip(a*2.689,u*1.079,t+.826*b,.226,1.96,.136,j%4?'ti':'mist');
          chip(a*2.795,u*1.352,t+.826*b,.137,.125,.114,'iron');
        }
      }
      if(!(j%3)){
        chip(2.64,u*2.089,t,.625,.899,.418,'slate');
        chip(2.97,u*2.092,t,.146,.521,.214,j%2?'ochre':'ivory');
      }
    }
  }
  // Each refit retained different external equipment. The tall scan heads
  // and overhanging blisters can be read from the broadside and from above.
  if(s===[-1,1,1,-1,-1,1][i]){
    const profile=[
      [-8,1.91,2.29,3.8,2.67],
      [ 2,4.21,4.93,5.64,4.13],
      [14,4.71,4.19,6.6,4.87],
      [27,3.47,2.48,5.21,3.48],
      [38,.46,.81,1.12,1.07]
    ];
    if(i===1 || i===3 || i===5){
      hull(profile,'mist',.57);
      hull([[-9,.76,.93,3.71,2.23],[1,3.11,1.92,6.72,5.53],
        [17,3.38,2.04,7.56,6.66],[27,2.52,1.27,5.59,4.31],[34,.84,.4,2.22,2.63]],'ivory',.31);
      hull([[-4,.35,.42,7.42,4.62],[4,1.73,1.67,9.48,5.28],
        [16,1.9,1.69,9.91,6.31],[26,1.11,1.24,7.66,4.37]],'cobalt');
      for(const a of [2,5,16,20]){
        k.pipe(P(-.46,3.5,a+1),P(7.5,5.7,a),.348,'ti');
        k.pipe(P(1.64,-1.37,a),P(8.94,4.61,a+2),.367,a<7?'copper':'steel');
      }
      for(let row=0;row<2;row++)for(let j=0;j<9;j++){
        const x=11.08+j*.042,y=5.13+j*.091+row*.64;
        chip(x,y,5.52+j*1.26,.69,.566,1.172,'slate');
        chip(x+.37,y,5.52+j*1.26,.17,.362,.948,j%3?'ice':'glass',.46);
      }
      const z0=i===3?7.3:13.7;
      k.cyl(P(6.83,8.66,z0),2.23,2.76,'steel',[Math.PI/2,0,0]);
      k.cyl(P(6.83,10.09,z0),2.53,.62,'navy',[Math.PI/2,0,0]);
      k.dish(P(6.83,10.31,z0),[.24,-s*.33,-s*.5],i===1?1.44:1.149);
    }else{
      const aft=i===4?44:i===0?24:-2,high=i===2?13:18;
      const blade=[[2,1.84,.88,0,4.67],[11,2.18,2.96,1.29,6.43],[24,1.54,1.33,.92,5.38],[31,.77,.4,.27,3.08]];
      hull(blade,'navy');
      k.beam(P(.36,5.03,4),P(8.31,high,aft),2.384,2.841,'ivory');
      k.beam(P(.66,4.31,22),P(8.31,high,aft),1.757,1.81,'cobalt');
      k.pipe(P(.82,4.96,15),P(8.89,high-.317,aft),.355,'copper');
      hull([[aft-14,.301,.871,8.31,high],[aft-9,1.61,1.647,8.31,high],
        [aft+4,2.14,1.766,8.31,high],[aft+13,.779,.632,8.31,high]],'ivory');
      k.cyl(P(8.31,high,aft-12.72),.76,2.91,'cobalt');
      k.cyl(P(8.31,high,aft-14.2),.57,.361,'blue');
      k.pipe(P(8.31,high,aft-13.13),P(8.31,high,aft-22.63),.159,'silver');
      for(let n=0;n<11;n++){
        chip(8.31,high+1.73,aft-7.2+1.027*n,1.48,.33,.83,n%3?'slate':'ochre');
        chip(8.31,high+1.92,aft-7.2+1.027*n,1.17,.16,.31,n%4?'ti':'ice',.59);
      }
    }
  }
  const nose=P(-2.98,1.62,-13.9);
  k.cyl(nose,.542,.76,'iron');
  k.cyl(P(-2.98,1.62,-14.27),.382,.21,s>0?'aqua':'red');
  for(const side of signs){
    k.pipe(P(-2.73,1.56+side*.84,-13.705),P(-3.8,1.41+side*.84,-17.34),.217,'steel');
    k.pipe(P(-3.8,1.41+side*.84,-17.34),P(-3.933,1.37+side*.84,-20.83),.093,'ti');
    k.pipe(P(-3.933,1.37+side*.84,-20.83),P(-3.962,1.36+side*.84,-21.37),.089,'ochre');
  }
}
