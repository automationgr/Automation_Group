/* ════════════════════════════════════════════════════════════════
   HOME PAGE — renders the Admin Portal-managed sections that the
   generic cms-loader.js can't handle on its own (repeatable card
   lists stored as JSON blobs: services overview, why-choose-us
   points, client logos, and the insights preview cards).
   Fails silently to the static fallback markup if the API is unreachable.
   ════════════════════════════════════════════════════════════════ */
(function () {
  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el && value) el.textContent = value;
  }

  function safe(url) {
    return window.agSafeUrl ? window.agSafeUrl(url) : '';
  }

  function setHtml(id, value) {
    var el = document.getElementById(id);
    if (el && value) el.innerHTML = window.agCleanHtml ? window.agCleanHtml(value) : value;
  }

  function renderServiceCards(cards) {
    var grid = document.getElementById('services-overview-grid');
    if (!grid || !cards || !cards.length) return;
    grid.innerHTML = cards.map(function (c, idx) {
      return (
        '<div class="service-card reveal" data-delay="' + ((idx % 3) * 100 + 100) + '">' +
          '<div class="service-icon">' + escapeHtml(c.icon) + '</div>' +
          '<div class="service-num">' + String(idx + 1).padStart(2, '0') + '</div>' +
          '<h3>' + escapeHtml(c.title) + '</h3>' +
          '<p>' + escapeHtml(c.description) + '</p>' +
          (c.link && safe(c.link) ? '<a href="' + escapeHtml(safe(c.link)) + '" class="service-link">Learn More <i class="fa-solid fa-arrow-right"></i></a>' : '') +
        '</div>'
      );
    }).join('');
  }

  function renderWhyPoints(points) {
    var grid = document.getElementById('why-points-grid');
    if (!grid || !points || !points.length) return;
    grid.innerHTML = points.map(function (p) {
      return (
        '<div class="why-point">' +
          '<div class="why-point-icon"><i class="' + escapeHtml(p.icon) + '"></i></div>' +
          '<div>' +
            '<h4>' + escapeHtml(p.title) + '</h4>' +
            '<p>' + escapeHtml(p.description) + '</p>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderClientLogos(items) {
    var grid = document.getElementById('client-logos-grid');
    if (!grid || !items || !items.length) return;
    logoMarquee(grid, items.map(function (item) {
      if (item.logoUrl) {
        return '<div class="client-logo-item client-logo-item--image"><img src="' + escapeHtml(item.logoUrl) + '" alt="' + escapeHtml(item.name) + '" decoding="async"></div>';
      }
      return '<div class="client-logo-item">' + escapeHtml(item.name) + '</div>';
    }).join(''));
  }

  // Partner logos move from right to left without end: the logos are repeated so one half
  // of the strip is always wider than the screen, and the strip slides by exactly one half.
  function logoMarquee(grid, html) {
    var count = (html.match(/class="client-logo-item/g) || []).length;
    if (!count) return;
    var times = Math.max(1, Math.ceil(14 / count)); // enough logos to fill wide screens
    var half = html + new Array(times).join(html.replace(/<div class="client-logo-item/g, '<div aria-hidden="true" class="client-logo-item'));
    var copy = half.replace(/<div class="client-logo-item/g, '<div aria-hidden="true" class="client-logo-item').replace(/aria-hidden="true" aria-hidden="true" /g, 'aria-hidden="true" ');
    grid.classList.add('is-marquee');
    grid.style.setProperty('--marquee-time', Math.round(count * times * 3.2) + 's');
    grid.innerHTML = '<div class="clients-track"><div class="clients-set">' + half + '</div><div class="clients-set" aria-hidden="true">' + copy + '</div></div>';
  }
  var logoGrid = document.getElementById('client-logos-grid');
  if (logoGrid && !logoGrid.classList.contains('is-marquee')) logoMarquee(logoGrid, logoGrid.innerHTML);

  function renderTestimonials(items) {
    var inner = document.getElementById('testimonials-inner');
    var dotsEl = document.getElementById('testimonials-dots');
    if (!inner || !items || !items.length) return;
    inner.innerHTML = items.map(function (t) {
      var initials = (t.name || '').split(' ').map(function (p) { return p[0]; }).join('').slice(0, 2).toUpperCase();
      return (
        '<div class="testimonial-slide">' +
          '<div class="testimonial-card">' +
            '<div class="testimonial-stars">' + '★'.repeat(t.stars || 5) + '</div>' +
            '<p class="testimonial-quote">&quot;' + escapeHtml(t.quote) + '&quot;</p>' +
            '<div class="testimonial-author">' +
              '<div class="testimonial-avatar">' + escapeHtml(initials) + '</div>' +
              '<div class="testimonial-info">' +
                '<div class="name">' + escapeHtml(t.name) + '</div>' +
                '<div class="role">' + escapeHtml(t.role) + '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');
    if (dotsEl) {
      dotsEl.innerHTML = items.map(function (_, i) {
        return '<button class="carousel-dot' + (i === 0 ? ' active' : '') + '"></button>';
      }).join('');
    }
    var carouselEl = inner.closest('.testimonials-carousel');
    if (carouselEl && typeof window.initCarousel === 'function') window.initCarousel(carouselEl);
  }

  function renderInsightCards(posts) {
    var grid = document.getElementById('insights-preview-grid');
    if (!grid || !posts || !posts.length) return;
    grid.innerHTML = posts.map(function (post, idx) {
      return (
        '<div class="blog-card reveal" data-delay="' + ((idx % 3) * 100 + 100) + '">' +
          '<div class="blog-image">' +
            (post.image ? '<img src="' + escapeHtml(post.image) + '" alt="' + escapeHtml(post.title) + '" loading="lazy">' : '') +
          '</div>' +
          '<div class="blog-body">' +
            '<span class="blog-category">' + escapeHtml(post.category) + '</span>' +
            '<div class="blog-date">' + escapeHtml(post.date) + '</div>' +
            '<h3>' + escapeHtml(post.title) + '</h3>' +
            '<p>' + escapeHtml(post.description) + '</p>' +
            '<a href="services.html" class="blog-read-more">Read More <i class="fa-solid fa-arrow-right"></i></a>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderContent(content) {
    if (!content) return;

    if (content.services_overview) {
      try {
        var services = JSON.parse(content.services_overview);
        setText('services-overview-label', services.sectionLabel);
        setText('services-overview-title', services.title);
        setText('services-overview-subtitle', services.subtitle);
        renderServiceCards(services.cards);
      } catch (e) { /* keep static fallback markup */ }
    }

    if (content.why_choose) {
      try {
        var why = JSON.parse(content.why_choose);
        setText('why-choose-label', why.sectionLabel);
        setHtml('why-choose-title', why.title);
        setText('why-choose-subtitle', why.subtitle);
        renderWhyPoints(why.points);
      } catch (e) { /* keep static fallback markup */ }
    }

    if (content.client_logos) {
      try {
        var logos = JSON.parse(content.client_logos);
        setText('client-logos-label', logos.label);
        renderClientLogos(logos.items);
      } catch (e) { /* keep static fallback markup */ }
    }

    if (content.testimonials) {
      try {
        var testimonials = JSON.parse(content.testimonials);
        setText('testimonials-label', testimonials.sectionLabel);
        setText('testimonials-title', testimonials.title);
        renderTestimonials(testimonials.items);
      } catch (e) { /* keep static fallback markup */ }
    }

    if (content.insights_preview) {
      try {
        var insights = JSON.parse(content.insights_preview);
        setText('insights-preview-label', insights.sectionLabel);
        setText('insights-preview-title', insights.title);
        setText('insights-preview-subtitle', insights.subtitle);
        renderInsightCards(insights.posts);
      } catch (e) { /* keep static fallback markup */ }
    }

    if (content.cta) {
      try {
        var cta = JSON.parse(content.cta);
        setText('cta-heading', cta.heading);
        setText('cta-emphasis', cta.emphasis);
        setText('cta-paragraph', cta.paragraph);
      } catch (e) { /* keep static fallback markup */ }
    }
  }

  // Data comes from cms-loader.js (one request per page, kept in the browser for the next visit).
  if (window.agOnData) window.agOnData(function (data) { renderContent(data.content); });
})();
