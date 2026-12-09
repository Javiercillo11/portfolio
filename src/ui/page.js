/* Comportamiento de la página clásica: tema, menú móvil, aparición de secciones y nav activa. */
import { fillDurations } from '../content/duration.js';
import { currentLang } from '../i18n.js';

const root = document.documentElement;

function store(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* sin almacenamiento */ }
}

export function initPage() {
  // Bucles de vídeo (cLoak Studios): solo se reproducen en la página clásica, mientras se ven.
  const reels = document.querySelectorAll('main .cloak-reel video');
  if (reels.length && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting && !root.classList.contains('is-3d')) e.target.play().catch(() => {});
      else e.target.pause();
    }));
    reels.forEach((v) => io.observe(v));
  }
  fillDurations(currentLang());
  document.addEventListener('langchange', (e) => fillDurations(e.detail.lang));

  const themeBtn = document.querySelector('.theme-btn');
  const menuBtn = document.querySelector('.menu-btn');
  const nav = document.getElementById('site-nav');

  function syncThemeBtn() {
    themeBtn.setAttribute('aria-pressed', String(root.getAttribute('data-theme') === 'dark'));
  }
  syncThemeBtn();
  themeBtn.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    store('theme', next);
    syncThemeBtn();
  });

  function setMenu(open) {
    nav.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  }
  menuBtn.addEventListener('click', () => {
    setMenu(menuBtn.getAttribute('aria-expanded') !== 'true');
  });
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menuBtn.focus();
    }
  });

  const reveals = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    reveals.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  reveals.forEach((el) => revealObserver.observe(el));

  const navLinks = {};
  nav.querySelectorAll('a[href^="#"]').forEach((a) => { navLinks[a.hash.slice(1)] = a; });
  const activeObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      Object.values(navLinks).forEach((a) => a.removeAttribute('aria-current'));
      const link = navLinks[entry.target.id];
      if (link) link.setAttribute('aria-current', 'true');
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('main section[id]').forEach((s) => activeObserver.observe(s));
}
