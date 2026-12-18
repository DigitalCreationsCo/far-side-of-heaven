// Small printed and organic fragments. Authored in one 512 px atlas cell
// per design. Placement sets their physical dimensions in metres.
export function litter(g,i,r,dot,stroke){
  const shape=(path,color)=>{g.fillStyle=color;g.fill(new Path2D(path));};
  function shade(blur=4){
    g.shadowColor='#1b100bb5';g.shadowOffsetX=2;g.shadowOffsetY=blur*.82;g.shadowBlur=blur;
  }
  switch(i){
    case 7:{
      // Split palm leaflets with one edge lifted off the ground.
      for(let j=0;j<6;j++){
        g.save();
        g.translate((r()-.5)*300,(r()-.5)*354);g.rotate(r()*6.283);
        const s=.62+r()*.51;g.scale(s,s);
        shade(1.5);
        shape('M-75 10 Q-58 -11 -23 -7 Q-6 -8 16 0 L47 4 L69 1 L44 7 L62 6 Q35 15 21 10 Q-42 -9 -75 10',j%2?'#765336':'#5c512e');
        g.shadowColor='transparent';
        shape('M-74 10 Q-54 -9 -22 -6 L-7 -4 Q-30 -2 -47 4 L-53 0 Z',j%2?'#a97c45':'#85733b');
        shape('M-48 -2 Q-12 -10 12 3 L40 7 Q2 6 -8 1 Q-27 -3 -48 -2','#c1965c');
        shape('M0 2 Q21 4 48 6 Q37 11 22 10 L27 8 Z','#452818');
        stroke(-64,4,7,1,.7,'#b98b5a');
        g.restore();
      }
      for(let j=0;j<8;j++){
        const x=(r()-.5)*406,y=(r()-.5)*389;
        dot(x+1,y+2,8,'#180b0878',.42,j);
        dot(x,y,7,'#483128',.5,j);
        dot(x-1,y-1,5,'#785231',.42,j);
        dot(x-2,y-1,2,'#b88754',.4,j);
      }
      break;
    }
    case 24:{
      // An uneven coat of municipal paint from a wide roller.
      for(let j=0;j<35;j++){
        const x=-206+j*12;
        stroke(x,-187+r()*21,x+3,178+r()*26,16+r()*7,j%3?'#dbd0bfb9':'#cfc6b4bd');
      }
      for(let j=0;j<1500;j++){
        const x=r()*430-215,y=r()*386-193;
        stroke(x,y,x+.1,y+1+r()*8,r()*2,'#f9f2da2f');
      }
      break;
    }
    case 25:{
      const designs=[['#70352c','VIDA'],['#426558','OJO'],['#312734','8'],['#a9542a','SON']];
      for(let k=0;k<4;k++){
        g.save();g.translate((k%2-.5)*133+13*k,(Math.floor(k/2)-.5)*166+9*k);
        g.rotate((r()-.5)*.78);shade(5);
        g.fillStyle='#dfd5b8';g.fillRect(-85,-65,170,130);g.shadowColor='transparent';
        g.fillStyle=designs[k][0];g.fillRect(-78,-59,156,119);
        g.font='900 51px sans-serif';g.textAlign='center';g.fillStyle='#f5e8cb';
        g.fillText(designs[k][1],0,12,137);g.font='bold 13px sans-serif';g.fillText('PORT SOLANA',0,40);
        shape('M40 -59 L78 -21 L75 -57 Z','#170b0e9d');
        shape('M40 -65 L85 -19 L85 -65 Z','#e2d7bf');
        g.restore();
      }
      break;
    }
    case 26:{
      // A crushed wax-paper drink cup seen on its side. The rim folds
      // inwards twice and the dye breaks across the compressed folds.
      shade(16);g.rotate(.37);
      shape('M-181 -74 Q-194 -19 -171 54 L-69 73 L-46 55 L77 99 L174 93 L186 -112 L-23 -51 L-65 -88 Z','#d9d0b5');
      g.shadowColor='transparent';
      shape('M-127 -75 L-71 -81 L-26 -45 L110 -95 L95 -33 L70 92 L-38 47 L-71 67 L-124 54 Z','#9c4034');
      shape('M-154 24 L-33 18 L41 57 L144 15 L158 87 L80 102 L-41 53 L-70 71 L-161 53 Z','#37252487');
      shape('M-148 -71 L-65 -85 L-24 -43 L-47 -32 L-94 -55 Z','#f3cb9764');
      shape('M2 -31 Q41 -55 62 -31 L28 21 L47 63 Q-4 20 2 -31','#eacc91');
      shape('M169 -121 Q215 -99 166 -15 Q118 52 179 90 Q117 124 119 49 Q143 -36 122 -92 Z','#e9e0cb');
      shape('M164 -103 Q194 -90 155 -18 Q115 62 163 83 Q121 87 130 45 Q154 -40 132 -85 Z','#624c39');
      stroke(-131,15,-33,18,3,'#f0dbbc');stroke(-52,-7,109,-68,1.8,'#d6bc9f');
      break;
    }
    case 27:{
      shade(11);
      shape('M-94 -211 L95 -195 L84 -38 L113 4 L91 198 L-72 209 L-97 158 L-84 -7 L-106 -29 Z','#d5cebd');
      g.shadowColor='transparent';
      g.fillStyle='#535047';g.textAlign='center';g.font='bold 23px monospace';g.fillText('ISLA  24',0,-151);
      for(let j=0;j<21;j++){
        const y=17*j-123;
        if(j===7||j===12)continue;
        stroke(-64,y,-15+r()*42,y+1,3,'#504d46a0');stroke(48,y,72,y,4,'#51473fa6');
      }
      shape('M-106 -29 L84 -39 L113 4 L-79 -6 Z','#54453255');
      shape('M-97 158 L-48 172 L-72 209 Z','#f7edd6');
      break;
    }
    case 28:{
      // A faded crown cap, a torn cork filter and a burnt paper stub.
      shade(4);
      const x=104,y=-107;
      for(let j=0;j<20;j++)dot(x+Math.sin(j*.314)*27,y+Math.cos(j*.314)*27,4,'#302f29');
      dot(x,y,28,'#777064');g.shadowColor='transparent';
      dot(x-1,y-2,23,'#3e7163');
      stroke(x-12,y+6,x,y-7,5,'#ccc3a0');stroke(x,y-7,x+12,y+6,4,'#ccc3a0');
      for(const side of [1,-1]){
        g.save();g.translate(124*side,68-47*side);g.rotate(side*1.67+.35);
        stroke(-30,4,34,4,21,'#211a1780');
        stroke(-27,0,29,0,15,'#ccbea0');
        stroke(-27,0,-3,0,16,'#b16e34');stroke(-29,-4,-3,-4,4,'#dfac65');
        stroke(22,0,33,0,17,'#4c433a');stroke(24,-4,33,-4,5,'#81796b');g.restore();
      }
      break;
    }
    case 29:{
      let a=0;
      for(let k=0;k<69;k++){
        const y=-228+k*6.57,b=.95*a+13*(r()-.48),t=9+r()*5;
        stroke(a,y,b,y+6.8,t+3,'#49362f96');
        stroke(a,y,b,y+6.8,t,'#1d1918f8');stroke(a-2,y,b-2,y+6.7,1.5,'#7269607e');a=b;
      }
      break;
    }
  }
}