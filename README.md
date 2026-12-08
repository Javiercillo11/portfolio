# portafolio

Portafolio personal de Javier Sánchez (ES/EN). La portada es una escena WebGL: una columna vertebral holográfica que gira con el scroll y despliega una tarjeta por sección; al pinchar una tarjeta se abre su contenido y se cierra al seguir haciendo scroll.

Hecho con Vite, Three.js, GSAP y Lenis, sin framework de UI.

## Uso

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # genera dist/
```

- `?lang=en` carga la página en inglés.
- `/#/proyectos` (o cualquier id de sección) abre directamente ese detalle.
- `?gui` muestra, solo en desarrollo, el panel para calibrar colores y bloom.
- Si el navegador no tiene WebGL 2, se muestra el portafolio sin 3D (tema claro y oscuro).

## Estructura

- `index.html`: contenido de las secciones (fuente única para las tarjetas, el panel de detalle y la página sin 3D) e interfaz superpuesta.
- `src/core`: orquestador, estado, scroll, rutas y carga.
- `src/world`: columna, plataforma, órbitas, fondo, partículas y tarjetas.
- `src/shaders`, `src/post`: shaders y postproceso.
- `src/content/theme.js`: paleta y parámetros de la escena.
- `tools/prepare_spine.py`: script de Blender que prepara el modelo. Después se comprime con
  `npx gltf-transform optimize assets-src/spine/spine.glb public/models/spine.glb --compress meshopt --simplify false --texture-compress false`.

## Créditos

Modelo 3D: «[Spine (collection of thunthu)](https://sketchfab.com/3d-models/spine-collection-of-thunthu-1ce94666922f48c9b68cd0e196b74a0a)» de thunthu en Sketchfab, licencia [Creative Commons Atribución](https://creativecommons.org/licenses/by/4.0/). Modificado: reescalado, separado en piezas y con material propio.
