'use strict';

const { addonBuilder } = require('stremio-addon-sdk');
const { scrapeDbzvodCatalog, scrapeDbzvodSeries } = require('./scraper/dbzvod');
const { scrapeDbzvodMovies, scrapeDbzvodMovie } = require('./scraper/dbzvodMovies');
const { resolveEpisodeStreams } = require('./resolvers');

const manifest = {
  id: 'org.dragonballisrael.stremio',
  version: '0.3.1',
  name: 'Dragon Ball Israel',
  description: 'Dragon Ball series and viewing sources from DBZVOD and Dragon Ball Israel',
  resources: ['catalog', 'meta', 'stream'],
  types: ['series', 'movie'],
  catalogs: [
    { type: 'series', id: 'dragon-ball-israel', name: 'Dragon Ball Israel' },
    {
      type: 'movie',
      id: 'dragon-ball-israel-movies',
      name: 'Dragon Ball Israel Movies',
      extra: [{
        name: 'genre',
        options: [
          'מדובב לעברית',
          'יפנית + תרגום לעברית',
          'אנגלית + תרגום לעברית',
          'תרגום לעברית'
        ]
      }]
    }
  ],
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

function moviePreview(movie) {
  return {
    id: movie.id,
    type: 'movie',
    name: movie.name,
    poster: movie.poster,
    posterShape: 'landscape',
    description: `${movie.languageLabel} | ${movie.collectionName}`,
    genres: [movie.languageLabel, movie.collectionName]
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

builder.defineCatalogHandler(async ({ type, id, extra }) => {
  if (type === 'movie' && id === 'dragon-ball-israel-movies') {
    try {
      const movies = await scrapeDbzvodMovies();
      const filtered = extra.genre
        ? movies.filter((movie) => movie.languageLabel === extra.genre)
        : movies;
      return { metas: filtered.map(moviePreview) };
    } catch (error) {
      console.error(`[catalog] Unable to load DBZVOD movies: ${error.message}`);
      return { metas: [] };
    }
  }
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
  const movieMatch = type === 'movie' && id.match(/^dbil:dbzvod:movie:(\d+)$/);
  if (movieMatch) {
    try {
      const movie = await scrapeDbzvodMovie(Number.parseInt(movieMatch[1], 10));
      return {
        meta: {
          ...moviePreview(movie),
          background: movie.background,
          website: movie.url,
          genres: ['Anime', 'Action', movie.languageLabel, movie.collectionName],
          runtime: movie.duration || undefined,
          language: movie.languageLabel
        }
      };
    } catch (error) {
      console.error(`[meta] Unable to load DBZVOD movie ${movieMatch[1]}: ${error.message}`);
      return { meta: null };
    }
  }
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
  const movieMatch = type === 'movie' && id.match(/^dbil:dbzvod:movie:(\d+)$/);
  if (movieMatch) {
    try {
      const movie = await scrapeDbzvodMovie(Number.parseInt(movieMatch[1], 10));
      return { streams: await resolveEpisodeStreams(movie) };
    } catch (error) {
      console.error(`[stream] Unable to resolve movie ${id}: ${error.message}`);
      return { streams: [] };
    }
  }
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
