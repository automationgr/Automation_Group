/* ============================================================
   AUTOMATION GROUP — script.js
   Navigation, scroll effects, the photo/video slideshow used by
   every Admin Portal media slot, testimonials, FAQ and the map.
   ============================================================ */
'use strict';

const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Scroll: progress bar, sticky header, back-to-top (one rAF per frame) ---------- */
(function () {
  const bar = document.getElementById('scroll-progress');
  const navbar = document.getElementById('navbar');
  const topBtn = document.getElementById('scroll-top');
  let ticking = false;

  function update() {
    ticking = false;
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';
    if (navbar) navbar.classList.toggle('scrolled', y > 60);
    if (topBtn) topBtn.classList.toggle('visible', y > 400);
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  update();

  topBtn?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }));
})();

/* ---------- Mobile menu ---------- */
(function () {
  const toggle = document.querySelector('.nav-toggle');
  const panel = document.querySelector('.nav-mobile');
  const backdrop = document.querySelector('.nav-backdrop');
  if (!toggle || !panel) return;

  if (!panel.id) panel.id = 'mobile-menu';
  toggle.setAttribute('aria-controls', panel.id);
  toggle.setAttribute('aria-expanded', 'false');

  function setOpen(open) {
    toggle.classList.toggle('open', open);
    panel.classList.toggle('open', open);
    backdrop?.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) panel.querySelector('a')?.focus();
  }

  toggle.addEventListener('click', () => setOpen(!panel.classList.contains('open')));
  backdrop?.addEventListener('click', () => setOpen(false));
  panel.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel.classList.contains('open')) { setOpen(false); toggle.focus(); }
  });
  window.addEventListener('resize', () => { if (window.innerWidth > 1024 && panel.classList.contains('open')) setOpen(false); });
})();

/* ---------- Reveal on scroll (IntersectionObserver, works for content added later too) ---------- */
(function () {
  const SELECTOR = '.reveal, .reveal-left, .reveal-right';
  if (reduceMotion || !('IntersectionObserver' in window)) {
    const showAll = () => document.querySelectorAll(SELECTOR).forEach((el) => el.classList.add('revealed'));
    showAll();
    new MutationObserver(showAll).observe(document.body, { childList: true, subtree: true });
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        io.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -60px 0px' });

  const watch = (root) => root.querySelectorAll(SELECTOR).forEach((el) => {
    if (!el.classList.contains('revealed') && !el._agWatched) { el._agWatched = true; io.observe(el); }
  });
  watch(document);
  // Sections rendered later by the Admin Portal scripts.
  new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) { watch(n); if (n.matches?.(SELECTOR)) watch(n.parentNode); } })))
    .observe(document.body, { childList: true, subtree: true });
})();

/* ---------- Animated counters ---------- */
(function () {
  const counters = document.querySelectorAll('[data-count]');
  if (!counters.length) return;
  const run = (el) => {
    const target = parseInt(el.dataset.count, 10) || 0;
    if (reduceMotion) { el.textContent = target; return; }
    const start = performance.now();
    (function step(t) {
      const p = Math.min((t - start) / 2000, 1);
      el.textContent = Math.floor((1 - Math.pow(1 - p, 3)) * target);
      if (p < 1) requestAnimationFrame(step);
    })(start);
  };
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { run(e.target); io.unobserve(e.target); }
  }));
  counters.forEach((c) => io.observe(c));
})();

/* ============================================================
   PHOTO / VIDEO SLIDESHOW
   Every Admin Portal media slot can hold one photo, one video, or
   several of both. With more than one item it becomes a slideshow:
   photos stay 7 s, videos play (muted) to the end, then the next
   item shows. Arrows, dots, swipe and keyboard arrows work; it
   pauses when off screen or when the tab is hidden.
   ============================================================ */
(function () {
  const PHOTO_MS = 5000; // time each photo shows in a slideshow
  const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  function okUrl(u) { return /^https:\/\//i.test(u) || /^assets\//.test(u) ? u : ''; }
  function isVideo(item) { return item.type === 'video' || VIDEO_EXT.test(item.url || ''); }

  function slideHtml(item, first) {
    const url = okUrl(item.url);
    if (!url) return '';
    const cls = 'cms-slide cms-slider-img' + (first ? ' is-active' : '');
    if (isVideo(item)) {
      // muted + playsinline let phones start the video by itself.
      return '<video class="' + cls + '" src="' + esc(url) + '" muted playsinline preload="' + (first ? 'auto' : 'metadata') + '"' +
        (item.altText ? ' aria-label="' + esc(item.altText) + '"' : ' aria-hidden="true"') + '></video>';
    }
    return '<img class="' + cls + '" src="' + esc(url) + '" alt="' + esc(item.altText || '') + '"' +
      (first ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async">';
  }

  /** HTML for a slot: a slider wrapper (the page scripts insert it, then call agMedia.start). */
  function html(slot, extraStyle) {
    const items = (slot && slot.items ? slot.items : []).filter((i) => okUrl(i.url));
    if (!items.length) return '';
    return '<div class="cms-slider"' + (extraStyle ? ' style="' + esc(extraStyle) + '"' : '') + '>' +
      '<div class="cms-slider-track">' + items.map((it, i) => slideHtml(it, i === 0)).join('') + '</div></div>';
  }

  /** Puts a slot's media into an existing element (hero backgrounds, section photos). */
  function fill(container, slot) {
    const items = (slot.items || []).filter((i) => okUrl(i.url));
    if (!items.length) return;
    const sig = JSON.stringify(items.map((i) => i.url));
    if (container._agMediaSig === sig) return; // same media already showing
    container._agMediaSig = sig;

    // A single photo on a container that already shows a background or <img>: just swap the picture once it has loaded.
    if (items.length === 1 && !isVideo(items[0])) {
      const url = items[0].url;
      const existingImg = container.querySelector(':scope > img');
      const pre = new Image();
      pre.onload = () => {
        if (existingImg && !container.classList.contains('cms-slider')) {
          existingImg.src = url;
          if (items[0].altText) existingImg.alt = items[0].altText;
        } else if (!container.querySelector('.cms-slider-track') && container.children.length === 0) {
          container.style.backgroundImage = "url('" + url.replace(/'/g, '%27') + "')";
        } else {
          replaceWithSlider(container, items);
        }
      };
      pre.src = url;
      return;
    }
    replaceWithSlider(container, items);
  }

  function replaceWithSlider(container, items) {
    const track = document.createElement('div');
    track.className = 'cms-slider-track';
    track.innerHTML = items.map((it, i) => slideHtml(it, i === 0)).join('');
    const first = track.firstElementChild;
    if (!first) return;

    const swapIn = () => {
      // Old arrows/dots of an earlier slideshow on the same hero.
      stop(container);
      container.innerHTML = '';
      container.classList.add('cms-slider');
      container.appendChild(track);
      start(container);
    };
    // Keep what is on screen until the first new item can be shown.
    if (first.tagName === 'VIDEO') {
      if (first.readyState >= 2) swapIn();
      else { first.addEventListener('loadeddata', swapIn, { once: true }); first.addEventListener('error', swapIn, { once: true }); first.load(); }
    } else if (first.complete && first.naturalWidth) swapIn();
    else { first.addEventListener('load', swapIn, { once: true }); first.addEventListener('error', swapIn, { once: true }); }
  }

  function stop(slider) {
    const s = slider._ag;
    if (!s) return;
    clearTimeout(s.timer);
    s.observer?.disconnect();
    s.controls.forEach((el) => el.remove());
    document.removeEventListener('visibilitychange', s.onVisibility);
    slider._ag = null;
  }

  /** Starts a slider element that contains .cms-slide items. */
  function start(slider, opts) {
    opts = opts || {};
    if (!slider || slider._ag) return;
    const slides = Array.from(slider.querySelectorAll('.cms-slide, .cms-slider-img'));
    if (!slides.length) return;

    const isHeroBg = slider.classList.contains('hero-bg') || slider.classList.contains('page-hero-bg');
    const host = opts.controlsHost || (isHeroBg ? slider.parentElement : slider);
    const state = { index: Math.max(0, slides.findIndex((s) => s.classList.contains('is-active') || s.style.opacity === '1')), timer: null, visible: true, controls: [], observer: null, onVisibility: null };
    slider._ag = state;

    slides.forEach((s, i) => {
      s.classList.add('cms-slide');
      s.style.opacity = '';
      s.classList.toggle('is-active', i === state.index);
      if (s.tagName === 'VIDEO') {
        s.muted = true;
        s.playsInline = true;
        // A single video loops; in a slideshow it moves on when it ends.
        s.loop = slides.length === 1;
        s.addEventListener('ended', () => { if (slides[state.index] === s && slides.length > 1) go(state.index + 1); });
      }
    });

    let dots = null;
    function render() {
      slides.forEach((s, i) => {
        const on = i === state.index;
        s.classList.toggle('is-active', on);
        if (s.tagName === 'VIDEO') {
          if (on && state.visible) {
            if (s.preload !== 'auto') s.preload = 'auto';
            try { s.currentTime = 0; } catch (e) { /* not loaded yet */ }
            const p = s.play(); if (p && p.catch) p.catch(() => {});
          } else s.pause();
        }
      });
      // Get the next photo/video ready while this one shows.
      const next = slides[(state.index + 1) % slides.length];
      if (next && next.tagName === 'IMG' && next.loading === 'lazy') next.loading = 'eager';
      if (next && next.tagName === 'VIDEO' && next.preload === 'none') next.preload = 'metadata';
      if (dots) Array.from(dots.children).forEach((d, i) => d.setAttribute('aria-current', i === state.index ? 'true' : 'false'));
      schedule();
    }

    function schedule() {
      clearTimeout(state.timer);
      if (slides.length < 2 || !state.visible) return;
      const cur = slides[state.index];
      if (cur.tagName === 'VIDEO') {
        // Safety net in case "ended" never fires (e.g. a broken file): move on after the video length (or 30 s).
        const ms = isFinite(cur.duration) && cur.duration > 0 ? (cur.duration + 1) * 1000 : 30000;
        state.timer = setTimeout(() => go(state.index + 1), Math.min(ms, 180000));
      } else {
        // Photos keep changing on every screen, also on phones with animations turned off
        // (there they switch without the fade). Never move on to a photo that has not loaded yet.
        let waited = 0;
        const advance = () => {
          const next = slides[(state.index + 1) % slides.length];
          const ready = next.tagName !== 'IMG' || (next.complete && next.naturalWidth > 0) || waited >= 15000;
          if (ready) go(state.index + 1);
          else { waited += 500; state.timer = setTimeout(advance, 500); }
        };
        state.timer = setTimeout(advance, PHOTO_MS);
      }
    }

    function go(i) {
      state.index = ((i % slides.length) + slides.length) % slides.length;
      render();
    }

    if (slides.length > 1) {
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      [['prev', -1, 'Previous', 'M15 18l-6-6 6-6'], ['next', 1, 'Next', 'M9 18l6-6-6-6']].forEach(([cls, dir, label, path]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'slider-arrow slider-arrow--' + cls;
        btn.setAttribute('aria-label', label + ' slide');
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>';
        btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); go(state.index + dir); });
        host.appendChild(btn);
        state.controls.push(btn);
      });
      dots = document.createElement('div');
      dots.className = 'slider-dots';
      dots.setAttribute('role', 'group');
      dots.setAttribute('aria-label', 'Choose slide');
      slides.forEach((s, i) => {
        const d = document.createElement('button');
        d.type = 'button';
        d.className = 'slider-dot';
        d.setAttribute('aria-label', 'Slide ' + (i + 1) + (s.tagName === 'VIDEO' ? ' (video)' : ''));
        d.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); go(i); });
        dots.appendChild(d);
      });
      host.appendChild(dots);
      state.controls.push(dots);

      // Swipe on touch screens.
      let x0 = null, y0 = null;
      host.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
      host.addEventListener('touchend', (e) => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) go(state.index + (dx < 0 ? 1 : -1));
        x0 = null;
      }, { passive: true });
      // Keyboard arrows when a control has focus.
      host.addEventListener('keydown', (e) => {
        if (!e.target.closest || !e.target.closest('.slider-arrow, .slider-dot')) return;
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(state.index - 1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); go(state.index + 1); }
      });
    }

    // Pause when the slideshow is off screen or the tab is hidden (saves data and battery).
    if ('IntersectionObserver' in window) {
      state.observer = new IntersectionObserver((entries) => {
        state.visible = entries[0].isIntersecting && !document.hidden;
        render();
      }, { threshold: 0.15 });
      state.observer.observe(slider);
    }
    state.onVisibility = () => { state.visible = !document.hidden; render(); };
    document.addEventListener('visibilitychange', state.onVisibility);

    render();
  }

  /** Starts every not-yet-started slider inside `root`. */
  function startAll(root) {
    (root || document).querySelectorAll('.cms-slider').forEach((s) => start(s));
  }

  window.agMedia = { html: html, fill: fill, start: start, startAll: startAll, isVideo: isVideo };
  // Older page scripts call this name.
  window.agStartSlider = start;

  startAll(document);
})();

/* ---------- Testimonials carousel ---------- */
function initCarousel(carouselEl) {
  if (!carouselEl) return;
  if (carouselEl._autoplayInterval) clearInterval(carouselEl._autoplayInterval);

  const inner = carouselEl.querySelector('.testimonials-inner');
  const slides = carouselEl.querySelectorAll('.testimonial-slide');
  const dots = carouselEl.querySelectorAll('.carousel-dot');
  const prevBtn = carouselEl.querySelector('.carousel-btn.prev');
  const nextBtn = carouselEl.querySelector('.carousel-btn.next');
  if (!slides.length) return;
  let current = 0;

  prevBtn?.setAttribute('aria-label', 'Previous testimonial');
  nextBtn?.setAttribute('aria-label', 'Next testimonial');
  dots.forEach((d, i) => d.setAttribute('aria-label', 'Testimonial ' + (i + 1)));

  function go(idx) {
    current = (idx + slides.length) % slides.length;
    if (inner) inner.style.transform = 'translateX(-' + current * 100 + '%)';
    dots.forEach((d, i) => { d.classList.toggle('active', i === current); d.setAttribute('aria-current', i === current ? 'true' : 'false'); });
  }
  function resetAuto() {
    clearInterval(carouselEl._autoplayInterval);
    if (!reduceMotion) carouselEl._autoplayInterval = setInterval(() => go(current + 1), 6000);
  }
  // Fresh listeners each time the slides are re-rendered.
  if (prevBtn) prevBtn.onclick = () => { go(current - 1); resetAuto(); };
  if (nextBtn) nextBtn.onclick = () => { go(current + 1); resetAuto(); };
  dots.forEach((dot, i) => { dot.onclick = () => { go(i); resetAuto(); }; });

  let x0 = null;
  carouselEl.ontouchstart = (e) => { x0 = e.touches[0].clientX; };
  carouselEl.ontouchend = (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 45) { go(current + (dx < 0 ? 1 : -1)); resetAuto(); }
    x0 = null;
  };
  carouselEl.onmouseenter = () => clearInterval(carouselEl._autoplayInterval);
  carouselEl.onmouseleave = resetAuto;

  go(0);
  resetAuto();
}
window.initCarousel = initCarousel;
document.querySelectorAll('.testimonials-carousel').forEach(initCarousel);

/* ---------- FAQ accordion ---------- */
document.querySelectorAll('.faq-question').forEach((btn) => {
  btn.setAttribute('aria-expanded', 'false');
  btn.addEventListener('click', () => {
    const item = btn.closest('.faq-item');
    const isOpen = item.classList.contains('open');
    document.querySelectorAll('.faq-item.open').forEach((el) => {
      el.classList.remove('open');
      el.querySelector('.faq-question')?.setAttribute('aria-expanded', 'false');
    });
    if (!isOpen) { item.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); }
  });
});

/* ---------- Project filter ---------- */
(function () {
  const filterBtns = document.querySelectorAll('.filter-btn');
  if (!filterBtns.length) return;
  filterBtns.forEach((btn) => btn.addEventListener('click', () => {
    filterBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const filter = btn.dataset.filter;
    document.querySelectorAll('[data-category]').forEach((item) => {
      item.hidden = !(filter === 'all' || item.dataset.category === filter);
    });
  }));
})();

/* ---------- Hero: subtle parallax and zoom-in once the photo is there ---------- */
(function () {
  const heroBg = document.querySelector('.hero-bg');
  if (!heroBg) return;
  requestAnimationFrame(() => heroBg.classList.add('loaded'));
  if (reduceMotion) return;
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = window.scrollY;
      if (y < window.innerHeight) heroBg.style.transform = 'translate3d(0,' + y * 0.25 + 'px,0)';
    });
  }, { passive: true });
})();

/* ---------- Active link in the menu ---------- */
(function () {
  const slug = (p) => (p.replace(/\/$/, '').split('/').pop() || '').replace(/\.html$/i, '').toLowerCase() || 'index';
  const current = slug(decodeURIComponent(window.location.pathname));
  document.querySelectorAll('.nav-links a, .nav-mobile a').forEach((link) => {
    const raw = (link.getAttribute('href') || '').split('?')[0].split('#')[0];
    if (!raw || /^(https?:)?\/\//.test(raw) || raw.startsWith('mailto:') || raw.startsWith('tel:')) return;
    const on = slug(raw) === current;
    link.classList.toggle('active', on);
    if (on) link.setAttribute('aria-current', 'page');
  });
})();

/* ---------- Leaflet map (contact page) ---------- */
function initMap(containerId, lat, lng, zoom, popupHtml) {
  if (typeof L === 'undefined' || !document.getElementById(containerId)) return;
  const map = L.map(containerId, { zoomControl: true, scrollWheelZoom: false }).setView([lat, lng], zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
  }).addTo(map);

  const icon = L.divIcon({
    className: '',
    html: '<div style="width:16px;height:16px;background:#3A6A99;border:3px solid #12304F;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.4)"></div>',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
  L.marker([lat, lng], { icon }).addTo(map)
    .bindPopup(popupHtml || '<b>AUTOMATION GROUP</b><br>6B KG 738 St, Kigali, Rwanda.<br><a href="mailto:info@automationgroup.tech">info@automationgroup.tech</a>')
    .openPopup();

  // Ctrl/Cmd + wheel zooms the map; a plain wheel keeps scrolling the page.
  const hint = document.getElementById(containerId + '-hint');
  const container = map.getContainer();
  container.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      map.scrollWheelZoom.enable();
    } else {
      map.scrollWheelZoom.disable();
      if (hint) {
        hint.style.opacity = '1';
        clearTimeout(container._hintTimer);
        container._hintTimer = setTimeout(function () { hint.style.opacity = '0'; }, 900);
      }
    }
  }, { passive: false });

  return map;
}
window.initMap = initMap;
