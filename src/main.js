// Inter servida desde el propio sitio (antes venía de Google Fonts y bloqueaba el primer pintado).
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
// Las monoespaciadas de la escena 3D: la página sin 3D usa las mismas en títulos y etiquetas.
import '@fontsource/martian-mono/latin-300.css';
import '@fontsource/martian-mono/latin-400.css';
import '@fontsource/kode-mono/latin-400.css';
import { initI18n } from './i18n.js';
import { initPage } from './ui/page.js';
import { Cursor } from './ui/Cursor.js';

const root = document.documentElement;

initI18n();
initPage();
// El mismo cursor (aro y burbujas) en toda la web, con y sin 3D; solo con ratón.
if (Cursor.supported()) new Cursor();

/* Sin WebGL 2, o si la escena falla al arrancar, queda la página sin 3D. */
function fallback(error) {
  console.warn('[3D] No se pudo iniciar la escena; se muestra la página sin 3D.', error);
  root.classList.remove('is-3d');
  root.classList.add('sin-3d');
}

if (root.classList.contains('is-3d')) {
  import('./core/Experience.js').then((m) => m.start()).catch(fallback);
}
