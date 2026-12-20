/*
 * CreativeConnect Designers marketplace (loaded by server.js).
 *  - Designers sign up, pay Designer Premium, verify their ID, then post portfolio work and sell designs.
 *  - Buyers pay through the normal orders flow (EcoCash PIN prompt). On payment the sale is split:
 *    the platform keeps market_fee_percent (default 20%), the rest is owed to the designer (payout is marked by the admin).
 *  - ID verification: documents are pre-screened by an AI model plus rule checks. A human admin always makes the final decision.
 */
const crypto = require('crypto');

module.exports = function initMarket(ctx) {
  const { app, db, express, rateLimit, fs, path, clean, nowIso, safeFileName, requireAuth, requireAdmin, isPremium,
    getSetting, getNumberSetting, setSetting, addColumnIfMissing, uploadsDir, deliverablesDir, dataDir, assetUrl, relAsset, SETTING_DEFAULTS, SESSION_SECRET } = ctx;

  SETTING_DEFAULTS.market_fee_percent = '20';
  SETTING_DEFAULTS.designer_trial_days = '3';
  const VERIFY_MODEL = process.env.VERIFY_MODEL || 'claude-sonnet-5-5';
  const verifyDir = path.join(dataDir, 'verification'); // inside data/: never served publicly
  if (!fs.existsSync(verifyDir)) fs.mkdirSync(verifyDir, { recursive: true });

  db.exec(`
    CREATE TABLE IF NOT EXISTS designer_works (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      category TEXT DEFAULT 'Other',
      description TEXT DEFAULT '',
      price REAL DEFAULT 0,
      for_sale INTEGER DEFAULT 0,
      preview TEXT NOT NULL,
      file_name TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      sales_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_works_user ON designer_works(user_id);
    CREATE TABLE IF NOT EXISTS market_sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE,
      work_id INTEGER NOT NULL,
      seller_id INTEGER NOT NULL,
      buyer_id INTEGER,
      gross REAL NOT NULL,
      fee_percent REAL NOT NULL,
      fee REAL NOT NULL,
      net REAL NOT NULL,
      payout_status TEXT NOT NULL DEFAULT 'owed',
      payout_ref TEXT DEFAULT '',
      paid_out_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
  [['designer_profiles', 'display_name TEXT DEFAULT \'\''], ['designer_profiles', 'bio TEXT DEFAULT \'\''], ['designer_profiles', 'city TEXT DEFAULT \'\''],
    ['designer_profiles', 'tagline TEXT DEFAULT \'\''], ['designer_profiles', 'avatar TEXT DEFAULT \'\''], ['designer_profiles', 'whatsapp TEXT DEFAULT \'\''],
    ['designer_profiles', 'id_status TEXT DEFAULT \'none\''], ['designer_profiles', 'id_hash TEXT'], ['designer_profiles', 'id_masked TEXT DEFAULT \'\''],
    ['designer_profiles', 'id_report TEXT DEFAULT \'\''], ['designer_profiles', 'id_note TEXT DEFAULT \'\''], ['designer_profiles', 'id_checked_at TEXT'],
    ['designer_profiles', 'consent_at TEXT'], ['designer_profiles', 'trial_started_at TEXT'], ['orders', 'work_id INTEGER']]
    .forEach(([t, def]) => addColumnIfMissing(t, def.split(' ')[0], def.split(' ').slice(1).join(' ')));
  // A restart in the middle of an AI check would leave the designer stuck on "checking".
  db.prepare("UPDATE designer_profiles SET id_status = 'review' WHERE id_status = 'checking'").run();

  const CATEGORIES = ['Flyer', 'Poster', 'Logo', 'Branding', 'Social media', 'Church', 'Event', 'Illustration', 'UI / Web', 'Other'];
  const feePercent = () => Math.min(90, Math.max(0, Number(getSetting('market_fee_percent'))));
  const money = (n) => Math.round(Number(n || 0) * 100) / 100;
  const cutoff = () => new Date(Date.now() - getNumberSetting('premium_days') * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  const trialDays = () => getNumberSetting('designer_trial_days');
  const trialCutoff = () => new Date(Date.now() - trialDays() * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  // A designer can sell while they have Premium OR a running free trial (the trial starts when their ID is approved).
  const ACCESS_SQL = "(u.role = 'admin' OR d.trial_started_at >= ? OR EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id AND o.service_name LIKE 'Designer Premium%' AND o.status = 'paid' AND o.paid_at >= ?))";
  const accessParams = () => [trialCutoff(), cutoff()];
  function trialInfo(p) {
    if (!p.trial_started_at) return { started: false, active: false, days: trialDays(), daysLeft: 0, endsAt: null };
    const ends = new Date(p.trial_started_at.replace(' ', 'T') + 'Z').getTime() + trialDays() * 864e5;
    const left = ends - Date.now();
    return { started: true, active: left > 0, days: trialDays(), daysLeft: Math.max(0, Math.ceil(left / 864e5)), endsAt: new Date(ends).toISOString() };
  }
  const hasAccess = (u) => isPremium(u) || trialInfo(getProfile(u.id)).active;
  const getProfile = (uid) => db.prepare('SELECT * FROM designer_profiles WHERE user_id = ?').get(uid) || {};
  const ensureProfile = (uid) => db.prepare('INSERT OR IGNORE INTO designer_profiles (user_id) VALUES (?)').run(uid);
  const canPost = (u) => hasAccess(u) && !!getProfile(u.id).verified;

  const publicWork = (w) => ({
    id: w.id, title: w.title, category: w.category, description: w.description, price: w.for_sale ? money(w.price) : 0,
    for_sale: !!w.for_sale, preview: assetUrl(w.preview), sales_count: w.sales_count, created_at: w.created_at,
    designer: { id: w.user_id, name: w.display_name || w.author, avatar: w.avatar ? assetUrl(w.avatar) : '', city: w.city || '' }
  });
  const WORK_SELECT = `SELECT w.*, u.name AS author, d.display_name, d.avatar, d.city FROM designer_works w
    JOIN users u ON u.id = w.user_id JOIN designer_profiles d ON d.user_id = w.user_id`;

  /* ---------------- Public: browse ---------------- */
  app.get('/api/market/info', (req, res) => {
    res.json({ success: true, feePercent: feePercent(), premiumPrice: getNumberSetting('premium_price'), premiumDays: getNumberSetting('premium_days'), categories: CATEGORIES });
  });

  app.get('/api/market/works', (req, res) => {
    const where = ["w.status = 'active'", 'd.verified = 1', ACCESS_SQL]; const params = accessParams();
    if (req.query.sale === '1') where.push('w.for_sale = 1');
    if (req.query.category && CATEGORIES.includes(String(req.query.category))) { where.push('w.category = ?'); params.push(String(req.query.category)); }
    if (req.query.designer) { where.push('w.user_id = ?'); params.push(Number(req.query.designer) || 0); }
    const q = clean(req.query.q, 60);
    if (q) { where.push('(w.title LIKE ? OR w.description LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
    const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 36));
    const rows = db.prepare(`${WORK_SELECT} WHERE ${where.join(' AND ')} ORDER BY w.id DESC LIMIT ${limit}`).all(...params);
    res.json({ success: true, works: rows.map(publicWork) });
  });

  app.get('/api/market/designers', (req, res) => {
    const rows = db.prepare(`SELECT u.id, u.name, d.display_name, d.tagline, d.city, d.avatar,
        (SELECT COUNT(*) FROM designer_works w WHERE w.user_id = u.id AND w.status = 'active') AS works
      FROM users u JOIN designer_profiles d ON d.user_id = u.id WHERE d.verified = 1 AND ${ACCESS_SQL} ORDER BY works DESC, u.id DESC LIMIT 60`).all(...accessParams());
    res.json({ success: true, designers: rows.map((r) => ({ id: r.id, name: r.display_name || r.name, tagline: r.tagline, city: r.city, avatar: r.avatar ? assetUrl(r.avatar) : '', works: r.works })) });
  });

  app.get('/api/market/designers/:id', (req, res) => {
    const id = Number(req.params.id) || 0;
    const row = db.prepare(`SELECT u.id, u.name, u.role, d.* FROM users u JOIN designer_profiles d ON d.user_id = u.id WHERE u.id = ? AND d.verified = 1`).get(id);
    if (!row) return res.status(404).json({ success: false, message: 'Designer not found.' });
    const works = db.prepare(`${WORK_SELECT} WHERE w.user_id = ? AND w.status = 'active' ORDER BY w.id DESC LIMIT 60`).all(id);
    res.json({ success: true, designer: { id, name: row.display_name || row.name, bio: row.bio, tagline: row.tagline, city: row.city, avatar: row.avatar ? assetUrl(row.avatar) : '', whatsapp: row.whatsapp }, works: works.map(publicWork) });
  });

  /* ---------------- Designer: own profile and status ---------------- */
  function earningsFor(uid) {
    const r = db.prepare(`SELECT COUNT(*) AS sales, COALESCE(SUM(gross),0) AS gross, COALESCE(SUM(fee),0) AS fee, COALESCE(SUM(net),0) AS net,
      COALESCE(SUM(CASE WHEN payout_status = 'owed' THEN net ELSE 0 END),0) AS owed FROM market_sales WHERE seller_id = ?`).get(uid);
    return { sales: r.sales, gross: money(r.gross), fee: money(r.fee), net: money(r.net), owed: money(r.owed), paidOut: money(r.net - r.owed) };
  }

  app.get('/api/designer/me', requireAuth, (req, res) => {
    const u = req.session.user; ensureProfile(u.id);
    const p = getProfile(u.id);
    const pending = !!db.prepare("SELECT 1 FROM orders WHERE user_id = ? AND service_name LIKE 'Designer Premium%' AND status IN ('pending','awaiting_confirmation') AND created_at >= datetime('now','-7 days')").get(u.id);
    let report = null; try { report = p.id_report ? JSON.parse(p.id_report) : null; } catch (e) { /* ignore */ }
    res.json({
      success: true, name: u.name, premium: isPremium(u), trial: trialInfo(p), access: hasAccess(u), premiumPending: pending, premiumPrice: getNumberSetting('premium_price'), premiumDays: getNumberSetting('premium_days'),
      verified: !!p.verified, canPost: canPost(u), feePercent: feePercent(), categories: CATEGORIES,
      profile: { display_name: p.display_name || '', bio: p.bio || '', city: p.city || '', tagline: p.tagline || '', whatsapp: p.whatsapp || '', avatar: p.avatar ? assetUrl(p.avatar) : '' },
      verification: { status: p.verified ? 'approved' : (p.id_status || 'none'), note: p.id_note || '', masked: p.id_masked || '', aiSummary: report && report.summary ? report.summary : '' },
      earnings: earningsFor(u.id)
    });
  });

  app.put('/api/designer/profile', requireAuth, (req, res) => {
    const u = req.session.user, b = req.body || {}; ensureProfile(u.id);
    const wa = clean(b.whatsapp, 20).replace(/[^\d+]/g, '');
    const avatar = relAsset(clean(b.avatar, 300));
    if (avatar && !avatar.startsWith(`uploads/u${u.id}-`)) return res.status(400).json({ success: false, message: 'Upload your photo again.' });
    db.prepare('UPDATE designer_profiles SET display_name = ?, bio = ?, city = ?, tagline = ?, whatsapp = ?' + (avatar ? ', avatar = ?' : '') + ' WHERE user_id = ?')
      .run(...[clean(b.display_name, 60), clean(b.bio, 600), clean(b.city, 60), clean(b.tagline, 100), wa].concat(avatar ? [avatar] : [], [u.id]));
    res.json({ success: true });
  });

  /* ---------------- Uploads (raw body, validated by file signature) ---------------- */
  const sniff = (b) => {
    if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
    if (b.length > 12 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
    if (b.length > 12 && b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'webp';
    return null;
  };
  const FILE_EXT = new Set(['.zip', '.rar', '.7z', '.pdf', '.psd', '.ai', '.eps', '.cdr', '.fig', '.indd', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.pptx', '.docx']);
  const upLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 40, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many uploads. Please wait a few minutes.' } });
  const rawBody = express.raw({ type: () => true, limit: '26mb' });
  const MB = 1024 * 1024;

  app.post('/api/designer/upload', requireAuth, upLimiter, rawBody, (req, res) => {
    const u = req.session.user, kind = String(req.query.kind || '');
    const body = req.body;
    if (!Buffer.isBuffer(body) || !body.length) return res.status(400).json({ success: false, message: 'No file received.' });
    const fail = (m, code) => res.status(code || 400).json({ success: false, message: m });
    // ID photos are free for everyone. Posting needs Premium or a running free trial.
    if (['preview', 'file'].includes(kind) && !hasAccess(u)) return fail('Your free trial has ended. Get Designer Premium to keep posting.', 402);
    ensureProfile(u.id);
    if (['preview', 'avatar'].includes(kind)) {
      const t = sniff(body);
      if (!t) return fail('Use a JPG, PNG or WEBP image.');
      if (body.length > (kind === 'avatar' ? 2 : 4) * MB) return fail(`That image is too big. Maximum ${kind === 'avatar' ? 2 : 4} MB.`);
      const name = `u${u.id}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}.${t}`;
      fs.writeFileSync(path.join(uploadsDir, name), body);
      return res.json({ success: true, value: `uploads/${name}` });
    }
    if (kind === 'file') {
      const clean_name = safeFileName(req.query.name);
      const ext = path.extname(clean_name).toLowerCase();
      if (!FILE_EXT.has(ext)) return fail('Allowed files: ZIP, RAR, 7Z, PDF, PSD, AI, EPS, CDR, FIG, INDD, PNG, JPG, WEBP, SVG, PPTX, DOCX.');
      if (body.length > 25 * MB) return fail('That file is too big. Maximum 25 MB (zip big files).');
      const name = `u${u.id}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}${ext}`;
      fs.writeFileSync(path.join(deliverablesDir, name), body);
      return res.json({ success: true, value: name });
    }
    if (['id_front', 'id_back', 'selfie'].includes(kind)) {
      const t = sniff(body);
      if (!t) return fail('Use a clear JPG, PNG or WEBP photo.');
      if (body.length > 6 * MB) return fail('That photo is too big. Maximum 6 MB.');
      const dir = path.join(verifyDir, String(u.id));
      fs.mkdirSync(dir, { recursive: true });
      fs.readdirSync(dir).filter((f) => f.startsWith(kind + '.')).forEach((f) => fs.unlinkSync(path.join(dir, f)));
      fs.writeFileSync(path.join(dir, `${kind}.${t}`), body, { mode: 0o600 });
      return res.json({ success: true });
    }
    return fail('Unknown upload type.');
  });

  /* ---------------- Designer: works ---------------- */
  const ownsFile = (uid, v, prefix) => !v || String(v).startsWith(`${prefix}u${uid}-`);
  const readWork = (u, b, existing) => {
    const title = clean(b.title, 100);
    if (!title) return { error: 'Give your work a title.' };
    const category = CATEGORIES.includes(b.category) ? b.category : 'Other';
    const forSale = b.for_sale ? 1 : 0;
    const price = money(Number(b.price));
    const preview = relAsset(clean(b.preview, 300)) || (existing && existing.preview) || '';
    const file = clean(b.file_name, 200) || (existing && existing.file_name) || '';
    if (!preview) return { error: 'Add a preview image.' };
    if (!ownsFile(u.id, preview, 'uploads/') || !ownsFile(u.id, file, '')) return { error: 'Please upload your files again.' };
    if (forSale && (!(price >= 1) || price > 500)) return { error: 'Set a price between $1 and $500.' };
    if (forSale && !file) return { error: 'Upload the file the buyer will receive.' };
    return { title, category, description: clean(b.description, 800), forSale, price: forSale ? price : 0, preview, file };
  };

  app.get('/api/designer/works', requireAuth, (req, res) => {
    const rows = db.prepare(`${WORK_SELECT} WHERE w.user_id = ? AND w.status != 'removed' ORDER BY w.id DESC LIMIT 200`).all(req.session.user.id);
    res.json({ success: true, works: rows.map((w) => ({ ...publicWork(w), status: w.status, has_file: !!w.file_name })) });
  });

  app.post('/api/designer/works', requireAuth, (req, res) => {
    const u = req.session.user;
    if (!canPost(u)) return res.status(403).json({ success: false, message: 'Posting needs an approved ID and an active free trial or Designer Premium.' });
    if (db.prepare("SELECT COUNT(*) AS c FROM designer_works WHERE user_id = ? AND status != 'removed'").get(u.id).c >= 100) return res.status(400).json({ success: false, message: 'You have reached 100 works.' });
    const w = readWork(u, req.body || {});
    if (w.error) return res.status(400).json({ success: false, message: w.error });
    const info = db.prepare('INSERT INTO designer_works (user_id, title, category, description, price, for_sale, preview, file_name) VALUES (?,?,?,?,?,?,?,?)')
      .run(u.id, w.title, w.category, w.description, w.price, w.forSale, w.preview, w.file);
    res.status(201).json({ success: true, id: Number(info.lastInsertRowid) });
  });

  app.put('/api/designer/works/:id', requireAuth, (req, res) => {
    const u = req.session.user;
    const cur = db.prepare("SELECT * FROM designer_works WHERE id = ? AND status != 'removed'").get(Number(req.params.id));
    if (!cur || cur.user_id !== u.id) return res.status(404).json({ success: false, message: 'Work not found.' });
    const w = readWork(u, req.body || {}, cur);
    if (w.error) return res.status(400).json({ success: false, message: w.error });
    const status = req.body && req.body.hidden ? 'hidden' : 'active';
    db.prepare('UPDATE designer_works SET title=?, category=?, description=?, price=?, for_sale=?, preview=?, file_name=?, status=? WHERE id=?')
      .run(w.title, w.category, w.description, w.price, w.forSale, w.preview, w.file, status, cur.id);
    res.json({ success: true });
  });

  app.delete('/api/designer/works/:id', requireAuth, (req, res) => {
    const cur = db.prepare('SELECT user_id FROM designer_works WHERE id = ?').get(Number(req.params.id));
    if (!cur || cur.user_id !== req.session.user.id) return res.status(404).json({ success: false, message: 'Work not found.' });
    db.prepare("UPDATE designer_works SET status = 'removed' WHERE id = ?").run(Number(req.params.id)); // kept so past buyers can still download
    res.json({ success: true });
  });

  app.get('/api/designer/sales', requireAuth, (req, res) => {
    const rows = db.prepare(`SELECT s.id, s.gross, s.fee_percent, s.fee, s.net, s.payout_status, s.payout_ref, s.paid_out_at, s.created_at, w.title
      FROM market_sales s LEFT JOIN designer_works w ON w.id = s.work_id WHERE s.seller_id = ? ORDER BY s.id DESC LIMIT 200`).all(req.session.user.id);
    res.json({ success: true, sales: rows, earnings: earningsFor(req.session.user.id) });
  });

  /* ---------------- ID verification: AI pre-screen, human decision ---------------- */
  const ZIM_ID = /^(\d{2})[-\s]?(\d{6,7})[-\s]?([A-Za-z])[-\s]?(\d{2})$/; // printed like 63-123456 K 42
  const idHash = (n) => crypto.createHmac('sha256', SESSION_SECRET).update(String(n).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
  const maskId = (n) => { const s = String(n || '').replace(/[^A-Za-z0-9]/g, ''); return s.length > 4 ? s.slice(0, 2) + '*'.repeat(s.length - 4) + s.slice(-2) : ''; };
  const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  const findDoc = (uid, which) => {
    const dir = path.join(verifyDir, String(uid));
    if (!fs.existsSync(dir)) return null;
    const f = fs.readdirSync(dir).find((x) => x.startsWith(which + '.'));
    return f ? path.join(dir, f) : null;
  };
  const nameTokens = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z]+/).filter((t) => t.length > 1);

  async function aiRead(uid) {
    const blocks = [];
    for (const which of ['id_front', 'id_back', 'selfie']) {
      const f = findDoc(uid, which);
      if (!f) continue;
      blocks.push({ type: 'text', text: `Image: ${which}` });
      blocks.push({ type: 'image', source: { type: 'base64', media_type: MIME[path.extname(f).slice(1)], data: fs.readFileSync(f).toString('base64') } });
    }
    blocks.push({ type: 'text', text: 'Return the JSON now.' });
    const system = 'You pre-screen identity documents for a design marketplace in Zimbabwe. A human reviews your output, so be honest about uncertainty. ' +
      'Reply with ONLY a JSON object, no markdown, with these keys: document_type ("zim_national_id","zim_drivers_licence","passport","other","unreadable"), ' +
      'full_name (string or null), id_number (string or null, exactly as printed), date_of_birth ("YYYY-MM-DD" or null), legibility ("good" or "poor"), ' +
      'front_back_consistent (boolean or null), looks_like_screen_or_copy (boolean: photo of a screen, photocopy or printout), tampering_signs (array of short strings, empty if none), ' +
      'selfie_clear_face (boolean), selfie_matches_id_photo ("yes","no","unsure"), notes (one short sentence). Never guess values you cannot read.';
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: VERIFY_MODEL, max_tokens: 700, system, messages: [{ role: 'user', content: blocks }] }),
      signal: AbortSignal.timeout(60000)
    });
    if (!r.ok) throw new Error('AI service answered ' + r.status);
    const d = await r.json();
    const text = (d.content || []).map((c) => c.text || '').join('').replace(/```json|```/g, '').trim();
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  }

  async function runVerification(uid) {
    const user = db.prepare('SELECT name FROM users WHERE id = ?').get(uid);
    const prof = getProfile(uid);
    const flags = []; let ai = null; let mode = 'ai';
    try {
      if (!process.env.ANTHROPIC_API_KEY) throw new Error('no key');
      ai = await aiRead(uid);
    } catch (e) {
      mode = 'manual';
      flags.push(e.message === 'no key' ? 'Automatic check is not switched on, so this needs a full manual review.' : 'The automatic check could not run, so this needs a full manual review.');
    }
    let masked = '', hash = null;
    if (ai) {
      if (ai.legibility === 'poor' || ai.document_type === 'unreadable') flags.push('Photos are hard to read.');
      if (ai.document_type === 'other') flags.push('Document type is not a Zimbabwe national ID, driver\'s licence or passport.');
      if (ai.looks_like_screen_or_copy) flags.push('Looks like a screen photo, photocopy or printout.');
      if (Array.isArray(ai.tampering_signs) && ai.tampering_signs.length) flags.push('Possible tampering: ' + ai.tampering_signs.slice(0, 3).join('; '));
      if (ai.front_back_consistent === false) flags.push('Front and back do not look consistent.');
      if (ai.selfie_clear_face === false) flags.push('Selfie face is not clear.');
      if (ai.selfie_matches_id_photo === 'no') flags.push('Selfie does not appear to match the ID photo.');
      if (ai.selfie_matches_id_photo === 'unsure') flags.push('Could not confirm the selfie matches the ID photo.');
      if (ai.id_number) {
        masked = maskId(ai.id_number);
        hash = idHash(ai.id_number);
        if (ai.document_type === 'zim_national_id' && !ZIM_ID.test(String(ai.id_number).trim())) flags.push('ID number does not match the usual Zimbabwe format (like 63-123456 K 42).');
        const dup = db.prepare("SELECT user_id FROM designer_profiles WHERE id_hash = ? AND user_id != ? AND (verified = 1 OR id_status IN ('review','ai_passed','ai_flagged','approved'))").get(hash, uid);
        if (dup) flags.push('This ID number is already used on another account.');
      } else flags.push('Could not read an ID number.');
      if (ai.full_name) {
        const got = new Set(nameTokens(ai.full_name));
        const ratio = (name) => { const t = [...new Set(nameTokens(name))]; return t.length ? t.filter((x) => got.has(x)).length / t.length : 0; };
        if (Math.max(ratio(user.name), ratio(prof.display_name)) < 0.5) flags.push('Name on the document does not match the account name.');
      } else flags.push('Could not read the name.');
      if (ai.date_of_birth && /^\d{4}-\d{2}-\d{2}$/.test(ai.date_of_birth)) {
        const age = (Date.now() - new Date(ai.date_of_birth).getTime()) / 31557600000;
        if (age < 18) flags.push('Person appears to be under 18.');
      }
    }
    const status = mode === 'manual' ? 'review' : (flags.length ? 'ai_flagged' : 'ai_passed');
    const summary = mode === 'manual' ? 'Needs manual review.' : (flags.length ? `${flags.length} thing${flags.length > 1 ? 's' : ''} to check` : 'No problems found by the automatic check');
    const report = { mode, summary, flags, extracted: ai ? { document_type: ai.document_type, full_name: ai.full_name || null, id_masked: masked, date_of_birth: ai.date_of_birth || null, notes: ai.notes || '' } : null };
    db.prepare('UPDATE designer_profiles SET id_status = ?, id_hash = ?, id_masked = ?, id_report = ?, id_checked_at = ? WHERE user_id = ?')
      .run(status, hash, masked, JSON.stringify(report), nowIso(), uid);
  }

  const verifyLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 6, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many attempts. Try again later.' } });
  app.post('/api/designer/verify', requireAuth, verifyLimiter, (req, res) => {
    const u = req.session.user;
    if (!(req.body && req.body.consent === true)) return res.status(400).json({ success: false, message: 'Please tick the consent box to continue.' });
    ensureProfile(u.id);
    const p = getProfile(u.id);
    if (p.verified) return res.json({ success: true, status: 'approved' });
    if (p.id_status === 'checking') return res.json({ success: true, status: 'checking' });
    if (!findDoc(u.id, 'id_front') || !findDoc(u.id, 'selfie')) return res.status(400).json({ success: false, message: 'Upload the front of your ID and a selfie first.' });
    db.prepare("UPDATE designer_profiles SET id_status = 'checking', id_note = '', consent_at = ? WHERE user_id = ?").run(nowIso(), u.id);
    res.json({ success: true, status: 'checking' });
    runVerification(u.id).catch((err) => {
      console.error('Verification failed for', u.id, err && err.message);
      db.prepare("UPDATE designer_profiles SET id_status = 'review', id_report = ? WHERE user_id = ?").run(JSON.stringify({ mode: 'manual', summary: 'Needs manual review.', flags: ['The automatic check failed.'], extracted: null }), u.id);
    });
  });

  /* ---------------- Admin ---------------- */
  const dropDocs = (uid) => { try { fs.rmSync(path.join(verifyDir, String(uid)), { recursive: true, force: true }); } catch (e) { /* ignore */ } };

  app.get('/api/admin/market/overview', requireAuth, requireAdmin, (req, res) => {
    const verifs = db.prepare(`SELECT d.user_id, u.name, u.email, d.display_name, d.id_status, d.id_report, d.id_checked_at FROM designer_profiles d JOIN users u ON u.id = d.user_id
      WHERE d.verified = 0 AND d.id_status IN ('review','ai_passed','ai_flagged') ORDER BY d.id_checked_at`).all()
      .map((v) => { let r = null; try { r = JSON.parse(v.id_report || 'null'); } catch (e) { /* ignore */ } return { user_id: v.user_id, name: v.name, display_name: v.display_name, email: v.email, status: v.id_status, checked_at: v.id_checked_at, report: r, docs: ['id_front', 'id_back', 'selfie'].filter((w) => findDoc(v.user_id, w)) }; });
    const t = db.prepare(`SELECT COUNT(*) AS sales, COALESCE(SUM(gross),0) AS gross, COALESCE(SUM(fee),0) AS fee, COALESCE(SUM(net),0) AS net,
      COALESCE(SUM(CASE WHEN payout_status='owed' THEN net ELSE 0 END),0) AS owed FROM market_sales`).get();
    const sales = db.prepare(`SELECT s.*, w.title, us.name AS seller, d.display_name, d.whatsapp FROM market_sales s LEFT JOIN designer_works w ON w.id = s.work_id
      LEFT JOIN users us ON us.id = s.seller_id LEFT JOIN designer_profiles d ON d.user_id = s.seller_id ORDER BY s.id DESC LIMIT 100`).all();
    const designers = db.prepare("SELECT COUNT(*) AS c FROM designer_profiles WHERE verified = 1").get().c;
    res.json({ success: true, feePercent: feePercent(), designers, verifications: verifs, totals: { sales: t.sales, gross: money(t.gross), fee: money(t.fee), net: money(t.net), owed: money(t.owed) }, sales });
  });

  app.get('/api/admin/market/verifications/:uid/doc/:which', requireAuth, requireAdmin, (req, res) => {
    if (!['id_front', 'id_back', 'selfie'].includes(req.params.which)) return res.status(404).end();
    const f = findDoc(Number(req.params.uid), req.params.which);
    if (!f) return res.status(404).end();
    res.set('Cache-Control', 'no-store'); res.type(MIME[path.extname(f).slice(1)] || 'application/octet-stream');
    res.send(fs.readFileSync(f));
  });

  app.post('/api/admin/market/verifications/:uid', requireAuth, requireAdmin, (req, res) => {
    const uid = Number(req.params.uid), approve = !!(req.body && req.body.approve);
    const p = db.prepare('SELECT * FROM designer_profiles WHERE user_id = ?').get(uid);
    if (!p) return res.status(404).json({ success: false, message: 'Not found.' });
    if (approve) {
      db.prepare("UPDATE designer_profiles SET verified = 1, verify_requested = 0, id_status = 'approved', id_note = '', id_checked_at = ? WHERE user_id = ?").run(nowIso(), uid);
      // One free trial per person: skip it if they already had one, or the same ID number already used a trial on another account.
      const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(uid);
      const usedByIdHolder = p.id_hash && db.prepare('SELECT 1 FROM designer_profiles WHERE id_hash = ? AND user_id != ? AND trial_started_at IS NOT NULL').get(p.id_hash, uid);
      if (target && !p.trial_started_at && !usedByIdHolder && !isPremium(target)) db.prepare('UPDATE designer_profiles SET trial_started_at = ? WHERE user_id = ?').run(nowIso(), uid);
    }
    else db.prepare("UPDATE designer_profiles SET verified = 0, verify_requested = 0, id_status = 'rejected', id_note = ?, id_hash = NULL, id_checked_at = ? WHERE user_id = ?").run(clean(req.body && req.body.note, 200) || 'Please upload clearer photos of your ID and a selfie.', nowIso(), uid);
    dropDocs(uid); // data minimisation: the ID photos are deleted as soon as a decision is made
    res.json({ success: true });
  });

  app.post('/api/admin/market/sales/:id/payout', requireAuth, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const r = db.prepare("UPDATE market_sales SET payout_status = 'paid', payout_ref = ?, paid_out_at = ? WHERE id = ? AND payout_status = 'owed'").run(clean(req.body && req.body.ref, 60), nowIso(), id);
    res.json({ success: r.changes > 0, message: r.changes ? '' : 'Already paid out or not found.' });
  });

  app.put('/api/admin/market/fee', requireAuth, requireAdmin, (req, res) => {
    const pct = Number(req.body && req.body.percent);
    if (!(pct >= 0 && pct <= 90)) return res.status(400).json({ success: false, message: 'Enter a percentage from 0 to 90.' });
    setSetting('market_fee_percent', pct);
    res.json({ success: true, feePercent: pct });
  });

  app.delete('/api/admin/market/works/:id', requireAuth, requireAdmin, (req, res) => {
    db.prepare("UPDATE designer_works SET status = 'removed' WHERE id = ?").run(Number(req.params.id));
    res.json({ success: true });
  });

  /* ---------------- Hooks used by server.js ---------------- */
  function workForPurchase(workId, buyer) {
    const w = db.prepare(`SELECT w.*, d.verified FROM designer_works w JOIN designer_profiles d ON d.user_id = w.user_id WHERE w.id = ? AND w.for_sale = 1 AND w.status = 'active'`).get(Number(workId));
    if (!w || !w.verified) return { error: 'That design is not available.', code: 404 };
    if (w.user_id === buyer.id) return { error: 'You cannot buy your own design.', code: 400 };
    const seller = db.prepare('SELECT id, role FROM users WHERE id = ?').get(w.user_id);
    if (!seller || !hasAccess(seller)) return { error: 'This designer is not selling right now.', code: 400 };
    if (!w.file_name) return { error: 'This design has no file yet.', code: 400 };
    return { work: w, title: `${w.title} (W-${w.id})` };
  }
  function recordSale(order) {
    if (!order || !order.work_id) return;
    if (db.prepare('SELECT 1 FROM market_sales WHERE order_id = ?').get(order.id)) return;
    const w = db.prepare('SELECT * FROM designer_works WHERE id = ?').get(order.work_id);
    if (!w) return;
    const pct = feePercent(), gross = money(order.amount), fee = money(gross * pct / 100), net = money(gross - fee);
    db.prepare('INSERT INTO market_sales (order_id, work_id, seller_id, buyer_id, gross, fee_percent, fee, net) VALUES (?,?,?,?,?,?,?,?)').run(order.id, w.id, w.user_id, order.user_id, gross, pct, fee, net);
    db.prepare('UPDATE designer_works SET sales_count = sales_count + 1 WHERE id = ?').run(w.id);
  }
  function deliverableForOrder(order) {
    if (!order.work_id) return null;
    const w = db.prepare('SELECT * FROM designer_works WHERE id = ?').get(order.work_id);
    if (!w || !w.file_name) return null;
    return { title: w.title, itemCode: `W-${w.id}`, format: 'Digital file', file: path.join(deliverablesDir, path.basename(w.file_name)) };
  }
  return { workForPurchase, recordSale, deliverableForOrder };
};
