/* Solo en desarrollo (?gui): calibrar el look sobre el modelo real. */
import GUI from 'lil-gui';
import Stats from 'stats.js';

export function setupDevTools({ post, spine, orbits }) {
  const stats = new Stats();
  document.body.append(stats.dom);
  (function loop() { stats.update(); requestAnimationFrame(loop); })();

  const gui = new GUI({ title: 'Escena' });
  const bloom = gui.addFolder('Bloom');
  bloom.add(post.bloom, 'intensity', 0, 4, 0.01);
  bloom.add(post.bloom.luminanceMaterial, 'threshold', 0, 1, 0.01);
  bloom.add(post.bloom.luminanceMaterial, 'smoothing', 0, 1, 0.01);
  bloom.add(post.bloom.mipmapBlurPass, 'radius', 0, 1, 0.01);

  const col = gui.addFolder('Columna');
  const u = spine.uniforms;
  col.add(u.uRim, 'value', 0, 4, 0.01).name('fresnel');
  col.add(u.uBody, 'value', 0, 4, 0.01).name('núcleo');
  col.add(spine.edgeUniforms.uOpacity, 'value', 0, 1, 0.01).name('contornos');
  col.add(spine.sparkUniforms.uSize, 'value', 0, 0.3, 0.005).name('destellos');
  for (const [name, uni] of [['azul', u.uBlue], ['cian', u.uCyan], ['violeta', u.uViolet], ['núcleo blanco', u.uCore]]) {
    col.addColor({ c: `#${uni.value.getHexString()}` }, 'c').name(name).onChange((v) => uni.value.set(v));
  }

  const orb = gui.addFolder('Órbitas');
  const o = { linea: 0.9, puntos: 0.11 };
  orb.add(o, 'puntos', 0, 0.4, 0.005).onChange((v) => orbits.items.forEach((it) => { it.ptU.uSize.value = v; }));
}
