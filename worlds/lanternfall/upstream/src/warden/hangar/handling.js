const signs=[-1,1], axle=[0,Math.PI/2,0], vertical=[Math.PI/2,0,0];

// The first trolley is carrying a jacketed coolant accumulator. Its loads
// transfer through the pallet corner eyes, bypassing the insulated tank.
export function transfer({k,P,S,chip,box,cyl,beam,pipe}) {
  const x=12.87,z=-250.15,A=(u,y,w)=>[x+u,y,z+w];
  box(A(0,-2.53,0),[3.5,.3,3.76],'iron');
  box(A(0,-2.36,0),[3.27,.15,3.58],'ti');
  box(A(0,1.81,0),[3.47,.23,1.19],'steel');
  box(A(0,1.82,0),[2.05,.32,1.39],'navy');
  for(const a of signs) {
    beam(A(0,2.04,0),A(1.53*a,1.88,0),.17,.33,'ochre');
    box(A(1.55*a,1.67,0),[.29,.33,3.65],'ochre');
    chip(A(1.55*a,1.67,-1.85),[.24,.19,.11],'amber');
    box(A(1.49*a,-2.52,0),[.21,.41,3.84],'steel');
    chip(A(.74*a,-2.54,-1.89),[.53,.14,.076],'black');
    box(A(0,-2.01,1.02*a),[2.72,.58,.39],'iron');
    for(const b of signs) {
      const u=1.55*a,w=1.68*b;
      cyl(A(u,1.62,w),.184,.47,'charcoal',axle);
      cyl(A(u,-2.32,w),.174,.49,'ti',axle);
      beam(A(u,1.6,w),A(u,-2.3,w),.09,.107,'ochre');
      pipe(A(1.6*a,1.6,w),A(1.6*a,-2.3,w),.026,'silver');
      box(A(1.56*a,-1.59,w),[.21,.43,.158],'steel');
      chip(A(1.56*a,-1.59,w-.089),[.113,.275,.05],'ivory');
      beam(A(.76*a,-2.22,1.03*b),A(1.23*a,-.79,1.03*b),.15,.21,'ti');
      box(A(1.54*a,-2.53,b*1.87),[.31,.31,.21],'ochre');
    }
    // Two insulated return lines fold over the top of the cell.
    pipe(A(.36*a,.19,-1.12),A(.36*a,.19,1.42),.119,'copper');
    pipe(A(.36*a,.19,-1.12),A(.39*a,-.31,-1.69),.116,'ti');
    pipe(A(.39*a,-.31,-1.69),A(.39*a,-.77,-1.74),.096,'copper');
  }
  cyl(A(0,-.96,0),1.128,2.69,0xb8682a);
  for(const s of signs) {
    cyl(A(0,-.96,s*1.06),1.154,.177,'steel');
    cyl(A(0,-.96,s*1.31),1.135,.14,'mist');
    cyl(A(0,-.96,s*1.44),.994,.16,'iron');
    cyl(A(0,-.96,s*1.58),.823,.204,'ti');
    cyl(A(0,-.96,s*1.66),.689,.074,'black');
  }
  k.ring(P(...A(0,-.96,-1.71)),.632,.039,'copper');
  cyl(A(0,-.96,-1.743),.468,.114,'navy');
  cyl(A(0,-.96,-1.823),.314,.11,'steel');
  cyl(A(0,-.96,-1.892),.194,.078,'black');
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    cyl(A(.756*Math.cos(a),-.96+.756*Math.sin(a),-1.671),.047,.078,i===4?'amber':'silver');
    if(i%2===1)box(A(1.116*Math.cos(a),-.96+1.116*Math.sin(a),0),[.079,.098,2.46],'iron',[0,0,a]);
  }
  // Safety footprint and directional edge lamps on the unoccupied roller bed.
  for(const s of signs) {
    chip(A(1.98*s,-5.877,0),[.114,.03,4.64],'ochre');
    for(let q=0;q<10;q++){
      chip(A(-1.68+q*.37,-5.875,s*2.3),[.163,.034,.44],q%4===0?'ivory':'ochre',[0,-.51,0]);
    }
  }
  k.crew(P(11.69,-5.89,-253.25),[0,-2.78*S,0],1.043);
  k.crew(P(10.98,-5.89,-246.84),[0,-.53*S,0],.974);
}

// The inboard aisle is a maintenance site. A clamshell trolley holds a
// replacement induction roller. Both technicians face the open mechanism.
export function overhaul({k,P,S,chip,box,cyl,pipe,beam}) {
  const U=-12.02,Z=S>0?-249.21:-246.28;
  const A=(u,h,z)=>[U+u,-5.89+h,Z+z];
  box(A(0,.306,0),[1.64,.24,2.72],'iron');
  box(A(0,.53,0),[1.57,.31,2.57],0xb75d31);
  for(const s of signs) {
    for(const b of signs) {
      cyl(A(s*.684,.24,b*.968),.239,.251,'black',axle);
      cyl(A(s*.813,.24,b*.968),.126,.041,'ti',axle);
      box(A(s*.681,.64,b*1.103),[.179,.38,.239],'steel');
    }
    box(A(0,.83,s*.8),[1.43,.39,.31],'steel');
    cyl(A(.08,1.13,s*.79),.443,.224,'steel');
    cyl(A(.08,1.13,s*.986),.351,.19,'ti');
    cyl(A(.08,1.13,s*1.121),.25,.094,'iron');
    cyl(A(.08,1.13,s*1.194),.108,.135,'copper');
  }
  cyl(A(.08,1.13,0),.334,1.46,'charcoal');
  for(let i=0;i<10;i++)cyl(A(.08,1.13,-.661+i*.145),.359,.078,i%2?'ti':'copper');
  box(A(-.96,1.37,0),[.117,1.45,2.51],0xa06c43,[0,0,.319]);
  for(const s of signs) {
    beam(A(-.423,.59,s*1.12),A(-1.06,1.766,s*1.12),.047,.081,'silver');
    box(A(-.957,1.514,s*.62),[.096,.76,.92],'charcoal',[0,0,.319]);
    for(let j=0;j<4;j++)
      chip(A(-.888,1.544,s*(.29+j*.206)),[.066,.46,.082],j===0?'ochre':'ti',[0,0,.319]);
  }
  box(A(-1.127,2.03,0),[.154,.123,2.12],'iron');
  chip(A(-1.033,2.04,0),[.066,.078,1.91],'lamp',null,.78);
  k.crew(P(...A(.34,0,-1.891)),[0,S*2.989,0],1.038);
  k.crew(P(...A(1.243,0,-.183)),[0,S*1.716,0],.965);
  // Power pack and slack line across the deck.
  box(A(-1.113,.224,1.88),[.981,.448,.81],'navy');
  box(A(-1.113,.45,1.88),[1,.094,.84],'ti');
  chip(A(-.608,.331,1.884),[.068,.081,.38],'aqua',null,.62);
  const path=[[-.647,.306,1.88],[-.384,.14,2.24],[-.12,.042,2.28],[.211,.042,2.28],
    [.469,.042,2.09],[.537,.052,1.88],[.564,.23,1.59],[.542,.43,1.26]];
  for(let i=1;i<path.length;i++)pipe(A(...path[i-1]),A(...path[i]),.043,'ochre');
  // A quieter staging area beyond the cart, next to a folded service drone.
  k.drone(P(-13.44,-5.89,-235.17),[0,S*.535,0],1.08);
  k.crew(P(-12.07,-5.89,-236.82),[0,S*2.396,0],1.021);
  k.crew(P(-14.54,-5.89,-233.69),[0,-S*.715,0],.994);
}

