/* Where the server lives. The pages can be served from GitHub Pages while the Node server runs on Render.
   On cwsmultimediaconnect.co.zw every call to /api/... is sent to api.cwsmultimediaconnect.co.zw with the login cookie.
   Anywhere else (localhost, the onrender address) it stays on the same address. Override with window.CWS_API = 'https://...' before this file.

   Mobile-data hardening: some mobile networks are slow, drop requests, or cannot resolve the api. address,
   and the free Render server needs a moment to wake up. Public GET calls therefore get a timeout, one retry, and a
   fallback to the onrender.com address (window.CWS_API_FALLBACK). Calls that change data (POST, PUT, DELETE,
   which includes payments) are never retried, so nobody is charged twice. */
(function () {
  var host = location.hostname;
  var api = window.CWS_API || '';
  if (!api && /(^|\.)cwsmultimediaconnect\.co\.zw$/.test(host) && host.indexOf('api.') !== 0) {
    api = 'https://api.cwsmultimediaconnect.co.zw';
  }
  window.CWS_API = api;
  if (!api || !window.fetch) return;

  var FALLBACK = (window.CWS_API_FALLBACK || 'https://cws-main.onrender.com').replace(/\/$/, '');
  // Only calls that do not depend on the login cookie may use the fallback address.
  var PUBLIC = /^\/api\/(config|services|about|posts|health|market\/)/;
  var TIMEOUT_MS = 25000;
  var nativeFetch = window.fetch.bind(window);
  var useFallback = false;
  try { useFallback = sessionStorage.getItem('cws_api_fb') === '1'; } catch (e) { /* storage blocked */ }

  function attempt(url, init) {
    if (!window.AbortController || (init && init.signal)) return nativeFetch(url, init);
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, TIMEOUT_MS);
    return nativeFetch(url, Object.assign({}, init, { signal: ctl.signal })).then(
      function (r) { clearTimeout(timer); return r; },
      function (e) { clearTimeout(timer); throw e; }
    );
  }
  var wait = function (ms) { return new Promise(function (res) { setTimeout(res, ms); }); };
  var bad = function (r) { return r.status === 502 || r.status === 503 || r.status === 504; };

  var toastShown = false;
  function toast() {
    if (toastShown || !document.body) return;
    toastShown = true;
    var d = document.createElement('div');
    d.setAttribute('role', 'status');
    d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;background:#181f28;color:#f3f5f8;border:1px solid #34404f;border-radius:10px;padding:12px 14px;font:600 13px/1.4 system-ui,sans-serif;text-align:center';
    d.textContent = 'Having trouble reaching the server on this network. Check your data or wifi, then refresh the page.';
    document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); toastShown = false; }, 9000);
  }

  window.fetch = function (input, init) {
    if (typeof input !== 'string' || input.indexOf('/api/') !== 0) return nativeFetch(input, init);
    var method = String((init && init.method) || 'GET').toUpperCase();
    var withCookie = Object.assign({}, init, { credentials: 'include' });

    // Writes (orders, payments, uploads): one attempt, no timeout, no retry.
    if (method !== 'GET') return nativeFetch(api + input, withCookie);

    var isPublic = PUBLIC.test(input);
    var tries = [];
    if (useFallback && isPublic) tries.push({ base: FALLBACK, init: Object.assign({}, init, { credentials: 'omit' }), fb: true });
    tries.push({ base: api, init: withCookie });
    tries.push({ base: api, init: withCookie, delay: 1200 });
    if (isPublic && !useFallback) tries.push({ base: FALLBACK, init: Object.assign({}, init, { credentials: 'omit' }), fb: true });

    var lastErr, lastRes;
    var run = function (i) {
      if (i >= tries.length) {
        if (lastRes) return lastRes;
        toast();
        throw lastErr || new Error('Network error');
      }
      var t = tries[i];
      return (t.delay ? wait(t.delay) : Promise.resolve()).then(function () {
        return attempt(t.base + input, t.init);
      }).then(function (r) {
        if (bad(r)) { lastRes = r; return run(i + 1); }
        if (t.fb) { try { sessionStorage.setItem('cws_api_fb', '1'); useFallback = true; } catch (e) { /* ignore */ } }
        return r;
      }, function (e) { lastErr = e; return run(i + 1); });
    };
    return run(0);
  };

  // Download links built from the server's relative path
  window.cwsApiUrl = function (p) { return p && p.charAt(0) === '/' ? api + p : p; };
})();
