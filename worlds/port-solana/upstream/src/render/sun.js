import {SunLight} from 'three/addons/lights/SunLight.js';
import {SunLightShadow} from 'three/addons/lights/SunLightShadow.js';
import {ShaderChunk,Frustum,Matrix4,Vector3,Vector4,OrthographicCamera,PCFShadowMap} from 'three';

// r187 exposes the atlas and cascade uniforms through SunLightShadow. Extend
// its two-viewport layout to four overlapping, texel-aligned frustum slices.
const slices=4;
const stagger=[1,2,1,3,1,2];
// At a stationary viewpoint, cache the outer 211–600 m tile for eleven
// frames and the 65–211 m tile for five. Zero means just the near pass.
const steady=[1,2,1,0,1,3,1,2,1,0,1,0];
class CoastalShadow extends SunLightShadow {
  constructor(renderer){
    super();
    this.renderer=renderer;
    this.candidates=[0,1,2,3];this.rendering=false;this.tick=0;this.stable=0;
    this.previousEye=new Vector3();this.previousLook=new Vector3();this.look=new Vector3();this.previousKey=new Vector3();this.clearTile=new Vector4();
    this._viewportCount=slices;this._frameExtents.set(2,2);
    while(this._cameras.length<slices){
      this._cameras.push(new OrthographicCamera());this._matrices.push(new Matrix4());
      this._frustums.push(new Frustum());this._cascadeData.push(new Vector4());this._viewports.push(new Vector4())
    }
    this.radius=1.75;this.normalBias=.022;this.bias=-.000012;
    this.axes=new Matrix4();this.view=new Matrix4();
    this.up=new Vector3();this.origin=new Vector3();this.center=new Vector3();
  }
  schedule(eye,key,cache,balanced){
    this.look.setFromMatrixColumn(eye.matrixWorld,2);
    const cut=!cache||!this.map||this.needsUpdate||this.tick<4||
      eye.position.distanceToSquared(this.previousEye)>3*3||
      this.previousLook.dot(this.look)<.999||this.previousKey.dot(key)<.9999||
      this.lastFov!==eye.fov||this.lastAspect!==eye.aspect;
    this.stable=!cut&&eye.position.distanceToSquared(this.previousEye)<.0001&&
      this.previousLook.dot(this.look)>.99999995&&this.previousKey.dot(key)>.9999995?this.stable+1:0;
    this.previousEye.copy(eye.position);this.previousLook.copy(this.look);
    this.previousKey.copy(key);this.lastFov=eye.fov;this.lastAspect=eye.aspect;
    const list=this.candidates;
    // Keep near traffic at full rate and spread the other three atlas
    // tiles over six frames. No large third traversal on steady frames.
    list.length=1;
    if(cut)list.push(1,2,3);
    else if(balanced){
      const pattern=this.stable>=12?steady:stagger;
      const tile=pattern[this.tick%pattern.length];if(tile)list.push(tile)
    }
    else{
      list.push(1);
      if(this.tick%3===0)list.push(2);
      if(this.tick%6===1)list.push(3)
    }
    this.tick++
  }
  getViewportCount(){return this.rendering?this.candidates.length:slices}
  getCamera(i=0){return this._cameras[this.rendering?this.candidates[i]:i]}
  getFrustum(i=0){return this._frustums[this.rendering?this.candidates[i]:i]}
  getViewport(i){
    if(!this.rendering)return this._viewports[i];
    const slice=this.candidates[i];
    // Three clears its target before face zero. Clip to the near tile.
    // Each further selected tile gets its own clear, never a cached tile.
    if(i>0&&this.map.scissorTest){
      const size=this.mapSize.x;
      this.renderer.state.scissor(this.clearTile.set((slice&1)*size,(slice>>1)*size,size,size));
      this.renderer.clear()
    }
    return this._viewports[slice]
  }
  updateMatrices(light,eye){
    if(!eye)return;
    const {axes,up,origin,center,view}=this;
    up.set(0,1,0);if(Math.abs(light.position.y)>.995)up.set(0,0,1);
    axes.lookAt(light.position,origin,up);
    view.copy(axes).transpose().multiply(eye.matrixWorld);
    const p=eye.projectionMatrix.elements,k=1/(p[0]*p[0])+1/(p[5]*p[5]);
    const border=4/this.mapSize.x;
    if(this.rendering){
      this.map.scissorTest=this.candidates.length<slices;
      this.map.scissor.set(0,0,this.mapSize.x,this.mapSize.y);
    }
    for(let i=0;i<slices;i++){
      // Retain both the cached depths and the exact transform that wrote them.
      if(this.rendering&&!this.candidates.includes(i))continue;
      const c=this._cameras[i],tile=this._viewports[i];
      c.userData.psCascade=i;c._reversedDepth=eye.reversedDepth;
      tile.set((i&1)+border,(i>>1)+border,1-2*border,1-2*border);
      const a=i?this._cascadeData[i-1].z:eye.near,b=this.depths[i];
      this._cascadeData[i].set(i?a:-1e8,b,b-(b-a)*.13,0);
      const mid=(a+b)*.5;
      // Sphere fixed under rotation. Padding absorbs subpixel jitter and PCF.
      const r=Math.ceil(Math.sqrt(b*b*k+(b-mid)**2)*16+1)/16;
      const texel=2*r/(this.mapSize.x-8);
      center.set(0,0,-mid).applyMatrix4(view);
      center.x=Math.round(center.x/texel)*texel;center.y=Math.round(center.y/texel)*texel;
      const reach=r+Math.min(460,135+r*.94);
      center.z+=reach;
      c.position.copy(center).applyMatrix4(axes);c.quaternion.setFromRotationMatrix(axes);
      c.left=c.bottom=-r;c.right=c.top=r;c.near=.1;c.far=reach+r+2;
      c.updateProjectionMatrix();c.updateMatrixWorld();
      this._updateMatrix(c,this._matrices[i],this._frustums[i],tile)
    }
  }
}
export function createSun(g){
  const {scene,renderer:r,uniforms:u}=g;
  ShaderChunk.shadowmap_pars_fragment=ShaderChunk.shadowmap_pars_fragment.replace('#define SUN_LIGHT_CASCADES 2','#define SUN_LIGHT_CASCADES 4');
  const sun=new SunLight(),shadow=sun.shadow=new CoastalShadow(r);
  function scheduleShadows(){
    const renderShadow=r.shadowMap.render;
    r.shadowMap.render=function(lights,world,eye){
      if(world!==scene||!r.shadowMap.enabled)return renderShadow.apply(this,arguments);
      shadow.schedule(eye,sun.position,g.params.shadowCache!=='0',g.params.shadowBalance!=='0');
      shadow.rendering=true;
      try{return renderShadow.apply(this,arguments)}
      finally{shadow.rendering=false}
    };
  }
  scheduleShadows();
  r.domElement.addEventListener('webglcontextrestored',()=>{
    shadow.tick=0;shadow.needsUpdate=true;
    scheduleShadows()
  });
  sun.name='Coastal key';scene.add(sun);sun.castShadow=true;
  r.shadowMap.type=PCFShadowMap;
  let key;
  return {
    sun,
    quality(q){
      const size={low:512,medium:1024,high:2048,ultra:3072}[q];
      shadow.depths=({low:[12,32,75,175],medium:[14,45,140,340],high:[18,65,211,600],ultra:[22,85,260,780]})[q];
      shadow.mapSize.setScalar(size);
      r.shadowMap.enabled=g.params.shadows!=='0';shadow.needsUpdate=true
    },
    update(){
      if(g.env?.light&&g.env.light!==key){key=g.env.light;key.visible=false}
      if(key){
        sun.position.copy(g.env.lightDirection||u.uSunDir.value);
        sun.color.copy(key.color);sun.intensity=key.intensity
      }else{
        sun.position.copy(u.uSunDir.value);
        sun.color.copy(u.uSunColor.value);sun.intensity=1
      }
    }
  }
}
