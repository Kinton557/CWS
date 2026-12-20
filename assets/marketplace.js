/* Public designers marketplace: browse, filter, buy with EcoCash. */
(function () {
  var M = window.cwsMarket, esc = M.esc, $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search), designerId = Number(params.get('d')) || 0, timer = null, current = null;

  function initials(n) { return esc(String(n || '?').trim().charAt(0).toUpperCase()); }
  function avatar(d) { return d.avatar ? '<img class="mk-avatar" loading="lazy" src="' + esc(d.avatar) + '" alt="">' : '<span class="mk-avatar" aria-hidden="true">' + initials(d.name) + '</span>'; }

  var Z = window.cwsZig;
  function priceText(usd) {
    if (Z && Z.mode() === 'ZWG' && Z.rate()) return esc(Z.fmt(usd)) + '<small class="mk-help" style="display:block;font-weight:400">' + M.money(usd) + '</small>';
    return M.money(usd);
  }
  function curButton() {
    var b = $('mkCur'); if (!Z || !Z.rate()) return;
    b.hidden = false; b.textContent = Z.mode() === 'ZWG' ? 'Prices in ZiG (tap for USD)' : 'Show prices in ZiG';
  }
  if (Z) Z.load().then(function () { curButton(); if (works.length) $('mkGrid').innerHTML = works.map(card).join(''); });
  $('mkCur').addEventListener('click', function () { Z.setMode(Z.mode() === 'ZWG' ? 'USD' : 'ZWG'); curButton(); $('mkGrid').innerHTML = works.map(card).join(''); });

  function card(w) {
    return '<article class="mk-card"><img loading="lazy" decoding="async" src="' + esc(w.preview) + '" alt="' + esc(w.title) + '">' +
      '<div class="mk-card-body"><span class="mk-tag" style="align-self:flex-start">' + esc(w.category) + '</span><h3>' + esc(w.title) + '</h3>' +
      '<a class="mk-by" href="designers.html?d=' + w.designer.id + '">by ' + esc(w.designer.name) + ' <span class="mk-badge">✓ Verified</span></a>' +
      '<div class="mk-row">' + (w.for_sale ? '<span class="mk-price">' + priceText(w.price) + '</span><button type="button" class="mk-buy" data-buy="' + w.id + '">Buy</button>' : '<span class="mk-tag">Portfolio</span>') + '</div></div></article>';
  }

  var works = [];
  function loadWorks() {
    var q = new URLSearchParams();
    if ($('mkSearch').value.trim()) q.set('q', $('mkSearch').value.trim());
    if ($('mkCat').value) q.set('category', $('mkCat').value);
    if ($('mkSale').checked) q.set('sale', '1');
    if (designerId) q.set('designer', designerId);
    $('mkGrid').innerHTML = '<p class="mk-empty">Loading designs…</p>';
    M.api('GET', '/api/market/works?' + q.toString()).then(function (d) {
      works = d.works || [];
      $('mkGrid').innerHTML = works.length ? works.map(card).join('') : '<p class="mk-empty">No designs yet. Check back soon, or <a href="designer-hub.html">become a designer</a>.</p>';
    }).catch(function () { $('mkGrid').innerHTML = '<p class="mk-empty">Could not load designs. Check your connection and refresh.</p>'; });
  }

  function loadHead() {
    M.api('GET', '/api/market/info').then(function (d) {
      if (!d.success) return;
      $('mkCat').innerHTML = '<option value="">All categories</option>' + d.categories.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
    });
    if (designerId) {
      M.api('GET', '/api/market/designers/' + designerId).then(function (d) {
        if (!d.success) return;
        var p = d.designer;
        $('mkProfile').hidden = false;
        $('mkProfile').innerHTML = avatar(p) + '<div><h2 style="font-size:1.5rem">' + esc(p.name) + ' <span class="mk-badge">✓ Verified designer</span></h2>' +
          '<p class="mk-help">' + esc([p.tagline, p.city].filter(Boolean).join(' • ')) + '</p>' + (p.bio ? '<p style="margin-top:8px">' + esc(p.bio) + '</p>' : '') +
          (p.whatsapp ? '<p style="margin-top:8px"><a class="btn-secondary" href="https://wa.me/' + esc(p.whatsapp.replace(/\D/g, '').replace(/^0/, '263')) + '">Message on WhatsApp</a></p>' : '') +
          '<p style="margin-top:8px"><a class="mk-link" href="designers.html">← All designers</a></p></div>';
        document.title = p.name + ' | CreativeConnect Designers';
      });
    } else {
      M.api('GET', '/api/market/designers').then(function (d) {
        var list = d.designers || [];
        $('mkDesignersWrap').hidden = !list.length;
        $('mkDesigners').innerHTML = list.map(function (p) {
          return '<a class="mk-person" href="designers.html?d=' + p.id + '">' + avatar(p) + '<span><strong>' + esc(p.name) + '</strong><small>' + esc(p.tagline || p.city || (p.works + ' works')) + '</small></span></a>';
        }).join('');
      });
    }
  }

  /* ---- Buying ---- */
  var modal = $('mkModal');
  function say(t, cls) { var m = $('mkMsg'); m.className = 'mk-msg' + (cls ? ' ' + cls : ''); m.textContent = t; }
  function close() { modal.classList.remove('open'); current = null; }
  function openBuy(w) {
    current = w; $('mkBuyForm').hidden = false; $('mkDone').hidden = true; say('');
    $('mkBuyTitle').textContent = w.title; $('mkBuyPrice').textContent = M.money(w.price); $('mkBuyZig').textContent = ''; if (Z) Z.load().then(function () { if (Z.rate()) $('mkBuyZig').textContent = '≈ ' + Z.fmt(w.price) + ' at the RBZ rate. You pay in USD.'; }); $('mkBuyImg').src = w.preview;
    M.config().then(function (c) {
      $('mkPromptBox').hidden = !c.ecocashPrompt; $('mkManualBox').hidden = !!c.ecocashPrompt;
      $('mkManualNum').textContent = c.ecocash || '0774274544';
      $('mkSandbox').hidden = !c.eipSandbox;
    });
    modal.classList.add('open');
  }
  function finish(res, orderId) {
    if (res.status === 'login') { try { localStorage.setItem('cws_next', 'designers.html'); } catch (e) { /* ignore */ } say(''); $('mkMsg').innerHTML = 'Please <a href="login.html?next=designers.html">sign in</a> or <a href="signup.html">create an account</a> to buy.'; return; }
    if (res.status === 'paid') {
      $('mkBuyForm').hidden = true; $('mkDone').hidden = false; $('mkDoneMsg').textContent = 'Payment received. Getting your file ready…';
      M.download(res.orderId).then(function (d) {
        if (d) { $('mkDoneMsg').textContent = 'Payment received. Your file is ready.'; $('mkDl').href = d.url; $('mkDl').hidden = false; $('mkCode').textContent = 'Your access code: ' + d.code + ' (also saved in your dashboard).'; }
        else $('mkDoneMsg').innerHTML = 'Payment received. Your file is in your <a href="dashboard.html">dashboard</a>.';
      });
      return;
    }
    if (res.status === 'manual') { $('mkBuyForm').hidden = true; $('mkDone').hidden = false; $('mkDoneMsg').textContent = res.message || 'Order received. Your file appears in your dashboard once the payment is confirmed.'; $('mkDl').hidden = true; return; }
    say(res.message || 'Something went wrong. Please try again.', 'err');
  }
  $('mkPay').addEventListener('click', function () {
    if (!current) return; var btn = this; btn.disabled = true;
    M.checkout({ workId: current.id, paymentMethod: 'ecocash', phone: $('mkPhone').value }, function (t) { say(t); }).then(function (r) { finish(r); }).catch(function () { say('Network problem. Your phone may still have a prompt: approve it, then check your dashboard.', 'err'); }).then(function () { btn.disabled = false; });
  });
  $('mkPayManual').addEventListener('click', function () {
    if (!current) return; var btn = this; btn.disabled = true;
    M.checkout({ workId: current.id, paymentMethod: 'ecocash_manual', paymentRef: $('mkRef').value }, function (t) { say(t); }).then(function (r) { finish(r); }).catch(function () { say('Network problem. Please try again.', 'err'); }).then(function () { btn.disabled = false; });
  });
  $('mkGrid').addEventListener('click', function (e) { var b = e.target.closest('[data-buy]'); if (!b) return; var id = Number(b.dataset.buy); openBuy(works.filter(function (w) { return w.id === id; })[0]); });
  modal.addEventListener('click', function (e) { if (e.target === modal || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  ['mkSearch', 'mkCat', 'mkSale'].forEach(function (id) { $(id).addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(loadWorks, 300); }); });
  loadHead(); loadWorks();
})();
