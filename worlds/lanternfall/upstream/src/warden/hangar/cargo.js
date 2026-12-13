const ax=[0,Math.PI/2,0], sides=[-1,1];
const paint=[0x516581,0x8a7661,0xc5bfaf,0x56616b,'navy',0x9f7a47,0x726b57,'mist',0x435271];

// Pallets are inset into two roller tracks. A black rubber apron and dark
// service gap keep the bottom edge distinct under grazing ambient light.
export function stowage({k,S,box,chip,cyl,pipe,beam},d,j,z) {
  const r=()=>k.rand(), colour=()=>paint[Math.floor(r()*paint.length)];
  const side=S*d, B=-5.89, x=(u,h,t)=>[d*u,B+h,z+t];
  const heavy=(j+(side===1?2:0))%4===1;
  const vacant=(j===0 && d>0) || (j===1 && d<0) || (j===6 && d<0) || j===10 && S*d>0;
  const slots=heavy?3:(r()<.44?2:4), period=10.92/slots;
  const u0=vacant?16.6:15.38+r()*1.38;
  for(const s of sides) {
    box(x(u0+1.48*s,.052,6.81),[.41,.16,11.42],'iron');
    chip(x(u0+1.48*s,.14,6.81),[.16,.036,11.25],'ti');
  }
  for(let l=0;l<slots;l++) {
    const t=1.35+period*(l+.5)+.2*(r()-.5);
    const tank=heavy && (l!==2 || r()>.41) || r()<.135;
    if (vacant || (j===0&&l===0) || (!tank && r()<.28)) {
      // An empty, folded chock on an otherwise bare strip of track.
      for(const s of sides) {
        box(x(u0+1.48*s,.223,t),[.51,.22,1.88],'charcoal');
        chip(x(u0+1.48*s,.34,t-.29),[.41,.045,.64],'ochre');
      }
      continue;
    }
    const u=u0+(r()-.5)*.51, span=period-.48-r()*.38, w=3.32+r()*.54;
    box(x(u,.18,t),[w+.19,.31,span+.22],'black');
    box(x(u,.32,t),[w+.16,.23,span+.19],'steel');
    if (tank) {
      // Strapped pressure cells sit on two steel saddles. Each stand
      // intersects the skid below and both flanks of the cell above.
      const radius=Math.min(1.04,span*.41), mid=.748+radius;
      const coat=r()<.62?colour():'steel';
      for (const s of sides) {
        const a=u+s*1.04;
        box(x(a,.682,t),[.51,.56,2*radius+.26],'iron');
        for(const h of sides) {
          beam(x(a,.5,t+h*.43),x(a,mid-.24,t+h*(radius+.01)),.38,.28,'ti');
          chip(x(a-.24,.586,t+h*radius*.74),[.22,.24,.31],'navy');
        }
        cyl(x(a,mid,t),radius+.053,.183,s===-1?'ti':'iron',ax);
      }
      cyl(x(u,mid,t),radius,w,coat,ax);
      const cap=u-w/2;
      cyl(x(cap,mid,t),radius*.92,.23,'iron',ax);
      cyl(x(cap-.09,mid,t),radius*.775,.15,'ti',ax);
      cyl(x(cap-.18,mid,t),radius*.61,.21,'charcoal',ax);
      cyl(x(cap-.29,mid,t),radius*.223,.18,'copper',ax);
      cyl(x(cap-.39,mid,t),radius*.16,.089,'black',ax);
      for(let q=0;q<5;++q) {
        const angle=2*Math.PI*q/5;
        cyl(x(cap-.18,mid+radius*.675*Math.sin(angle),t+radius*.675*Math.cos(angle)),.044,.037,'steel',ax);
      }
      if (r()<.58) {
        pipe(x(cap-.42,mid,t),x(cap-.42,mid-.76,t-.17),.043,'black');
        pipe(x(cap-.42,mid-.76,t-.17),x(cap-.08,.41,t-.38),.043,'black');
      }
    } else {
      const h=.65+r()*2.33, base=.399, H=base+h, face=u-w*.5;
      const key=colour(), rim=r()<.32?'ti':'iron';
      box(x(u,base+.5*h,t),[w,h,span],key);
      // Latches, impact guards, edge rails and webbing.
      for(const s of sides) {
        const zi=t+s*span*.405;
        box(x(u,base+.51*h,zi),[w+.12,h+.09,.105],rim);
        chip(x(face-.068,H-.26,zi),[.14,.31,.29],'charcoal');
        chip(x(face-.146,H-.25,zi),[.071,.14,.118],'silver');
        if (h>1.65) chip(x(u,H+.02,t+s*.216*span),[w+.13,.12,.111],s<0?'steel':0x5c442d);
      }
      chip(x(face-.031,base+.55*h,t),[.11,h*.67,span*.714],'charcoal');
      chip(x(face-.09,base+.55*h,t),[.065,h*.565,span*.665],key);
      if(r()<.48) {
        for(let f=0;f<5;f++)
          chip(x(face-.128,base+.55*h,t+(f-2)*span*.109),[.12,h*.53,.078],'iron');
      } else {
        beam(x(face-.153,base+.22*h,t-span*.33),x(face-.153,base+.84*h,t+span*.33),.082,.082,rim);
        box(x(face-.153,base+.37*h,t+span*.21),[.09,.246,.281],'ti');
      }
      for(let f=0;f<2;f++)chip(x(face-.152,base+.77*h,t-.22*span+f*.107),[.035,.064,.075],f?'ivory':'ochre');
      if(h<2 && r()>.33) {
        // Offset the smaller reusable flight cases on the top of the skid.
        const height=.66+r()*.69, dt=.14*span*(r()>.5?1:-1);
        box(x(u-.18,H+height*.5+.08,t+dt),[w*.78,height,span*.57],colour());
        box(x(u-.18,H+.12,t+dt),[w*.81,.17,span*.595],'iron');
        for(const s of sides)box(x(u-.18,H+height*.5+.08,t+dt+.22*span*s),[w*.81,height+.11,.09],'steel');
      }
      if(r()<.4) {
        for(let a=0;a<5;a++) {
          const ty=base+(.41+.18*r())*h, t0=t-.25*span+r()*.18;
          chip(x(face-.132,ty,t0),[.024,.02+.04*r(),.18+.26*r()],a%2?'iron':'ti',[.46+r()*.32,0,0]);
        }
      }
    }
  }
}

