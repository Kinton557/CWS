/* Admin: designers marketplace. Review ID checks, see sales and the commission, mark designer payouts. */
(function () {
  var box = document.getElementById('mkAdminBody');
  if (!box) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var money = function (n) { return '$' + Number(n || 0).toFixed(2); };
  var api = function (m, u, b) { return fetch(u, { method: m, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }).then(function (r) { return r.json().catch(function () { return {}; }); }); };

  function loadDocs(v) {
    v.docs.forEach(function (w) {
      fetch('/api/admin/market/verifications/' + v.user_id + '/doc/' + w, { credentials: 'include' }).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) {
        var el = document.getElementById('mkdoc-' + v.user_id + '-' + w);
        if (b && el) { var u = URL.createObjectURL(b); el.innerHTML = '<a href="' + u + '" target="_blank" rel="noopener"><img src="' + u + '" alt="' + w + '"></a>'; }
      });
    });
  }

  function render(d) {
    var h = '<div class="mk-stats"><div class="mk-stat"><b>' + d.designers + '</b><span>Verified designers</span></div><div class="mk-stat"><b>' + d.totals.sales + '</b><span>Sales</span></div>' +
      '<div class="mk-stat"><b>' + money(d.totals.gross) + '</b><span>Total sold</span></div><div class="mk-stat"><b>' + money(d.totals.fee) + '</b><span>CWS commission</span></div>' +
      '<div class="mk-stat"><b>' + money(d.totals.owed) + '</b><span>Owed to designers</span></div></div>' +
      '<form id="mkFeeForm" class="mk-actions" style="align-items:end"><div class="mk-field" style="margin:0"><label for="mkFee">Commission % on each sale</label><input id="mkFee" type="number" min="0" max="90" step="1" value="' + d.feePercent + '" style="max-width:120px"></div><button class="btn-primary" type="submit">Save</button><span class="mk-msg" id="mkFeeMsg"></span></form>' +
      '<h4 style="margin:22px 0 6px">ID checks waiting for you (' + d.verifications.length + ')</h4>';
    h += d.verifications.length ? d.verifications.map(function (v) {
      var r = v.report || {}, ex = r.extracted || {};
      return '<div class="mk-card-box" style="margin-top:10px"><strong>' + esc(v.name) + '</strong> <small>' + esc(v.email) + '</small><br>' +
        '<span class="mk-tag">' + (v.status === 'ai_passed' ? 'AI: no problems found' : v.status === 'ai_flagged' ? 'AI: ' + esc(r.summary) : 'Manual review') + '</span>' +
        (ex.full_name ? '<p class="mk-help">Read from ID: ' + esc(ex.full_name) + ' • ' + esc(ex.id_masked) + (ex.date_of_birth ? ' • born ' + esc(ex.date_of_birth) : '') + '</p>' : '') +
        ((r.flags || []).length ? '<ul class="mk-flags">' + r.flags.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
        '<div class="mk-docs">' + v.docs.map(function (w) { return '<span id="mkdoc-' + v.user_id + '-' + w + '">Loading ' + w + '…</span>'; }).join('') + '</div>' +
        '<p class="mk-help">The AI only pre-screens. Compare the face and details yourself. The photos are deleted when you decide.</p>' +
        '<div class="mk-actions"><button type="button" class="btn-primary" data-ok="' + v.user_id + '">Approve</button><button type="button" class="btn-secondary" data-no="' + v.user_id + '">Reject</button></div></div>';
    }).join('') : '<p class="mk-help">Nothing waiting.</p>';
    h += '<h4 style="margin:22px 0 6px">Recent sales</h4>';
    h += d.sales.length ? '<div style="overflow-x:auto"><table class="mk-table"><tr><th>Design</th><th>Designer</th><th>Price</th><th>CWS ' + '%</th><th>Designer gets</th><th>Payout</th></tr>' + d.sales.map(function (s) {
      return '<tr><td>' + esc(s.title || '') + '<br><small class="mk-help">' + esc((s.created_at || '').slice(0, 10)) + '</small></td><td>' + esc(s.display_name || s.seller) + (s.whatsapp ? '<br><small class="mk-help">' + esc(s.whatsapp) + '</small>' : '') + '</td><td>' + money(s.gross) + '</td><td>' + money(s.fee) + ' (' + s.fee_percent + '%)</td><td>' + money(s.net) + '</td>' +
        '<td>' + (s.payout_status === 'paid' ? 'Paid ' + esc(s.payout_ref) : '<button type="button" class="mini-btn" data-pay="' + s.id + '">Mark paid</button>') + '</td></tr>';
    }).join('') + '</table></div>' : '<p class="mk-help">No sales yet.</p>';
    box.innerHTML = h;
    d.verifications.forEach(loadDocs);
    document.getElementById('mkFeeForm').onsubmit = function (e) { e.preventDefault(); api('PUT', '/api/admin/market/fee', { percent: Number(document.getElementById('mkFee').value) }).then(function (r) { document.getElementById('mkFeeMsg').textContent = r.success ? 'Saved (applies to new sales).' : (r.message || 'Could not save.'); }); };
  }
  function load() { api('GET', '/api/admin/market/overview').then(function (d) { if (d.success) render(d); else box.innerHTML = '<p class="mk-help">Admin sign-in needed.</p>'; }); }
  box.addEventListener('click', function (e) {
    var t = e.target;
    if (t.dataset.ok) api('POST', '/api/admin/market/verifications/' + t.dataset.ok, { approve: true }).then(load);
    if (t.dataset.no) { var note = prompt('Reason shown to the designer (for example: photo too blurry):', 'Please upload clearer photos of your ID and a selfie.'); if (note !== null) api('POST', '/api/admin/market/verifications/' + t.dataset.no, { approve: false, note: note }).then(load); }
    if (t.dataset.pay) { var ref = prompt('EcoCash reference for the payout to the designer:', ''); if (ref !== null) api('POST', '/api/admin/market/sales/' + t.dataset.pay + '/payout', { ref: ref }).then(load); }
  });
  load();
})();
