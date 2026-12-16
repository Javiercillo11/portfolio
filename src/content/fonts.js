/* Tipografía de la interfaz 3D. Para cambiarla (p. ej. a NB Architekt, con licencia web):
   sustituye estas importaciones por los archivos nuevos y el nombre en --hud-mono (styles.css).
   Las tarjetas 3D necesitan .woff o .ttf; .woff2 no sirve para troika-three-text. */
import '@fontsource/martian-mono/latin-300.css';
import '@fontsource/martian-mono/latin-400.css';
import cardRegular from '@fontsource/martian-mono/files/martian-mono-latin-400-normal.woff?url';
// Títulos de las secciones: Kode Mono, cuadrada y de trazo fino, con la I con remates (OFL). En CSS, --section-font.
import '@fontsource/kode-mono/latin-400.css';
import sectionFont from '@fontsource/kode-mono/files/kode-mono-latin-400-normal.woff?url';

// Portada: Fraunces (OFL), una serif blanda. Fina para el nombre y el texto, cursiva media para el apellido y la palabra que cambia.
import heroRegular from '@fontsource/fraunces/files/fraunces-latin-300-normal.woff?url';
import heroItalic from '@fontsource/fraunces/files/fraunces-latin-500-italic.woff?url';
import heroItalicLight from '@fontsource/fraunces/files/fraunces-latin-300-italic.woff?url';

export const cardFonts = { title: sectionFont, text: cardRegular };
export const heroFonts = { regular: heroRegular, italic: heroItalic, italicLight: heroItalicLight };
