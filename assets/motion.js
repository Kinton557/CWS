/* CWS cursor-reactive motion. No dependencies.
   1) Hero design cards float at different depths and tilt toward the pointer.
   2) A soft spotlight follows the pointer behind the page.
   3) Design cards and work tiles tilt with a moving highlight.
   Touch screens: dragging a finger across the hero moves the cards, and they drift gently when idle.
   Switched off completely when the visitor prefers reduced motion. */
(function () {
  'use strict';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var root = document.documentElement;
  var finePointer = matchMedia('(hover:hover) and (pointer:fine)').matches;
  var clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };

  /* Which hero layouts to animate. Add a line here to animate another section. */
  var SCENES = [
    { hero: '.creativeconnect-hero', scene: '.creativeconnect-collage .stack',
      layers: { '.creativeconnect-card.large': '1', '.creativeconnect-card.medium': '2', '.creativeconnect-card.small': '3' } },
    { hero: '.hero', scene: '.hero-art',
      layers: { '.swoosh': 'back', '.f1': '1', '.f2': '2', '.f3': '3' } }
  ];

  var scenes = [];

  function setup() {
    root.classList.add('mv-on');

    SCENES.forEach(function (cfg) {
      var hero = document.querySelector(cfg.hero);
      var scene = hero && hero.querySelector(cfg.scene);
      if (!scene) return;
      scene.classList.add('mv-scene');
      hero.classList.add('mv-hero');
      Object.keys(cfg.layers).forEach(function (sel) {
        var el = scene.querySelector(sel);
        if (el) { el.classList.add('mv-layer'); el.setAttribute('data-mv', cfg.layers[sel]); }
      });
      var s = { hero: hero, scene: scene, x: 0, y: 0, tx: 0, ty: 0, visible: false, held: false };
      scenes.push(s);

      function aim(e) {
        var r = scene.getBoundingClientRect(), h = hero.getBoundingClientRect();
        s.tx = clamp((e.clientX - (r.left + r.width / 2)) / (h.width * 0.5), -1, 1);
        s.ty = clamp((e.clientY - (r.top + r.height / 2)) / (h.height * 0.5), -1, 1);
      }
      hero.addEventListener('pointermove', function (e) { s.held = true; aim(e); start(); });
      hero.addEventListener('pointerleave', function () { s.held = false; s.tx = 0; s.ty = 0; });
      hero.addEventListener('pointercancel', function () { s.held = false; s.tx = 0; s.ty = 0; });
      hero.addEventListener('pointerup', function (e) { if (e.pointerType === 'touch') { s.held = false; s.tx = 0; s.ty = 0; } });

      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) {
          s.visible = es[0].isIntersecting;
          if (s.visible) start();
        }).observe(scene);
      } else { s.visible = true; }
    });

    if (finePointer) { glow(); cardTilt(); }
    start();
  }

  /* one animation loop for every hero scene; it stops itself when nothing is on screen */
  var running = false;
  var coarse = !finePointer;
  function start() { if (!running) { running = true; requestAnimationFrame(tick); } }
  function tick(t) {
    var any = false;
    scenes.forEach(function (s) {
      if (!s.visible) return;
      any = true;
      // idle drift on touch screens, so the hero still feels alive without a cursor
      if (coarse && !s.held) { s.tx = Math.sin(t / 2600) * 0.5; s.ty = Math.cos(t / 3300) * 0.35; }
      s.x += (s.tx - s.x) * 0.08;
      s.y += (s.ty - s.y) * 0.08;
      if (Math.abs(s.tx - s.x) > 0.001 || Math.abs(s.ty - s.y) > 0.001 || s.held || coarse) {
        s.scene.style.setProperty('--px', s.x.toFixed(4));
        s.scene.style.setProperty('--py', s.y.toFixed(4));
      }
    });
    if (any && !document.hidden) requestAnimationFrame(tick); else running = false;
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });

  /* spotlight behind the page content, mouse only */
  function glow() {
    var g = document.createElement('div');
    g.className = 'mv-glow';
    g.setAttribute('aria-hidden', 'true');
    document.body.appendChild(g);
    var gx = -999, gy = -999, tx = gx, ty = gy, on = false, busy = false;
    function loop() {
      gx += (tx - gx) * 0.12; gy += (ty - gy) * 0.12;
      g.style.transform = 'translate3d(' + gx.toFixed(1) + 'px,' + gy.toFixed(1) + 'px,0)';
      if (Math.abs(tx - gx) > 0.5 || Math.abs(ty - gy) > 0.5) requestAnimationFrame(loop); else busy = false;
    }
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      if (!on) { gx = e.clientX; gy = e.clientY; on = true; g.classList.add('on'); }
      tx = e.clientX; ty = e.clientY;
      if (!busy) { busy = true; requestAnimationFrame(loop); }
    }, { passive: true });
    root.addEventListener('mouseleave', function () { on = false; g.classList.remove('on'); });
  }

  /* tilt for catalog cards and work tiles. Works on cards added later (the catalog is built by script). */
  function cardTilt() {
    var SEL = '.creativeconnect-card-item, .work-item';
    var MAX = 7; // degrees
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var card = e.target.closest && e.target.closest(SEL);
      if (!card) return;
      var r = card.getBoundingClientRect();
      var x = clamp((e.clientX - r.left) / r.width, 0, 1);
      var y = clamp((e.clientY - r.top) / r.height, 0, 1);
      card.classList.remove('mv-reset');
      card.style.setProperty('--ry', ((x - 0.5) * 2 * MAX).toFixed(2) + 'deg');
      card.style.setProperty('--rx', ((0.5 - y) * 2 * MAX).toFixed(2) + 'deg');
      card.style.setProperty('--sx', (x * 100).toFixed(1) + '%');
      card.style.setProperty('--sy', (y * 100).toFixed(1) + '%');
    }, { passive: true });
    // pointerleave does not bubble, so listen in the capture phase
    document.addEventListener('pointerleave', function (e) {
      var el = e.target;
      if (!el || !el.matches || !el.matches(SEL)) return;
      el.classList.add('mv-reset');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    }, true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
