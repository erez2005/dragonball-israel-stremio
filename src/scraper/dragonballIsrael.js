'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const config = require('../config');
const MemoryCache = require('../utils/cache');

const cache = new MemoryCache(config.cacheTtlMs);

const SERIES = Object.freeze({
  dbz: {
    id: 'dbil:dbz',
    slug: 'dbz',
    name: 'Dragon Ball Z',
    hebrewName: 'דרגון בול זי',
    url: config.dbzPageUrl,
    poster: 'https://dragonballz.co.il/wp-content/uploads/2015/03/1058.jpg',
    background: 'https://dragonballz.co.il/wp-content/uploads/2015/03/1058.jpg'
  }
});

function episodeNumber(text) {
  const match = text.match(/(?:פרק|episode|ep\.?)[\s:#-]*(\d{1,3})/i);
  return match ? Number.parseInt(match[1], 10) : null;
}

function classifyLink(text, href) {
  const value = `${text} ${href}`.toLowerCase();
  if (value.includes('mega.nz') || value.includes('mega.co.nz')) return 'mega';
  if (value.includes('dbzvod')) return 'dbzvod';
  if (/\.(m3u8)(?:[?#]|$)/i.test(href)) return 'hls';
  if (/\.(mp4|webm|mkv|mov)(?:[?#]|$)/i.test(href)) return 'direct';
  if (/מדובב|dubbed/.test(value)) return 'dubbed';
  if (/מתורגם|כתוביות|sub(?:title|bed)?/.test(value)) return 'subtitled';
  return 'external';
}

function classifyLanguage(text) {
  const value = text.toLowerCase();
  if (/מדובב|dubbed/.test(value)) return 'he-dub';
  if (/מתורגם|כתוביות|sub(?:title|bed)?/.test(value)) return 'he-sub';
  return 'unknown';
}

function contextText($, anchor) {
  let context = $(anchor).text();
  let node = $(anchor).parent();
  for (let depth = 0; depth < 4 && node.length; depth += 1) {
    context += ` ${node.prevAll('h1,h2,h3,h4,h5,h6,.su-tabs-nav').first().text()}`;
    context += ` ${node.closest('.su-tabs-pane,[role="tabpanel"]').attr('data-title') || ''}`;
    node = node.parent();
  }
  return context.replace(/\s+/g, ' ').trim();
}

function parseSeriesPage(html, series) {
  const $ = cheerio.load(html);
  const episodes = new Map();
  const content = $('article, .entry-content, main').first().length
    ? $('article, .entry-content, main').first()
    : $.root();

  content.find('a[href]').each((_, anchor) => {
    const rawHref = $(anchor).attr('href');
    const title = $(anchor).text().replace(/\s+/g, ' ').trim();
    const number = episodeNumber(title);
    if (!rawHref || !number || number > 1000) return;

    let href;
    try {
      href = new URL(rawHref, series.url).href;
    } catch {
      return;
    }

    const context = contextText($, anchor);
    const descriptiveText = `${context} ${title}`;
    const type = classifyLink(descriptiveText, href);
    const language = classifyLanguage(descriptiveText);
    const episode = episodes.get(number) || {
      number,
      title: `Episode ${number}`,
      hebrewTitle: title || `${series.hebrewName} - פרק ${number}`,
      links: []
    };

    if (title) episode.hebrewTitle = title;
    if (!episode.links.some((link) => link.url === href)) {
      episode.links.push({ type, language, url: href, label: title || type });
    }
    episodes.set(number, episode);
  });

  return [...episodes.values()].map((episode) => ({
    ...episode,
    dubbedLink: episode.links.find((link) => link.language === 'he-dub')?.url || null,
    hebrewSubtitledLink: episode.links.find((link) => link.language === 'he-sub')?.url || null,
    dbzvodLink: episode.links.find((link) => link.type === 'dbzvod')?.url || null,
    megaLink: episode.links.find((link) => link.type === 'mega')?.url || null
  })).sort((a, b) => a.number - b.number);
}

async function scrapeSeries(seriesKey = 'dbz') {
  const series = SERIES[seriesKey];
  if (!series) throw new Error(`Unsupported series: ${seriesKey}`);

  return cache.getOrSet(`series:${seriesKey}`, async () => {
    console.log(`[scraper] Requesting ${series.url}`);
    const response = await axios.get(series.url, {
      timeout: config.requestTimeoutMs,
      headers: { 'User-Agent': config.userAgent },
      responseType: 'text'
    });
    const episodes = parseSeriesPage(response.data, series);
    console.log(`[scraper] Discovered ${episodes.length} ${series.name} episodes`);
    const first = episodes.find((episode) => episode.number === 1);
    if (first) {
      console.log('[scraper] Episode 1 viewing links:');
      first.links.forEach((link) => console.log(`  - ${link.type}: ${link.url}`));
    }
    return { ...series, episodes };
  });
}

module.exports = { SERIES, scrapeSeries, parseSeriesPage, classifyLink, classifyLanguage };
