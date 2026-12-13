import * as THREE from 'three';
import { createWakes } from './wakes.js';
import { createLava } from './lava.js';
import { createFrost } from './frost.js';
import { createTimeline } from './timeline.js';
import { createFlashes } from './glints.js';
import { createLayer as drive } from './drive/index.js';
import { createLayer as reactor } from './reactor/index.js';
import { createLayer as fragments } from './fragments/index.js';
import { createLayer as shots } from './shots/index.js';
import { createLayer as fire } from './fire/index.js';
import { createLayer as entry } from './entry/index.js';
import { createLayer as beams } from './beams/index.js';

export async function createVFX(ctx={}) {
  const near=new THREE.Group();
  near.name='LANTERNFALL • transients';
  const layers=[];
  function register(types,make) {
    const layer=make(ctx);
    layer.types=types;
    layers.push(layer);
    near.add(layer.object);
  }
  register('impact explosion ice reactor',createFlashes);
  register('ice vent explosion impact',createFrost);
  register('engine rcs missile',drive);
  register('engine missile',createWakes);
  register('reactor',reactor);
  register('impact explosion debris reactor',fragments);
  register('lava',createLava);
  register('rail pd tracer',shots);
  register('explosion impact',fire);
  register('entry',entry);
  register('laser burn damage',beams);
  return {near,...createTimeline(ctx.seed??73193,layers)};
}
