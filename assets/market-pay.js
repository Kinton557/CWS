/* Shared helpers for the designers pages: escaping, API calls, EcoCash payment with status polling, image shrinking. */
(function () {
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var api = function (method, url, body) {
    return fetch(url, { method: method, credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; }); });
  };
  var cfgP = null;
  function config() { return cfgP || (cfgP = api('GET', '/api/config').catch(function () { return {}; })); }

  // Waits (up to 3 minutes) for the buyer to approve the EcoCash PIN prompt.
  async function poll(orderId, say) {
    for (var i = 0; i < 60; i++) {
      await sleep(3000);
      var d = await api('GET', '/api/orders/' + orderId + '/status').catch(function () { return {}; });
      if (d.status === 'paid') return { status: 'paid' };
      if (d.status === 'cancelled') return { status: 'failed', message: d.message || 'The payment was not approved.' };
      say('Waiting for you to approve on your phone with your EcoCash PIN…');
    }
    return { status: 'timeout', message: 'We did not see the payment yet. If you approved it, check your dashboard in a minute.' };
  }

  // body: {workId} or {serviceName}, plus paymentMethod 'ecocash' (PIN prompt) or 'ecocash_manual' (+ paymentRef), and phone.
  async function checkout(body, say) {
    say('Sending your order…');
    var d = await api('POST', '/api/checkout', body);
    if (d._status === 401) return { status: 'login' };
    if (!d.success) return { status: 'error', message: d.message || 'Could not start the payment.' };
    if (d.eip) { say(d.message); var p = await poll(d.orderId, say); p.orderId = d.orderId; return p; }
    return { status: 'manual', orderId: d.orderId, message: d.message };
  }

  async function download(orderId) {
    var d = await api('GET', '/api/orders');
    var o = (d.orders || []).filter(function (x) { return x.id === orderId; })[0];
    if (!o || !o.access_code) return null;
    var r = await api('POST', '/api/redeem', { code: o.access_code });
    return r.success ? { url: window.cwsApiUrl ? window.cwsApiUrl(r.downloadUrl) : r.downloadUrl, code: o.access_code } : null;
  }

  // Shrinks a photo before upload: saves the designer's mobile data and keeps uploads fast.
  function shrink(file, maxDim, quality) {
    return new Promise(function (resolve) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !window.createImageBitmap) return resolve(file);
      createImageBitmap(file).then(function (bmp) {
        var k = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
        var c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        c.toBlob(function (b) { resolve(b && b.size < file.size ? b : file); }, 'image/jpeg', quality);
      }, function () { resolve(file); });
    });
  }

  async function upload(kind, fileOrBlob, name) {
    var r = await fetch('/api/designer/upload?kind=' + kind + '&name=' + encodeURIComponent(name || 'file'), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/octet-stream' }, body: fileOrBlob });
    var d = await r.json().catch(function () { return {}; });
    if (!d.success) throw new Error(d.message || 'Upload failed. Check your connection and try again.');
    return d.value;
  }

  window.cwsMarket = { esc: esc, api: api, config: config, checkout: checkout, download: download, shrink: shrink, upload: upload,
    money: function (n) { return '$' + Number(n || 0).toFixed(2); } };
})();
