import * as T from './vendor/three.module.js';
import {material,u,sky,shadows,reflections} from './light.js';
import {foundation,cascades,ocean} from './tide.js';
import {city} from './city.js';
import {Lens} from './lens.js';
import {flight,duration} from './flight.js';
import {illuminate} from './district.js';
import {plant} from './canopy.js';
import {traffic} from './traffic.js';

const params=new URLSearchParams(location.search), offline=params.has('capture');
const canvas=document.getElementById('film');
const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',antialias:false,preserveDrawingBuffer:offline});
renderer.info.autoReset=false;
const width=()=>offline?Number(params.get('w')):Math.min(1600,Math.round(Math.min(innerWidth,innerHeight*16/9)*devicePixelRatio));
const w=width(),h=Math.round(w*9/16);
const camera=new T.PerspectiveCamera(30,16/9,.095,1450);
const quality=offline||params.has('hq')||(!matchMedia('(pointer: coarse)').matches&&!params.has('light'));
const lens=new Lens(renderer,w,h,quality);
const world=new T.Scene(), blocks=new T.Group(), surface=new T.Group();
foundation(blocks);
city(blocks);
const animate=traffic(blocks,world);
shadows(renderer,blocks,quality);
world.add(blocks,sky(),surface);
plant(world);illuminate(world);
animate(0);
reflections(renderer,world,quality);
ocean(surface);cascades(surface);
const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
const gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
function frame(t){
    u.clock.value=t;
    flight(camera,t,16/9);
    animate(t);
    renderer.info.reset();
    lens.draw(world,camera,surface);
}
const api=window.vespera={duration,frame,gpu,info:renderer.info.render,camera};
if(!offline){
    let pos=0,previous=performance.now(),paused=false;
    const play=()=>{paused=!paused;previous=performance.now()};
    canvas.addEventListener('click',play);
    addEventListener('keydown',e=>{
        if(e.code==='Space'){e.preventDefault();play()}
        if(e.key==='Home')pos=0;
        if(e.key==='ArrowRight')pos=Math.min(duration,pos+3);
        if(e.key==='ArrowLeft')pos=Math.max(0,pos-3);
        frame(pos);
    });
    addEventListener('resize',()=>{
        lens.resize(width(),Math.round(width()*9/16));frame(pos);
    });
    function tick(time){
        if(!paused){
            pos=(pos+Math.min(.12,Math.max(0,(time-previous)/1000)))%duration;
            frame(pos);
        }
        previous=time;requestAnimationFrame(tick);
    }
    frame(0);previous=performance.now();
    requestAnimationFrame(tick);
}
api.ready=true;
