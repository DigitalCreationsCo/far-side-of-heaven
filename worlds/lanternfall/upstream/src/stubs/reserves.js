// Second line of the orbital fleet. Keep independent seeds and absolute poses.
// The sister guarding the rings never teleports into the orbital engagement.
export function reserves({modules,scenes},film) {
 const a=modules.warden.makeSupport?.(),b=modules.hollow.makeSupport?.();
 if(!a||!b||!film.actors)return;
 const group=[a,b];
 for(const ship of group){
   scenes.near.add(ship.root);
   ship.root.visible=false;
 }
 a.root.rotation.set(-.14,1.10,-.48,'YXZ');
 b.root.rotation.set(-.10,-2.1,.64,'YXZ');
 const move=film.actors.update;
 film.actors.reserves=group.map(s=>s.root);
 film.actors.update=function(t,shot){
   move(t,shot);
   const active=t>=24.25&&t<41;
   for(const s of group)s.root.visible=active;
   if(!active)return;
   a.root.position.set(4640-35*(t-36),351250,-12800-18*(t-36));
   b.root.position.set(-2850+30*(t-31),352200,-28600+17*(t-31));
   a.pose(t);b.pose(t);
 };
}