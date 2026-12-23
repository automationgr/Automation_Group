/* ============================================================
   AUTOMATION GROUP — messages.js
   Contact / service-request form (contact.html, request.html).

   Every enquiry is saved in the Admin Portal inbox (Messages), which is
   where the team reads and answers it. An email alert is also sent
   through EmailJS. The visitor sees "sent" only when at least one of
   the two really worked; otherwise they are asked to email us.

   EmailJS keys below are "public" keys by design (they only allow
   sending this one template). In the EmailJS dashboard, limit them to
   the website's domain (Account > Security > Allowed origins).
   ============================================================ */
'use strict';

(function () {
  var EMAILJS_PUBLIC_KEY = 'DZGtXMBvL4RaGHyGG';
  var EMAILJS_SERVICE_ID = 'service_459an5n';
  var EMAILJS_TEMPLATE_ID = 'template_alopfyu';
  var EMAILJS_SRC = 'https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js';
  // EmailJS caps each template value at 50 KB; longer briefs go to the Admin Portal only.
  var EMAILJS_CHAR_LIMIT = 40000;
  var MAX_BRIEF = 100000;
  var FALLBACK_EMAIL = 'info@automationgroup.tech';

  function apiBase() {
    if (window.agApiBase) return window.agApiBase;
    var s = document.querySelector('script[src*="cms-loader.js"]');
    return s ? (s.getAttribute('data-api') || '').replace(/\/$/, '') : '';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* EmailJS is only downloaded when someone starts filling in the form. */
  var emailjsReady = null;
  function loadEmailJs() {
    if (emailjsReady) return emailjsReady;
    emailjsReady = new Promise(function (resolve) {
      if (window.emailjs) { resolve(true); return; }
      var s = document.createElement('script');
      s.src = EMAILJS_SRC;
      s.async = true;
      s.onload = function () {
        try { window.emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY }); resolve(true); } catch (e) { resolve(false); }
      };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
    return emailjsReady;
  }

  function sendEmail(msg) {
    if (msg.message.length > EMAILJS_CHAR_LIMIT) return Promise.resolve(null);
    return loadEmailJs().then(function (ok) {
      if (!ok || !window.emailjs) return false;
      return window.emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
        from_name: msg.name || 'Unknown',
        from_email: msg.email || '',
        from_org: msg.org || '—',
        phone: msg.phone || '—',
        country: msg.country || '—',
        service: msg.service || '—',
        message: msg.message || '',
        sent_time: new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      }).then(function () { return true; }, function () { return false; });
    });
  }

  function saveToAdminPortal(msg, website) {
    var base = apiBase();
    if (!base) return Promise.resolve({ ok: false });
    var prefix = 'Organisation: ' + (msg.org || '—') + '\nCountry: ' + (msg.country || '—') + (msg.service ? '\nService: ' + msg.service : '') + '\n\n';
    var body = msg.message.slice(0, MAX_BRIEF - prefix.length);
    return fetch(base + '/api/public/contact', {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: msg.name,
        email: msg.email,
        phone: msg.phone || undefined,
        subject: msg.subject,
        message: prefix + body,
        category: 'project-inquiry',
        website: website || undefined,
      }),
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) {
          return { ok: res.ok, status: res.status, error: json && json.error };
        });
      })
      .catch(function () { return { ok: false }; });
  }

  function banner(form, type, text) {
    var b = form.querySelector('.automation-form-banner');
    if (!b) {
      b = document.createElement('div');
      b.className = 'automation-form-banner';
      b.setAttribute('role', type === 'error' ? 'alert' : 'status');
      var btn = form.querySelector('button[type="submit"]');
      if (btn) form.insertBefore(b, btn); else form.appendChild(b);
    }
    b.classList.toggle('is-error', type === 'error');
    b.textContent = text;
    b.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function wire(form) {
    var get = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };

    // A hidden field that people never see; spam robots fill it in.
    var trap = document.createElement('input');
    trap.type = 'text';
    trap.name = 'website';
    trap.tabIndex = -1;
    trap.autocomplete = 'off';
    trap.className = 'hp-field';
    trap.setAttribute('aria-hidden', 'true');
    form.appendChild(trap);

    // Live character counter for the project brief.
    var brief = document.getElementById('brief');
    var counter = document.getElementById('brief-counter');
    if (brief && counter) {
      brief.addEventListener('input', function () {
        counter.textContent = brief.value.length.toLocaleString() + ' / ' + MAX_BRIEF.toLocaleString() + ' characters';
      });
    }

    form.addEventListener('focusin', loadEmailJs, { once: true });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = {
        name: get('full-name'),
        org: get('organisation'),
        email: get('email'),
        phone: get('phone'),
        country: get('country'),
        service: get('service'),
        message: get('brief'),
      };
      msg.subject = 'Website enquiry — ' + (msg.service || 'General');

      if (!msg.name || !msg.email || !msg.message) {
        banner(form, 'error', 'Please fill in all required fields (Name, Email, Project Brief).');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(msg.email)) {
        banner(form, 'error', 'Please enter a valid email address.');
        return;
      }

      var btn = form.querySelector('button[type="submit"]');
      var orig = btn ? btn.innerHTML : '';
      if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Sending…'; }

      Promise.all([saveToAdminPortal(msg, trap.value), trap.value ? Promise.resolve(null) : sendEmail(msg)]).then(function (r) {
        var portal = r[0];
        var emailOk = r[1];
        if (!portal.ok && portal.status === 429) {
          if (btn) { btn.disabled = false; btn.innerHTML = orig; }
          banner(form, 'error', portal.error || 'You have sent several messages in a short time. Please wait a few minutes and try again.');
          return;
        }
        if (!portal.ok && !emailOk) {
          if (btn) { btn.disabled = false; btn.innerHTML = orig; }
          banner(form, 'error', 'Sorry, your message could not be sent. Please try again, or email us directly at ' + FALLBACK_EMAIL);
          return;
        }
        var box = form.parentNode;
        box.innerHTML =
          '<div class="form-success" role="status">' +
            '<div class="form-success-icon" aria-hidden="true"><i class="fa-solid fa-circle-check"></i></div>' +
            '<h3>Message Sent Successfully!</h3>' +
            '<p>Thank you, <strong>' + esc(msg.name) + '</strong>. We have received your enquiry and will respond within <strong>24 business hours</strong>.</p>' +
            '<a href="index.html" class="btn-outline">Back to Home</a>' +
          '</div>';
        box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  /* request.html?service=… fills in the service and the heading. */
  function prefillService() {
    var service = new URLSearchParams(window.location.search).get('service');
    if (!service) return;
    service = service.slice(0, 120);
    var heading = document.getElementById('request-heading');
    var subtitle = document.getElementById('request-subtitle');
    if (heading) {
      document.title = 'Request: ' + service + ' | AUTOMATION GROUP Ltd';
      heading.textContent = 'Request: ' + service;
    }
    if (subtitle) subtitle.textContent = 'Tell us a bit about your "' + service + '" project and we will be in touch within 24 business hours.';
    var field = document.getElementById('service');
    if (field) field.value = service;
  }

  function init() {
    var form = document.getElementById('automation-contact-form');
    if (!form) return;
    prefillService();
    wire(form);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
