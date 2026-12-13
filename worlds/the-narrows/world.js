// The Narrows by ramijayd. upstream/ holds the original sources, unmodified. The film builds its own
// renderer and camera; the host hands it the shared renderer and steers its camera, and the 27 s
// storm loops around the player.
import { film, duration } from './upstream/scene.js';

const PREVIEW_TIME = 2.425;

export async function create({ baseUrl, followCameras }) {
  const images = ['noise.png', 'inlet.png', 'bolts.png'].map(file => new URL(`upstream/${file}`, baseUrl).href);
  const show = await film(document.createElement('canvas'), images, false);
  followCameras();
  show.render(PREVIEW_TIME);
  return {
    resize: (width, height) => show.resize(width, height),
    frame: ({ time }) => show.render((PREVIEW_TIME + time) % duration),
  };
}
