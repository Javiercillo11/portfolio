import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

/* La escena 3D se carga con import() desde main.js, así que el navegador no sabe que la necesita hasta haber
   descargado y ejecutado ese primer archivo. Se le avisa desde el HTML: los trozos de la escena y el modelo de la
   columna empiezan a bajar a la vez que el resto. */
function preloadScene() {
  return {
    name: 'preload-scene',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const chunks = Object.values(ctx.bundle ?? {})
          .filter((c) => c.type === 'chunk' && /^(Experience|three|vendor)-/.test(c.fileName.split('/').pop()));
        return [
          ...chunks.map((c) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${c.fileName}` }, injectTo: 'head' })),
          { tag: 'link', attrs: { rel: 'preload', as: 'fetch', crossorigin: true, href: './models/spine.glb' }, injectTo: 'head' },
        ];
      },
    },
  };
}

// Rutas relativas: el sitio se sirve desde una subcarpeta en GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [glsl(), preloadScene()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        // three por un lado y el resto de librerías por otro: bajan en paralelo y no se invalidan al tocar la escena.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 2 },
            { name: 'vendor', test: /node_modules[\\/](postprocessing|troika-[^\\/]+|gsap|lenis|bidi-js|webgl-sdf-generator)[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
});
