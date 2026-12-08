import { initI18n } from './i18n.js';
import { initPage } from './ui/page.js';

const root = document.documentElement;

initI18n();
initPage();

/* Sin WebGL 2, o si la escena falla al arrancar, queda la página sin 3D. */
function fallback(error) {
  console.warn('[3D] No se pudo iniciar la escena; se muestra la página sin 3D.', error);
  root.classList.remove('is-3d');
}

if (root.classList.contains('is-3d')) {
  import('./core/Experience.js').then((m) => m.start()).catch(fallback);
}
