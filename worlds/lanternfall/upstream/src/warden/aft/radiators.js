// Staggered radiator fingers on a triangular, open-backed launch truss.
// All sheets live in tilted local coordinates. The two banks share a coolant
// manifold but finish at different spans and expose a slot of clear sky.
export function radiators(k, side) {
  const angle = .418, c = Math.cos(angle), s = Math.sin(angle);
  const rot = [0,0,side*angle];
  const pos = (u,v,z) => [side*(91+c*u-s*v),28+s*u+c*v,z];
  const link = (a,b,r,col) => k.pipe(pos(...a),pos(...b),r,col);
  const box = (u,v,z,d,col) => k.box(pos(u,v,z),d,col,rot);
  const chip = (u,v,z,d,col,gain) => k.chip(pos(u,v,z),d,col,rot,gain);
  const pitch = 17.6;

  // Spider supporting each manifold. The retracted inner ends are buried in
  // the ship's shoulder and the outboard knuckles carry sleeved pivot axes.
  for (const [i,z] of [365,431,469,519].entries()) {
    const u=18, end=z+8;
    for (const y of [17,-17]) {
      link([-27,y,z-26],[u,0,end],2.15,'steel');
      link([-25,y,z+30],[u,0,end],1.3,'ti');
      link([-14,y*.73,z-16],[11,0,end],2.63,'ivory');
      link([-11,y*.66,z+19],[12,0,end],1.76,'cobalt');
    }
    k.cyl(pos(u,0,end),7.15,19.6,'slate');
    for (const d of [-8,8]) {
      k.cyl(pos(u,0,end+d),7.85,2.1,'silver');
      k.cyl(pos(u,0,end+d*1.23),6.11,1.95,'ochre');
    }
    box(20,0,end,[14,12,10],'navy');
    box(21.1,5.18,end,[13.15,4.1,8.6],i%2 ? 'cobalt':'ivory');
    for (let t=0; t<5; t++)
      chip(21,7.42,end-3+1.45*t,[7,.43,.55],t===0?'amber':'steel');
  }
  for (let n=0;n<3;n++) link([14+n*3.48,0,361],[14+n*3.48,0,535],1.73,['copper','iron','ti'][n]);

  for (let bank=0;bank<2;bank++) {
    const lead = bank ? u=>454+.606*u : u=>338+.809*u;
    const width = bank ? u=>75-.245*u : u=>91-.221*u;
    const count = bank ? 9:11;
    const start = 22, finish = start+pitch*count;
    const trail=u=>lead(u)+width(u);
    // Torsion box of the leading edge, diminishing from 9 to 3 metres thick.
    // Rails separate on the underside to expose the repeating triangular web.
    for (let n=0; n<count; n++) {
      const a=start+n*pitch,b=a+pitch,m=(a+b)/2;
      const d=4.75-2.64*n/count;
      const hue=n<2 || n===count-3 ? 'cobalt' : 'ivory';
      const p=(u,y,e=0)=>pos(u,y,lead(u)+e);
      const q=(u,y,e=0)=>pos(u,y,trail(u)+e);
      k.beam(p(a,0),p(b,0),1.82*d,d*1.48,'slate');
      k.beam(p(a+.13,d*.42),p(b-.13,d*.42),1.77*d,d*.78,hue);
      k.pipe(p(a-.13,-d*.71),p(b+.08,-d*.71),.73,'steel');
      k.pipe(p(a-.12,-d*.33,-d*.83),p(b+.15,-d*.33,-d*.83),.53,'copper');
      k.pipe(q(a,0),q(b,0),.94,'ti');
      k.pipe(q(a,0,1.37),q(b,0,1.37),.66,'iron');
      for (let i=0; i<3; i++) {
        const u0=a+i*pitch/3,u1=u0+pitch/3,off= i%2 ? .31 : -.72;
        k.pipe(p(u0,d*off,-d*.58),p(u1,-d*(off+.41),-d*.58),.39,'silver');
      }
      if (n%3===1) k.pipe(p(a+1,d*.75,-d*.73),p(b-2,d*.75,-d*.73),.42,'ice',.54);
      for (const u of n===count-1?[a,b]:[a]) {
        const w=width(u);
        link([u,0,lead(u)+1],[u,0,trail(u)],1.31,'steel');
        box(u,0,lead(u)+3,[4.8,5.8,9.3],hue);
        box(u,0,trail(u)-2,[3.5,3.4,7.6],'slate');
        for (const face of [1,-1]) {
          chip(u,face*1.43,lead(u)+w*.52,[1.44,.59,w-7.6],'ti');
          chip(u,face*1.79,lead(u)+w*.47,[.65,.28,w*.68],'copper');
          for (const t of [.21,.49,.77]) chip(u,2*face,lead(u)+w*t,[2.25,.54,1.38],'iron');
          chip(u,face*3,lead(u)+4,[3.42,.48,3.1],'navy');
          chip(u,face*3.34,lead(u)+4,[1.52,.2,1.3],n%3===0?'lamp':'ochre');
        }
      }

      // Individual graphite heat pipes are visible edge-on. A fall in heat
      // outboard and towards each return gives the blackbody cells a gradient.
      const cellW=(pitch-3.08)/6;
      const rows=bank ? 4:5;
      const shade=.86+.16*k.rand()-.31*n/count;
      for (let j=0;j<6;j++) {
        const u=a+1.54+(j+.5)*cellW;
        const pitchZ=(width(u)-8.6)/rows;
        const column = .84+.24*k.rand();
        for (let r=0;r<rows;r++) {
          const z=lead(u)+5.25+(r+.5)*pitchZ;
          const gain=shade*column*(1.14-.29*r/rows)*(.93+.125*k.rand());
          chip(u,0,z,[cellW-.16,.91,pitchZ-.35],'heat',gain);
          chip(u,0,z+pitchZ/2,[cellW+.09,1.12,.33],r===rows-1?'copper':'iron');
        }
        chip(u+cellW*.5,0,lead(u)+width(u)*.51,[.18,1.04,width(u)-6.5],j%3===0?'steel':'iron');
        box(u,0,trail(u)-2.45,[cellW-.07,1.8,2.72],j%2===0?'steel':'iron');
      }
      for (const f of [-1,1]) {
        k.beam(p(a+1.3,f*1.53,4),p(b-1.3,f*1.53,4),1.27,.74,'iron');
        k.beam(q(a+1.3,f*.83,-2.6),q(b-1.3,f*.83,-2.6),.71,.46,'ti');
      }
    }
    // Rounded end caps and isolated navigation emitters on the wing tips.
    k.cyl(pos(finish,0,lead(finish)+11),3.16,19.8,'ivory');
    k.cyl(pos(finish,0,lead(finish)+7),3.35,4,'cobalt');
    k.cyl(pos(finish,0,lead(finish)+.8),2.81,2.1,'steel');
    k.ball(pos(finish,0,lead(finish)-.52),[2.62,2.62,1.43],side===1?'aqua':'red');
    link([finish,0,trail(finish)],[finish,0,trail(finish)+8],.64,'silver');
    k.ball(pos(finish,0,trail(finish)+8),[1.82,1.82,2.05],'ice');
  }
}
