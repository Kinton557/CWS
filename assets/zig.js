/* ZiG exchange rate: shows the Reserve Bank of Zimbabwe official rate in a slim bar at the top of public pages
   and gives other scripts window.cwsZig for USD to ZiG conversions. Prices are still charged in USD. */
(function () {
  var CACHE = 'cws_zig_v1', MODE = 'cws_cur';
  var info = null, waiting = [];

  function read() { try { var c = JSON.parse(sessionStorage.getItem(CACHE) || 'null'); return c && Date.now() - c.t < 3600e3 ? c.d : null; } catch (e) { return null; } }
  function write(d) { try { sessionStorage.setItem(CACHE, JSON.stringify({ t: Date.now(), d: d })); } catch (e) { /* ignore */ } }

  var loading = null;
  function load() {
    if (info) return Promise.resolve(info);
    var c = read();
    if (c) { info = c.available ? c : null; return Promise.resolve(info); }
    if (loading) return loading;
    loading = fetch('/api/rates', { credentials: 'omit' }).then(function (r) { return r.json(); }).then(function (d) {
      write(d); info = d && d.available ? d : null; return info;
    }).catch(function () { return null; });
    return loading;
  }

  var zig = function (usd) { return info ? Math.round(Number(usd) * info.usdToZwg) : null; };
  var fmt = function (usd) { var z = zig(usd); return z == null ? '' : 'ZiG ' + z.toLocaleString('en-US'); };
  var dateText = function (d) { try { return new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return d; } };
  var mode = function () { try { return localStorage.getItem(MODE) === 'ZWG' ? 'ZWG' : 'USD'; } catch (e) { return 'USD'; } };
  var setMode = function (m) { try { localStorage.setItem(MODE, m); } catch (e) { /* ignore */ } waiting.forEach(function (f) { f(m); }); };

  function bar() {
    if (!info || document.getElementById('zigBar')) return;
    var s = document.createElement('style');
    s.textContent = '#zigBar{background:var(--surface-2,#eee);color:var(--muted,#555);border-bottom:1px solid var(--border,#ddd);font:600 12px/1.4 system-ui,sans-serif;text-align:center;padding:6px 10px}#zigBar b{color:var(--text,#111)}';
    document.head.appendChild(s);
    var d = document.createElement('div'); d.id = 'zigBar'; d.setAttribute('role', 'note');
    d.innerHTML = '1 USD = <b>ZiG ' + Number(info.usdToZwg).toFixed(2) + '</b> &middot; RBZ official rate &middot; ' + (info.stale ? 'last published ' : 'updated ') + dateText(info.rateDate);
    document.body.insertBefore(d, document.body.firstChild);
  }

  window.cwsZig = { load: load, zig: zig, fmt: fmt, mode: mode, setMode: setMode, onMode: function (f) { waiting.push(f); }, date: function () { return info ? dateText(info.rateDate) : ''; }, rate: function () { return info ? info.usdToZwg : null; } };
  var go = function () { load().then(bar); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
