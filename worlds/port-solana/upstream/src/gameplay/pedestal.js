// Dimensions in metres. These parts are baked into the rail's existing steel
// and luminaire batches. The discharge cut and lower splash plates run along X.
const concrete=0x85857d,cap=0xafaca0,steel=0x42545a,beam=0x303b40,pipe=0x8b9998;
const orange=0xb95426,hazard=0xe8ab45,voidColor=0x0d171b,aluminium=0xd8dbcd;
const sides=[-1,1];
export function abutment(frame,lamps,s,guard){
  const {box,tube}=frame;
  // Projecting pier toes carry a broad, offset trunnion bearing. Negative
  // space between the piers lets the trench be read at street height.
  box(beam,0,5.1,16*s,55,9.64,12.85);
  box(concrete,0,10.21,18.19*s,57.4,3.52,17.45);
  box(steel,0,12.14,18.19*s,57.93,.45,18.13);
  box(cap,0,12.47,18.24*s,58.33,.26,18.58);
  box(beam,0,12.66,18.18*s,56.8,.17,17.26);
  for(let j=0;j<11;j++){
    const x=(j-5)*5.13;
    box(j%3?steel:pipe,x,12.77,18.18*s,5.07,.09,16.83);
    box(concrete,x,10.37,27.04*s,5.09,3.18,.31);
    box(beam,x,10.58,27.23*s,3.77,.34,.24);
    for(const k of sides)box(steel,x+k*1.91,10.58,27.33*s,.17,.69,.2);
  }
  for(let k=-3;k<=3;k++){
    const x=k*8.85;
    box(concrete,x,4.64,24.9*s,3.34,8.69,5.4);
    box(cap,x,4.83,28.25*s,2.96,9.39,2.94,s*-.248);
    box(concrete,x,1.19,28.48*s,4.27,1.6,5.6);
    box(steel,x,1.85,30.93*s,2.66,.21,.96);
    box(beam,x,7.72,27.55*s,2.1,1.05,2.3);
    box(orange,x,8.17,28.63*s,2.33,.19,.32);
    box(steel,x,11.27,27.58*s,1.04,2.6,.97);
    lamps.box(hazard,x,11.16,28.13*s,.33,.19,.11);
  }
  for(let i=0;i<6;i++){
    const x=(i-2.5)*8.85;
    box(voidColor,x,4.54,22.75*s,6.28,8.23,.48);
    box(beam,x,8.23,25.13*s,5.99,1.06,6.62);
    for(const k of sides){
      box(steel,x+k*2.19,6.68,25.36*s,.54,3.04,5.95,0,0,k*-.62);
      box(beam,x+k*2.66,4.28,26.82*s,.38,6.22,.53);
    }
    for(let k=0;k<8;k++)box(k%3?beam:steel,x,1.14+k*.69,24.71*s,5.12,.17,2.78,s*.19);
    lamps.box(hazard,x,7.61,27.46*s,2.43,.091,.2);
  }
  // Four switchback flights over a half landing, each step 169 mm high.
  // The service stairs and the deck share the same 1.06 m handrail datum.
  const ox=-12.6,top=12.82,dy=(top-.66)/4,run=5.55;
  for(let j=0;j<4;j++){
    const dir=j%2?-1:1,y0=.66+dy*j,z=(31.42+j%2*1.72)*s;
    const x0=ox-dir*run*.5,x1=ox+dir*run*.5;
    box(steel,x1+dir*.73,y0+dy-.11,32.28*s,1.68,.22,3.64);
    for(let m=1;m<=18;m++){
      const t=(m-.5)/18;
      box(m===1?hazard:pipe,x0+dir*t*run,y0+dy*m/18-.052,z,.32,.104,1.57);
    }
    for(const k of sides){
      const zz=z+k*.76;
      for(const h of [-.155,.54,1.06])tube(h>1?hazard:steel,[x0,y0+h,zz],[x1,y0+dy+h,zz],h<0?.127:.037,h<0?.127:.037,5);
      for(let m=0;m<5;m++)box(steel,x0+dir*run*m/4,y0+dy*m/4+.48,zz,.07,1.22,.07);
    }
    guard(x1+dir*1.56,y0+dy,32.26*s,3.62,true);
  }
  for(const j of sides)for(const k of sides)
    box(steel,ox+j*4.26,6.64,(32.25+k*1.68)*s,.246,12.52,.249);
  box(steel,ox-3.74,top-.14,s*28.86,1.74,.28,4.47);
  for(const k of sides)guard(ox-3.74+k*.81,top,s*28.86,4.47,true);
  guard(-22.89,top,26.63*s,10.42);guard(6.4,top,26.63*s,42.83);
  // A continuous maintenance gallery and rain-shadowed pipe rack.
  box(beam,9.32,8.54,29.44*s,37.89,.332,2.53);
  guard(10.1,8.71,30.51*s,35.3);
  for(let i=0;i<3;i++){
    const y=4.41+i*.68,z=s*30.2;
    tube(i===2?orange:pipe,[-8.42,y,z],[27.92,y,z],.218,.218,9);
    for(let x=-8;x<28;x+=4.4)tube(beam,[x,y,z],[x+.14,y,z],.279,.279,8);
  }
  for(let k=-1;k<=3;k++){
    box(steel,k*8.84,6.53,30.16*s,.24,4.69,.89);
    box(beam,k*8.84,5.94,29.76*s,.42,1.32,3.86);
  }
  for(const k of sides){
    guard(k*27.81,top,18.02*s,16.71,true);
    for(let j=0;j<4;j++){
      const z=s*(11.52+4.04*j);
      box(concrete,27.18*k,5.14,z,3.27,9.74,3.97);
      box(cap,k*29.58,4.88,z,1.81,9.72,1.89,0,0,k*.239);
    }
    // Head frame over each western and eastern deflector opening.
    box(concrete,24.21*k,11.26,s*9.28,10.22,2.52,1.15);
    box(steel,k*17.41,13.49,11.26*s,4.15,1.4,3.77);
    box(orange,k*17.41,14.24,11.26*s,3.32,.26,3.45);
    lamps.box(hazard,k*17.41,14.3,13.05*s,1.31,.145,.17);
    // Auxiliary pumps sit on plinths, with manifolds feeding the trench.
    for(let j=0;j<3;j++){
      const x=k*(21.54+j*1.31);
      box(steel,x,13.3,16.4*s,1.15,.93,3.67);
      tube(pipe,[x,13.92,14.9*s],[x,13.92,18.44*s],.39,.39,9);
      tube(beam,[x,13.92,17.5*s],[x,13.92,18*s],.474,.474,9);
      tube(pipe,[x,13.91,18.32*s],[x,12.8,18.32*s],.214);
    }
  }
  // Two unattended battery tugs in the service lane. The technicians
  // are inside the recessed, blast-glazed operations gallery.
  for(const x of [7.25,18.44]){
    const z=34.18*s;
    box(beam,x,.97,z,4.61,.61,2.06);
    box(x>10?aluminium:orange,x,1.53,z,4.54,.71,2.17);
    box(voidColor,x-.92,2.29,z,1.98,1.01,2.03);
    box(aluminium,x-.87,2.85,z,2.26,.14,2.23);
    lamps.box(hazard,x-.62,3.01,z,.66,.116,.38);
    for(const k of sides){
      box(pipe,x-1.95,2.37,z+k*.97,.091,1.13,.12);
      box(beam,x-.38,2.37,z+k*1.03,.082,1.13,.076);
      for(const j of sides)tube(voidColor,[x+1.53*j,.982,z+k*.86],[x+1.53*j,.982,z+k*1.13],.509,.509,10);
      lamps.box(hazard,x+2.28,1.43,z+k*.78,.09,.167,.26);
    }
  }
  box(steel,6.02,10.3,27.86*s,9.81,3.19,1.09);
  box(voidColor,6.02,10.28,28.55*s,9.44,2.61,.32);
  box(pipe,6.02,11.84,29.18*s,10.21,.26,3.21);
  for(let i=0;i<6;i++)box(pipe,1.36+i*1.86,10.38,29.32*s,.113,2.81,.129);
  for(const x of [2.1,4.73,8.49]){
    const z=29*s;
    box(orange,x,10.19,z,.488,.68,.32);
    box(hazard,x,10.13,z,.51,.122,.348);
    box(beam,x,10.72,z,.27,.31,.265);
    box(aluminium,x,10.91,z,.34,.139,.31);
    for(const k of sides){
      box(beam,x+.13*k,9.52,z,.182,.771,.246,0,0,-k*.08);
      box(orange,x+.286*k,10.19,z,.147,.58,.173,0,0,k*.16);
    }
  }
}
