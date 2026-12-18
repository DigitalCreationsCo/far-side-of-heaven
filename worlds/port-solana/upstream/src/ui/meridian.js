// Aperture, twin orbital vanes, polar spindle. All paths on a 100-unit plate.
// DOM-free module. Safe to import while materials are created, before UI init.
export const sigilPath=[
  'M48 1 41 31 48 39 52 39 59 31 52 1Z',
  'M48 99 41 69 48 61 52 61 59 69 52 99Z',
  'M39 13C21 17 14 34 2 44L19 40Q27 27 36 25Z',
  'M61 87C79 83 86 66 98 56L81 60Q73 73 64 75Z',
  'M61 13C75 16 88 29 98 44L75 50 58 41 64 33 76 39Q70 28 64 25Z',
  'M39 87C25 84 12 71 2 56L25 50 42 59 36 67 24 61Q30 72 36 75Z',
  'M50 43 57 50 50 57 43 50Z'
].join(' ');
export const sigilSVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-label="Meridian" fill="currentColor"><path d="'+sigilPath+'"/></svg>';
let shape;
export function drawSigil(ctx,x,y,size,color='#c2f4ee'){
  ctx.save();ctx.translate(x,y);ctx.scale(size/100,size/100);ctx.fillStyle=color;
  ctx.fill(shape??=new Path2D(sigilPath));ctx.restore();
}
export const displayFont='"Segoe UI Variable Display","Segoe UI",Arial,sans-serif';
export const dataFont='Consolas,"Lucida Console",monospace';
export function drawType(ctx,text,x,y,height,color='#f4f5ec'){
  ctx.save();ctx.font='600 '+(height*1.39)+'px '+displayFont;
  ctx.textBaseline='alphabetic';ctx.fillStyle=color;let p=x;
  for(const k of text.toUpperCase()){ctx.fillText(k,p,y+height);p+=ctx.measureText(k).width+height*.18}
  ctx.restore();return p-x;
}
export {proclamations} from './content.js';
