/**
 * cms-loader.js — connects this static site to the Admin Portal CMS.
 *
 * Usage: <script src="js/cms-loader.js" data-api="https://automation-group-admin.vercel.app" data-page="index"></script>
 *
 * Elements opt in to CMS control via attributes:
 *   data-cms="field_key"          -> sets textContent from /api/public/content
 *   data-cms-html="field_key"     -> sets innerHTML from /api/public/content (trusted admin-authored HTML)
 *   data-cms-img="field_key"      -> sets the src attribute of an <img> from /api/public/content
 *   data-cms-media="slot_key"     -> replaces children with a fixed image or auto-rotating slider
 *   data-cms-media-page="page"    -> (with data-cms-media) read that slot from another page instead,
 *                                    e.g. request.html's hero reuses contact's hero_image
 *   data-cms-setting="key"        -> sets textContent from /api/public/settings
 *   data-cms-setting-href="key"   -> sets href from /api/public/settings (social links, mailto:, tel:, favicon)
 *   data-cms-setting-src="key"    -> sets src from /api/public/settings (logo, favicon <img> fallback)
 *
 * If the API is unreachable, the page keeps whatever static content/markup already exists —
 * nothing is ever blanked out on failure.
 */
(function () {
  var currentScript = document.currentScript || (function () {
    var scripts = document.getElementsByTagName('script');
    return scripts[scripts.length - 1];
  })();

  var API_BASE = (currentScript.getAttribute('data-api') || '').replace(/\/$/, '');
  var PAGE = currentScript.getAttribute('data-page') || '';

  if (!API_BASE || !PAGE) return;

  function safeFetchJson(url) {
    return fetch(url, { mode: 'cors' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .catch(function () { return null; });
  }

  function applyContent(content) {
    if (!content) return;
    document.querySelectorAll('[data-cms]').forEach(function (el) {
      var key = el.getAttribute('data-cms');
      if (content[key] !== undefined && content[key] !== '') el.textContent = content[key];
    });
    document.querySelectorAll('[data-cms-html]').forEach(function (el) {
      var key = el.getAttribute('data-cms-html');
      if (content[key] !== undefined && content[key] !== '') el.innerHTML = content[key];
    });
    document.querySelectorAll('[data-cms-img]').forEach(function (el) {
      var key = el.getAttribute('data-cms-img');
      if (content[key]) el.setAttribute('src', content[key]);
    });
  }

  function applySettings(settings) {
    if (!settings) return;
    document.querySelectorAll('[data-cms-setting]').forEach(function (el) {
      var key = el.getAttribute('data-cms-setting');
      if (settings[key]) el.textContent = settings[key];
    });
    document.querySelectorAll('[data-cms-setting-href]').forEach(function (el) {
      var key = el.getAttribute('data-cms-setting-href');
      if (settings[key]) el.setAttribute('href', settings[key]);
    });
    document.querySelectorAll('[data-cms-setting-src]').forEach(function (el) {
      var key = el.getAttribute('data-cms-setting-src');
      if (settings[key]) el.setAttribute('src', settings[key]);
    });
  }

  function isLoaded(img) { return img.complete && img.naturalWidth > 0; }

  /* Whatever the page already shows (the local hero photo bundled with the
     site, or a static <img>) stays on screen until the first Admin Portal
     image has fully downloaded; only then does the slider take over, fading
     in on top. Slides that haven't finished downloading are skipped. */
  function buildSlider(container, items) {
    var track = document.createElement('div');
    track.className = 'cms-slider-track';
    var imgs = items.map(function (item) {
      var img = document.createElement('img');
      img.alt = item.altText || '';
      img.className = 'cms-slider-img';
      img.style.opacity = '0';
      img.src = item.url;
      track.appendChild(img);
      return img;
    });
    var first = imgs[0];
    var started = false;

    function start() {
      if (started) return;
      started = true;
      var hadChildren = container.children.length > 0;
      container.innerHTML = '';
      container.classList.add('cms-slider');
      container.appendChild(track);
      if (hadChildren) {
        first.style.opacity = '1';
      } else {
        // Fade in over the container's own background photo.
        requestAnimationFrame(function () {
          requestAnimationFrame(function () { first.style.opacity = '1'; });
        });
      }
      if (imgs.length <= 1) return;
      if (window.agStartSlider) {
        // Hero backgrounds sit behind the overlay + text, so their arrows
        // go on the hero section itself to stay clickable.
        var isHeroBg = container.classList.contains('hero-bg') || container.classList.contains('page-hero-bg');
        window.agStartSlider(container, { controlsHost: isHeroBg ? container.parentElement : container });
        return;
      }
      var current = 0;
      setInterval(function () {
        var next = current;
        for (var i = 1; i < imgs.length; i++) {
          var candidate = (current + i) % imgs.length;
          if (isLoaded(imgs[candidate])) { next = candidate; break; }
        }
        if (next === current) return;
        imgs[current].style.opacity = '0';
        imgs[next].style.opacity = '1';
        current = next;
      }, 7000);
    }

    if (isLoaded(first)) start();
    else first.addEventListener('load', start);
  }

  function applyFixedImage(el, item) {
    var loader = new Image();
    loader.onload = function () {
      var existingImg = el.querySelector('img');
      if (existingImg) {
        existingImg.src = item.url;
        if (item.altText) existingImg.alt = item.altText;
      } else if (el.style && 'backgroundImage' in el.style) {
        el.style.backgroundImage = "url('" + item.url + "')";
      }
    };
    loader.src = item.url;
  }

  function applyMediaSlots(slots, sourcePage) {
    if (!slots) return;
    document.querySelectorAll('[data-cms-media]').forEach(function (el) {
      if ((el.getAttribute('data-cms-media-page') || PAGE) !== sourcePage) return;
      var key = el.getAttribute('data-cms-media');
      var slot = slots[key];
      if (!slot || !slot.items || slot.items.length === 0) return;

      if (slot.mode === 'SLIDER' && slot.items.length > 1) {
        buildSlider(el, slot.items);
      } else {
        applyFixedImage(el, slot.items[0]);
      }
    });
  }

  function trackPageView() {
    try {
      fetch(API_BASE + '/api/public/track', {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page: PAGE, referrer: document.referrer || '' }),
      }).catch(function () {});
    } catch (e) { /* never block the page on analytics */ }
  }

  function init() {
    Promise.all([
      safeFetchJson(API_BASE + '/api/public/content?page=' + encodeURIComponent(PAGE)),
      safeFetchJson(API_BASE + '/api/public/media-slots?page=' + encodeURIComponent(PAGE)),
      safeFetchJson(API_BASE + '/api/public/settings'),
    ]).then(function (results) {
      applyContent(results[0] && results[0].content);
      applyMediaSlots(results[1] && results[1].slots, PAGE);
      applySettings(results[2] && results[2].settings);
    });

    // Media slots borrowed from other pages (data-cms-media-page).
    var otherPages = [];
    document.querySelectorAll('[data-cms-media][data-cms-media-page]').forEach(function (el) {
      var p = el.getAttribute('data-cms-media-page');
      if (p && p !== PAGE && otherPages.indexOf(p) === -1) otherPages.push(p);
    });
    otherPages.forEach(function (p) {
      safeFetchJson(API_BASE + '/api/public/media-slots?page=' + encodeURIComponent(p)).then(function (res) {
        applyMediaSlots(res && res.slots, p);
      });
    });

    trackPageView();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
