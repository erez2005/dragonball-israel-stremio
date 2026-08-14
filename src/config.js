'use strict';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const port = positiveInteger(process.env.PORT, 7000);

module.exports = Object.freeze({
  port,
  publicUrl: (process.env.ADDON_BASE_URL || process.env.RENDER_EXTERNAL_URL || `http://127.0.0.1:${port}`).replace(/\/$/, ''),
  cacheTtlMs: positiveInteger(process.env.SCRAPER_CACHE_TTL, SIX_HOURS_MS),
  requestTimeoutMs: positiveInteger(process.env.REQUEST_TIMEOUT, 20000),
  userAgent: 'DragonBall-Israel-Stremio/0.1 (+local Stremio addon)',
  dbzPageUrl: 'https://dragonballz.co.il/%D7%93%D7%A8%D7%92%D7%95%D7%9F-%D7%91%D7%95%D7%9C-%D7%96%D7%99-%D7%9C%D7%A6%D7%A4%D7%99%D7%99%D7%94-%D7%99%D7%A9%D7%99%D7%A8%D7%94/'
});
