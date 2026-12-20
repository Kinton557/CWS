## ZiG rate + designer free trial
- NEW rates.js and assets/zig.js: RBZ official USD to ZiG rate (needs RATES_API_KEY), shown on public pages, the Designers page toggle, buy window and hub.
- NEW 3-day free trial for designers (starts when their ID is approved), then Designer Premium. ID check is now free for everyone.

## Designers marketplace + mobile data fixes
- NEW designers.html (browse and buy), designer-hub.html (Premium, ID verification, post and sell, earnings), Dashboard > Designers marketplace (approvals, sales, commission, payouts), market.js (server part).
- FIXED a crash that made every order and share link fail (missing helpers displayContact, isPhoneKey, phoneKey, escHtml in server.js).
- FIXED mobile data: smaller images, non-blocking fonts, retrying API calls with fallback address, faster service worker.

# CWS Multimedia Connect: modernisation summary

## New files
assets/: cws-logo.svg, cws-logo-dark.svg, cws-logo-white.svg, cws-logo.mask.svg, cws-mark.svg, hero-swoosh.svg, icons.svg, theme-init.js, site.js, guide-kb.js, guide.js, guide.css
favicon.svg, .env.example, DEPLOY.md, CHANGES.md

## Modified
style.css (full rewrite: tokens, dark + light themes, motion, responsive, all original classes kept)
index.html (rebuilt from real content), all other .html (header, footer, theme toggle, Guide, SVG logo; inline CSS removed from login/signup/creativeconnect)
script.js (decorated invoice; old PNG logo injection removed), server.js (optional /api/guide + guideAi flag), README.md
Photos recompressed under the same filenames (7.5 MB -> about 4 MB).

## Not changed
Auth, orders, EcoCash/Paynow logic, invoices API, database, catalog data, all page content and prices.

## Latest
- Accent colour is grey (light grey on the dark theme, dark grey on the light theme). WhatsApp buttons stay green.
- About page: owner photo, name, role and bio plus an "Our other brands" grid, all editable in Dashboard > About page: owner and brands (admin only). New: assets/about.js, /api/about, /api/admin/about, /api/admin/brands.
- Firebase Authentication for login, signup and password reset (assets/firebase-config.js, assets/firebase-auth.js, POST /api/auth/firebase). Old login stays as fallback until the config is filled in.

## Latest (login, analytics, developer, brands)
- Login fix: signed 30-day cookie instead of in-memory sessions; header shows Dashboard / Log out on every page (assets/auth-nav.js); a sleeping server no longer signs you out.
- Dashboard: Website health + Visitor analytics (assets/admin-health.js, admin-analytics.js; /api/staff/health, /api/staff/analytics, /api/track).
- New `developer` role (DEV_EMAILS or Make developer button).
- About: owner photo as hero background (assets/about-bg.jpg); other brands are big picture buttons that open a details pop-up; new "Full details" field per brand.

## Latest (audit fixes + installable app)
- Installable PWA: manifest.webmanifest, sw.js, offline.html, assets/pwa.js, app.html (app shell: sign in/up, community feed, Me tab). Chat, verification and Premium are next.
- New API: GET/POST /api/community/posts, DELETE /api/community/posts/:id (members only).
- SEO: descriptions, canonical, Open Graph, noindex on private pages, robots.txt. 404.html. Google Analytics now respects the visit-counting opt-out (assets/ga.js).
- Cleanup: removed duplicate/unused files, added real .gitignore.
- Designer Premium: $5 / 30 days via the normal EcoCash order flow (EIP sandbox or manual). Premium unlocks member chat (polling) and a verification request; admin approves in the app Me tab. Verified badge shows on posts and chat. New API: /api/community/me, /chat, /verify-request, /api/admin/community/verify.
- reCAPTCHA v2 on login and signup (assets/captcha.js, assets/recaptcha-config.js, RECAPTCHA_SECRET). Off until keys are set.

## Latest (landing page + Google sign-in)
- CreativeConnect is now the landing page (index.html). The old home page is studio.html ("Studio" in the menu). creativeconnect.html redirects to index.html so old links still work.
- "Continue with Google" on login and signup (Firebase Google provider; assets/firebase-auth.js signInWithGoogle, script.js initGoogleButtons). Hidden until Firebase is ready.

## Latest (client wishlist)
- Phone number sign-in with SMS code (Firebase) beside Google; phone accounts supported on the server.
- Firebase project set to cwsmultimediaconnect-57473 (paste apiKey and appId in assets/firebase-config.js).
- Dashboard order tracker with live status; WhatsApp order, phone previews, Edit this design for me, share links (/share/CC-0004) on CreativeConnect.
- Contact form saved to the dashboard (Messages from the website), Kadoma map and directions, FAQ page, local business schema, designer community section, "Made by Kinton" footer.
- Fixes: app.html loaded the Firebase module wrongly; book.html was a Paynow-only duplicate and now redirects to pricing; pill buttons and em dashes removed.
