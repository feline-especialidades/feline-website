
(() => {
  'use strict';
  const carousel = document.querySelector('#feline-hero-carousel');
  if (!carousel) return;
  const slides = [...carousel.querySelectorAll('.hero-carousel-slide')];
  const dots = [...carousel.querySelectorAll('.hero-carousel-dot')];
  const status = carousel.querySelector('.hero-carousel-status');
  const pause = carousel.querySelector('.hero-carousel-pause');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let timer = null;
  let paused = motion.matches;
  let hovered = false;
  let focused = false;
  let touchStart = null;

  function schedule() {
    window.clearTimeout(timer);
    timer = null;
    const running = !paused && !hovered && !focused && !document.hidden;
    carousel.dataset.autoplay = running ? 'running' : (paused ? 'paused' : 'suspended');
    if (running) {
      timer = window.setTimeout(() => { show(index + 1); }, 3000);
    }
  }
  function show(next, announce = false) {
    index = (next + slides.length) % slides.length;
    slides.forEach((slide, i) => { slide.hidden = i !== index; });
    dots.forEach((dot, i) => {
      if (i === index) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
    const current = slides[index];
    current.querySelector('img').loading='eager';
    slides[(index+1)%slides.length].querySelector('img').loading='eager';
    if (announce) status.textContent = `Foto ${index + 1} de ${slides.length}: ${current.dataset.title}. ${current.dataset.subtitle}.`;
    schedule();
  }
  function updatePause() {
    pause.setAttribute('aria-label', paused ? 'Iniciar troca automática de fotos' : 'Pausar troca automática de fotos');
    pause.setAttribute('title', paused ? 'Iniciar troca automática' : 'Pausar troca automática');
    pause.setAttribute('aria-pressed', String(paused));
    pause.querySelector('[data-pause-icon]').toggleAttribute('hidden', paused);
    pause.querySelector('[data-play-icon]').toggleAttribute('hidden', !paused);
    schedule();
  }
  carousel.querySelectorAll('.hero-carousel-controls').forEach(el => { el.hidden = false; });
  carousel.querySelector('[data-carousel-prev]').addEventListener('click', () => show(index - 1, true));
  carousel.querySelector('[data-carousel-next]').addEventListener('click', () => show(index + 1, true));
  dots.forEach((dot, i) => dot.addEventListener('click', () => show(i, true)));
  pause.addEventListener('click', () => { paused = !paused; updatePause(); });
  carousel.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') { hovered = true; schedule(); }
  });
  carousel.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') { hovered = false; schedule(); }
  });
  carousel.addEventListener('focusin', () => { focused = true; schedule(); });
  carousel.addEventListener('focusout', event => {
    if (!carousel.contains(event.relatedTarget)) { focused = false; schedule(); }
  });
  carousel.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(index + (event.key === 'ArrowLeft' ? -1 : 1), true);
    }
  });
  const viewport = carousel.querySelector('.hero-carousel-viewport');
  viewport.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') touchStart = { x: event.clientX, y: event.clientY };
  });
  viewport.addEventListener('pointerup', event => {
    if (!touchStart || event.pointerType !== 'touch') return;
    const dx = event.clientX - touchStart.x;
    const dy = event.clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.3) show(index + (dx < 0 ? 1 : -1), true);
  });
  viewport.addEventListener('pointercancel', () => { touchStart = null; });
  document.addEventListener('visibilitychange', schedule);
  motion.addEventListener('change', event => {
    if (event.matches) { paused = true; updatePause(); }
  });
  show(0);
  updatePause();
})();
