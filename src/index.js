'use strict';

const express = require('express');
const { getRouter } = require('stremio-addon-sdk');
const addonInterface = require('./addon');
const config = require('./config');
const { decodeSource, transformedImage } = require('./utils/images');

const app = express();

app.get('/image/:kind/:encoded.jpg', async (req, res) => {
  const source = decodeSource(req.params.encoded);
  if (!source) return res.status(400).json({ error: 'Invalid image source' });

  try {
    const image = await transformedImage(source, req.params.kind);
    res.set({
      'Content-Type': 'image/jpeg',
      'Content-Length': image.length,
      'Cache-Control': 'public, max-age=21600, stale-while-revalidate=86400',
      'Access-Control-Allow-Origin': '*'
    });
    return res.send(image);
  } catch (error) {
    console.warn(`[image] Unable to transform ${source}: ${error.message}`);
    return res.status(502).json({ error: 'Unable to load image' });
  }
});

app.use(getRouter(addonInterface));
app.get('/', (_req, res) => res.redirect('/manifest.json'));

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`[addon] Manifest: ${config.publicUrl}/manifest.json`);
});

server.on('error', (error) => {
  console.error(`[addon] Server error: ${error.message}`);
  process.exitCode = 1;
});
