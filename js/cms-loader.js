/**
 * cms-loader.js — connects this static site to the Admin Portal.
 *
 * Usage: <script src="js/cms-loader.js" data-api="https://automation-group-admin.vercel.app" data-page="index" defer></script>
 *
 * One request per page (/api/public/page) brings the page's text, its photo/video
 * slots and the site settings. The answer is kept in the browser, so on the next
 * visit the page shows the latest known content at once and then quietly updates.
 *
 * Elements opt in through attributes:
 *   data-cms="key"               -> text
 *   data-cms-html="key"          -> limited, cleaned HTML (bold, italics, line breaks, coloured spans, links)
 *   data-cms-img="key"           -> <img src>
 *   data-cms-media="slot"        -> a photo, a video, or a slideshow of several photos/videos
 *   data-cms-media-page="page"   -> (with data-cms-media) read the slot from another page
 *   data-cms-setting="key"       -> text from the site settings
 *   data-cms-setting-href="key"  -> href from the site settings
 *   data-cms-setting-src="key"   -> src from the site settings
 *
 * Page scripts get the same data through window.agOnData(fn): fn(data) runs with
 * the stored copy first (if any) and again when newer data arrives.
 * If the Admin Portal cannot be reached, the page keeps its built-in content.
 */
(function () {
  'use strict';

  var currentScript = document.currentScript || document.querySelector('script[src*="cms-loader.js"]');
  var API_BASE = ((currentScript && currentScript.getAttribute('data-api')) || '').replace(/\/$/, '');
  var PAGE = (currentScript && currentScript.getAttribute('data-page')) || '';
  var CACHE_KEY = 'ag-page-v2:' + PAGE;

  /* ---------- data bus shared with the page scripts ---------- */
  var listeners = [];
  var lastJson = null;
  var lastData = null;

  window.agApiBase = API_BASE;
  window.agOnData = function (fn) {
    listeners.push(fn);
    if (lastData) safeCall(fn, lastData);
  };

  function safeCall(fn, data) {
    try { fn(data); } catch (e) { if (window.console) console.warn('[cms]', e); }
  }

  function publish(data, json) {
    if (!data || json === lastJson) return;
    lastJson = json;
    lastData = data;
    apply(data);
    listeners.forEach(function (fn) { safeCall(fn, data); });
  }

  /* ---------- cleaning admin HTML before it is shown ---------- */
  var ALLOWED_TAGS = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1, BR: 1, SPAN: 1, A: 1, P: 1, SMALL: 1, SUP: 1, SUB: 1 };

  function cleanHtml(html) {
    var tpl = document.createElement('template');
    tpl.innerHTML = String(html);
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) return; // text
        if (child.nodeType !== 1 || !ALLOWED_TAGS[child.tagName]) {
          // Unknown tags are removed, but their text is kept (scripts and styles are dropped whole).
          if (child.nodeType === 1 && !/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|SVG|MATH|NOSCRIPT)$/.test(child.tagName)) {
            walk(child);
            while (child.firstChild) node.insertBefore(child.firstChild, child);
          }
          node.removeChild(child);
          return;
        }
        Array.prototype.slice.call(child.attributes).forEach(function (attr) {
          var name = attr.name.toLowerCase();
          var keep = name === 'class' || (child.tagName === 'A' && name === 'href' && /^(https?:|mailto:|tel:|\/|#|[a-z0-9_-]+\.html)/i.test(attr.value.trim()));
          if (!keep) child.removeAttribute(attr.name);
        });
        if (child.tagName === 'A' && /^https?:/i.test(child.getAttribute('href') || '')) {
          child.setAttribute('target', '_blank');
          child.setAttribute('rel', 'noopener noreferrer');
        }
        walk(child);
      });
    })(tpl.content);
    return tpl.innerHTML;
  }
  window.agCleanHtml = cleanHtml;

  function safeUrl(url) {
    url = String(url || '').trim();
    return /^(https:|mailto:|tel:|\/|[a-z0-9_.-]+\.html|assets\/)/i.test(url) || /^https:\/\/wa\.me\//i.test(url) ? url : '';
  }
  window.agSafeUrl = safeUrl;

  /* ---------- applying the data to the page ---------- */
  function applyContent(content) {
    if (!content) return;
    document.querySelectorAll('[data-cms]').forEach(function (el) {
      var v = content[el.getAttribute('data-cms')];
      if (v !== undefined && v !== '') el.textContent = v;
    });
    document.querySelectorAll('[data-cms-html]').forEach(function (el) {
      var v = content[el.getAttribute('data-cms-html')];
      if (v !== undefined && v !== '') el.innerHTML = cleanHtml(v);
    });
    document.querySelectorAll('[data-cms-img]').forEach(function (el) {
      var v = safeUrl(content[el.getAttribute('data-cms-img')]);
      if (v) el.setAttribute('src', v);
    });
  }

  function applySettings(settings) {
    if (!settings) return;
    document.querySelectorAll('[data-cms-setting]').forEach(function (el) {
      var key = el.getAttribute('data-cms-setting');
      var v = settings[key];
      if (!v) return;
      el.textContent = v;
      // Keep e-mail and phone links in step with the text.
      if (el.tagName === 'A' && key === 'contact_email' && v.indexOf('@') > 0) el.setAttribute('href', 'mailto:' + v.trim());
      if (el.tagName === 'A' && key === 'contact_phone' && /^[+\d\s()-]+$/.test(v)) el.setAttribute('href', 'tel:' + v.replace(/[^\d+]/g, ''));
    });
    document.querySelectorAll('[data-cms-setting-href]').forEach(function (el) {
      var key = el.getAttribute('data-cms-setting-href');
      var v = settings[key];
      if (!v) return;
      // A bare phone number for WhatsApp becomes a wa.me link.
      if (key === 'contact_whatsapp' && /^[+\d\s()-]+$/.test(v)) v = 'https://wa.me/' + v.replace(/\D/g, '');
      if (el.tagName === 'A' && key === 'contact_email' && v.indexOf('@') > 0) v = 'mailto:' + v;
      if (el.tagName === 'A' && key === 'contact_phone' && /^[+\d\s()-]+$/.test(v)) v = 'tel:' + v.replace(/[^\d+]/g, '');
      v = safeUrl(v);
      if (v) el.setAttribute('href', v);
    });
    document.querySelectorAll('[data-cms-setting-src]').forEach(function (el) {
      var v = safeUrl(settings[el.getAttribute('data-cms-setting-src')]);
      if (v) el.setAttribute('src', v);
    });
  }

  function applyMediaSlots(slots, sourcePage) {
    if (!slots || !window.agMedia) return;
    document.querySelectorAll('[data-cms-media]').forEach(function (el) {
      if ((el.getAttribute('data-cms-media-page') || PAGE) !== sourcePage) return;
      var slot = slots[el.getAttribute('data-cms-media')];
      if (slot && slot.items && slot.items.length) window.agMedia.fill(el, slot);
    });
  }

  function apply(data) {
    applyContent(data.content);
    applySettings(data.settings);
    applyMediaSlots(data.slots, PAGE);
    var extra = data.extraSlots || {};
    Object.keys(extra).forEach(function (p) { applyMediaSlots(extra[p], p); });
  }

  /* ---------- loading ---------- */
  function extraPages() {
    var pages = [];
    document.querySelectorAll('[data-cms-media][data-cms-media-page]').forEach(function (el) {
      var p = el.getAttribute('data-cms-media-page');
      if (p && p !== PAGE && pages.indexOf(p) === -1) pages.push(p);
    });
    return pages;
  }

  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      return raw ? { json: raw, data: JSON.parse(raw) } : null;
    } catch (e) { return null; }
  }

  function writeCache(json) {
    try { localStorage.setItem(CACHE_KEY, json); } catch (e) { /* storage full or blocked */ }
  }

  function trackPageView() {
    try {
      var body = JSON.stringify({ page: PAGE, referrer: document.referrer || '' });
      fetch(API_BASE + '/api/public/track', { method: 'POST', mode: 'cors', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: body }).catch(function () {});
    } catch (e) { /* analytics never blocks the page */ }
  }

  function init() {
    if (!API_BASE || !PAGE) return;

    var cached = readCache();
    if (cached) publish(cached.data, cached.json);

    var extra = extraPages();
    var url = API_BASE + '/api/public/page?page=' + encodeURIComponent(PAGE) + (extra.length ? '&extra=' + encodeURIComponent(extra.join(',')) : '');
    fetch(url, { mode: 'cors' })
      .then(function (res) { return res.ok ? res.text() : null; })
      .then(function (json) {
        if (!json) return;
        var data = JSON.parse(json);
        writeCache(json);
        publish(data, json);
      })
      .catch(function () { /* keep what is on the page */ });

    // Count the visit once the page has settled, so it never competes with loading.
    if ('requestIdleCallback' in window) requestIdleCallback(trackPageView, { timeout: 4000 });
    else setTimeout(trackPageView, 2000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
