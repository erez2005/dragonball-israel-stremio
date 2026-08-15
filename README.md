# Dragon Ball Israel Stremio Addon

A Stremio addon that discovers all available Dragon Ball series, episodes, movies, and viewing links from DBZVOD. Content data is scraped rather than hardcoded and cached in memory for six hours by default.

## Requirements

- Node.js 24 or newer
- npm

## Setup

```powershell
npm install
npm start
```

Then paste this URL into Stremio's addon search/install field:

```text
http://127.0.0.1:7000/manifest.json
```

Keep the addon process running while using it. `127.0.0.1` works when Stremio and the addon run on the same computer.

## Development

```powershell
npm run dev
```

Configuration:

- `PORT`: HTTP port, default `7000`
- `SCRAPER_CACHE_TTL`: cache lifetime in milliseconds, default `21600000` (6 hours)
- `REQUEST_TIMEOUT`: upstream HTTP timeout in milliseconds, default `20000`
- `ADDON_BASE_URL`: public addon URL used for proxied artwork; Render supplies this automatically

Example:

```powershell
$env:PORT=7100
$env:SCRAPER_CACHE_TTL=3600000
npm run dev
```

## Endpoints

- `/manifest.json`
- `/catalog/series/dragon-ball-israel.json`
- `/meta/series/dbil:dbz.json`
- `/stream/series/dbil:dbz:1:1.json`
- `/meta/series/dbil:dbzvod:6.json` (example: Dragon Ball Super)
- `/stream/series/dbil:dbzvod:6:1:1.json`
- `/catalog/movie/dragon-ball-israel-movies.json`
- `/meta/movie/dbil:dbzvod:movie:591.json`
- `/stream/movie/dbil:dbzvod:movie:591.json`

## Stream behavior

Direct MP4/WebM and HLS URLs exposed in ordinary page HTML or player configuration are returned as playable streams. DBZVOD pages are inspected without bypassing access controls. Mega and unresolved web players are returned as external URLs when possible; the addon does not bypass DRM, authentication, CAPTCHA, paywalls, or provider restrictions.

The website can change its markup or links at any time. Resolver failures are logged and do not crash the addon.

DBZVOD artwork is resized and cached by the addon because the original poster and thumbnail files exceed Stremio's recommended metadata image sizes.

Movie names include their audio/subtitle language, and the movie catalog can be filtered by language from Stremio's Discover screen.
