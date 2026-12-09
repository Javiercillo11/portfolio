# portafolio

Portafolio personal de Javier Sánchez (ES/EN). La portada es una escena WebGL: una columna vertebral holográfica que gira con el scroll y despliega una tarjeta por sección; al pinchar una tarjeta se abre su contenido y se cierra al seguir haciendo scroll.

Hecho sin framework de UI: JavaScript (ES modules), HTML y CSS sobre Vite, con la escena en Three.js.

## Stack tecnológico

| Área | Herramientas |
| --- | --- |
| Base | JavaScript (ES2022, módulos), HTML y CSS, sin framework de UI |
| Build y desarrollo | [Vite](https://vite.dev) y [vite-plugin-glsl](https://github.com/UstymUkhman/vite-plugin-glsl) para importar los shaders |
| 3D | [Three.js](https://threejs.org) (WebGL 2): GLTFLoader con descompresión meshopt, MeshSurfaceSampler y RoundedBoxGeometry |
| Shaders y efectos | GLSL propio (tarjetas de vidrio, columna, órbitas, partículas, cúpula) y [postprocessing](https://github.com/pmndrs/postprocessing): bloom, profundidad de campo, aberración cromática, viñeta, tone mapping y efectos propios de agua y gradación |
| Texto en 3D | [troika-three-text](https://github.com/protectwise/troika/tree/main/packages/troika-three-text) |
| Animación y scroll | [GSAP](https://gsap.com) para las transiciones y [Lenis](https://lenis.darkroom.engineering) para el scroll suave |
| Interfaz 2D | Canvas 2D (portadas animadas de las tarjetas), SVG (metro, pipeline) y CSS para el panel de detalle |
| Tipografía e iconos | [Martian Mono](https://fontsource.org/fonts/martian-mono) (Fontsource) y [Simple Icons](https://simpleicons.org) |
| Modelos 3D | [Blender](https://www.blender.org) (preparación con `tools/prepare_spine.py`) y [glTF Transform](https://gltf-transform.dev) para optimizar los `.glb` |
| Herramientas de desarrollo | [lil-gui](https://lil-gui.georgealways.com) (calibración con `?gui`) y [stats.js](https://github.com/mrdoob/stats.js) |
| Idiomas | i18n propio en `src/i18n.js` (español e inglés) |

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
- `src/ui`: panel de detalle y sus vistas (terminal Dockerfile de «Sobre mí», metro de Experiencia, prisma de Proyectos, pipeline de Formación), HUD y página sin 3D.
- `src/shaders`, `src/post`: shaders y postproceso.
- `src/content`: paleta y parámetros de la escena (`theme.js`), fuentes, iconos y cálculo de la experiencia.
- `tools/prepare_spine.py`: script de Blender que prepara el modelo. Después se comprime con
  `npx gltf-transform optimize assets-src/spine/spine.glb public/models/spine.glb --compress meshopt --simplify false --texture-compress false`.

## Créditos

Modelo 3D: «[Spine (collection of thunthu)](https://sketchfab.com/3d-models/spine-collection-of-thunthu-1ce94666922f48c9b68cd0e196b74a0a)» de thunthu en Sketchfab, licencia [Creative Commons Atribución](https://creativecommons.org/licenses/by/4.0/). Modificado: reescalado, separado en piezas y con material propio.
