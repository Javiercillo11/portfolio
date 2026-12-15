import * as THREE from 'three';

/* Atlas de símbolos de código para las partículas del fondo: 8 × 8 celdas en Martian Mono, en blanco
   (el color lo pone cada shader). Se pinta al momento y se repinta cuando la fuente termina de cargar. */
export const GLYPH_GRID = 8;
const CELL = 64;
const TOKENS = [
  '{', '}', '(', ')', '[', ']', '<', '>', '/', ';', '=', '+', '*', '&', '|', '!',
  '?', ':', '#', '$', '%', '_', '0', '1', '0', '1', '=>', '</', '/>', '{}', '&&', '||',
  '!=', '==', '++', '//', '0x', '()', '[]', '::', '->', 'fn', 'if', 'id', '01', '10', '<>', '..',
  '@', '~', '^', '"', "'", '`', '\\', '-', 'x', 'f', 'i', 'n', 'v', 'λ', '∅', '·',
];

let texture = null;

function paint(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  TOKENS.forEach((tok, i) => {
    const x = (i % GLYPH_GRID) * CELL + CELL / 2;
    const y = Math.floor(i / GLYPH_GRID) * CELL + CELL / 2 + 2;
    ctx.font = `400 ${tok.length > 1 ? 26 : 40}px "Martian Mono", ui-monospace, monospace`;
    ctx.fillText(tok, x, y);
  });
}

export function codeGlyphs() {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELL * GLYPH_GRID;
  paint(canvas);
  texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  document.fonts?.load('400 40px "Martian Mono"').then(() => {
    paint(canvas);
    texture.needsUpdate = true;
  }).catch(() => {});
  return texture;
}
