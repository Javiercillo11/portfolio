import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

// Rutas relativas: el sitio se sirve desde una subcarpeta en GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [glsl()],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
