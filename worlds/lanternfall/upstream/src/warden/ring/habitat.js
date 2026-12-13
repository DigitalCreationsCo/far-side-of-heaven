import {step,sectors,sides,at,roll} from './skin.js';

export function habitat(k,skin){
  const {arc}=skin;
  // Under the ceramic carapace, the unbroken pressure tube extends behind
  // every window bank. The reference 1 g deck is 188 metres from the axis.
  arc('charcoal',[[163,-23],[167,-30],[171,-33],[186,-33],[192,-26],
    [192,26],[186,33],[171,33],[167,30],[163,23]]);
  arc('navy',[[191.8,-7],[192.42,-6],[192.42,6],[191.8,7]]);
  for(const d of sides) {
    const side=profile=>profile.map(([r,z])=>[r,d*z]);
    arc('steel',side([[162.85,3.8],[163.3,3.8],[163.3,21],[162.35,19],[162.35,6.9]]));
    arc('ti',side([[193.6,6.2],[192,6.2],[191.7,8.8],[194,8.8]]));
    arc('copper',side([[192.2,2.95],[193.23,2.95],[193.58,3.4],[193.23,3.96],[192.2,3.96]]));
    arc('glass',side([[171.05,32.7],[186.2,32.7],[186.2,33.17],[171.05,33.17]]));
    for(let r=171.1;r<=186.04;r+=3.72)
      arc('iron',side([[r-.57,33.01],[r+.64,33.01],[r+.43,34.12],[r-.47,34.12]]));
  }
  let count=0,lit=0;
  for(let i=0;i<sectors;i++){
    const a=step*i,h=step*.5,m=i%6, entrance=m===0;
    const cobalt=(i>=3&&i<6)||i===18||i===26;
    const shade=entrance?'mist':(k.rand()<.09?'frost':'ivory');
    for(const d of sides){
      const outer=cobalt||i===23&&d===-1?'cobalt':shade;
      const inner=entrance||i===3||i===4||i===27||i===19?'cobalt':shade;
      const side=(mat,profile,lo=-h+.004,hi=h-.004,n=6)=>
        arc(mat,profile.map(([r,z,q])=>[r,z*d,q]),a+lo,a+hi,n);
      // Twin pointed, overhanging brows cast shadow across four decks of glass.
      side(outer,[[185.84,32.1,.008],[186.31,36.4,.017],[187.88,37.05,.017],
        [192.14,34.87,.008],[195.28,29.21,-.005],[196,20.71,-.017],
        [194.66,19.86,-.018],[190.52,21.1,-.014],[188.11,28.6,.002]]);
      side(inner,[[171.74,32.41,.011],[171.16,36.14,.016],[169.95,36.86,.016],
        [165.11,33.38,.004],[161.08,27.32,-.007],[160.54,14.64,-.025],
        [163.72,13.82,-.027],[165.51,24.31,-.014],[169,31.1,.003]]);
      side('steel',[[186.68,36.59,.017],[187.05,37.52,.017],
        [187.81,37.49,.017],[188.11,36.75,.017]]);
      side(i%5===2?'ochre':'ti',[[169.12,36.02,.016],[169.88,37.09,.016],
        [170.35,37.09,.016],[170.6,36.13,.016]]);
      // Slipped axial seams in the two skin layers reveal dark expansion joints.
      for(let s=0;s<2;s++) {
        const lo=(s-1)*h+.002,hi=s*h-.002;
        const crown=entrance?'navy':s===0&&m===2?'cobalt':cobalt?'ivory':outer;
        side(crown,[[191.33,7.41,.009],[195.8,7.62,.009],[197.49,10.2,.004],
          [197.12,17.91,-.013],[195.4,20.15,-.017],[191.6,20.21,-.018]],lo,hi,4);
        const q=a+(s-.5)*h-.004;
        k.box(at(q,197.18,13.1*d),[.83,9.76,5.24],'slate',roll(q));
        k.chip(at(q,197.71,13.1*d),[.37,8.48,4.7],i%4?'mist':'ti',roll(q));
        for(let j=-2;j<=2;j++){
          const e=q+j*.0073;
          k.chip(at(e,197.99,13.1*d),[.37,.77,3.44],j===2&&i%4===0?'ochre':'iron',roll(e));
        }
      }
      side(i%6===0?'ochre':'mist',[[162.56,4.86,-.019],[160.43,5,-.019],
        [159.88,11,-.024],[161,14.26,-.025],[162.95,14.33,-.025]]);
      // One mullion per column, with silhouettes of partitions, consoles and
      // blind panels against warm kitchens, blue labs and darkened bunks.
      for(let row=0;row<4;row++){
        const radius=172.96+row*3.72;
        const occupancy=.64+.31*k.rand(), warm=k.rand();
        const tint=warm<.16?'blue':warm<.43?'ice':'lamp';
        const columns=row===0&&i%3===0?10:15;
        const span=.173, pitch=span/columns;
        for(let j=0;j<columns;j++) {
          const q=a+(j+.5-columns/2)*pitch;
          const c=k.rand()<.75?tint:(k.rand()<.58?'lamp':'ice');
          const active=k.rand()<occupancy;
          const width=pitch*radius*(.76+.14*k.rand()),height=1.18+.66*k.rand();
          const rr=radius+.08-.14*k.rand();
          k.chip(at(q,rr,33.31*d),[height,width,.37],active?c:'navy',roll(q),active?.13+.56*k.rand():.8);
          if(active){lit++}count++;
          if(k.rand()<.27){
            const shutter=width*(.19+.55*k.rand());
            k.chip(at(q,rr+height*.29,33.58*d,.5*(width-shutter)),[height*.46,shutter,.23],
              k.rand()<.62?'iron':'steel',roll(q));
          }
          if(row===1)k.chip(at(q+pitch/2,178.53,33.57*d),[14.65,.157,.82],'slate',roll(q+pitch/2));
          if(row===0&&columns===10&&j<columns-1)k.chip(at(q+pitch/2,rr,33.6*d),[2.44,.27,.81],'ti',roll(q+pitch/2));
        }
      }
      // External capillary runs under removable inspection grilles break up
      // the broad curved shoulders. Every second crossfeed is kept clear.
      if((i+(d===1?0:2))%4!==0) {
        const bracket=a-.028;
        const p=(t,r,z)=>at(bracket+t/196,r,d*z);
        for(const x of [-6.7,6.7]){
          k.box(p(x,195.51,24.52),[2.52,2.95,8.89],m===4?'cobalt':'slate',roll(bracket+x/196));
          k.box(p(x,196.86,24.25),[1.35,2.21,6.26],'ivory',roll(bracket+x/196));
          k.chip(p(x,197.63,24.21),[.37,1.37,3.16],m===4?'amber':'steel',roll(bracket+x/196),.68);
        }
        for(let j=0;j<3;j++){
          const r=196.7-j*.15,z=22.69+1.36*j;
          k.pipe(p(-7.2,r,z),p(7.2,r,z),.42,j===0?'copper':'steel');
        }
        if(m!==2){
          k.box(p(1.82,196.37,24.31),[2.33,5.91,6.34],m===5?'cobalt':'mist',roll(bracket+.009));
          for(let j=0;j<4;j++)k.chip(p(.18+1.1*j,197.64,24.23),[.54,.61,4.21],'iron',roll(bracket+.009));
        }
      }
      // A recessed access tower between every pair of cabins.
      const b=a+h;
      k.box(at(b,178.56,33.72*d),[16.48,5.17,2.74],'navy',roll(b));
      k.box(at(b,178.54,35.19*d),[16.8,3.89,1.79],m===1?'cobalt':'mist',roll(b));
      k.box(at(b,178.54,36.25*d),[12.87,1.61,.84],'steel',roll(b));
      for(let j=-2;j<=2;j++)
        k.chip(at(b,178.46+j*2.28,36.76*d),[1.63,1.29,.39],j===1?(m?'lamp':'amber'):'iron',roll(b),.57);
      for(const e of sides){
        const t=b+e*.0126;
        k.pipe(at(t,170.87,34.83*d),at(t,186.56,34.83*d),.331,'copper');
        k.box(at(t,172.72,35.12*d),[2.14,1.49,1.28],'ivory',roll(t));
        k.box(at(t,184.38,35.12*d),[2.14,1.49,1.28],'ivory',roll(t));
      }
      // Radial service bays interrupt the pressure tube's outside silhouette.
      const hinge=a-.043*d;
      k.box(at(hinge,194.8,2.79*d),[5.09,12.64,5.17],entrance?'cobalt':'iron',roll(hinge));
      k.box(at(hinge,197.25,3.26*d),[1.11,10.07,4.39],i%4===0?'ochre':'ivory',roll(hinge));
      for(let j=-2;j<=2;j++){
        const p=hinge+j*.0082;
        k.chip(at(p,197.91,3.26*d),[.46,.9,3.3],j===-2?'ice':'steel',roll(p),.54);
      }
      // Cargo trunking runs between pressurized sections on the inward roof.
      const u=a+.036;
      k.box(at(u,161.21,3.22*d),[3.93,14.61,4.24],'iron',roll(u));
      for(let j=-2;j<=2;j++){
        const p=u+.013*j;
        k.pipe(at(p,159.54,.5*d),at(p,159.54,5.4*d),.63,j===1?'copper':'steel');
      }
      for(const t of [a-.081,a-.026,a+.031,a+.081]){
        k.chip(at(t,193.54,2.93*d),[2.84,1.81,5.36],i%3===0?'ti':'iron',roll(t));
        k.chip(at(t,195.05,2.6*d),[.38,1.55,2.6],k.rand()<.17?'amber':'silver',roll(t),.64);
      }
    }
    if(m===1||m===5) {
      const panel=a+.061;
      const p=(r,z,t)=>at(panel,r,z,t),q=roll(panel);
      k.box(p(194.43,0),[5.42,7.26,12.9],'iron',q);
      for(const d of sides){
        k.cyl(p(196.11,0,d*1.73),1.51,10.21,i%4?'silver':'foil');
        k.box(p(196.11,d*4.45),[4.44,7.42,1.31],'mist',q);
        k.chip(p(198.46,d*4.45),[.54,5.65,.74],i%2?'navy':'ochre',q);
      }
    }
    if(entrance) {
      // Alignment markers and inset service locks on the five lift axes.
      k.box(at(a,195.1,0),[6.34,6.21,11.61],'slate',roll(a));
      k.box(at(a,198.06,0),[1.48,5.68,10.13],'ivory',roll(a));
      k.chip(at(a,198.84,0),[.42,3.01,7.41],i===0?'amber':'blue',roll(a),.79);
    }
  }
  k.root.userData.glazing={count,lit};
}
