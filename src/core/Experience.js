import * as THREE from 'three';
import gsap from 'gsap';
import '../content/fonts.js';
import { Store, State } from './Store.js';
import { Scroll } from './Scroll.js';
import { Router } from './Router.js';
import { loadSpine } from './Assets.js';
import { Spine } from '../world/Spine.js';
import { Background } from '../world/Background.js';
import { Particles } from '../world/Particles.js';
import { Plankton } from '../world/Plankton.js';
import { Cover } from '../world/Cover.js';
import { Plunge } from '../world/Plunge.js';
import { CardRing } from '../world/CardRing.js';
import { ParticleIcons, contactIcons } from '../world/ParticleIcons.js';
import { CardCovers } from '../world/CardCovers.js';
import { PostFX } from '../post/PostFX.js';
import { Hud } from '../ui/Hud.js';
import { Corner } from '../ui/Corner.js';
import { Hero } from '../world/Hero.js';
import { initFlags } from '../ui/Flag.js';
import { palette, params } from '../content/theme.js';
import { createQuality, Governor } from './Quality.js';
import { t } from '../i18n.js';

const pad = (n) => String(n).padStart(2, '0');
const tanBrowse = Math.tan(THREE.MathUtils.degToRad(params.browseFov / 2));
// Columna que queda por encima del punto más alto del recorrido (por debajo de la última tarjeta queda al menos lo mismo).
const SPINE_SPARE = (params.spineHeight - params.helix.y0 + params.helix.lead * params.helix.dY) * params.spineScale;

// Altura de la punta de la columna, en las mismas unidades que la altura de la cámara.
const SPINE_TOP = params.spineHeight * params.spineScale;

export async function start() {
  const canvas = document.getElementById('scene');
  const loaderEl = document.getElementById('loader');
  const loaderPct = document.getElementById('loader-pct');
  // Sin entrada (enlace directo a una sección, movimiento reducido), la carga no enseña la vértebra.
  const wantsIntro = params.cover.on && !matchMedia('(prefers-reduced-motion: reduce)').matches && location.hash.length < 2;
  if (!wantsIntro) loaderEl.classList.add('is-plain');
  const sections = [...document.querySelectorAll('main section[data-card-meta]')];
  const ids = sections.map((s) => s.id);
  const store = new Store();
  // Sonido (música suave y detalles): activo por defecto; empieza a sonar cuando aparece su botón (corner.ready).
  const corner = new Corner();
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);

  /* Render, escena y cámara */
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance',
  });
  renderer.setClearColor(palette.void, 1);
  /* Toda la escena se pinta en texturas de 16 bits por canal (HDR, ondas del agua). WebGL 2 no garantiza poder pintar
     en ellas: sin la extensión no hay escena que valga, y main.js enseña la página sin 3D. */
  const gl2 = renderer.getContext();
  if (!gl2.getExtension('EXT_color_buffer_float') && !gl2.getExtension('EXT_color_buffer_half_float')) {
    renderer.dispose();
    throw new Error('Este navegador no pinta en texturas de 16 bits');
  }
  // El nivel de calidad sale de la gráfica que pinta de verdad: hace falta el contexto ya creado.
  const quality = createQuality(renderer.getContext());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(params.browseFov, 1, 0.1, 200);
  const look = new THREE.Vector3(0, 4.4, 0);

  const loaderNote = document.getElementById('loader-note');
  /* Contador de carga: sube de uno en uno. Mientras la escena no está lista se queda en 60; desde ahí hasta 100 va
     más despacio, que es cuando ya se ve la vértebra de la entrada girando. No se salta ningún número.
     Con estos pasos (60 × 20 ms + 40 × 26 ms) la pantalla de carga dura al menos 2,2 s aunque todo esté en caché. */
  let ready = false;
  const counted = new Promise((done) => {
    let n = 0;
    const step = () => {
      if (n < (ready ? 100 : 60)) {
        n += 1;
        loaderPct.textContent = `${String(n).padStart(3, '0')}%`;
        loaderEl.style.setProperty('--p', (n / 100).toFixed(2));
      }
      if (n >= 100) done();
      else setTimeout(step, ready ? 26 : 20);
    };
    step();
  });

  const gltf = await loadSpine(() => {});

  /* Mundo: el escenario (columna, racimos, polvo) retrocede en el detalle; las tarjetas no. */
  const stage = new THREE.Group();
  const spine = new Spine(gltf, store, quality);
  const particles = new Particles(store, quality);
  const plankton = new Plankton(store, quality);
  const background = new Background(store, quality);
  const ring = new CardRing(store, sections.length, quality.level.lean);
  // Coral de las tarjetas: racimos agarrados a sus bordes, dentro del anillo para girar con ellas.
  const coral = new Plankton(store, quality, { spots: ring.coralSpots, per: quality.low ? 30 : 50 });
  ring.ring.add(coral.group);
  const contactIndex = ids.indexOf('contacto');
  const icons = contactIndex >= 0 ? new ParticleIcons(ring.cards[contactIndex], quality, contactIcons) : null;
  const covers = new CardCovers(sections, ring.cards, { reducedMotion: store.reducedMotion, low: quality.low });
  // Columna de cerca: se agranda; los racimos y el polvo se estiran en vertical para acompañarla.
  const S = params.spineScale;
  spine.group.scale.setScalar(S);
  for (const m of [particles, plankton]) m.group.scale.y = S;
  stage.add(spine.group, particles.group, plankton.group);
  scene.add(background.group, stage, ring.ring, ring.group);
  // Portada nueva (params.cover): rótulo de bienvenida dentro de la escena y vértebras sueltas que se encajan con el scroll.
  const CV = params.cover;
  const cover = CV.on ? new Cover(store) : null;
  if (cover) {
    scene.add(cover.group);
    spine.cover = { assemble: 0, cloud: new THREE.Vector3(), mouse: null };
  }
  const post = new PostFX(renderer, scene, camera, store, quality, ring.focusPoint);
  // Portada: el texto, en una capa aparte; el postproceso lo pone sobre la escena vista a través del agua.
  const hero = new Hero(store);
  post.wipe.uniforms.get('uHero').value = hero.rt.texture;
  post.wipe.uniforms.get('uRippleTexel').value = hero.ripples.uniforms.uTexel.value;
  post.water.uniforms.get('uRippleTexel').value = hero.ripples.uniforms.uTexel.value;
  // Entrada: la caída de las vértebras al agua (solo con la portada nueva).
  const plunge = cover ? new Plunge({ spine, ripples: hero.ripples, camera }) : null;
  if (plunge) scene.add(plunge.points);

  /* Reflejos de la columna oscura: una cámara de 360° en el eje de la columna, a la altura de la vista,
     fotografía lo que la rodea (racimos, tarjetas, fondo) unas cuantas veces por segundo. */
  const envRT = new THREE.WebGLCubeRenderTarget(quality.level.envSize, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  const envCam = new THREE.CubeCamera(0.3, 150, envRT);
  spine.uniforms.uEnv.value = envRT.texture;
  /* Las seis caras no se pintan a la vez (seis escenas en un fotograma dan un tirón periódico): una por turno, cada
     level.envEvery fotogramas. face = 0…5: solo esa cara; sin argumento, las seis (primera captura).
     Los niveles de detalle del cubemap se regeneran al cerrar cada vuelta, con las seis caras ya al día. */
  let envFace = 0;
  function updateEnv(face) {
    spine.group.visible = false;
    // El compositor de postproceso deja el borrado automático apagado: sin borrar cada cara antes de pintarla, lo
    // semitransparente (motas, polvo, estrellas) se suma captura tras captura y a los pocos minutos el reflejo se quema.
    const autoClear = renderer.autoClear;
    renderer.autoClear = true;
    if (face === undefined) {
      envCam.position.set(0, baseY, 0);
      envCam.update(renderer, scene);
    } else {
      // La cámara solo se recoloca al empezar la vuelta: las seis caras se toman desde el mismo punto.
      if (face === 0) { envCam.position.set(0, baseY, 0); envCam.updateMatrixWorld(); }
      const xr = renderer.xr.enabled;
      renderer.xr.enabled = false;
      envRT.texture.mipmapsAutoUpdate = face === 5;
      renderer.setRenderTarget(envRT, face);
      renderer.render(scene, envCam.children[face]);
      renderer.setRenderTarget(null);
      envRT.texture.mipmapsAutoUpdate = true;
      renderer.xr.enabled = xr;
    }
    renderer.autoClear = autoClear;
    spine.group.visible = true;
    spine.uniforms.uEnvOn.value = 1;
  }

  /* Refracción de las tarjetas: la escena sin tarjetas se pinta antes a baja resolución
     y el vidrio la muestrea borrosa y ondulada. */
  const glassRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  ring.shared.uScene.value = glassRT.texture;
  const frustum = new THREE.Frustum();
  const viewProj = new THREE.Matrix4();
  const cardSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(params.card.width, params.card.height) * 0.75);
  /* ¿Hay alguna tarjeta a la vista? Si no (portada, entrada), nadie mira a través del vidrio y la pasada sobra. */
  function cardsOnScreen() {
    frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return ring.cards.some((c) => c.group.visible && c.uniforms.uOpacity.value > 0.001 && frustum.intersectsSphere(cardSphere.set(c.group.position, cardSphere.radius)));
  }
  let glassAge = Infinity;   // fotogramas desde la última vez que se pintó
  function renderBehindGlass() {
    glassAge = 0;
    ring.group.visible = false;
    renderer.setRenderTarget(glassRT);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    ring.group.visible = true;
  }

  /* Contenido de las tarjetas: sale de las secciones del documento, ya traducidas. */
  const openLabel = document.getElementById('hud-open');
  const roleLabel = document.getElementById('hud-role');
  const cardItems = () => sections.map((sec, i) => ({
    label: `${pad(i + 1)} / ${sec.dataset.cardMeta}`,
    title: sec.querySelector('.section-title').textContent,
    // data-card-sub: texto propio para la portada de la tarjeta (si no, la entradilla de la sección).
    sub: sec.dataset.cardSub ?? sec.querySelector('.section-lead')?.textContent ?? roleLabel.textContent,
    open: openLabel.textContent,
    keepCase: sec.dataset.cardCase === 'keep',
    // data-card-logo: la portada lleva el logo en 3D en lugar del título.
    noTitle: 'cardLogo' in sec.dataset,
  }));
  const metaText = (i) => `${pad(i + 1)} / ${sections[i].dataset.cardMeta}`;

  /* Scroll, panel, rutas e interfaz */
  const scroll = new Scroll(store, sections.length);
  scroll.stop();
  /* El panel de detalle y sus vistas (terminal, metro, proyectos, pipeline…) van en un trozo aparte: no hacen falta
     para pintar la portada, así que bajan mientras se prepara la escena y dura la entrada. Hasta entonces, panel es
     null; quien lo necesite antes (un enlace directo) espera a panelReady. */
  let panel = null;
  const panelReady = import('../ui/DetailPanel.js').then(({ DetailPanel }) => {
    panel = new DetailPanel({
      onClose: () => requestClose(),
      onContact: (i, dir) => icons?.show(i, dir, store.reducedMotion),
    });
    if (import.meta.env.DEV && window.__exp) window.__exp.panel = panel;
    return panel;
  });
  // El sonido acompaña al abrir y cerrar tarjetas.
  store.on('state', ({ state }) => {
    if (state === State.OPENING) corner.play('open');
    else if (state === State.CLOSING) corner.play('close');
  });
  const router = new Router(ids, {
    onOpen: (i) => { if (store.state === State.BROWSE) { goTo(i); openDetail(i); } },
    onClose: () => closeDetail(),
  });
  initFlags();
  /* Pantalla completa */
  const fsBtn = document.getElementById('hud-fullscreen');
  if (document.fullscreenEnabled) {
    fsBtn.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
    });
    document.addEventListener('fullscreenchange', () => {
      fsBtn.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
    });
  } else {
    fsBtn.hidden = true;
  }

  const hud = new Hud(store, sections, {
    onFocusCard: (i) => { if (store.state === State.BROWSE) scroll.toCard(i); },
    onOpenCard: (i) => { if (store.state === State.BROWSE) { goTo(i); openDetail(i); } },
    onJump: (i) => { if (store.state === State.BROWSE) scroll.toCard(i); },
  });

  document.addEventListener('langchange', () => {
    hero.setContent();
    if (cover) { cover.setContent(); placeTools(); }
    ring.setContent(cardItems());
    hud.label();
    panel?.refresh();
  });

  /* Salta sin animación a una tarjeta (URL directa, teclado). */
  let camJump = true;
  function goTo(i) {
    scroll.toCard(i, true);
    scroll.update(clock.elapsed, 0);
    ring.jump = true;
    camJump = true;
  }

  /* Detalle: abrir y cerrar */
  function openDetail(i) {
    if (store.state !== State.BROWSE) return;
    store.set(State.OPENING);
    closeRequested = false;
    store.detailIndex = i;
    // Todas salvo las de texto corrido: la tarjeta queda grande y centrada, detrás del contenido.
    store.detailPlain = false;
    store.detailCenter = ['contacto', 'sobre-mi', 'skills', 'experiencia', 'proyectos', 'cloak-studios', 'formacion'].includes(ids[i]);
    store.detailCalm = store.detailCenter;
    // Experiencia, Proyectos y Formación llevan la ficha bajo la tarjeta: en estrecho la tarjeta sube para dejarle sitio (ver .is-exp, .is-proj y .is-edu en styles.css).
    store.detailLift = ['experiencia', 'proyectos', 'formacion'].includes(ids[i]) ? 0.3 : 0;
    ring.hovered = -1;
    document.body.classList.remove('is-card-hover');
    scroll.stop();
    router.open(i);
    const fast = store.reducedMotion;
    gsap.to(store, {
      detail: 1, duration: fast ? 0.4 : 1.5, ease: fast ? 'none' : 'power3.inOut',
      onComplete: () => store.set(State.DETAIL),
    });
    gsap.delayedCall(fast ? 0 : 0.8, () => panelReady.then((p) => {
      // Si el panel tardó en llegar, puede que la tarjeta ya se esté cerrando.
      if (store.detailIndex === i && (store.state === State.OPENING || store.state === State.DETAIL)) p.open(sections[i], metaText(i));
    }));
  }

  /* El cierre puede llegar por popstate (asíncrono): se pide una sola vez. */
  let closeRequested = false;
  function requestClose() {
    if (store.state !== State.DETAIL || closeRequested) return;
    closeRequested = true;
    if (!router.close()) closeDetail();
  }

  function closeDetail() {
    if (store.state !== State.DETAIL && store.state !== State.OPENING) return;
    gsap.killTweensOf(store, 'detail');
    store.set(State.CLOSING);
    panel?.close();
    const fast = store.reducedMotion;
    gsap.to(store, {
      detail: 0, duration: fast ? 0.4 : 1.3, ease: fast ? 'none' : 'power3.inOut',
      onComplete: () => {
        store.detailIndex = -1;
        store.set(State.BROWSE);
        // Margen para que la inercia de la rueda que cerró el panel no mueva la hélice.
        gsap.delayedCall(0.25, () => { if (store.state === State.BROWSE) scroll.start(); });
      },
    });
    if (fast) return;
    // Vuelta a la columna: una banda de luz la recorre de abajo arriba.
    gsap.fromTo(store, { sweep: -0.15 }, { sweep: 1.25, duration: 1.1, delay: 0.3, ease: 'power2.out' });
  }

  /* Fin del recorrido: vuelve la portada y el scroll salta al principio (Scroll.update). No hay fundido que lo tape:
     al cerrarse, columna y tarjetas se hunden hasta quedar como al empezar (solo la punta de la columna, girada igual),
     así que el último fotograma y el primero son el mismo. La hélice y la cámara se recolocan de golpe. */
  scroll.onLoop = () => { ring.jump = true; camJump = true; };

  /* Puntero: parallax, hover y clic sobre las tarjetas */
  const pointer = new THREE.Vector2();
  const pointerSmooth = new THREE.Vector2();
  const lastPointer = new THREE.Vector2();
  let pointerSpeed = 0;
  let pointerMoved = false;
  let hoverMiss = 0;   // comprobaciones seguidas sin tarjeta bajo el ratón (ver el hover en frame)
  addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    pointerMoved = e.pointerType === 'mouse';
  });

  addEventListener('click', (e) => {
    if (store.state !== State.BROWSE || store.browse < 0.9) return;
    if (e.target.closest('button, a, #detail, #loader')) return;
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const hit = ring.pick(pointer, camera);
    if (hit < 0) return;
    // Un solo clic abre la tarjeta desde donde esté, centrada o no; al cerrar vuelve a ese mismo sitio.
    openDetail(hit);
  });

  /* Tamaño y encuadre */
  /* Tamaño en pantalla de las partículas: depende del alto del lienzo y del campo de visión. */
  function rescalePoints() {
    const pr = renderer.getPixelRatio();
    const pointScale = (innerHeight * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    for (const m of [spine, particles, plankton, coral]) m.resize(pointScale, pr);
    icons?.resize(pointScale);
    plunge?.resize(pointScale);
    background.resize(pointScale, pr);
  }

  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    const L = quality.level;
    const pr = quality.pixelRatio(w, h);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    post.resize(w, h);
    hero.resize(w, h, pr);
    if (cover) { cover.resize(w / h); placeTools(); }
    glassRT.setSize(Math.ceil((w * pr) / L.glassDiv), Math.ceil((h * pr) / L.glassDiv));
    ring.shared.uRes.value.set(w * pr, h * pr);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fitCards();
    rescalePoints();
    camJump = true;
  }
  addEventListener('resize', resize);

  /* En pantallas verticales la cámara no puede alejarse lo bastante (browseDistance) y la tarjeta se saldría por los
     lados: se centra y se encoge hasta que quepa con algo de margen. */
  function fitCards() {
    const narrow = camera.aspect < 0.9;
    ring.yaw = narrow ? 0 : params.helix.yaw;
    const half = tanBrowse * camera.aspect * (browseDistance() - params.helix.radius);
    ring.fit = Math.min(1, (2 * (half * 0.9 - 0.1)) / params.card.width);   // 0.1: la cámara va algo a la izquierda
  }

  /* De cerca: la tarjeta activa ocupa en torno a la mitad del ancho. */
  function browseDistance() {
    const fit = params.helix.radius + Math.max(2.15, (params.card.width * 1.45) / (2 * tanBrowse * camera.aspect));
    // En pantallas muy verticales la cámara se alejaría tanto que asomarían los extremos de la columna: se limita
    // a la columna que sobra por encima de la primera tarjeta y por debajo de la última (menos el remate, que se afina).
    return Math.min(fit, (SPINE_SPARE - 0.8) / tanBrowse);
  }

  const camTarget = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  let baseY = 4.4;   // altura a la que mira la cámara de las tarjetas
  const coverEye = new THREE.Vector3();
  const coverLook = new THREE.Vector3();
  const coverMouse = new THREE.Vector3();
  const fallDir = new THREE.Vector3();
  const coverRay = new THREE.Raycaster();
  const ease = (x) => { const k = THREE.MathUtils.clamp(x, 0, 1); return k * k * (3 - 2 * k); };
  // Altura de la cámara al empezar el recorrido: la referencia para que la portada del final sea igual que la del principio.
  const START_Y = ring.cardY(-params.helix.lead);
  function updateCamera(dt) {
    // La altura de la cámara sigue al scroll de forma continua: sin tramos en los que se quede clavada.
    const y = ring.cardY(THREE.MathUtils.clamp(store.cardPos, -params.helix.lead, sections.length - 1));
    const d = browseDistance();
    // Bajo la portada la escena no espera quieta: mientras el corte la destapa sigue subiendo un poco, como una página.
    // Al final del recorrido, lo mismo en el otro sentido (la portada entra desde abajo).
    const lift = cover ? 0 : params.hero.drift * (1 - store.browse) * (store.heroSide ? -1 : 1);
    camTarget.set(-0.1, y + 0.12 + lift, d);
    lookTarget.set(0, y + lift, 0);
    baseY = y;
    let orbit = 1;
    if (cover) {
      // Portada: la cámara espera más atrás, algo a la izquierda y arriba, y entra con el scroll hasta la pose de las
      // tarjetas. Todo se mide respecto a esa pose (y, d): al principio y al final del recorrido el fotograma es el mismo.
      coverEye.set(-CV.side, y + 0.12 + CV.rise, d + CV.back);
      coverLook.set(0, y, 0);
      const k = ease(store.browse);
      camTarget.lerpVectors(coverEye, camTarget, k);
      // Entrada: la cámara cae hacia la portada a lo largo de su propia línea de visión, desde intro.dist más atrás.
      if (store.intro.dist) camTarget.addScaledVector(fallDir.subVectors(coverEye, coverLook).normalize(), store.intro.dist * (1 - k));
      orbit += (1 - k) * CV.orbit;
    }
    if (!store.reducedMotion && pointerMoved) {
      pointerSmooth.lerp(pointer, 1 - Math.exp(-3 * dt));
      // La cámara orbita un poco con el ratón: sensación de volumen. En la portada, más: se mira alrededor del rótulo.
      camTarget.x += pointerSmooth.x * 0.55 * orbit;
      camTarget.y += pointerSmooth.y * 0.3 * orbit;
    }
    if (camJump || store.intro.falling) { camera.position.copy(camTarget); look.copy(lookTarget); camJump = false; }
    else {
      const a = 1 - Math.exp(-5 * dt);
      camera.position.lerp(camTarget, a);
      look.lerp(lookTarget, a);
    }
    camera.lookAt(look);
    if (store.intro.roll) camera.rotateZ(store.intro.roll);
    camera.updateMatrixWorld();
  }

  /* Calentamiento, tras la pantalla de carga: se pinta un fotograma con todo a la vista y todos los pasos de postproceso
     encendidos. Sin esto, lo que la portada no enseña (tarjetas, logo, iconos, profundidad de campo) compilaría sus
     shaders y subiría sus texturas en el primer scroll, y ese fotograma daría un tirón. */
  async function warmUp() {
    const forced = [];
    scene.traverse((o) => {
      forced.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    covers.update(0, 1);   // dibuja las portadas: sus texturas se suben con el fotograma de abajo
    // La escena se pinta siempre en texturas lineales: se compila para ese destino, no para la pantalla.
    renderer.setRenderTarget(glassRT);
    await renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    const passes = post.composer.passes.map((pass) => [pass, pass.enabled]);
    for (const [pass] of passes) pass.enabled = true;
    renderBehindGlass();
    if (spine.uniforms.uDark.value > 0) updateEnv();
    post.composer.render(0);
    for (const [pass, enabled] of passes) pass.enabled = enabled;
    const usable = benchmark();
    for (const [o, visible, culled] of forced) { o.visible = visible; o.frustumCulled = culled; }
    return usable;
  }

  /* Leer un píxel obliga a esperar a que la gráfica termine lo pendiente: el tiempo medido es el de pintar de verdad. */
  const pixel = new Uint8Array(4);
  function waitForGpu() {
    const gl = renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  }

  /* Prueba de velocidad, detrás de la pantalla de carga y con todo a la vista: se pintan unos fotogramas completos
     esperando a que la gráfica los termine (readPixels) y, mientras tarden más de SLOW ms, se baja un escalón. Así el
     nivel de partida sale de lo que rinde este equipo ahora, no de su nombre. Devuelve false si ni en el último nivel
     baja de DEAD ms: la escena no se va a mover (navegador sin aceleración) y toca la página sin 3D. */
  function benchmark() {
    if (quality.forced) return true;
    // SLOW deja algo de margen sobre el ritmo que se pide (20 ms para 45 fps): aquí se pinta con todo a la vista.
    const SLOW = 900 / quality.targetFps, DEAD = 90;
    post.wipePass.enabled = !CV.on;
    post.fallPass.enabled = false;
    if (post.dof) post.dofPass.enabled = post.dofOn;
    const paint = () => {
      renderBehindGlass();
      post.composer.render(1 / 60);
      waitForGpu();
    };
    const measure = () => {
      paint();   // el primero tras un cambio de tamaño crea las texturas nuevas: no cuenta
      const t = performance.now();
      for (let k = 0; k < 3; k++) paint();
      return (performance.now() - t) / 3;
    };
    // Una medida lenta se repite antes de bajar: un tirón suelto (un shader que se compila tarde) no cuenta.
    const settle = () => { const ms = measure(); return ms > SLOW ? Math.min(ms, measure()) : ms; };
    let ms = settle();
    while (ms > SLOW && quality.lower(false)) {
      applyLevel();
      ms = settle();
    }
    quality.benchMs = ms;
    return ms < DEAD;
  }

  /* Portada nueva: los botones de pantalla completa e idioma (HTML) van centrados justo debajo de la frase. */
  function placeTools() {
    const hudEl = document.getElementById('hud');
    hudEl.classList.add('is-cover');
    hudEl.style.setProperty('--cover-tools', `${(50 + cover.tools * 100).toFixed(2)}%`);
  }

  /* Portada nueva: coloca el rótulo delante de la cámara de la portada y dice a la columna cuánto está montada,
     dónde flota la nube de vértebras y qué punto tiene el ratón debajo (para apartarlas). */
  function updateCover(time) {
    const c = spine.cover;
    c.assemble = store.browse;
    c.cloud.set(0, baseY + 0.2, -1.2);   // algo detrás del eje: el rótulo queda por delante de casi todas
    c.mouse = null;
    if (!store.reducedMotion && pointerMoved && store.browse < 1 && !plunge.active) {
      // El ratón, sobre un plano vertical que pasa por el centro de la nube.
      coverRay.setFromCamera(pointer, camera);
      const { origin, direction } = coverRay.ray;
      if (direction.z < -0.01) c.mouse = coverMouse.copy(origin).addScaledVector(direction, (c.cloud.z - origin.z) / direction.z);
    }
    cover.update(time, camera);
  }

  /* Bucle */
  const clock = { last: performance.now(), elapsed: 0 };
  let frames = 0;
  let stopped = false;
  /* Calidad en marcha: si los fotogramas no llegan, un escalón menos (resolución, antialiasing, profundidad de campo,
     pasadas de postproceso, muestras de los desenfoques, ritmo de los reflejos y del vidrio). */
  const applyLevel = () => { post.setLevel(quality.level); ring.setLean(quality.level.lean); resize(); };
  /* La escena no se mueve en este equipo: se deja la marca que lee el script de index.html para que, al recargar,
     salga la página sin 3D. Devuelve false si no se puede (sin almacenamiento): entonces se sigue en 3D, aunque vaya lento. */
  function markFlat() {
    try { sessionStorage.setItem('sin3d', '1'); } catch { return false; }
    return true;
  }
  /* Lo que tarda un fotograma tal como está la escena ahora, en ms: el primero vacía lo pendiente, el segundo se mide. */
  function probe() {
    frame(1 / 60);
    waitForGpu();
    const t = performance.now();
    frame(1 / 60);
    waitForGpu();
    return performance.now() - t;
  }
  const governor = new Governor(quality, { probe, onLower: applyLevel });
  /* Contexto perdido: el navegador se ha quedado sin memoria de vídeo (lo normal en iOS) o el controlador se ha
     reiniciado. three.js lo recupera solo si el navegador se lo devuelve. Si no vuelve en unos segundos con la pestaña
     a la vista, o se pierde por segunda vez, este equipo no puede con la escena: página sin 3D. */
  let losses = 0;
  let lostTimer = 0;
  const giveUp = () => {
    if (stopped || !markFlat()) return;
    stopped = true;
    location.reload();
  };
  canvas.addEventListener('webglcontextlost', () => {
    losses += 1;
    if (losses > 1) { giveUp(); return; }
    clearInterval(lostTimer);
    let waited = 0;
    // Con la pestaña oculta el navegador no devuelve el contexto: ese tiempo no cuenta.
    lostTimer = setInterval(() => {
      if (document.hidden) return;
      waited += 1;
      if (waited >= 4) { clearInterval(lostTimer); giveUp(); }
    }, 1000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearInterval(lostTimer);
    governor.reset();
    resize();
  });
  function tick(now) {
    if (stopped) return;
    requestAnimationFrame(tick);
    if (document.hidden) { clock.last = now; governor.reset(); return; }
    const real = (now - clock.last) / 1000;
    clock.last = now;
    // No se mide durante la entrada ni las transiciones del detalle: son tramos cortos y más cargados que el resto.
    governor.tick(real, store.state === State.BROWSE || store.state === State.DETAIL);
    frame(Math.min(real, 0.05));
  }

  function frame(dt) {
    clock.elapsed += dt;
    const time = clock.elapsed;

    scroll.update(time, dt);
    updateCamera(dt);
    stage.position.z = -3 * store.detail;
    // Portada: la columna espera hundida, con solo la punta asomando por abajo; con el scroll sube hasta llenar la pantalla.
    // Al final del recorrido vuelve a hundirse, y las tarjetas con ella. La punta se coloca respecto a la cámara
    // (borde inferior de la vista + peek), no al mundo: queda en el mismo sitio de la pantalla al principio y al final.
    const sunk = (1 - store.browse) ** 2;
    // Portada nueva: nada se hunde. Al final del recorrido el escenario se desliza para que la cámara vea el mismo tramo
    // que al principio (al empezar, la diferencia es cero).
    const sink = cover
      ? (baseY - START_Y) * (1 - ease(store.browse))
      : (look.y - tanBrowse * browseDistance() + params.hero.peek - SPINE_TOP) * sunk;
    stage.position.y = sink;
    ring.ring.position.y = store.heroSide ? sink : 0;   // las tarjetas toman su sitio del anillo
    if (cover) updateCover(time);
    plunge?.update(time, dt);

    const browsing = store.state === State.BROWSE && store.browse > 0.9;
    if (pointerMoved && (browsing || store.state === State.DETAIL) && frames % 3 === 0) {
      // En el detalle la tarjeta abierta sigue reaccionando al ratón (ondas y estela).
      const hit = ring.pick(pointer, camera);
      // Margen al salir: con el ratón encima la tarjeta se inclina y avanza hacia él, y en el borde puede escaparse
      // de debajo del puntero y volver en unos pocos fotogramas. Solo se da por abandonada tras varios fallos
      // seguidos; si no, el hover (y el cursor) se encendería y apagaría sin parar.
      if (hit !== ring.hovered && (hit >= 0 || ring.hovered < 0 || ++hoverMiss >= 4)) {
        hoverMiss = 0;
        ring.hovered = hit;
        document.body.classList.toggle('is-card-hover', hit >= 0 && browsing);
      } else if (hit === ring.hovered) hoverMiss = 0;
    }
    ring.update(time, dt, camera, pointerSmooth);
    covers.update(time, dt);
    icons?.update(time, store, pointer, camera);
    if (icons) corner.foam(icons.stir, dt);
    spine.update(time, dt, ring.ring.rotation.y);
    // Los racimos y el polvo están anclados a la columna: giran con ella.
    particles.group.rotation.y = plankton.group.rotation.y = spine.group.rotation.y;
    particles.update(time);
    plankton.update(time);
    coral.update(time);
    background.update(time);
    hud.update();
    // Con la portada de agua (params.cover.on = false) la escena se ve también bajo ella: ahí se pinta siempre.
    // En los niveles por debajo del alto no se repinta en cada fotograma: el vidrio la enseña borrosa y ondulada, y un
    // fotograma o dos de retraso no se notan. Al entrar una tarjeta en pantalla se pinta en el acto.
    if (!cover || cardsOnScreen()) {
      glassAge += 1;
      if (glassAge >= quality.level.glassEvery) renderBehindGlass();
    } else glassAge = Infinity;
    // Solo con la columna oscura y sin un detalle abierto.
    if (spine.uniforms.uDark.value > 0 && store.detail < 0.9 && frames % quality.level.envEvery === 0) {
      updateEnv(envFace);
      envFace = (envFace + 1) % 6;
    }
    // Agua bajo el ratón: en la portada siempre; en la escena, mientras el ratón está sobre una tarjeta.
    // Las ondas ya levantadas siguen su curso aunque el ratón salga.
    const stirring = !store.reducedMotion && store.state === State.BROWSE && (store.browse < 1 || ring.hovered >= 0);
    hero.ripples.step(renderer, pointer, stirring);
    post.wipe.uniforms.get('uRipple').value = post.water.uniforms.get('uRipple').value = hero.ripples.texture;
    if (store.browse < 1 && !cover) hero.render(renderer, time);
    // Velocidad del ratón suavizada: alimenta la estela de ondas dentro del detalle.
    const moved = Math.hypot(pointer.x - lastPointer.x, pointer.y - lastPointer.y) / Math.max(dt, 0.008);
    lastPointer.copy(pointer);
    pointerSpeed = THREE.MathUtils.damp(pointerSpeed, Math.min(moved * 0.35, 1), 4, dt);
    post.render(dt, pointer, pointerSpeed);
    frames++;
  }

  resize();
  await Promise.all([ring.setContent(cardItems()), hero.ready(), cover?.ready(), covers.logo?.loaded]);
  updateCamera(0);
  if (!(await warmUp()) && markFlat()) {
    // La escena no se va a mover: se avisa en la propia pantalla de carga y se pasa a la página sin 3D.
    loaderNote.textContent = t('loader.flat');
    await new Promise((done) => setTimeout(done, 2200));
    stopped = true;
    location.reload();
    return;
  }
  // Calidad por debajo de la alta: se dice bajo la línea de carga.
  if (quality.index > 0) loaderNote.textContent = `${t('loader.quality')}: ${t(`loader.${quality.level.name}`)}`;

  /* Interfaz lista (al acabar la entrada): HUD, esquina, cursor propio y, cuando el navegador esté desocupado, las
     imágenes que solo se ven al abrir una tarjeta, para que estén en caché al llegar. */
  let uiShown = false;
  const uiReady = () => {
    if (uiShown) return;
    uiShown = true;
    hud.ready();
    // El botón del sonido, cuando ya han salido las letras y los botones de la portada (se funden en 0,5 s).
    setTimeout(() => corner.ready(), store.reducedMotion ? 0 : 900);
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1500));
    idle(() => {
      const shots = [...document.querySelectorAll('.project[data-shot]')].map((p) => p.dataset.shot);
      for (const src of [...shots, 'cloak-split.webp']) {
        const img = new Image();
        img.decoding = 'async';
        img.src = `${import.meta.env.BASE_URL}${src}`;
      }
    }, { timeout: 4000 });
  };

  /* Intro */
  const finish = () => {
    store.set(State.BROWSE);
    scroll.start();
    const deep = router.current();
    if (deep >= 0) { goTo(deep); openDetail(deep); }
  };
  const i = store.intro;
  const IN = params.intro;
  // Enlace directo a una sección o movimiento reducido: sin ceremonia.
  const ceremony = Boolean(plunge) && router.current() < 0 && !store.reducedMotion;
  Object.assign(i, { reveal: 1, draw: 1, stars: 1, focus: 1 });
  if (ceremony) {
    // La escena se pinta ya, a oscuras, detrás del contador: solo se ve una vértebra girando delante de la cámara.
    Object.assign(i, { falling: true, dist: IN.dist, light: 0 });
    plunge.begin();
    camJump = true;
    loaderEl.classList.add('is-scene');
  } else Object.assign(i, { hud: 1, sub: 1 });
  store.set(State.INTRO);
  requestAnimationFrame(tick);
  ready = true;
  await counted;
  loaderEl.classList.add('is-done');
  setTimeout(() => loaderEl.remove(), 600);

  if (!ceremony) {
    uiReady();
    finish();
  } else {
    /* Entrada en primera persona (world/Plunge.js mueve las vértebras, las gotas y las ondas; aquí va el ritmo).
       Al llegar a 100 la escena se enciende y caemos con la vértebra de la carga, mirando al agua: la cámara recorre
       IN.dist a lo largo de su línea de visión y se frena en IN.stop. Desde ahí se queda quieta y las vértebras nos
       adelantan y rompen la superficie. Cuando el agua se calma aparece el rótulo y, después, los botones y el aviso
       de scroll. Cualquier pulsación la acelera (IN.skip). */
    const fall = { x: 0 };
    const tl = gsap.timeline({ onComplete: () => stopSkip() });
    const skip = () => tl.timeScale(IN.skip);
    const skipEvents = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    const stopSkip = () => skipEvents.forEach((type) => removeEventListener(type, skip));
    skipEvents.forEach((type) => addEventListener(type, skip, { passive: true }));
    tl.fromTo(plunge, { t: 0 }, { t: IN.total, duration: IN.total, ease: 'none' }, 0)
      .to(i, { light: 1, duration: 0.8, ease: 'power1.out' }, 0)
      .to(i, { dist: 0, duration: IN.stop, ease: 'sine.inOut' }, 0)
      .to(fall, {
        x: 1, duration: IN.stop, ease: 'none',
        onUpdate: () => {
          i.speed = Math.sin(Math.PI * fall.x);
          i.travel = (1 - Math.cos(Math.PI * fall.x)) * 1.2;
          i.shake = i.speed * 0.0008;
        },
      }, 0)
      .set(i, { speed: 0, shake: 0, falling: false }, IN.stop)
      .to(i, { hud: 1, duration: 1.4, ease: 'none' }, IN.text)
      .to(i, { sub: 1, duration: 0.8, ease: 'none' }, IN.text + 1.1)
      // El recorrido (scroll, teclado, botones) se abre cuando el rótulo y la frase ya están enteros.
      .add(uiReady, IN.text + 1.6)
      .add(finish, IN.text + 1.9)
      .add(() => plunge.end(), IN.total);
    if (import.meta.env.DEV) window.__intro = tl;
  }

  if (import.meta.env.DEV) {
    // advance(n): n fotogramas a 60 fps, para pruebas en ventanas donde el navegador limita rAF.
    const advance = (n = 60) => { for (let k = 0; k < n; k++) frame(1 / 60); };
    window.__exp = { quality, governor, plunge, envRT, panel, store, scroll, renderer, camera, openDetail, closeDetail: requestClose, goTo, post, hero, spine, ring, background, particles, plankton, gsap, advance };
    if (new URLSearchParams(location.search).has('gui')) {
      const { setupDevTools } = await import('../ui/DevTools.js');
      setupDevTools({ post, spine });
    }
  }
  if (new URLSearchParams(location.search).has('fps')) {
    /* Medidor (?fps, también en la versión publicada, para probar en cada navegador): fotogramas por segundo reales,
       ms del fotograma medio y del más largo de la última ventana, ms de la prueba de carga, nivel, lienzo y gráfica. */
    const meter = document.createElement('div');
    meter.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;max-width:calc(100vw - 16px);padding:4px 8px;background:#000a;color:#9fe;font:12px monospace;pointer-events:none';
    document.body.append(meter);
    setInterval(() => {
      const f = governor.fps;
      meter.textContent = `${f.toFixed(0)} fps · ${f ? (1000 / f).toFixed(1) : '–'} ms (máx ${governor.worst.toFixed(0)}) · carga ${(quality.benchMs ?? 0).toFixed(1)} ms · ${quality.level.name} · ${canvas.width}×${canvas.height} · ${quality.renderer}`;
    }, 500);
  }
}
