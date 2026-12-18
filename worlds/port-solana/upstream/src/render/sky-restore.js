// In the absence of an owner-provided restore hook, remember the startup
// render passes that populate the sky LUTs, vapour volume and reflection cube.
// No pixels are copied back, and no frame-time interception remains installed.
export async function initializeSky(g,init,callbacks){
  const r=g.renderer,render=r.render,initial=callbacks.size,passes=[];
  const bake=new Set(['Atmospheric transmittance','Multiple scattering','Sky view',
    'Periodic vapour volume','Cumulus scattering','Cloud reprojection','Cloud shadows',
    'Probe capture','Wet and dry surface radiance']);
  const perDraw=['slice','face','alphaSq','lodOffset','history','cloudField','reset','jitter'];
  r.render=function(mesh,camera){
    const target=r.getRenderTarget(),u=mesh.material?.uniforms;
    if(target&&u&&bake.has(mesh.material.name)){
      const values=perDraw.filter(k=>k in u).map(k=>[u[k],u[k].value]);
      passes.push({mesh,camera,target,values,face:r.getActiveCubeFace(),level:r.getActiveMipmapLevel(),
        viewport:target.isWebGLCubeRenderTarget?target.viewport.clone():null})
    }
    return render.apply(this,arguments)
  };
  try{await init(g)}finally{r.render=render}
  if(callbacks.size!==initial||!passes.length)return;
  callbacks.add(()=>{
    const current=r.getRenderTarget(),saved=new Map();
    try{
      for(const {mesh,camera,target,values,face,level,viewport} of passes){
        for(const [slot,value] of values){
          if(!saved.has(slot))saved.set(slot,slot.value);
          slot.value=value
        }
        if(viewport)target.viewport.copy(viewport);
        r.setRenderTarget(target,face,level);r.render(mesh,camera);
        // A restore may land on either half of the temporal cloud pair.
        // Initialise both from the same fresh, unblended scattering field.
        if(mesh.material.name==='Cloud reprojection'){
          const history=mesh.material.uniforms.history,other=history.value.renderTarget;
          if(other&&other!==target){
            history.value=target.texture;
            r.setRenderTarget(other);r.render(mesh,camera)
          }
        }
      }
    }finally{
      for(const [slot,value] of saved)slot.value=value;
      r.setRenderTarget(current)
    }
  })
}
