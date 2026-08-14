'use strict';

const { addonBuilder } = require('stremio-addon-sdk');
const { SERIES, scrapeSeries } = require('./scraper/dragonballIsrael');
const { resolveEpisodeStreams } = require('./resolvers');

const manifest = {
  id: 'org.dragonballisrael.stremio',
  version: '0.1.0',
  name: 'Dragon Ball Israel',
  description: 'Dragon Ball series and viewing sources from Dragon Ball Israel',
  resources: ['catalog', 'meta', 'stream'],
  types: ['series'],
  catalogs: [{ type: 'series', id: 'dragon-ball-israel', name: 'Dragon Ball Israel' }],
  idPrefixes: ['dbil:']
};

const builder = new addonBuilder(manifest);

function seriesPreview() {
  const series = SERIES.dbz;
  return {
    id: series.id,
    type: 'series',
    name: series.name,
    poster: series.poster,
    posterShape: 'poster',
    description: 'Dragon Ball Z from Dragon Ball Israel'
  };
}

builder.defineCatalogHandler(async ({ type, id }) => {
  if (type !== 'series' || id !== 'dragon-ball-israel') return { metas: [] };
  return { metas: [seriesPreview()] };
});

builder.defineMetaHandler(async ({ type, id }) => {
  if (type !== 'series' || id !== 'dbil:dbz') return { meta: null };
  try {
    const series = await scrapeSeries('dbz');
    return {
      meta: {
        ...seriesPreview(),
        background: series.background,
        website: series.url,
        genres: ['Anime', 'Action'],
        videos: series.episodes.map((episode) => ({
          id: `dbil:dbz:1:${episode.number}`,
          title: episode.hebrewTitle || episode.title,
          season: 1,
          episode: episode.number,
          overview: episode.title
        }))
      }
    };
  } catch (error) {
    console.error(`[meta] Unable to load DBZ: ${error.message}`);
    return { meta: { ...seriesPreview(), videos: [] } };
  }
});

builder.defineStreamHandler(async ({ type, id }) => {
  const match = type === 'series' && id.match(/^dbil:dbz:1:(\d+)$/);
  if (!match) return { streams: [] };
  try {
    const series = await scrapeSeries('dbz');
    const episode = series.episodes.find((item) => item.number === Number(match[1]));
    if (!episode) return { streams: [] };
    return { streams: await resolveEpisodeStreams(episode) };
  } catch (error) {
    console.error(`[stream] Unable to resolve ${id}: ${error.message}`);
    return { streams: [] };
  }
});

module.exports = builder.getInterface();
