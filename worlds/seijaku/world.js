// The original single-file page in upstream/index.html runs unmodified inside the host;
// see src/page-world.js for how it is wired to the shared renderer and camera.
// Wait for the page's own loader to finish, so the plot is centred on its opening shot.
export const create = ({ loadPage }) => loadPage('upstream/index.html', {
  readyWhen: page => {
    const loader = page.document.getElementById('loader');
    return !loader || loader.classList.contains('done');
  },
});
