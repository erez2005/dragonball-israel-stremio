'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const config = require('../config');
const MemoryCache = require('../utils/cache');
const { proxyImageUrl } = require('../utils/images');

const BASE_URL = 'https://dbzvod.com';
const PAGE_SIZE = 36;
const LEGACY_DBZ_SERIES_ID = 13;
const cache = new MemoryCache(config.cacheTtlMs);

function absoluteUrl(value, base = BASE_URL) {
  if (!value) return null;
  try {
    return new URL(value, base).href;
  } catch {
    return null;
  }
}

function addonSeriesId(dbzvodId) {
  return dbzvodId === LEGACY_DBZ_SERIES_ID ? 'dbil:dbz' : `dbil:dbzvod:${dbzvodId}`;
}

function parseCount(text) {
  const match = text.match(/(\d[\d,]*)/);
  return match ? Number.parseInt(match[1].replace(/,/g, ''), 10) : 0;
}

function parseSeriesIndex(html) {
  const $ = cheerio.load(html);
  const series = [];

  $('.category-item-node').each((_, card) => {
    const dbzvodId = Number.parseInt($(card).attr('data-id'), 10);
    const href = $(card).find('a[href^="/series/"]').first().attr('href');
    if (!Number.isInteger(dbzvodId) || !href) return;

    const hebrewName = $(card).find('.series-title-text').first().text().replace(/\s+/g, ' ').trim();
    const language = $(card).closest('#dubbed-pane').length ? 'he-dub' : 'he-sub';
    const languageLabel = language === 'he-dub' ? 'מדובב לעברית' : 'מתורגם לעברית';
    const posterSource = absoluteUrl($(card).find('img').first().attr('src'));

    series.push({
      id: addonSeriesId(dbzvodId),
      dbzvodId,
      name: `${hebrewName} (${languageLabel})`,
      hebrewName,
      language,
      episodeCount: parseCount($(card).find('.series-episodes-count').text()),
      url: absoluteUrl(href),
      poster: proxyImageUrl(posterSource, 'poster'),
      background: proxyImageUrl(posterSource, 'background')
    });
  });

  return series;
}

function episodeNumber(title, fallback) {
  const explicit = title.match(/(?:פרק|episode|ep\.?)[\s:#-]*(\d{1,3})/i);
  return explicit ? Number.parseInt(explicit[1], 10) : fallback;
}

function parseEpisodePage(html, series, page = 1) {
  const $ = cheerio.load(html);
  const episodes = [];

  $('.modern-video-card').each((index, card) => {
    const anchor = $(card).find('a[href*="/video/"]').first();
    const href = absoluteUrl(anchor.attr('href'), series.url);
    if (!href) return;

    const videoMatch = href.match(/\/video\/(\d+)/);
    if (!videoMatch) return;

    const title = $(card).find('.modern-card-title').first().text().replace(/\s+/g, ' ').trim()
      || $(card).find('img').first().attr('alt')
      || `Episode ${(page - 1) * PAGE_SIZE + index + 1}`;
    const fallbackNumber = (page - 1) * PAGE_SIZE + index + 1;

    episodes.push({
      number: episodeNumber(title, fallbackNumber),
      title,
      hebrewTitle: title,
      videoId: Number.parseInt(videoMatch[1], 10),
      thumbnail: proxyImageUrl(
        absoluteUrl($(card).find('img').first().attr('src'), series.url),
        'thumbnail'
      ),
      duration: $(card).find('.modern-duration-badge').first().text().trim() || null,
      links: [{ type: 'dbzvod', language: series.language, url: href.split('#')[0], label: title }]
    });
  });

  return episodes;
}

function totalEpisodesFromPage(html, fallback) {
  const $ = cheerio.load(html);
  return parseCount($('.heading-badge-dark').first().text()) || fallback || 0;
}

async function request(url) {
  console.log(`[scraper:dbzvod] Requesting ${url}`);
  const response = await axios.get(url, {
    timeout: config.requestTimeoutMs,
    headers: { 'User-Agent': config.userAgent },
    responseType: 'text'
  });
  return response.data;
}

async function scrapeDbzvodCatalog() {
  return cache.getOrSet('dbzvod:catalog', async () => {
    const series = parseSeriesIndex(await request(`${BASE_URL}/series`));
    console.log(`[scraper:dbzvod] Discovered ${series.length} series collections`);
    return series;
  });
}

async function scrapeDbzvodSeries(dbzvodId) {
  return cache.getOrSet(`dbzvod:series:${dbzvodId}`, async () => {
    const catalog = await scrapeDbzvodCatalog();
    const series = catalog.find((item) => item.dbzvodId === dbzvodId);
    if (!series) throw new Error(`DBZVOD series ${dbzvodId} was not found`);

    const pageUrl = (page) => `${series.url}?per_page=${PAGE_SIZE}&page=${page}&sort_by=title&sort=ASC`;
    const firstHtml = await request(pageUrl(1));
    const total = totalEpisodesFromPage(firstHtml, series.episodeCount);
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const remainingHtml = await Promise.all(
      Array.from({ length: pageCount - 1 }, (_, index) => request(pageUrl(index + 2)))
    );
    const episodes = [firstHtml, ...remainingHtml]
      .flatMap((html, index) => parseEpisodePage(html, series, index + 1))
      .filter((episode, index, all) => index === all.findIndex((item) => item.videoId === episode.videoId))
      .sort((a, b) => a.number - b.number);

    console.log(`[scraper:dbzvod] Discovered ${episodes.length} episodes for ${series.name}`);
    const first = episodes.find((episode) => episode.number === 1) || episodes[0];
    if (first) console.log(`[scraper:dbzvod] First episode: ${first.title} -> ${first.links[0].url}`);
    return { ...series, episodeCount: total, episodes };
  });
}

module.exports = {
  addonSeriesId,
  parseSeriesIndex,
  parseEpisodePage,
  scrapeDbzvodCatalog,
  scrapeDbzvodSeries
};
