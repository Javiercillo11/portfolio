import {
  siAngular, siReact, siHtml5, siJavascript, siThreedotjs, siBlender, siNestjs, siSpringboot, siLaravel, siClaude,
  siPostgresql, siMongodb, siDocker, siTeamcity, siGit, siCypress,
} from 'simple-icons';

/* Iconos de las skills, por la clave data-icon de cada etiqueta del documento.
   Logotipos: relleno · conceptos sin marca: un glifo de línea · e2e: su propio texto. */
const logo = (icon) => ({ d: icon.path });
const glyph = (d) => ({ d, stroke: true });

export const skillIcons = {
  angular: logo(siAngular), react: logo(siReact), html: logo(siHtml5), javascript: logo(siJavascript),
  three: logo(siThreedotjs), blender: logo(siBlender),
  nestjs: logo(siNestjs), spring: logo(siSpringboot), laravel: logo(siLaravel),
  api: glyph('M8 4c-2 0-3 1-3 3v2c0 1.5-1 3-2 3 1 0 2 1.5 2 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1.5 1 3 2 3-1 0-2 1.5-2 3v2c0 2-1 3-3 3'),
  claude: logo(siClaude),
  agents: glyph('M12 3v3M6 6h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM9 11v3M15 11v3'),
  workflows: glyph('M4 4h6v5H4zM14 15h6v5h-6zM7 9v5a3 3 0 0 0 3 3h4'),
  sql: glyph('M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'),
  postgresql: logo(siPostgresql), mongodb: logo(siMongodb),
  docker: logo(siDocker),
  cicd: glyph('M7 8a4 4 0 1 0 0 8c3 0 7-8 10-8a4 4 0 1 1 0 8c-3 0-7-8-10-8z'),
  teamcity: logo(siTeamcity), git: logo(siGit),
  cypress: logo(siCypress),
  e2e: { text: 'e2e' },
  cleancode: glyph('M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14'),
};

/* Dibuja el icono en un lienzo 2D, dentro de un cuadrado de lado size con origen en (0, 0). */
export function drawIcon(ctx, icon, size, color = '#fff') {
  ctx.save();
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = ctx.strokeStyle = color;
  if (icon.text) {
    ctx.font = '400 11.5px "Martian Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon.text, 12, 12.6);
  } else if (icon.stroke) {
    ctx.lineWidth = 1.9;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.stroke(new Path2D(icon.d));
  } else {
    ctx.fill(new Path2D(icon.d));
  }
  ctx.restore();
}

/* Contenido SVG del icono, en un espacio de 24 × 24. */
export function iconMarkup(icon) {
  if (icon.text) return `<text x="12" y="12.6" text-anchor="middle" dominant-baseline="central" font-size="11.5" fill="currentColor">${icon.text}</text>`;
  if (icon.stroke) return `<path d="${icon.d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<path d="${icon.d}" fill="currentColor"/>`;
}
