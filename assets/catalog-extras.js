/* CreativeConnect detail panel extras: phone previews, WhatsApp order, "edit for me", share links, deep link (?item=CC-0004). */
(function () {
  var WA = '263774274544';
  var $ = function (id) { return document.getElementById(id); };
  var current = null;

  function cfgFee() { return (typeof siteConfig !== 'undefined' && siteConfig && Number(siteConfig.editFee)) || 5; }
  function pageBase() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }
  function deepLink(item) { return pageBase() + '?item=' + encodeURIComponent(item.item_code); }
  function shareLink(item) { return (window.CWS_API || location.origin) + '/share/' + encodeURIComponent(item.item_code); }

  function setMode(mode) {
    var stage = $('previewStage');
    if (!stage) return;
    stage.dataset.mode = mode;
    $('detailImage').hidden = mode !== 'design';
    $('mockWa').hidden = mode !== 'wa';
    $('mockIg').hidden = mode !== 'ig';
    $('previewNote').hidden = mode === 'design';
    document.querySelectorAll('[data-preview-mode]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.previewMode === mode));
    });
  }

  function updateLinks(item) {
    var text = 'Hello CWS Multimedia Connect, I want ' + item.item_code + ' ' + item.title + ' (' + item.price + '). ' + deepLink(item);
    $('waOrderBtn').href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(text);
    $('editDesignBtn').href = 'contact.html?topic=edit&design=' + encodeURIComponent(item.item_code) + '&title=' + encodeURIComponent(item.title) + '#message-form';
    $('editFeeNote').textContent = 'Edits from $' + cfgFee() + '. Send your name, logo, date and venue and we update this design for you.';
    var link = shareLink(item);
    var msg = encodeURIComponent(item.title + ' (' + item.item_code + ') on CreativeConnect: ' + link);
    $('shareWa').href = 'https://wa.me/?text=' + msg;
    $('shareFb').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link);
    $('shareCopyMsg').textContent = '';
  }

  window.ccExtras = {
    show: function (item) {
      current = item;
      $('mockWaImg').src = item.image; $('mockWaImg').alt = item.title + ' as a WhatsApp status';
      $('mockIgImg').src = item.image; $('mockIgImg').alt = item.title + ' as an Instagram post';
      setMode('design');
      updateLinks(item);
      try { history.replaceState(null, '', '?item=' + encodeURIComponent(item.item_code) + location.hash); } catch (e) { /* ignore */ }
    },
    hide: function () {
      current = null;
      try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* ignore */ }
    },
    wantedCode: function () { return (new URLSearchParams(location.search).get('item') || '').toUpperCase(); }
  };

  document.addEventListener('click', function (e) {
    var tab = e.target.closest('[data-preview-mode]');
    if (tab) { setMode(tab.dataset.previewMode); return; }
    if (e.target.closest('#shareCopy') && current) {
      var link = shareLink(current), box = $('shareCopyMsg');
      var done = function () { box.textContent = 'Link copied.'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, function () { box.textContent = link; });
      else box.textContent = link;
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && current) { var c = document.querySelector('.catalog-close'); if (c) c.click(); }
  });
  if (typeof configReady !== 'undefined') configReady.then(function () { if (current) updateLinks(current); });
})();
