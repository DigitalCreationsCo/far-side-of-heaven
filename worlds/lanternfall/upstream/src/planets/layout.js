export const radius = {giant:60e6, volcano:1.81e6, ocean:6.2e6};
export const strike = {x:-19, y:4, z:-131, r:9, t:.70};
export const lakes = [
  {x:80, z:-1748, rx:365, rz:305}, {x:-210,z:-255,rx:220,rz:150},
  {x:300,z:-1020,rx:290,rz:170}, {x:-520,z:-3050,rx:365,rz:400}, {x:-805,z:-1460,rx:250,rz:550}
];
export const vents = [{x:-88,z:-530},{x:100,z:-860},{x:-97,z:-1190},{x:160,z:-2260}];
export function random(seed) {
  let s=seed>>>0;
  return ()=> {s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296};
}
