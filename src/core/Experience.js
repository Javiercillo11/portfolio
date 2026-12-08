import * as THREE from 'three';
import gsap from 'gsap';
import '@fontsource/departure-mono/latin-400.css';
import { Store, State } from './Store.js';
import { Scroll } from './Scroll.js';
import { Router } from './Router.js';
import { loadSpine } from './Assets.js';
import { Spine } from '../world/Spine.js';
import { Platform } from '../world/Platform.js';
import { Orbits } from '../world/Orbits.js';
import { Background } from '../world/Background.js';
import { Particles } from '../world/Particles.js';
import { CardRing } from '../world/CardRing.js';
import { PostFX } from '../post/PostFX.js';
import { Hud } from '../ui/Hud.js';
import { DetailPanel } from '../ui/DetailPanel.js';
import { palette, params } from '../content/theme.js';

const pad = (n) => String(n).padStart(2, '0');
const tanH = Math.tan(THREE.MathUtils.degToRad(params.fov / 2));

export async function start() {
  const canvas = document.getElementById('scene');
  const loaderEl = document.getElementById('loader');
  const loaderPct = document.getElementById('loader-pct');
  const sections = [...document.querySelectorAll('main section[data-card-meta]')];
  const ids = sections.map((s) => s.id);
  const store = new Store();
  const quality = { low: matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4 };

  history.scrollRestoration = 'manual';
  scrollTo(0, 0);

  /* Render, escena y cámara */
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance',
  });
  renderer.setClearColor(palette.void, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(params.fov, 1, 0.1, 200);
  const look = new THREE.Vector3(0, 4.4, 0);

  const gltf = await loadSpine((p) => { loaderPct.textContent = String(Math.round(p * 90)).padStart(3, '0'); });

  /* Mundo: el escenario (columna, plataforma, órbitas, polvo) retrocede en el detalle; las tarjetas no. */
  const stage = new THREE.Group();
  const spine = new Spine(gltf, store, quality);
  const platform = new Platform(store);
  const orbits = new Orbits(store, quality);
  const particles = new Particles(store, quality);
  const background = new Background(store, quality);
  const ring = new CardRing(store, sections.length);
  stage.add(spine.group, platform.group, orbits.group, particles.group);
  scene.add(background.group, stage, ring.ring, ring.group);
  const post = new PostFX(renderer, scene, camera, store, quality);

  /* Contenido de las tarjetas: sale de las secciones del documento, ya traducidas. */
  const openLabel = document.getElementById('hud-open');
  const roleLabel = document.querySelector('.hud-role');
  const cardItems = () => sections.map((sec, i) => ({
    label: `${pad(i + 1)} / ${sec.dataset.cardMeta}`,
    title: sec.querySelector('.section-title').textContent,
    sub: sec.querySelector('.section-lead')?.textContent ?? roleLabel.textContent,
    open: openLabel.textContent,
  }));
  const metaText = (i) => `${pad(i + 1)} / ${sections[i].dataset.cardMeta}`;

  /* Scroll, panel, rutas e interfaz */
  const scroll = new Scroll(store, sections.length);
  scroll.stop();
  const panel = new DetailPanel({ onClose: () => requestClose() });
  const router = new Router(ids, {
    onOpen: (i) => { if (store.state === State.BROWSE) { goTo(i); openDetail(i); } },
    onClose: () => closeDetail(),
  });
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
    onStep: (dir) => { if (store.state === State.BROWSE) scroll.step(dir); },
    onFocusCard: (i) => { if (store.state === State.BROWSE) scroll.toCard(i); },
    onOpenCard: (i) => { if (store.state === State.BROWSE) { goTo(i); openDetail(i); } },
  });

  document.addEventListener('langchange', () => {
    ring.setContent(cardItems());
    hud.label();
    panel.refresh();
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
    ring.hovered = -1;
    document.body.classList.remove('is-card-hover');
    scroll.stop();
    router.open(i);
    const fast = store.reducedMotion;
    gsap.to(store, {
      detail: 1, duration: fast ? 0.4 : 1.2, ease: fast ? 'none' : 'expo.inOut',
      onComplete: () => store.set(State.DETAIL),
    });
    gsap.delayedCall(fast ? 0 : 0.55, () => panel.open(sections[i], metaText(i)));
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
    panel.close();
    const fast = store.reducedMotion;
    gsap.to(store, {
      detail: 0, duration: fast ? 0.4 : 1.0, ease: fast ? 'none' : 'power3.inOut',
      onComplete: () => {
        store.detailIndex = -1;
        store.set(State.BROWSE);
        // Margen para que la inercia de la rueda que cerró el panel no mueva la hélice.
        gsap.delayedCall(0.25, () => { if (store.state === State.BROWSE) scroll.start(); });
      },
    });
    if (fast) return;
    // Vuelta a la columna: una banda de luz la recorre y los anillos del suelo laten.
    gsap.fromTo(store, { sweep: -0.15 }, { sweep: 1.25, duration: 1.1, delay: 0.3, ease: 'power2.out' });
    gsap.fromTo(store, { kick: 0.001 }, { kick: 1, duration: 1.5, delay: 0.3, ease: 'power2.out', onComplete: () => { store.kick = 0; } });
  }

  /* Puntero: parallax, hover y clic sobre las tarjetas */
  const pointer = new THREE.Vector2();
  const pointerSmooth = new THREE.Vector2();
  let pointerMoved = false;
  addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    pointerMoved = e.pointerType === 'mouse';
  });
  /* En el hero, arrastrar con el ratón gira la columna (con inercia al soltar). */
  const drag = { on: false, x: 0, t: 0 };
  const endDrag = () => {
    if (!drag.on) return;
    drag.on = false;
    spine.dragging = false;
    document.body.classList.remove('is-dragging');
  };
  addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || store.state !== State.BROWSE || store.browse > 0.5) return;
    if (e.target.closest('button, a, #detail, #loader')) return;
    drag.on = true;
    drag.x = e.clientX;
    drag.t = performance.now();
    spine.dragging = true;
    spine.dragVel = 0;
    document.body.classList.add('is-dragging');
  });
  addEventListener('pointermove', (e) => {
    if (!drag.on) return;
    const now = performance.now();
    spine.drag(e.clientX - drag.x, (now - drag.t) / 1000);
    drag.x = e.clientX;
    drag.t = now;
  });
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);
  addEventListener('blur', endDrag);

  addEventListener('click', (e) => {
    if (store.state !== State.BROWSE || store.browse < 0.9) return;
    if (e.target.closest('button, a, #detail, #loader')) return;
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const hit = ring.pick(pointer, camera);
    if (hit < 0) return;
    if (hit === store.active && Math.abs(store.cardPos - hit) < 0.08) openDetail(hit);
    else scroll.toCard(hit);
  });

  /* Tamaño y encuadre */
  const heroPose = { pos: new THREE.Vector3(), look: new THREE.Vector3(0, 4.15, 0) };
  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    const pr = Math.min(devicePixelRatio, quality.low ? 1.5 : 1.75);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    post.resize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Hero: la columna ocupa ~0,82 del alto; en pantallas estrechas manda el ancho de la plataforma.
    const dist = Math.max(params.spineHeight / params.heroFill / (2 * tanH), 3.5 / (tanH * camera.aspect));
    heroPose.pos.set(0, 2.6, dist);
    const pointScale = (h * pr) / (2 * tanH);
    for (const m of [spine, orbits, particles]) m.resize(pointScale, pr);
    background.resize(pointScale, pr);
    camJump = true;
  }
  addEventListener('resize', resize);

  const camTarget = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  function updateCamera(dt) {
    const y = ring.cardY(store.cardPos);
    const d = Math.max(9.4, params.helix.radius + (params.card.width * 1.22) / (2 * tanH * camera.aspect));
    const k = store.browse;
    camTarget.set(0, y + 0.3, d).lerp(heroPose.pos, 1 - k);
    lookTarget.set(0, y, 0).lerp(heroPose.look, 1 - k);
    if (!store.reducedMotion && pointerMoved) {
      pointerSmooth.lerp(pointer, 1 - Math.exp(-3 * dt));
      camTarget.x += pointerSmooth.x * 0.3;
      camTarget.y += pointerSmooth.y * 0.18;
    }
    if (camJump) { camera.position.copy(camTarget); look.copy(lookTarget); camJump = false; }
    else {
      const a = 1 - Math.exp(-5 * dt);
      camera.position.lerp(camTarget, a);
      look.lerp(lookTarget, a);
    }
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }

  /* Bucle */
  const clock = { last: performance.now(), elapsed: 0 };
  let frames = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden) { clock.last = now; return; }
    const dt = Math.min((now - clock.last) / 1000, 0.05);
    clock.last = now;
    frame(dt);
  }

  function frame(dt) {
    clock.elapsed += dt;
    const time = clock.elapsed;

    scroll.update(time, dt);
    updateCamera(dt);
    stage.position.z = -3 * store.detail;

    if (pointerMoved && store.state === State.BROWSE && store.browse > 0.9 && frames % 3 === 0) {
      const hit = ring.pick(pointer, camera);
      if (hit !== ring.hovered) {
        ring.hovered = hit;
        document.body.classList.toggle('is-card-hover', hit >= 0);
      }
    }
    ring.update(time, dt, camera, pointerSmooth);
    spine.update(time, dt, ring.ring.rotation.y);
    platform.update(time);
    orbits.update(time, dt);
    particles.update(time);
    background.update(time);
    document.body.classList.toggle('is-grab', store.state === State.BROWSE && store.browse < 0.5);
    hud.update();
    post.render(dt);
    frames++;
  }

  resize();
  await ring.setContent(cardItems());
  updateCamera(0);
  await renderer.compileAsync(scene, camera);
  loaderPct.textContent = '100';

  /* Intro: estrellas → plataforma → revelado de la columna → órbitas → interfaz. */
  store.set(State.INTRO);
  requestAnimationFrame(tick);
  loaderEl.classList.add('is-done');
  setTimeout(() => loaderEl.remove(), 900);

  const finish = () => {
    store.set(State.BROWSE);
    scroll.start();
    const deep = router.current();
    if (deep >= 0) { goTo(deep); openDetail(deep); }
  };
  const i = store.intro;
  if (store.reducedMotion) {
    Object.assign(i, { stars: 1, platform: 1, reveal: 1, draw: 1, hud: 1 });
    hud.ready();
    finish();
  } else {
    gsap.timeline({ delay: 0.2, onComplete: finish })
      .to(i, { stars: 1, duration: 1.6, ease: 'power1.out' }, 0)
      .to(i, { platform: 1, duration: 1.3, ease: 'power2.out' }, 0.4)
      .to(i, { reveal: 1, duration: 1.7, ease: 'power2.inOut' }, 0.8)
      .to(i, { draw: 1, duration: 1.5, ease: 'power2.inOut' }, 1.4)
      .add(() => hud.ready(), 2.2)
      .to(i, { hud: 1, duration: 0.6 }, 2.2);
  }

  if (import.meta.env.DEV) {
    // advance(n): n fotogramas a 60 fps, para pruebas en ventanas donde el navegador limita rAF.
    const advance = (n = 60) => { for (let k = 0; k < n; k++) frame(1 / 60); };
    window.__exp = { panel, store, scroll, renderer, camera, openDetail, closeDetail: requestClose, goTo, post, spine, orbits, gsap, advance };
    if (new URLSearchParams(location.search).has('gui')) {
      const { setupDevTools } = await import('../ui/DevTools.js');
      setupDevTools({ post, spine, orbits });
    }
  }
}
