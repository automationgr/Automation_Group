/* ════════════════════════════════════════════════════════════════
   SITE SEARCH — the magnifying glass next to "Contact" (every page)
   expands into a search bar inside the menu bar; results drop down below.
   Searches the text of every page (the live Admin Portal content and the
   page itself) and the live AG Shop products, as the visitor types.
   Nothing is loaded until the search is first opened. Results are
   written as text only (never as HTML).
   Shortcuts: "/" or Ctrl+K opens the search, Esc closes it.
   ════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var API = 'https://automation-group-admin.vercel.app';
  var SHOP = 'https://shop.automationgroup.tech';
  var SHOP_SUPPLIER = 'automation-group';
  var PAGES = [
    { key: 'index', url: 'index.html', name: 'Home' },
    { key: 'about', url: 'about.html', name: 'About Us' },
    { key: 'services', url: 'services.html', name: 'Services' },
    { key: 'sectors', url: 'solutions.html', name: 'Solutions' },
    { key: 'team', url: 'products.html', name: 'Products' },
    { key: 'contact', url: 'contact.html', name: 'Contact' },
    { key: 'request-service', url: 'request.html', name: 'Request a Service' },
    { key: null, url: 'Privacy Policy.html', name: 'Privacy Policy' },
    { key: null, url: 'Terms of Service.html', name: 'Terms of Service' }
  ];
  // Words in the Admin Portal data that are settings, not text for visitors
  var SKIP_KEY = /(^|_)(id|key|url|href|link|image|img|photo|video|icon|media|slot|status|color|colour|lat|lng|zoom|order|anchor|shopcategories|type)$/i;

  var index = null;      // [{page, url, title, text, n (normalized), nt (normalized title), anchor}]
  var products = null;   // [{title, brand, category, url, n}]
  var loading = null;

  /* ---------- text helpers ---------- */
  function norm(s) {
    s = String(s || '').toLowerCase();
    try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* old browser */ }
    return s.replace(/\s+/g, ' ');
  }
  function words(q) {
    return norm(q).split(/[^a-z0-9.+#/&-]+/).filter(function (w) { return w.length > 0; })
      .map(function (w) { return w.length > 3 ? w.replace(/s$/, '') : w; });
  }
  var parser = window.DOMParser ? new DOMParser() : null;
  function textOf(html) {
    if (!/[<&]/.test(html)) return String(html).replace(/\s+/g, ' ').trim();
    if (!parser) return String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    var doc = parser.parseFromString(String(html), 'text/html'); // inert: nothing runs or loads
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }

  /* ---------- building the index ---------- */
  function add(list, seen, page, title, text, anchor) {
    text = (text || '').trim();
    if (text.length < 3) return;
    var n = norm(text);
    var k = page.url + '|' + n;
    if (seen[k]) return;
    seen[k] = 1;
    list.push({ page: page.name, url: page.url, title: title || page.name, text: text, n: n, nt: norm(title || ''), anchor: anchor || '' });
  }

  // Every text value in the Admin Portal content (JSON values are opened up)
  function fromCms(content, page, list, seen) {
    function walk(v, key, title) {
      if (v == null) return;
      if (typeof v === 'string') {
        var s = v.trim();
        if ((s[0] === '{' || s[0] === '[') && s.length > 1) {
          try { walk(JSON.parse(s), key, title); return; } catch (e) { /* plain text */ }
        }
        if (SKIP_KEY.test(key || '') || /^(https?:|\/|#|data:)/i.test(s) || /^[\d\s.,:-]+$/.test(s)) return;
        add(list, seen, page, title, textOf(s));
        return;
      }
      if (Array.isArray(v)) { v.forEach(function (x) { walk(x, key, title); }); return; }
      if (typeof v === 'object') {
        if (v.status === 'CLOSED' || v.visible === false || v.hidden === true) return; // switched off in the Admin Portal
        var t = typeof v.title === 'string' ? textOf(v.title) : (typeof v.name === 'string' ? textOf(v.name) : title);
        Object.keys(v).forEach(function (k) { walk(v[k], k, t); });
      }
    }
    Object.keys(content || {}).forEach(function (k) { walk(content[k], k, page.name); });
  }

  // The page's own text, with the nearest heading and section for each paragraph
  function fromHtml(html, page, list, seen) {
    if (!parser) return;
    var doc = parser.parseFromString(html, 'text/html');
    ['nav', '#navbar', '.nav-mobile', 'footer', 'script', 'style', 'noscript', '#products-detail-list', '.nav-search-box', '.nav-search-results'].forEach(function (sel) {
      Array.prototype.forEach.call(doc.querySelectorAll(sel), function (n) { n.parentNode && n.parentNode.removeChild(n); });
    });
    var heading = page.name;
    Array.prototype.forEach.call(doc.body.querySelectorAll('h1,h2,h3,h4,p,li,dt,dd,td,figcaption,blockquote'), function (n) {
      if (n.closest('li') && n.tagName !== 'LI') return; // counted with its list item
      var text = (n.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text) return;
      var sec = n.closest('section[id], [id].product-detail, div[id]');
      var anchor = sec && sec.id && sec.id !== 'main' ? sec.id : '';
      if (/^H[1-4]$/.test(n.tagName)) { heading = text; add(list, seen, page, text, text, anchor); return; }
      add(list, seen, page, heading, text, anchor);
    });
  }

  function cmsCopy(key) {
    try {
      var raw = localStorage.getItem('ag-page-v2:' + key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function load() {
    if (loading) return loading;
    var list = [], seen = {};
    var jobs = PAGES.map(function (page) {
      var cms = !page.key ? Promise.resolve(null) : fetch(API + '/api/public/page?page=' + encodeURIComponent(page.key), { mode: 'cors' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return cmsCopy(page.key); });
      var html = fetch(encodeURI(page.url), { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.text() : ''; })
        .catch(function () { return ''; });
      return Promise.all([cms, html]).then(function (res) {
        if (res[0] && res[0].content) fromCms(res[0].content, page, list, seen);
        if (res[1]) fromHtml(res[1], page, list, seen);
      });
    });
    var shop = fetch(SHOP + '/api/embed/products?supplier=' + SHOP_SUPPLIER + '&limit=48', { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        products = ((data && data.products) || []).filter(function (p) {
          return p && typeof p.url === 'string' && p.url.indexOf(SHOP + '/') === 0;
        }).map(function (p) {
          var cat = [p.group && p.group.name, p.category].filter(Boolean);
          if (cat.length === 2 && cat[0] === cat[1]) cat.pop();
          return {
            title: String(p.title || ''), brand: String(p.brand || ''), category: cat.join(' \u203A '), url: p.url,
            image: typeof p.image === 'string' && /^https:\/\//.test(p.image) ? p.image : '',
            nt: norm(p.title), n: norm([p.title, p.brand, p.model, cat.join(' '), textOf(p.description || '')].join(' '))
          };
        });
      })
      .catch(function () { products = []; });
    loading = Promise.all(jobs.concat([shop])).then(function () { index = list; });
    return loading;
  }

  /* ---------- matching ---------- */
  function score(item, q, all) {
    var hits = 0, s = 0;
    for (var i = 0; i < q.length; i++) {
      if (item.n.indexOf(q[i]) !== -1 || (item.nt && item.nt.indexOf(q[i]) !== -1)) {
        hits++;
        s += 2;
        if (item.nt && item.nt.indexOf(q[i]) !== -1) s += 4;
        if (new RegExp('(^|[^a-z0-9])' + q[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(item.n)) s += 1;
      } else if (all) return 0;
    }
    if (!hits) return 0;
    return s + (item.n.indexOf(q.join(' ')) !== -1 ? 5 : 0);
  }
  function search(qs) {
    var q = words(qs);
    if (!q.length) return null;
    function run(all) {
      var pages = (index || []).map(function (it) { return { it: it, s: score(it, q, all) }; })
        .filter(function (r) { return r.s > 0; })
        .sort(function (a, b) { return b.s - a.s || a.it.text.length - b.it.text.length; });
      // at most 3 results from the same page section
      var per = {}, out = [];
      pages.forEach(function (r) {
        var k = r.it.url + '|' + r.it.title;
        per[k] = (per[k] || 0) + 1;
        if (per[k] <= 2 && out.length < 8) out.push(r.it);
      });
      var prods = (products || []).map(function (p) { return { p: p, s: score(p, q, all) }; })
        .filter(function (r) { return r.s > 0; })
        .sort(function (a, b) { return b.s - a.s; })
        .map(function (r) { return r.p; });
      return { pages: out, products: prods };
    }
    var res = run(true);
    res.close = false;
    if (!res.pages.length && !res.products.length) { res = run(false); res.close = true; }
    res.q = q;
    return res;
  }

  /* ---------- showing results ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // Text with the searched words marked (built from text nodes, never HTML)
  function marked(text, q) {
    var frag = document.createDocumentFragment();
    var n = norm(text);
    if (n.length !== text.length) { frag.appendChild(document.createTextNode(text)); return frag; }
    var ranges = [];
    q.forEach(function (w) {
      var i = 0;
      while (w && (i = n.indexOf(w, i)) !== -1) {
        var end = i + w.length;
        while (end < n.length && /[a-z0-9]/.test(n[end])) end++; // mark the whole word
        ranges.push([i, end]); i = end;
      }
    });
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var at = 0;
    ranges.forEach(function (r) {
      if (r[0] < at) return;
      frag.appendChild(document.createTextNode(text.slice(at, r[0])));
      frag.appendChild(el('mark', null, text.slice(r[0], r[1])));
      at = r[1];
    });
    frag.appendChild(document.createTextNode(text.slice(at)));
    return frag;
  }
  function snippet(text, q) {
    var n = norm(text);
    var first = -1;
    q.forEach(function (w) { var i = n.indexOf(w); if (i !== -1 && (first === -1 || i < first)) first = i; });
    if (text.length <= 170 || first < 60) return text.length > 170 ? text.slice(0, 167).replace(/\s+\S*$/, '') + '\u2026' : text;
    var start = text.lastIndexOf(' ', first - 50);
    var part = text.slice(start + 1, start + 171).replace(/\s+\S*$/, '');
    return '\u2026' + part + '\u2026';
  }
  // Link to the page; the page then scrolls to the words found and marks them (findOnPage)
  function linkFor(item, q) {
    return encodeURI(item.url) + '?find=' + encodeURIComponent(q.join(' ').slice(0, 80)) + (item.anchor ? '#' + item.anchor : '');
  }

  /* ---------- arriving from a search result: show where the words are ---------- */
  var SKIP_FIND = 'nav, #navbar, .nav-mobile, footer, script, style, noscript, .nav-search-box, .nav-search-results, [hidden]';
  function locate(q) {
    var root = document.querySelector('main') || document.body;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (t) {
        var p = t.parentElement;
        if (!p || !t.nodeValue.trim() || p.closest(SKIP_FIND)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var best = null;
    for (var t = walker.nextNode(); t; t = walker.nextNode()) {
      var n = norm(t.nodeValue);
      if (n.length !== t.nodeValue.length) continue;
      var i = -1, w = '';
      for (var k = 0; k < q.length && i === -1; k++) { i = n.indexOf(q[k]); w = q[k]; }
      if (i === -1) continue;
      var block = t.parentElement.closest('p,li,h1,h2,h3,h4,td,dd,div') || t.parentElement;
      var bn = norm(block.textContent);
      var all = q.every(function (x) { return bn.indexOf(x) !== -1; });
      var hit = { node: t, i: i, len: w.length };
      while (hit.i + hit.len < n.length && /[a-z0-9]/.test(n[hit.i + hit.len])) hit.len++;
      if (all) return hit;
      if (!best) best = hit;
    }
    return best;
  }
  function findOnPage() {
    var params = new URLSearchParams(location.search);
    var raw = params.get('find');
    if (!raw) return;
    var q = words(raw.slice(0, 80));
    try {
      params.delete('find');
      var rest = params.toString();
      history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    } catch (e) { /* keep the address as it is */ }
    if (!q.length) return;
    var tries = 0;
    (function attempt() {
      tries++;
      var hit = locate(q);
      if (!hit) { if (tries < 8) setTimeout(attempt, 600); return; } // page text from the Admin Portal may still be arriving
      try {
        var range = document.createRange();
        range.setStart(hit.node, hit.i);
        range.setEnd(hit.node, hit.i + hit.len);
        var mark = document.createElement('mark');
        mark.className = 'search-flash';
        range.surroundContents(mark);
        mark.scrollIntoView({ block: 'center', behavior: 'smooth' });
        setTimeout(function () {
          var p = mark.parentNode;
          if (!p) return;
          p.replaceChild(document.createTextNode(mark.textContent), mark);
          p.normalize();
        }, 5000);
      } catch (e) { /* the text changed meanwhile */ }
    })();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(findOnPage, 400); });
  else setTimeout(findOnPage, 400);

  var input, results, status;

  function render() {
    var qs = input.value.trim();
    results.textContent = '';
    panel.hidden = !qs; // nothing to show until the visitor types
    if (!qs) return;
    if (!index) { status.textContent = 'Loading\u2026'; return; }
    var res = search(qs);
    if (!res || (!res.pages.length && !res.products.length)) {
      status.textContent = 'Nothing found for \u201C' + qs + '\u201D. Try another word, or ask us on the Contact page.';
      var c = el('a', 'search-more', 'Contact us \u2192'); c.href = 'contact.html';
      results.appendChild(c);
      return;
    }
    var total = res.pages.length + res.products.length;
    status.textContent = (res.close ? 'No exact match. Closest results' : total + (total === 1 ? ' result' : ' results')) + ' for \u201C' + qs + '\u201D';

    if (res.pages.length) {
      results.appendChild(el('p', 'search-group', 'On the website'));
      var ul = el('ul', 'search-list');
      res.pages.forEach(function (it) {
        var li = el('li');
        var a = el('a', 'search-hit');
        a.href = linkFor(it, res.q);
        var top = el('span', 'search-where');
        top.appendChild(el('span', 'search-page', it.page));
        if (it.title && it.title !== it.page && it.title !== it.text) { top.appendChild(document.createTextNode(' \u203A ')); top.appendChild(marked(it.title.length > 70 ? it.title.slice(0, 67) + '\u2026' : it.title, res.q)); }
        a.appendChild(top);
        var p = el('span', 'search-text');
        p.appendChild(marked(snippet(it.text, res.q), res.q));
        a.appendChild(p);
        li.appendChild(a);
        ul.appendChild(li);
      });
      results.appendChild(ul);
    }
    if (res.products.length) {
      results.appendChild(el('p', 'search-group', 'Products in the AG Shop'));
      var pl = el('ul', 'search-list search-products');
      res.products.slice(0, 6).forEach(function (p) {
        var li = el('li');
        var a = el('a', 'search-hit search-product');
        a.href = p.url;
        var box = el('span', 'search-thumb');
        if (p.image) { var img = el('img'); img.alt = ''; img.loading = 'lazy'; img.src = p.image; box.appendChild(img); }
        a.appendChild(box);
        var body = el('span', 'search-pbody');
        body.appendChild(el('span', 'search-where', [p.brand, p.category].filter(Boolean).join(' \u00B7 ')));
        var t = el('span', 'search-ptitle'); t.appendChild(marked(p.title, res.q)); body.appendChild(t);
        a.appendChild(body);
        li.appendChild(a);
        pl.appendChild(li);
      });
      results.appendChild(pl);
      var more = el('a', 'search-more', (res.products.length > 6 ? 'See all ' + res.products.length + ' matching products' : 'Show these on the Products page') + ' \u2192');
      more.href = 'products.html?q=' + encodeURIComponent(qs) + '#shop';
      results.appendChild(more);
    }
  }

  /* ---------- the search bar: expands inside the menu bar, results drop down below ---------- */
  var nav, box, panel, open = false, opener = null;

  function build() {
    nav = document.getElementById('navbar') || document.body;
    box = el('form', 'nav-search-box');
    box.setAttribute('role', 'search');
    box.addEventListener('submit', function (e) {
      e.preventDefault();
      var first = results.querySelector('a');
      if (first) first.click();
    });
    var icon = el('i', 'fa-solid fa-magnifying-glass'); icon.setAttribute('aria-hidden', 'true');
    box.appendChild(icon);
    input = el('input');
    input.type = 'search'; input.placeholder = 'Search the website\u2026'; input.maxLength = 100;
    input.setAttribute('aria-label', 'Search the website and shop'); input.autocomplete = 'off';
    input.setAttribute('enterkeyhint', 'search'); input.tabIndex = -1;
    box.appendChild(input);
    var close = el('button', 'nav-search-close', '\u00D7'); close.type = 'button'; close.setAttribute('aria-label', 'Close search'); close.tabIndex = -1;
    close.addEventListener('click', hide);
    box.appendChild(close);
    nav.appendChild(box);

    panel = el('div', 'nav-search-results');
    panel.hidden = true;
    status = el('p', 'search-status'); status.setAttribute('aria-live', 'polite');
    panel.appendChild(status);
    results = el('div', 'search-results');
    panel.appendChild(results);
    nav.appendChild(panel);

    var t = null;
    input.addEventListener('input', function () { clearTimeout(t); t = setTimeout(render, 90); });
    function keys(e) {
      if (e.key === 'Escape') { hide(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var links = Array.prototype.slice.call(results.querySelectorAll('a'));
      if (!links.length) return;
      var i = links.indexOf(document.activeElement);
      e.preventDefault();
      if (e.key === 'ArrowDown') (links[i + 1] || links[0]).focus();
      else if (i <= 0) input.focus(); else links[i - 1].focus();
    }
    box.addEventListener('keydown', keys);
    panel.addEventListener('keydown', keys);
    // a click anywhere else closes it
    document.addEventListener('pointerdown', function (e) {
      if (!open) return;
      if (box.contains(e.target) || panel.contains(e.target) || (e.target.closest && e.target.closest('[data-site-search]'))) return;
      hide();
    });
  }

  function show() {
    if (!box) build();
    if (open) { input.focus(); return; }
    open = true;
    opener = document.activeElement;
    nav.classList.add('search-active');
    input.tabIndex = 0; box.querySelector('.nav-search-close').tabIndex = 0;
    setTimeout(function () { input.focus(); input.select(); }, 30);
    render();
    load().then(function () { if (open) render(); });
  }
  function hide() {
    if (!open) return;
    open = false;
    nav.classList.remove('search-active');
    panel.hidden = true;
    input.value = '';
    input.tabIndex = -1; box.querySelector('.nav-search-close').tabIndex = -1;
    if (opener && opener.focus && document.contains(opener)) opener.focus();
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-site-search]');
    if (!b) return;
    e.preventDefault();
    show();
  });
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable);
    if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); show(); }
    else if (e.key === '/' && !typing) { e.preventDefault(); show(); }
  });
  // Warm up quietly when the visitor points at the search button
  document.addEventListener('pointerover', function (e) {
    if (e.target.closest && e.target.closest('[data-site-search]')) load();
  }, { passive: true });
})();
