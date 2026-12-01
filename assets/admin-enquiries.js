/* Admin only: messages sent through the contact form and "Edit this design for me". */
(function () {
  var body = document.getElementById('enquiryBody');
  if (!body) return;
  var TOPIC = { custom: 'Custom design', edit: 'Edit a ready-made design', question: 'Question' };

  function waLink(e) {
    var d = String(e.phone || '').replace(/\D/g, '');
    if (/^0\d{9}$/.test(d)) d = '263' + d.slice(1);
    var text = 'Hello ' + e.name + ', this is CWS Multimedia Connect replying to your message' + (e.item_code ? ' about ' + e.item_code : '') + '.';
    return 'https://wa.me/' + d + '?text=' + encodeURIComponent(text);
  }

  function render(list) {
    if (!list.length) { body.innerHTML = '<tr><td colspan="4">No messages yet.</td></tr>'; return; }
    body.innerHTML = list.map(function (e) {
      return '<tr' + (e.status === 'done' ? ' class="row-done"' : '') + '>' +
        '<td><strong>' + esc(e.name) + '</strong><br><small>' + esc(e.phone) + (e.email ? '<br>' + esc(e.email) : '') + '<br>' + esc(String(e.created_at || '').slice(0, 16)) + '</small></td>' +
        '<td>' + esc(TOPIC[e.topic] || e.topic) + (e.item_code ? '<br><small>' + esc(e.item_code) + '</small>' : '') + '</td>' +
        '<td style="white-space:pre-wrap;max-width:360px">' + esc(e.message) + '</td>' +
        '<td class="row-actions"><a class="mini-btn" target="_blank" rel="noopener" href="' + esc(waLink(e)) + '">Reply on WhatsApp</a> ' +
        '<button type="button" class="mini-btn" data-enq="' + (e.status === 'done' ? 'new' : 'done') + '" data-id="' + e.id + '">' + (e.status === 'done' ? 'Reopen' : 'Mark done') + '</button> ' +
        '<button type="button" class="mini-btn danger" data-enq="delete" data-id="' + e.id + '">Delete</button></td></tr>';
    }).join('');
  }

  function load() {
    return fetch('/api/admin/enquiries', { credentials: 'include' }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.success) render(d.enquiries);
    }).catch(function () { /* not admin or server asleep */ });
  }

  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('[data-enq]');
    if (!btn) return;
    var id = btn.dataset.id, action = btn.dataset.enq;
    var req = action === 'delete'
      ? (window.confirm('Delete this message?') ? fetch('/api/admin/enquiries/' + id, { method: 'DELETE', credentials: 'include' }) : null)
      : fetch('/api/admin/enquiries/' + id, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: action }) });
    if (req) req.then(load);
  });

  load();
  setInterval(function () { if (!document.hidden) load(); }, 60000);
})();
