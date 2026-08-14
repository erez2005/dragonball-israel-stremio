'use strict';

const { serveHTTP } = require('stremio-addon-sdk');
const addonInterface = require('./addon');
const config = require('./config');

serveHTTP(addonInterface, { port: config.port });
console.log(`[addon] Manifest: http://127.0.0.1:${config.port}/manifest.json`);
