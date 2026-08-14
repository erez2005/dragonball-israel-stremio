'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const config = require('../config');

const MEDIA_PATTERN = /https?:\\?\/\\?\/[^\s"'<>]+?\.(?:m3u8|mp4|webm)(?:\?[^\s"'<>\\]*)?/gi;

function normalizeCandidate(candidate) {
  return candidate.replace(/\\\//g, '/').replace(/&amp;/g, '&');
}

function streamFromUrl(url, name = 'DBZVOD') {
  if (/\.m3u8(?:[?#]|$)/i.test(url)) return { name, title: `${name} - HLS`, url };
  if (/\.(?:mp4|webm)(?:[?#]|$)/i.test(url)) return { name, title: `${name} - Direct`, url };
  return null;
}

async function resolveDbzvod(link) {
  const direct = streamFromUrl(link.url);
  if (direct) return [direct];

  const response = await axios.get(link.url, {
    timeout: config.requestTimeoutMs,
    headers: { 'User-Agent': config.userAgent },
    responseType: 'text'
  });
  const $ = cheerio.load(response.data);
  const candidates = new Set();
  $('video[src], video source[src], iframe[src]').each((_, element) => {
    try {
      candidates.add(new URL($(element).attr('src'), link.url).href);
    } catch {}
  });
  for (const match of response.data.matchAll(MEDIA_PATTERN)) candidates.add(normalizeCandidate(match[0]));

  return [...candidates].map((url) => streamFromUrl(url)).filter(Boolean);
}

module.exports = { resolveDbzvod, streamFromUrl };
