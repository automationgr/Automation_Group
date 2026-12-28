// Serves the static site, unless the Admin Portal has closed it for maintenance.
// The switch lives in the Admin Portal (Settings > Maintenance) and needs an admin password.
// The answer is cached for a short time, so a change shows within about 30 seconds.
// If the Admin Portal cannot be reached, the site stays open.

const STATUS_URL = "https://admin.automationgroup.tech/api/public/site-status";
const PREVIEW_COOKIE = "ag_preview";

// Security headers for every page this worker serves.
// Photos/videos come from the Admin Portal's storage (https), page data from the Admin Portal,
// the map from OpenStreetMap, contact-form email alerts go through EmailJS, and the
// Products page shows live products with the AG Shop widget (shop.automationgroup.tech).
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://unpkg.com https://cdn.jsdelivr.net https://shop.automationgroup.tech",
  "style-src 'self' 'unsafe-inline' https://unpkg.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self'",
  "connect-src 'self' https://admin.automationgroup.tech https://automation-group-admin.vercel.app https://api.emailjs.com https://shop.automationgroup.tech",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ");

const SECURITY_HEADERS = {
  "Content-Security-Policy": CSP,
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

function withHeaders(response, extra) {
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  if (extra) for (const [k, v] of Object.entries(extra)) res.headers.set(k, v);
  return res;
}

// Pages: browsers re-check them on every visit (so updates show at once) but may reuse them while offline.
const PAGE_CACHE = { "Cache-Control": "public, max-age=0, must-revalidate" };

async function siteStatus(preview) {
  const url = preview ? `${STATUS_URL}?preview=${encodeURIComponent(preview)}` : STATUS_URL;
  try {
    const res = await fetch(url, { cf: { cacheTtl: 30, cacheEverything: true } });
    if (!res.ok) return { maintenance: false };
    return await res.json();
  } catch {
    return { maintenance: false };
  }
}

function isPage(request, url) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const last = url.pathname.split("/").pop() || "";
  return !last.includes(".") || last.endsWith(".html");
}

function cookie(request, name) {
  const m = (request.headers.get("Cookie") || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : "";
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function maintenancePage(message) {
  const text = esc(
    message ||
      "Our website is temporarily down for maintenance while we improve it. Please come back a little later. Thank you for your patience."
  );
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Under maintenance | Automation Group</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1f3a;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1f2937;padding:24px;box-sizing:border-box}
  .card{background:#fff;border-radius:16px;max-width:520px;width:100%;padding:40px 32px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.25)}
  .icon{font-size:48px}
  h1{margin:16px 0 8px;color:#0b1f3a;font-size:26px}
  p{line-height:1.6;color:#4b5563;white-space:pre-line}
  .brand{margin-top:28px;font-weight:700;color:#0b1f3a;letter-spacing:.04em}
  a{color:#c9a227}
</style>
</head>
<body>
  <div class="card">
    <div class="icon">🛠️</div>
    <h1>We'll be back soon</h1>
    <p>${text}</p>
    <p>Contact: <a href="mailto:info@automationgroup.tech">info@automationgroup.tech</a></p>
    <div class="brand">AUTOMATION GROUP</div>
  </div>
</body>
</html>`;
}

// AG MAIL (repo Automation_Group_Mail) is a separate Cloudflare Worker shown at /mail.
// The website passes those requests on untouched, with its own address and the visitor's IP;
// the mail app believes them only with the shared key MAIL_PROXY_KEY.
const MAIL_HOST = "www.automationgroup.tech";

const MAIL_OFF = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>AG MAIL</title><meta name=robots content=noindex><p style="font:18px system-ui,sans-serif;color:#12304F;margin:15vh auto;max-width:26em;padding:0 20px;text-align:center">The mail system is not switched on yet.</p>`;

async function mail(request, env, url) {
  // One address for the mail app, so its cookies, notifications and home-screen icon stay put.
  if (url.hostname !== MAIL_HOST && url.hostname.endsWith("automationgroup.tech")) {
    return Response.redirect(`https://${MAIL_HOST}${url.pathname}${url.search}`, 308);
  }
  if (url.pathname === "/mail/") return Response.redirect(`${url.origin}/mail${url.search}`, 308);

  const service = env.MAIL; // service binding to the "ag-mail" Worker (preferred)
  const origin = env.MAIL_ORIGIN; // or its https://ag-mail.<account>.workers.dev address
  if ((!service && !origin) || !env.MAIL_PROXY_KEY) {
    return new Response(request.method === "HEAD" ? null : MAIL_OFF, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    });
  }

  const headers = new Headers(request.headers);
  headers.set("x-ag-key", env.MAIL_PROXY_KEY);
  headers.set("x-ag-origin", url.origin);
  headers.set("x-ag-ip", request.headers.get("cf-connecting-ip") || "");
  // The website's own cookies are none of the mail app's business.
  const cookies = (request.headers.get("cookie") || "").split(/;\s*/).filter((c) => c && !c.startsWith(`${PREVIEW_COOKIE}=`));
  if (cookies.length) headers.set("cookie", cookies.join("; "));
  else headers.delete("cookie");

  const target = new URL(url.pathname + url.search, service ? "https://ag-mail.internal" : origin);
  const forward = new Request(target, new Request(request, { headers, redirect: "manual" }));
  return service ? service.fetch(forward) : fetch(forward);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/mail" || url.pathname.startsWith("/mail/")) return mail(request, env, url);
    if (!isPage(request, url)) return withHeaders(await env.ASSETS.fetch(request));

    // Admin preview link: ?ag_preview=<token> (shown in the Admin Portal) sets a cookie for this browser.
    const clean = (v) => (/^[a-f0-9]{16,64}$/i.test(v) ? v : "");
    const fromLink = clean(url.searchParams.get(PREVIEW_COOKIE) || "");
    const preview = fromLink || clean(cookie(request, PREVIEW_COOKIE));
    const status = await siteStatus(preview);

    if (!status.maintenance) return withHeaders(await env.ASSETS.fetch(request), PAGE_CACHE);

    if (status.previewOk) {
      if (fromLink) {
        url.searchParams.delete(PREVIEW_COOKIE);
        return withHeaders(new Response(null, {
          status: 302,
          headers: {
            Location: url.toString(),
            "Set-Cookie": `${PREVIEW_COOKIE}=${encodeURIComponent(fromLink)}; Path=/; Max-Age=86400; HttpOnly; Secure; SameSite=Lax`,
          },
        }));
      }
      return withHeaders(await env.ASSETS.fetch(request), { "Cache-Control": "private, no-store" });
    }

    return withHeaders(new Response(request.method === "HEAD" ? null : maintenancePage(status.message || ""), {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "3600", "Cache-Control": "no-store" },
    }));
  },
};
