'use strict';

const { resolveDbzvod, streamFromUrl } = require('./dbzvod');
const { resolveMega } = require('./mega');

const priorities = { direct: 1, hls: 2, dbzvod: 3, mega: 4, dubbed: 5, subtitled: 5, external: 6 };

async function resolveLink(link) {
  const direct = streamFromUrl(link.url, link.type === 'hls' ? 'HLS' : 'Direct');
  if (direct) return [direct];
  if (link.type === 'dbzvod' || /dbzvod/i.test(link.url)) return resolveDbzvod(link);
  if (link.type === 'mega' || /mega\.(?:nz|co\.nz)/i.test(link.url)) return resolveMega(link);
  return [{ name: 'Dragon Ball Israel', title: link.label || 'Open source', externalUrl: link.url }];
}

async function resolveEpisodeStreams(episode) {
  const links = [...episode.links].sort((a, b) => (priorities[a.type] || 99) - (priorities[b.type] || 99));
  const streams = [];
  for (const link of links) {
    try {
      const resolved = await resolveLink(link);
      if (resolved.length) {
        console.log(`[resolver] Selected ${link.type} for episode ${episode.number}: ${link.url}`);
        streams.push(...resolved);
      }
    } catch (error) {
      console.warn(`[resolver] Failed ${link.type} for episode ${episode.number}: ${error.message}`);
    }
  }
  return streams.filter((stream, index, all) =>
    index === all.findIndex((candidate) => (candidate.url || candidate.externalUrl) === (stream.url || stream.externalUrl))
  );
}

module.exports = { resolveEpisodeStreams };
