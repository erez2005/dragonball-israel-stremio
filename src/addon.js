'use strict';

const { addonBuilder } = require('stremio-addon-sdk');
const { scrapeDbzvodCatalog, scrapeDbzvodSeries } = require('./scraper/dbzvod');
const { resolveEpisodeStreams } = require('./resolvers');

const manifest = {
  id: 'org.dragonballisrael.stremio',
  version: '0.2.0',
  name: 'Dragon Ball Israel',
  description: 'Dragon Ball series and viewing sources from DBZVOD and Dragon Ball Israel',
  resources: ['catalog', 'meta', 'stream'],
  types: ['series'],
  catalogs: [{ type: 'series', id: 'dragon-ball-israel', name: 'Dragon Ball Israel' }],
  idPrefixes: ['dbil:']
};

const builder = new addonBuilder(manifest);

function seriesPreview(series) {
  return {
    id: series.id,
    type: 'series',
    name: series.name,
    poster: series.poster,
    posterShape: 'poster',
    description: `${series.episodeCount} episodes from DBZVOD`
  };
}

function parseSeriesId(id) {
  if (id === 'dbil:dbz') return 13;
  const match = id.match(/^dbil:dbzvod:(\d+)$/);
  return match ? Number.parseInt(match[1], 10) : null;
}

function parseEpisodeId(id) {
  const legacy = id.match(/^dbil:dbz:1:(\d+)$/);
  if (legacy) return { dbzvodId: 13, episodeNumber: Number.parseInt(legacy[1], 10) };
  const current = id.match(/^dbil:dbzvod:(\d+):1:(\d+)$/);
  return current ? {
    dbzvodId: Number.parseInt(current[1], 10),
    episodeNumber: Number.parseInt(current[2], 10)
  } : null;
}

function episodeId(series, episode) {
  return series.id === 'dbil:dbz'
    ? `dbil:dbz:1:${episode.number}`
    : `${series.id}:1:${episode.number}`;
}

builder.defineCatalogHandler(async ({ type, id }) => {
  if (type !== 'series' || id !== 'dragon-ball-israel') return { metas: [] };
  try {
    const series = await scrapeDbzvodCatalog();
    return { metas: series.map(seriesPreview) };
  } catch (error) {
    console.error(`[catalog] Unable to load DBZVOD series: ${error.message}`);
    return { metas: [] };
  }
});

builder.defineMetaHandler(async ({ type, id }) => {
  const dbzvodId = type === 'series' ? parseSeriesId(id) : null;
  if (!dbzvodId) return { meta: null };
  try {
    const series = await scrapeDbzvodSeries(dbzvodId);
    return {
      meta: {
        ...seriesPreview(series),
        background: series.background,
        website: series.url,
        genres: ['Anime', 'Action'],
        videos: series.episodes.map((episode) => ({
          id: episodeId(series, episode),
          title: episode.hebrewTitle || episode.title,
          season: 1,
          episode: episode.number,
          overview: episode.duration ? `Duration: ${episode.duration}` : undefined,
          thumbnail: episode.thumbnail
        }))
      }
    };
  } catch (error) {
    console.error(`[meta] Unable to load DBZVOD series ${dbzvodId}: ${error.message}`);
    return { meta: null };
  }
});

builder.defineStreamHandler(async ({ type, id }) => {
  const parsed = type === 'series' ? parseEpisodeId(id) : null;
  if (!parsed) return { streams: [] };
  try {
    const series = await scrapeDbzvodSeries(parsed.dbzvodId);
    const episode = series.episodes.find((item) => item.number === parsed.episodeNumber);
    if (!episode) return { streams: [] };
    return { streams: await resolveEpisodeStreams(episode) };
  } catch (error) {
    console.error(`[stream] Unable to resolve ${id}: ${error.message}`);
    return { streams: [] };
  }
});

module.exports = builder.getInterface();
