/* reCAPTCHA v2 checkbox for login and signup. Does nothing until CWS_RECAPTCHA.siteKey is filled in. */
(function () {
  var key = (window.CWS_RECAPTCHA || {}).siteKey;
  function box(f) { return f && f.querySelector('.cws-captcha'); }
  var api = { on: false,
    token: function (f) { var b = box(f); return b && b.dataset.id !== undefined && window.grecaptcha ? grecaptcha.getResponse(+b.dataset.id) : ''; },
    reset: function (f) { var b = box(f); if (b && b.dataset.id !== undefined && window.grecaptcha) grecaptcha.reset(+b.dataset.id); } };
  window.cwsCaptcha = api;
  if (!key) return;
  api.on = true;
  window.cwsCaptchaReady = function () {
    document.querySelectorAll('.cws-captcha').forEach(function (el) { el.dataset.id = grecaptcha.render(el, { sitekey: key }); });
  };
  var s = document.createElement('script');
  s.src = 'https://www.google.com/recaptcha/api.js?onload=cwsCaptchaReady&render=explicit'; s.async = true; s.defer = true;
  document.head.appendChild(s);
})();
