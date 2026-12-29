<img src="static/favicon.svg" alt="Vanity Tester Logo" width="20"> Vanity Tester by [Zonian](https://zonian.dev) [![Crowdin](https://badges.crowdin.net/vanity-tester/localized.svg)](https://crowdin.com/project/vanity-tester)
============

Vanity Tester previews Twitch chat badges, name colors and paints from Twitch, 7TV, BetterTTV, FrankerFaceZ and other providers.
Browse the catalog at `/` or enter a Twitch login to see the user's cosmetics.

## Features

- Open `/user/<login>` to see unlocked cosmetics. Add `?channel=<channel>` to include channel badges.
- Short links work too: `/u/<login>?c=<channel>` redirects to the full address, as do the old `/?u=<login>&c=<channel>` links.
- Add `?hl=<language>` to any page to open it in that language, e.g. `/?hl=es`. The visitor's own language does not change.
- Combine badges and paints, then compare chat presets and backgrounds.
- Create badges from image URLs and import or export paints in 7TV format.
- Save a snapshot at `/s/<id>`. Anyone with the link can open the look and try changes.

## Stack and requirements

SvelteKit with adapter-node, Svelte 5, TypeScript, Tailwind CSS, daisyUI and svelte-i18n.
Node.js 24 or newer and pnpm are required. Node's built-in SQLite stores identities and shared looks.
Redis is optional. Caches and rate limits fall back to process memory when Redis is unavailable.
FFmpeg (`ffmpeg` and `ffprobe` in the `PATH`) is optional. Without it, previews cannot animate badges in animated AVIF or APNG, and visitors cannot upload those or videos.

## Setup

```sh
git clone https://github.com/ZonianMidian/vanity-tester.git
cd vanity-tester
pnpm install
cp example_config.json config.json
pnpm dev
```

Open [localhost:5639](http://localhost:5639). Set `redis.enabled` to `false` to skip Redis connection attempts.

For production, set `server.origin` to the public origin, stop the development server and run

```sh
pnpm build
pnpm start
```

Do not serve the site with `pnpm preview`: it answers as plain `http` and ignores `server.addressHeader`, so every visitor shares the same rate limits.

## Configuration

The app reads `config.json` from the working directory. Set `VANITY_TESTER_CONFIG` to use another file path.
Omitted keys, at any depth, use the values in [example_config.json](example_config.json), which is bundled into the build. Keep credentials out of version control.

| Key                    | Purpose                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| `server.host`          | Bind address for the Node server.                                                           |
| `server.port`          | Port for development, preview and production.                                               |
| `server.origin`        | Public origin for links, previews and the sitemap, e.g. `https://example.com`.              |
| `server.addressHeader` | Client IP header for rate limits. Set only if a trusted proxy overwrites it.                |
| `redis.enabled`        | Enable shared caching and rate limits.                                                      |
| `redis.host`           | Redis hostname or IP address.                                                               |
| `redis.port`           | Redis TCP port.                                                                             |
| `redis.username`       | Optional Redis ACL username.                                                                |
| `redis.password`       | Optional Redis password.                                                                    |
| `redis.db`             | Redis database number.                                                                      |
| `redis.tls`            | Use TLS for Redis.                                                                          |
| `redis.keyPrefix`      | Prefix for this installation's Redis keys.                                                  |
| `database.path`        | SQLite file. Back it up to preserve share links.                                            |
| `cache.globals`        | Provider catalog refresh interval in seconds.                                               |
| `cache.users`          | User and channel cosmetics refresh interval in seconds.                                     |
| `cache.identities`     | Twitch identity refresh interval in seconds.                                                |
| `http.timeout`         | Provider request timeout in milliseconds.                                                   |
| `http.userAgent`       | User-Agent sent to providers.                                                               |
| `providers.deadline`   | Milliseconds to wait before a provider continues loading in the background.                 |
| `providers.disabled`   | Array of provider IDs to skip, e.g. `["chatty"]`.                                           |
| `twitch.clientId`      | Client ID for Twitch GraphQL requests.                                                      |
| `uploads.url`          | Site that stores uploaded images. Any domain of the i.spanix.team network works.            |
| `limits.api`           | API requests per client per minute.                                                         |
| `limits.shares`        | Share links created per client per minute.                                                  |
| `limits.uploads`       | Images converted to upload them as custom badges and paints per client per minute.          |
| `limits.fresh`         | User lookups with `?fresh=1` or `?fresh=true` per client per minute.                        |
| `limits.previews`      | Images for link previews (`/og/...`) per client per minute.                                 |
| `indexNow.key`         | [IndexNow](https://www.indexnow.org) key, 8 to 128 letters, digits or dashes. Empty is off. |
| `analytics.script`     | Umami script URL. Both analytics keys are required to enable tracking.                      |
| `analytics.websiteId`  | Umami website ID.                                                                           |
| `log.level`            | Minimum log level (`debug`, `info`, `warn` or `error`).                                     |
| `log.slowRequest`      | Milliseconds before a provider request counts as slow.                                      |

## Scripts

| Command                           | Purpose                                           |
| --------------------------------- | ------------------------------------------------- |
| `pnpm dev`                        | Start Vite with hot reload.                       |
| `pnpm build`                      | Build the Node application in `build/`.           |
| `pnpm preview`                    | Preview the build with Vite.                      |
| `pnpm start`                      | Run the build through `server.js`.                |
| `pnpm prepare`                    | Generate SvelteKit types during installation.     |
| `pnpm check` / `pnpm check:watch` | Check Svelte and TypeScript once or continuously. |
| `pnpm test`                       | Run Vitest.                                       |
| `pnpm format`                     | Apply Prettier formatting.                        |
| `pnpm lint`                       | Check formatting and run ESLint.                  |

## Project structure

```text
src/
  routes/            Tester pages, API endpoints and social preview images
  lib/
    components/      Svelte UI
    tester/          Preview state and selections
    presets/         Chat layouts
    i18n/locales/    Translation dictionaries
    server/          Cache, SQLite, Twitch lookups, shares and image rendering
      providers/     One directory per provider
static/              Icons, flags and logos
docs/                Contributor guides
```

## API

Open `/api` for interactive Swagger documentation or download the OpenAPI document at `/api/openapi.yml`. No key is needed.

- Each IPv4 address or IPv6 /64 can make 120 JSON requests per minute. Past that, the API answers `429` with `Retry-After`.
- Creating share links, converting images and looking up users with `?fresh=1`, which refreshes data older than 30 seconds, count towards that limit and have another of 10 per minute each.
- Preview images and Discord layouts (`/og/...`) have a separate limit of 120 per minute, without `Retry-After`.
- Public responses include `Cache-Control` and an `ETag`; send it back in `If-None-Match` to get `304 Not Modified`.
- API errors look like `{"error":{"status":404,"message":"There is no look with that ID"}}`.

These are the default limits. Change them with the `limits.*` keys of the [configuration](#configuration).

## Contributing

- [Add a provider](docs/adding-a-provider.md)
- [Add a chat preset](docs/adding-a-preset.md)
- [Report an issue or suggest a feature](https://github.com/ZonianMidian/vanity-tester/issues)
- Help translate Vanity Tester on [Crowdin](https://crowdin.com/project/vanity-tester). If your language is missing, open an issue to request it.

## Special thanks

- [@maersux](https://maersux.dev/): Logo design.
- [PotatBotat](https://potat.app) and [rvbies](https://ruby.lilb.dev): Badge usage counts.
- [@catamphetamine](https://gitlab.com/catamphetamine): For their repository of [country-flag-icons](https://gitlab.com/catamphetamine/country-flag-icons) used in this project.

## License

[GNU Affero General Public License v3.0](LICENSE)
