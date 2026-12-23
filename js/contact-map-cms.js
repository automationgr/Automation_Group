/* ════════════════════════════════════════════════════════════════
   CONTACT MAP — coordinates editable from the Admin Portal (Settings:
   contact_map_lat / contact_map_lng / contact_map_zoom). Uses the
   original Kigali HQ coordinates until the Admin Portal answers, or
   if it cannot be reached.
   ════════════════════════════════════════════════════════════════ */
(function () {
  var DEFAULT_LAT = -1.968081;
  var DEFAULT_LNG = 30.089074;
  var DEFAULT_ZOOM = 12;
  var started = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function start(settings) {
    if (started || !document.getElementById('contact-map') || typeof window.initMap !== 'function') return;
    started = true;
    settings = settings || {};
    var lat = parseFloat(settings.contact_map_lat);
    var lng = parseFloat(settings.contact_map_lng);
    var zoom = parseInt(settings.contact_map_zoom, 10);
    var email = settings.contact_email || 'info@automationgroup.tech';
    var popupHtml = '<b>AUTOMATION GROUP</b><br>' +
      esc(settings.contact_address || 'KN 3 Rd, near Discentre, Sakirwa, Kigali, Rwanda.').replace(/\n/g, '<br>') +
      '<br><a href="mailto:' + esc(email) + '">' + esc(email) + '</a>';
    window.initMap(
      'contact-map',
      isNaN(lat) ? DEFAULT_LAT : lat,
      isNaN(lng) ? DEFAULT_LNG : lng,
      isNaN(zoom) ? DEFAULT_ZOOM : zoom,
      popupHtml
    );
  }

  if (window.agOnData) window.agOnData(function (data) { start(data.settings); });
  // Admin Portal slow or unreachable: show the default location.
  window.addEventListener('load', function () { setTimeout(function () { start(null); }, 2500); });
})();
