/*
 * ZiG exchange rate (loaded by server.js).
 * Serves the Reserve Bank of Zimbabwe official interbank rate (USD to ZWG, mid rate) at GET /api/rates.
 * The RBZ publishes once per business morning, so the server keeps a saved copy and refreshes it at most every 8 hours
 * (3 requests a day, about 90 a month, inside the free plan of 300). If the source is down the last known rate keeps being served.
 * Needs RATES_API_KEY (free key from allratestoday.com). Without it /api/rates says "unavailable" and the site hides the rate.
 */
module.exports = function initRates({ app, fs, path, dataDir }) {
  const file = path.join(dataDir, 'rates.json');
  const OK_EVERY = 8 * 3600e3, FAIL_EVERY = 3 * 3600e3, BAD_KEY_EVERY = 12 * 3600e3;
  let cache = null, busy = false, nextTryAt = 0;
  try { cache = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* first run */ }

  async function refresh() {
    const key = process.env.RATES_API_KEY;
    if (!key || busy || Date.now() < nextTryAt) return;
    busy = true;
    try {
      const r = await fetch('https://allratestoday.com/api/v1/central-bank/rbz/latest', { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) });
      if (r.status === 401 || r.status === 403) { nextTryAt = Date.now() + BAD_KEY_EVERY; throw new Error('rates key rejected'); }
      if (!r.ok) throw new Error('rates source answered ' + r.status);
      const d = await r.json();
      const rows = (d.rates || []).filter((x) => x.base === 'USD' && x.quote === 'ZWG');
      const pick = (t) => { const row = rows.find((x) => x.type === t); return row ? Number(row.value) : null; };
      const mid = pick('middle'), buy = pick('buy'), sell = pick('sell');
      if (!(mid > 1 && mid < 1000) || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.rate_date))) throw new Error('unexpected rates response');
      cache = { mid, buy, sell, rateDate: d.rate_date, fetchedAt: new Date().toISOString() };
      fs.writeFileSync(file, JSON.stringify(cache));
      nextTryAt = Date.now() + OK_EVERY;
    } catch (e) {
      console.error('ZiG rate refresh failed:', e.message);
      nextTryAt = Math.max(nextTryAt, Date.now() + FAIL_EVERY);
    } finally { busy = false; }
  }

  app.get('/api/rates', (req, res) => {
    if (!cache || Date.now() - new Date(cache.fetchedAt).getTime() > OK_EVERY) refresh(); // background, never blocks the answer
    res.set('Cache-Control', 'public, max-age=600');
    if (!cache) return res.json({ success: true, available: false });
    const ageDays = (Date.now() - new Date(cache.rateDate + 'T00:00:00Z').getTime()) / 864e5;
    res.json({ success: true, available: true, usdToZwg: cache.mid, buy: cache.buy, sell: cache.sell, rateDate: cache.rateDate, source: 'Reserve Bank of Zimbabwe official interbank mid rate', stale: ageDays > 7 });
  });
  refresh();
};
