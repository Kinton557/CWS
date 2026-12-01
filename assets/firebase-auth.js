/* Firebase Authentication for CWS. Loaded as a module on login.html, signup.html and dashboard.html.
   Exposes window.cwsFirebase. The server still keeps the session, orders and invoices. */
const cfg = window.CWS_FIREBASE || {};
const api = { enabled: false };
window.cwsFirebase = api;

if (cfg.apiKey && cfg.projectId) {
  const V = '10.14.1';
  const [{ initializeApp }, auth] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`)
  ]);
  const app = initializeApp(cfg);
  const fbAuth = auth.getAuth(app);

  const MESSAGES = {
    'auth/email-already-in-use': 'An account with that email already exists. Try logging in.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Password must be at least 8 characters.',
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/user-not-found': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
    'auth/network-request-failed': 'Network error. Please check your connection.',
    'auth/unauthorized-domain': 'This website address is not added in Firebase (Authentication > Settings > Authorized domains).',
    'auth/operation-not-allowed': 'This sign-in method is not switched on in Firebase yet.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
    'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
    'auth/cancelled-popup-request': 'Google sign-in was cancelled. Please try again.',
    'auth/account-exists-with-different-credential': 'This email already has an account. Log in with your email and password instead.',
    'auth/invalid-phone-number': 'That phone number does not look right. Use a format like 0771234567 or +263771234567.',
    'auth/missing-phone-number': 'Enter your mobile number first.',
    'auth/quota-exceeded': 'Too many codes were sent today. Please try again tomorrow or use Google or email.',
    'auth/invalid-verification-code': 'That code is not correct. Check the SMS and try again.',
    'auth/missing-verification-code': 'Enter the 6-digit code from the SMS.',
    'auth/code-expired': 'That code has expired. Go back and ask for a new one.',
    'auth/captcha-check-failed': 'The security check failed. Refresh the page and try again.',
    'auth/billing-not-enabled': 'SMS codes are not switched on for this website yet. Please use Google or email.',
    'auth/web-storage-unsupported': 'Your browser is blocking storage. Turn off private mode or allow cookies and try again.'
  };
  api.explain = (err) => MESSAGES[err && err.code] || 'Something went wrong. Please try again.';

  api.signIn = async (email, password) => {
    const cred = await auth.signInWithEmailAndPassword(fbAuth, email, password);
    return cred.user.getIdToken(true);
  };
  api.signUp = async (name, email, password) => {
    const cred = await auth.createUserWithEmailAndPassword(fbAuth, email, password);
    await auth.updateProfile(cred.user, { displayName: name });
    auth.sendEmailVerification(cred.user).catch(() => {});
    return cred.user.getIdToken(true);
  };
  api.signInWithGoogle = async () => {
    const provider = new auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await auth.signInWithPopup(fbAuth, provider);
    return cred.user.getIdToken(true);
  };
  /* Phone sign-in: Firebase texts a 6-digit code. An invisible reCAPTCHA protects the SMS from abuse. */
  let phoneVerifier = null;
  let phoneConfirmation = null;
  api.sendPhoneCode = async (phone, holder) => {
    if (phoneVerifier) { try { phoneVerifier.clear(); } catch (e) { /* already gone */ } phoneVerifier = null; }
    holder.innerHTML = '';
    const slot = document.createElement('div');
    holder.appendChild(slot);
    phoneVerifier = new auth.RecaptchaVerifier(fbAuth, slot, { size: 'invisible' });
    try {
      phoneConfirmation = await auth.signInWithPhoneNumber(fbAuth, phone, phoneVerifier);
    } catch (err) {
      try { phoneVerifier.clear(); } catch (e) { /* already gone */ }
      phoneVerifier = null;
      throw err;
    }
  };
  api.confirmPhoneCode = async (code) => {
    if (!phoneConfirmation) throw { code: 'auth/missing-verification-code' };
    const cred = await phoneConfirmation.confirm(code);
    return cred.user.getIdToken(true);
  };
  api.resetPassword = (email) => auth.sendPasswordResetEmail(fbAuth, email);
  api.signOut = () => auth.signOut(fbAuth).catch(() => {});
  api.enabled = true;
}
else console.warn('CWS: Firebase is off. Fill in apiKey and appId in assets/firebase-config.js to switch on Google and phone sign-in.');
document.dispatchEvent(new Event('cws-firebase-ready'));
