'use strict';

const axios = require('axios');
const sharp = require('sharp');
const config = require('../config');
const MemoryCache = require('./cache');

const cache = new MemoryCache(config.cacheTtlMs);
const variants = Object.freeze({
  poster: { width: 300, height: 450, quality: 55 },
  background: { width: 960, height: 540, quality: 50 },
  thumbnail: { width: 240, height: 135, quality: 28 }
});

function isAllowedSource(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && (url.hostname === 'dbzvod.com' || url.hostname === 'www.dbzvod.com')
      && url.pathname.startsWith('/uploads/');
  } catch {
    return false;
  }
}

function proxyImageUrl(source, kind) {
  if (!source || !variants[kind] || !isAllowedSource(source)) return source || null;
  const encoded = Buffer.from(source).toString('base64url');
  return `${config.publicUrl}/image/${kind}/${encoded}.jpg`;
}

function decodeSource(encoded) {
  try {
    const source = Buffer.from(encoded, 'base64url').toString('utf8');
    return isAllowedSource(source) ? source : null;
  } catch {
    return null;
  }
}

async function transformedImage(source, kind) {
  const variant = variants[kind];
  if (!variant || !isAllowedSource(source)) throw new Error('Unsupported image source or variant');

  return cache.getOrSet(`image:${kind}:${source}`, async () => {
    console.log(`[image] Fetching ${kind}: ${source}`);
    const response = await axios.get(source, {
      timeout: config.requestTimeoutMs,
      headers: { 'User-Agent': config.userAgent },
      responseType: 'arraybuffer',
      maxContentLength: 10 * 1024 * 1024
    });
    return sharp(response.data)
      .resize(variant.width, variant.height, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: variant.quality, progressive: true, mozjpeg: true })
      .toBuffer();
  });
}

module.exports = { decodeSource, proxyImageUrl, transformedImage };
