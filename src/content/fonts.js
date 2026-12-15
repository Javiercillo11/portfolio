/* Tipografía de la interfaz 3D. Para cambiarla (p. ej. a NB Architekt, con licencia web):
   sustituye estas importaciones por los archivos nuevos y el nombre en --hud-mono (styles.css).
   Las tarjetas 3D necesitan .woff o .ttf; .woff2 no sirve para troika-three-text. */
import '@fontsource/martian-mono/latin-300.css';
import '@fontsource/martian-mono/latin-400.css';
import cardRegular from '@fontsource/martian-mono/files/martian-mono-latin-400-normal.woff?url';
// Títulos de las secciones: Kode Mono, cuadrada y de trazo fino, con la I con remates (OFL). En CSS, --section-font.
import '@fontsource/kode-mono/latin-400.css';
import sectionFont from '@fontsource/kode-mono/files/kode-mono-latin-400-normal.woff?url';

export const cardFonts = { title: sectionFont, text: cardRegular };
