'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const config = require('../config');
const MemoryCache = require('../utils/cache');
const { proxyImageUrl } = require('../utils/images');

const BASE_URL = 'https://dbzvod.com';
const PAGE_SIZE = 36;
const cache = new MemoryCache(config.cacheTtlMs);

function absoluteUrl(value, base = BASE_URL) {
  if (!value) return null;
  try {
    return new URL(value, base).href;
  } catch {
    return null;
  }
}

function parseCount(text) {
  const match = text.match(/(\d[\d,]*)/);
  return match ? Number.parseInt(match[1].replace(/,/g, ''), 10) : 0;
}

function languageLabel(collection) {
  if (collection.language === 'he-dub') return 'מדובב לעברית';
  if (collection.name.includes('אנגלית')) return 'אנגלית + תרגום לעברית';
  if (collection.name.includes('יפנית')) return 'יפנית + תרגום לעברית';
  return 'תרגום לעברית';
}

function parseMovieCollections(html) {
  const $ = cheerio.load(html);
  const collections = [];

  $('.modern-series-card').each((_, card) => {
    const href = $(card).find('a[href^="/movies/"]').first().attr('href');
    const idMatch = href && href.match(/^\/movies\/(\d+)$/);
    const dbzvodId = idMatch ? Number.parseInt(idMatch[1], 10) : null;
    if (!Number.isInteger(dbzvodId) || !href) return;

    const name = $(card).find('.series-title-text').first().text().replace(/\s+/g, ' ').trim();
    const language = $(card).closest('#dubbed-pane').length ? 'he-dub' : 'he-sub';
    collections.push({
      dbzvodId,
      name,
      language,
      movieCount: parseCount($(card).find('.series-episodes-count').text()),
      url: absoluteUrl(href)
    });
  });

  return collections;
}

function parseMoviePage(html, collection) {
  const $ = cheerio.load(html);
  const movies = [];

  $('.modern-video-card').each((_, card) => {
    const href = absoluteUrl($(card).find('a[href*="/video/"]').first().attr('href'), collection.url);
    const videoMatch = href && href.match(/\/video\/(\d+)/);
    if (!videoMatch) return;

    const title = $(card).find('.modern-card-title').first().text().replace(/\s+/g, ' ').trim()
      || $(card).find('img').first().attr('alt')
      || `DBZVOD Movie ${videoMatch[1]}`;
    const imageSource = absoluteUrl($(card).find('img').first().attr('src'), collection.url);
    const videoId = Number.parseInt(videoMatch[1], 10);
    const sourceLabel = languageLabel(collection);

    movies.push({
      id: `dbil:dbzvod:movie:${videoId}`,
      videoId,
      name: `${title} [${sourceLabel}]`,
      title,
      collectionId: collection.dbzvodId,
      collectionName: collection.name,
      language: collection.language,
      languageLabel: sourceLabel,
      duration: $(card).find('.modern-duration-badge').first().text().trim() || null,
      url: href.split('#')[0],
      poster: proxyImageUrl(imageSource, 'background'),
      background: proxyImageUrl(imageSource, 'background'),
      links: [{
        type: 'dbzvod',
        language: collection.language,
        url: href.split('#')[0],
        label: title
      }]
    });
  });

  return movies;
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

async function scrapeDbzvodMovies() {
  return cache.getOrSet('dbzvod:movies', async () => {
    const collections = parseMovieCollections(await request(`${BASE_URL}/movies`));
    const collectionPages = await Promise.all(collections.map(async (collection) => ({
      collection,
      html: await request(`${collection.url}?per_page=${PAGE_SIZE}&page=1&sort_by=title&sort=ASC`)
    })));
    const movies = collectionPages
      .flatMap(({ collection, html }) => parseMoviePage(html, collection))
      .filter((movie, index, all) => index === all.findIndex((item) => item.videoId === movie.videoId));

    console.log(`[scraper:dbzvod] Discovered ${movies.length} movies in ${collections.length} collections`);
    return movies;
  });
}

async function scrapeDbzvodMovie(videoId) {
  const movies = await scrapeDbzvodMovies();
  const movie = movies.find((item) => item.videoId === videoId);
  if (!movie) throw new Error(`DBZVOD movie ${videoId} was not found`);
  return movie;
}

module.exports = {
  languageLabel,
  parseMovieCollections,
  parseMoviePage,
  scrapeDbzvodMovies,
  scrapeDbzvodMovie
};
