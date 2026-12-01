/* Contact form: saves the message on the server (the owner sees it in the dashboard) and offers WhatsApp as well. */
(function () {
  var form = document.getElementById('contactForm');
  if (!form) return;
  var WA = '263774274544';
  var params = new URLSearchParams(location.search);
  var $ = function (id) { return document.getElementById(id); };
  var msg = $('contactMsg');
  var TOPICS = { custom: 'Custom design', edit: 'Edit a ready-made design', question: 'Question' };

  var topic = params.get('topic');
  if (!TOPICS[topic]) topic = 'question';
  var code = (params.get('design') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
  var title = (params.get('title') || '').slice(0, 80);
  $('contactTopic').value = topic;
  $('contactCode').value = code;

  function applyEditNote() {
    var fee = (typeof siteConfig !== 'undefined' && Number(siteConfig.editFee)) || 5;
    var note = $('editNote');
    if ($('contactTopic').value === 'edit') {
      note.hidden = false;
      note.textContent = 'Edits to a ready-made design start from $' + fee + '. We confirm the exact price on WhatsApp before we start.';
    } else note.hidden = true;
  }
  if (topic === 'edit') {
    $('contactMessage').value = 'I would like ' + (code ? code + (title ? ' ' + title : '') : 'a ready-made design') + ' edited with my details.\n\nEvent or business name:\nDate:\nVenue:\nPhone numbers to show:\nI will send my logo on WhatsApp.';
  }
  $('contactTopic').addEventListener('change', applyEditNote);
  if (typeof configReady !== 'undefined') configReady.then(applyEditNote);
  applyEditNote();
  if (location.hash === '#message-form') { var f = $('message-form'); if (f) f.scrollIntoView(); }

  function whatsappText(d) {
    return 'Hello CWS Multimedia Connect, my name is ' + d.name + '. ' + (TOPICS[d.topic] || '') + (d.item_code ? ' (' + d.item_code + ')' : '') + ': ' + d.message;
  }
  function show(text, kind, extraHtml) {
    msg.className = 'form-message' + (kind === 'error' ? ' error' : '');
    msg.textContent = text;
    if (extraHtml) msg.insertAdjacentHTML('beforeend', extraHtml);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = form.querySelector('button[type="submit"]');
    var data = {
      name: $('contactName').value.trim(), phone: $('contactPhone').value.trim(), email: $('contactEmail').value.trim(),
      topic: $('contactTopic').value, item_code: $('contactCode').value, message: $('contactMessage').value.trim(), website: $('contactWebsite').value
    };
    btn.disabled = true; btn.textContent = 'Sending...'; show('', 'ok');
    var wa = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(whatsappText(data));
    fetch('/api/enquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (res.ok && res.d.success) {
          form.reset(); $('contactTopic').value = 'question'; applyEditNote();
          show(res.d.message || 'Thank you. We will reply on WhatsApp.', 'ok', ' <a class="download-link" target="_blank" rel="noopener" href="' + esc(wa) + '">Message us on WhatsApp too</a>');
        } else show(res.d.message || 'Something went wrong. Please try again.', 'error');
      })
      .catch(function () {
        show('We could not reach the server right now. Send the same message on WhatsApp instead:', 'error', ' <a class="download-link" target="_blank" rel="noopener" href="' + esc(wa) + '">Open WhatsApp</a>');
      })
      .then(function () { btn.disabled = false; btn.textContent = 'Send message'; });
  });
})();
