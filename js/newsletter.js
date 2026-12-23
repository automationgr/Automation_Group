/* ════════════════════════════════════════════════════════════════
   NEWSLETTER SIGNUP — every ".newsletter-form" (one in each page's
   footer) subscribes through the Admin Portal. Never blocks the page.
   ════════════════════════════════════════════════════════════════ */
(function () {
  var DEFAULT_API_BASE = 'https://automation-group-admin.vercel.app';

  function apiBase() {
    if (window.agApiBase) return window.agApiBase;
    var s = document.querySelector('script[src*="cms-loader.js"]');
    return (s && (s.getAttribute('data-api') || '').replace(/\/$/, '')) || DEFAULT_API_BASE;
  }

  function wireForm(form) {
    var input = form.querySelector('input[type="email"]');
    var button = form.querySelector('button[type="submit"]');
    if (!input || !button) return;
    if (!input.getAttribute('aria-label')) input.setAttribute('aria-label', 'Your email address');
    input.setAttribute('autocomplete', 'email');
    input.required = true;
    var origText = button.textContent;

    function say(text, ok) {
      button.textContent = text;
      form.classList.toggle('is-done', !!ok);
      setTimeout(function () { button.textContent = origText; form.classList.remove('is-done'); }, 3500);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        input.classList.add('is-invalid');
        input.focus();
        return;
      }
      input.classList.remove('is-invalid');
      button.disabled = true;
      button.textContent = '…';

      fetch(apiBase() + '/api/public/newsletter', {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email }),
      })
        .then(function (res) { return res.ok ? 'ok' : res.status === 429 ? 'wait' : 'fail'; })
        .catch(function () { return 'fail'; })
        .then(function (r) {
          button.disabled = false;
          if (r === 'ok') { input.value = ''; say('Subscribed ✓', true); }
          else say(r === 'wait' ? 'Try later' : 'Try again', false);
        });
    });
  }

  function init() { document.querySelectorAll('.newsletter-form').forEach(wireForm); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
