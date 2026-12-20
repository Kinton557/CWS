/* Designer hub: Premium, profile, ID verification, post and sell, earnings. */
(function () {
  var M = window.cwsMarket, esc = M.esc, $ = function (id) { return document.getElementById(id); };
  var hub = $('hub'), me = null, cfg = {}, myWorks = [], pollTimer = null;
  var say = function (id, t, cls) { var m = $(id); if (m) { m.className = 'mk-msg' + (cls ? ' ' + cls : ''); m.textContent = t; } };
  var okRe = /^image\//;

  function zigNote(usd) {
    var Z = window.cwsZig;
    return Z && Z.rate() && usd > 0 ? '≈ ' + Z.fmt(usd) + ' at the RBZ rate' : '';
  }

  function steps() {
    var t = me.trial, vs = me.verification.status;
    var s = [['1. Verify ID (free)', me.verified], ['2. ' + t.days + '-day free trial', t.started || me.premium], ['3. Keep selling with Premium', me.premium]];
    var firstOpen = s.findIndex(function (x) { return !x[1]; });
    return '<ul class="mk-steps">' + s.map(function (x, i) { return '<li class="' + (x[1] ? 'done' : (i === firstOpen ? 'now' : '')) + '">' + (x[1] ? '✓ ' : '') + x[0] + '</li>'; }).join('') + '</ul>' +
      (['checking', 'review', 'ai_passed', 'ai_flagged'].indexOf(vs) >= 0 ? '<p class="mk-help">Your ID is being reviewed. Your free trial starts the moment it is approved.</p>' : '') +
      (t.active && !me.premium ? '<p class="mk-msg ok">Free trial: ' + t.daysLeft + ' day' + (t.daysLeft === 1 ? '' : 's') + ' left. Everything is unlocked.</p>' : '');
  }

  function planCard() {
    var t = me.trial, price = M.money(me.premiumPrice);
    if (me.premium) return '<section class="mk-card-box"><h3>Designer Premium <span class="mk-badge">✓ Active</span></h3><p class="mk-help">Renew every ' + me.premiumDays + ' days to stay listed.</p></section>';
    var head, body;
    if (t.active) { head = 'Free trial: ' + t.daysLeft + ' day' + (t.daysLeft === 1 ? '' : 's') + ' left'; body = 'Everything is unlocked. Pay ' + price + ' before it ends so your designs stay listed.'; }
    else if (t.started) { head = 'Your free trial has ended'; body = 'Your designs are hidden from buyers. Pay ' + price + ' for ' + me.premiumDays + ' days to list them again. Past buyers can still download what they paid for.'; }
    else { head = 'Free ' + t.days + '-day trial'; body = 'When your ID is approved you get ' + t.days + ' days of full access to post and sell, free. After that, Designer Premium is ' + price + ' for ' + me.premiumDays + ' days. You can also pay now.'; }
    return '<section class="mk-card-box"><h3>' + head + '</h3><p>' + body + ' <span class="mk-help">' + zigNote(me.premiumPrice) + '</span></p>' +
      (me.premiumPending ? '<p class="mk-msg ok">You have a Premium payment waiting to be confirmed. Reload this page in a minute.</p>' : '') +
      '<div class="mk-field" id="premPromptBox"><label for="premPhone">EcoCash number</label><input id="premPhone" inputmode="tel" placeholder="0771234567"><button type="button" class="btn-primary" id="premPay">Pay ' + price + ' with EcoCash</button></div>' +
      '<div class="mk-field" id="premManualBox" hidden><p class="mk-help">Send ' + price + ' by EcoCash to <strong id="premNum">0774274544</strong>, then enter the reference from the EcoCash message:</p><input id="premRef" maxlength="60" placeholder="EcoCash reference"><button type="button" class="btn-primary" id="premPayManual">I have paid</button></div>' +
      '<div class="mk-msg" id="premMsg" aria-live="polite"></div></section>';
  }

  function profileCard() {
    var p = me.profile;
    return '<section class="mk-card-box"><h3>Your designer profile</h3><form id="profForm">' +
      '<div class="mk-two"><div class="mk-field"><label for="pName">Display name</label><input id="pName" maxlength="60" value="' + esc(p.display_name || me.name) + '"></div>' +
      '<div class="mk-field"><label for="pCity">City</label><input id="pCity" maxlength="60" value="' + esc(p.city) + '" placeholder="Harare"></div></div>' +
      '<div class="mk-field"><label for="pTag">One-line tagline</label><input id="pTag" maxlength="100" value="' + esc(p.tagline) + '" placeholder="Flyers and branding for churches and events"></div>' +
      '<div class="mk-field"><label for="pBio">About you</label><textarea id="pBio" rows="3" maxlength="600">' + esc(p.bio) + '</textarea></div>' +
      '<div class="mk-two"><div class="mk-field"><label for="pWa">WhatsApp for clients (optional)</label><input id="pWa" inputmode="tel" value="' + esc(p.whatsapp) + '" placeholder="0771234567"></div>' +
      '<div class="mk-field"><label for="pAv">Profile photo (optional)</label><input id="pAv" type="file" accept="image/jpeg,image/png,image/webp"></div></div>' +
      '<div class="mk-actions"><button class="btn-primary" type="submit">Save profile</button></div><div class="mk-msg" id="profMsg" aria-live="polite"></div></form></section>';
  }

  function verifyCard() {
    var v = me.verification, st = v.status;
    if (me.verified) return '<section class="mk-card-box"><h3>ID verification <span class="mk-badge">✓ Verified</span></h3><p class="mk-help">Your Verified badge is showing on your profile and designs.</p></section>';
    if (['checking', 'review', 'ai_passed', 'ai_flagged'].indexOf(st) >= 0) {
      return '<section class="mk-card-box"><h3>Step 1: ID under review</h3><p>' + (st === 'checking' ? 'Checking your documents now…' : 'Your documents were received and are waiting for a final check by our team. Your free trial starts as soon as you are approved. You can leave this page.') + '</p></section>';
    }
    return '<section class="mk-card-box"><h3>Step 1: Verify your ID (free)</h3>' +
      (st === 'rejected' ? '<p class="mk-msg err">Not approved: ' + esc(v.note) + '</p>' : '') +
      '<p class="mk-help">Buyers trust verified designers. Upload a clear photo of your Zimbabwe national ID (or driver\'s licence or passport) and a selfie. Photos are shrunk on your phone before upload to save data.</p>' +
      '<form id="verForm"><div class="mk-field"><label for="vFront">ID front (photo of the card, not a screenshot)</label><input id="vFront" type="file" accept="image/*" required></div>' +
      '<div class="mk-field"><label for="vBack">ID back (if it has one)</label><input id="vBack" type="file" accept="image/*"></div>' +
      '<div class="mk-field"><label for="vSelfie">Selfie of your face</label><input id="vSelfie" type="file" accept="image/*" capture="user" required></div>' +
      '<label class="mk-check" style="margin-top:14px;align-items:flex-start"><input type="checkbox" id="vConsent"><span>I agree that CWS may check my ID photos with an automatic AI service and a staff member, only to verify me. The photos are deleted once a decision is made. See the <a href="privacy.html">Privacy Policy</a>.</span></label>' +
      '<div class="mk-actions"><button class="btn-primary" type="submit" id="vGo">Submit for verification</button></div><div class="mk-msg" id="verMsg" aria-live="polite"></div></form></section>';
  }

  function worksCard() {
    if (!me.verified) return '<section class="mk-card-box"><h3>Post and sell</h3><p class="mk-help">Verify your ID first. It is free, and your ' + me.trial.days + '-day free trial starts when you are approved.</p></section>';
    if (!me.canPost) return '<section class="mk-card-box"><h3>Post and sell</h3><p class="mk-help">Your free trial has ended. Get Designer Premium above to post and sell again.</p></section>';
    return '<section class="mk-card-box"><h3>Post a design</h3><form id="workForm">' +
      '<div class="mk-field"><label for="wTitle">Title</label><input id="wTitle" maxlength="100" required></div>' +
      '<div class="mk-two"><div class="mk-field"><label for="wCat">Category</label><select id="wCat">' + me.categories.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
      '<div class="mk-field"><label for="wPrev">Preview image</label><input id="wPrev" type="file" accept="image/jpeg,image/png,image/webp" required></div></div>' +
      '<div class="mk-field"><label for="wDesc">Description</label><textarea id="wDesc" rows="2" maxlength="800"></textarea></div>' +
      '<label class="mk-check" style="margin-top:12px"><input type="checkbox" id="wSale"> Sell this design (otherwise it is shown in your portfolio only)</label>' +
      '<div id="saleBox" hidden><div class="mk-two"><div class="mk-field"><label for="wPrice">Price in USD</label><input id="wPrice" type="number" min="1" max="500" step="0.5" inputmode="decimal"></div>' +
      '<div class="mk-field"><label for="wFile">File the buyer receives (ZIP, PDF, PSD, AI, PNG…, max 25 MB)</label><input id="wFile" type="file"></div></div>' +
      '<p class="mk-help" id="feeHelp"></p></div>' +
      '<div class="mk-actions"><button class="btn-primary" type="submit" id="wGo">Publish</button></div><div class="mk-msg" id="workMsg" aria-live="polite"></div></form>' +
      '<div class="mk-list" id="myWorks"></div></section>';
  }

  function earningsCard() {
    var e = me.earnings;
    return '<section class="mk-card-box"><h3>Earnings</h3><p class="mk-help">CWS keeps ' + me.feePercent + '% of each sale. The rest is paid to you by EcoCash.</p>' +
      '<div class="mk-stats"><div class="mk-stat"><b>' + e.sales + '</b><span>Sales</span></div><div class="mk-stat"><b>' + M.money(e.net) + '</b><span>Your earnings</span></div>' +
      '<div class="mk-stat"><b>' + M.money(e.owed) + '</b><span>To be paid to you</span></div><div class="mk-stat"><b>' + M.money(e.paidOut) + '</b><span>Paid out</span></div></div>' +
      '<div id="salesList" class="mk-list"></div></section>';
  }

  function render() {
    hub.innerHTML = '<section class="mk-card-box"><h3>Hi ' + esc(me.profile.display_name || me.name) + '</h3><p class="mk-help">Sell your designs to buyers across Zimbabwe on CreativeConnect.</p>' + steps() +
      (me.verified ? '<p style="margin-top:10px"><a class="mk-link" href="designers.html">View the marketplace</a></p>' : '') + '</section>' +
      verifyCard() + planCard() + worksCard() + profileCard() + earningsCard();
    bind();
    if (me.canPost) { loadWorks(); $('feeHelp').textContent = 'You receive ' + (100 - me.feePercent) + '% of the price. CWS keeps ' + me.feePercent + '%.'; }
    loadSales();
    var st = me.verification.status; clearTimeout(pollTimer);
    if (st === 'checking') pollTimer = setTimeout(reload, 4000);
  }

  function loadWorks() {
    M.api('GET', '/api/designer/works').then(function (d) {
      myWorks = d.works || [];
      $('myWorks').innerHTML = myWorks.length ? myWorks.map(function (w) {
        return '<div class="mk-item"><img src="' + esc(w.preview) + '" alt=""><div><strong>' + esc(w.title) + '</strong><br><small>' + esc(w.category) + ' • ' + (w.for_sale ? M.money(w.price) + ' • ' + w.sales_count + ' sold' : 'Portfolio') + (w.status === 'hidden' ? ' • Hidden' : '') + '</small></div>' +
          '<button type="button" class="mk-link" data-hide="' + w.id + '">' + (w.status === 'hidden' ? 'Show' : 'Hide') + '</button> <button type="button" class="mk-link" data-del="' + w.id + '">Delete</button></div>';
      }).join('') : '<p class="mk-help">You have not posted anything yet.</p>';
    });
  }
  function loadSales() {
    M.api('GET', '/api/designer/sales').then(function (d) {
      var el = $('salesList'); if (!el) return;
      el.innerHTML = (d.sales || []).length ? '<table class="mk-table"><tr><th>Design</th><th>Price</th><th>You get</th><th>Status</th></tr>' + d.sales.map(function (s) {
        return '<tr><td>' + esc(s.title || 'Design') + '<br><small class="mk-help">' + esc((s.created_at || '').slice(0, 10)) + '</small></td><td>' + M.money(s.gross) + '</td><td>' + M.money(s.net) + '</td><td>' + (s.payout_status === 'paid' ? 'Paid' : 'To be paid') + '</td></tr>';
      }).join('') + '</table>' : '';
    });
  }

  function reload() {
    return M.api('GET', '/api/designer/me').then(function (d) {
      if (d._status === 401) { hub.innerHTML = '<section class="mk-card-box"><h3>Become a CreativeConnect designer</h3><p>Sign in or create a free account. Verify your ID, get 3 days free with everything unlocked, then keep selling with Premium. CWS keeps a small share of each sale.</p><div class="mk-actions"><a class="btn-primary" id="goLogin" href="login.html?next=designer-hub.html">Sign in</a><a class="btn-secondary" href="signup.html">Create account</a></div></section>'; $('goLogin').onclick = function () { try { localStorage.setItem('cws_next', 'designer-hub.html'); } catch (e) { /* ignore */ } }; return; }
      if (!d.success) { hub.innerHTML = '<p class="mk-empty">Could not load. Check your connection and refresh.</p>'; return; }
      me = d; render();
    }).catch(function () { hub.innerHTML = '<p class="mk-empty">Could not reach the server. Check your connection and refresh.</p>'; });
  }

  function bind() {
    var pb = $('premPay');
    if (pb) {
      M.config().then(function (c) { cfg = c; $('premPromptBox').hidden = !c.ecocashPrompt; $('premManualBox').hidden = !!c.ecocashPrompt; $('premNum').textContent = c.ecocash || '0774274544'; });
      var run = function (body, btn) {
        btn.disabled = true;
        M.checkout(body, function (t) { say('premMsg', t); }).then(function (r) {
          if (r.status === 'paid') { say('premMsg', 'Premium active!', 'ok'); reload(); }
          else if (r.status === 'manual') say('premMsg', r.message || 'Order received. Premium turns on once the payment is confirmed.', 'ok');
          else say('premMsg', r.message || 'Please try again.', 'err');
        }).catch(function () { say('premMsg', 'Network problem. If you approved a prompt, reload in a minute.', 'err'); }).then(function () { btn.disabled = false; });
      };
      pb.onclick = function () { run({ serviceName: 'Designer Premium', paymentMethod: 'ecocash', phone: $('premPhone').value }, pb); };
      $('premPayManual').onclick = function () { run({ serviceName: 'Designer Premium', paymentMethod: 'ecocash_manual', paymentRef: $('premRef').value }, $('premPayManual')); };
    }
    $('profForm').onsubmit = function (e) {
      e.preventDefault(); say('profMsg', 'Saving…');
      var f = $('pAv').files[0];
      (f ? M.shrink(f, 500, .85).then(function (b) { return M.upload('avatar', b, 'avatar.jpg'); }) : Promise.resolve(''))
        .then(function (av) { return M.api('PUT', '/api/designer/profile', { display_name: $('pName').value, city: $('pCity').value, tagline: $('pTag').value, bio: $('pBio').value, whatsapp: $('pWa').value, avatar: av }); })
        .then(function (d) { say('profMsg', d.success ? 'Saved.' : (d.message || 'Could not save.'), d.success ? 'ok' : 'err'); })
        .catch(function (err) { say('profMsg', err.message, 'err'); });
    };
    if ($('verForm')) $('verForm').onsubmit = function (e) {
      e.preventDefault();
      if (!$('vConsent').checked) return say('verMsg', 'Please tick the consent box.', 'err');
      var go = $('vGo'); go.disabled = true; say('verMsg', 'Uploading photos…');
      var send = function (kind, input) { var f = input.files[0]; return f ? M.shrink(f, 1600, .85).then(function (b) { return M.upload(kind, b, kind + '.jpg'); }) : Promise.resolve(); };
      send('id_front', $('vFront')).then(function () { return send('id_back', $('vBack')); }).then(function () { return send('selfie', $('vSelfie')); })
        .then(function () { return M.api('POST', '/api/designer/verify', { consent: true }); })
        .then(function (d) { if (!d.success) throw new Error(d.message || 'Could not submit.'); return reload(); })
        .catch(function (err) { say('verMsg', err.message, 'err'); go.disabled = false; });
    };
    if ($('workForm')) {
      $('wSale').onchange = function () { $('saleBox').hidden = !this.checked; };
      $('wPrice').oninput = function () { $('zigHelp').textContent = zigNote(Number(this.value)); };
      $('workForm').onsubmit = function (e) {
        e.preventDefault(); var go = $('wGo'); go.disabled = true; say('workMsg', 'Uploading…');
        var sale = $('wSale').checked, prevF = $('wPrev').files[0], fileF = $('wFile').files[0];
        if (sale && !fileF) { say('workMsg', 'Choose the file the buyer will receive.', 'err'); go.disabled = false; return; }
        M.shrink(prevF, 1200, .82).then(function (b) { return M.upload('preview', b, 'preview.jpg'); }).then(function (pv) {
          return (sale ? M.upload('file', fileF, fileF.name) : Promise.resolve('')).then(function (fl) {
            return M.api('POST', '/api/designer/works', { title: $('wTitle').value, category: $('wCat').value, description: $('wDesc').value, for_sale: sale, price: Number($('wPrice').value), preview: pv, file_name: fl });
          });
        }).then(function (d) { if (!d.success) throw new Error(d.message || 'Could not publish.'); $('workForm').reset(); $('saleBox').hidden = true; say('workMsg', 'Published!', 'ok'); loadWorks(); })
          .catch(function (err) { say('workMsg', err.message, 'err'); }).then(function () { go.disabled = false; });
      };
      $('myWorks').onclick = function (e) {
        var del = e.target.dataset.del, hide = e.target.dataset.hide;
        if (del && confirm('Delete this work? Buyers who already paid can still download it.')) M.api('DELETE', '/api/designer/works/' + del).then(loadWorks);
        if (hide) { var w = myWorks.filter(function (x) { return x.id === Number(hide); })[0]; M.api('PUT', '/api/designer/works/' + hide, { title: w.title, category: w.category, description: w.description, for_sale: w.for_sale, price: w.price, preview: w.preview, hidden: w.status !== 'hidden' }).then(loadWorks); }
      };
    }
  }
  reload();
})();
