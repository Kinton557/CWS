/* Admin only: edit every package price, the "Edit this design for me" fee and Designer Premium. */
(function () {
  var list = document.getElementById('svcBody');
  if (!list) return;
  var $ = function (id) { return document.getElementById(id); };
  var services = [];
  var say = function (id, text, bad) { var b = $(id); b.className = 'form-message' + (bad ? ' error' : ''); b.textContent = text; };
  var api = function (method, url, body) {
    return fetch(url, { method: method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }); });
  };

  function render() {
    if (!services.length) { list.innerHTML = '<tr><td colspan="5">No packages yet. Add one below.</td></tr>'; return; }
    list.innerHTML = services.map(function (s) {
      return '<tr><td><strong>' + esc(s.name) + '</strong><br><small>' + esc(s.tagline) + '</small></td><td>$' + esc(s.price) + '</td>' +
        '<td>' + (s.active ? 'Shown' : 'Hidden') + (s.featured ? '<br><small>Popular badge</small>' : '') + '</td><td>' + esc(s.sort_order) + '</td>' +
        '<td class="row-actions"><button type="button" class="mini-btn" data-svc="edit" data-id="' + s.id + '">Edit</button> ' +
        '<button type="button" class="mini-btn danger" data-svc="delete" data-id="' + s.id + '">Delete</button></td></tr>';
    }).join('');
  }

  function reset() {
    $('svcForm').reset(); $('svcId').value = ''; $('svcActive').checked = true;
    $('svcSubmit').textContent = 'Add package'; $('svcCancel').style.display = 'none';
  }

  function load() {
    return api('GET', '/api/admin/services').then(function (d) {
      if (!d.success) return;
      services = d.services; render();
      $('setEditFee').value = d.settings.edit_fee; $('setPremPrice').value = d.settings.premium_price; $('setPremDays').value = d.settings.premium_days;
    });
  }

  $('settingsForm').addEventListener('submit', function (e) {
    e.preventDefault();
    api('PUT', '/api/admin/settings', { edit_fee: $('setEditFee').value, premium_price: $('setPremPrice').value, premium_days: $('setPremDays').value })
      .then(function (d) { say('settingsMsg', d.success ? 'Saved. The website shows the new prices straight away.' : (d.message || 'Could not save.'), !d.success); });
  });

  $('svcForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var id = $('svcId').value;
    var body = { name: $('svcName').value, price: $('svcPrice').value, tagline: $('svcTagline').value, features: $('svcFeatures').value,
      featured: $('svcFeatured').checked, active: $('svcActive').checked, sort_order: $('svcOrder').value };
    api(id ? 'PUT' : 'POST', id ? '/api/admin/services/' + id : '/api/admin/services', body).then(function (d) {
      say('svcMsg', d.success ? 'Saved.' : (d.message || 'Could not save.'), !d.success);
      if (d.success) { reset(); load(); }
    });
  });
  $('svcCancel').addEventListener('click', reset);

  list.addEventListener('click', function (e) {
    var b = e.target.closest('[data-svc]');
    if (!b) return;
    var s = services.filter(function (x) { return String(x.id) === b.dataset.id; })[0];
    if (!s) return;
    if (b.dataset.svc === 'delete') {
      if (window.confirm('Delete the package "' + s.name + '"?')) api('DELETE', '/api/admin/services/' + s.id).then(load);
      return;
    }
    $('svcId').value = s.id; $('svcName').value = s.name; $('svcPrice').value = s.price; $('svcTagline').value = s.tagline;
    $('svcFeatures').value = s.features.join('\n'); $('svcFeatured').checked = s.featured; $('svcActive').checked = s.active; $('svcOrder').value = s.sort_order;
    $('svcSubmit').textContent = 'Save package'; $('svcCancel').style.display = '';
    $('svcForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  load();
})();
