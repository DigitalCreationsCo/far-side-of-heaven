// The original single-file page in upstream/index.html runs unmodified inside the host;
// see src/page-world.js for how it is wired to the shared renderer and camera.
export const create = ({ loadPage }) => loadPage('upstream/index.html');
