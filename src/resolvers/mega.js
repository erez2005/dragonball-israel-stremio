'use strict';

async function resolveMega(link) {
  return [{
    name: 'Mega',
    title: link.label || 'Open in Mega',
    externalUrl: link.url
  }];
}

module.exports = { resolveMega };
