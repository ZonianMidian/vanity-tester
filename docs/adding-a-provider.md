# Adding a provider

A provider fetches badges and name paints and identifies what each Twitch user owns and wears.

Create `src/lib/server/providers/<id>/index.ts`. Use `export default defineProvider(...)`. The [registry](../src/lib/server/providers/index.ts) loads it automatically unless `providers.disabled` lists the ID.

## Define the catalog

Adapt [Chatterino](../src/lib/server/providers/chatterino/index.ts) for a single endpoint that lists badge owners.

```ts
import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

type Row = { tooltip: string; image3: string; users: string[] };
const NAME = 'Chatterino';

export default defineProvider({
	id: 'chatterino',
	name: NAME,
	website: 'https://chatterino.com',
	async catalog() {
		const data = await requestJson<{ badges: Row[] }>(
			NAME,
			'https://api.chatterino.com/badges'
		);
		if (!Array.isArray(data?.badges)) throw new ProviderError(NAME, 502);

		return {
			badges: data.badges
				.filter(({ image3 }) => image3?.startsWith('https://'))
				.map(({ tooltip, image3, users }) => ({
					id: tooltip,
					title: tooltip,
					image: image3,
					users
				}))
		};
	}
});
```

`?` marks optional fields in [`ProviderDefinition`](../src/lib/server/providers/types.ts).

| Field                     | Type                     | Meaning                                                                                            |
| ------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------- |
| `id`                      | `string`                 | Unique lowercase folder name. Keep it stable in saved references.                                  |
| `name`, `website`         | `string`                 | Display name and project URL.                                                                      |
| `logo?`                   | `string`                 | Use `/logos/<id>.svg` for `static/logos/<id>.svg`. Defaults to the first badge image.              |
| `order?`                  | `number`                 | Lower numbers first, ties by name. Unnumbered providers come last and start collapsed.             |
| `slots?`                  | `string[]`               | Default left-to-right order. One worn badge per slot, unlisted ones last. Defaults to `['base']`.  |
| `localized?`              | `boolean`                | Set `true` for locale-specific responses and cache keys, as in Twitch.                             |
| `detectMotion?`           | `('badge' \| 'paint')[]` | Kinds whose source has no animation flag. See [Mark animated cosmetics](#mark-animated-cosmetics). |
| `catalog(locale: string)` | `Promise<CatalogSource>` | Return `badges: CatalogBadge[]`, `paints?: PaintInput[]` and `users?: Record<string, KnownUser>`.  |

Give each badge and paint a stable ID unique within the provider. The server builds `provider:id` and `provider:id@channelId` references.

- `BadgeInput` requires `id`, `title` and `image` (strings). Use the largest HTTPS image. Optional strings are `description` (tooltip), `color` (background) and `slot` (defaults to the first declared slot).
- `CatalogBadge` extends `BadgeInput` with `users?: string[]` of Twitch IDs. The inherited `count?: number | null` defaults to `users.length` when available. Set `count: null` for partial lists.
- Write nonlocalized badge titles in English. The server translates durations such as `3 months`.

## Fetch and cache data

Use [`requestJson<T>` or `requestOk`](../src/lib/server/http.ts) for timeouts, logging and the configured user agent. Validate the response shape. Throw `new ProviderError(NAME, 502)` for malformed required data. Only catch failures for optional data. The server rejects catalogs with neither badges nor paints.

[`cache.ts`](../src/lib/server/cache.ts) caches each method in memory and in Redis when available. Stale entries refresh in the background. On failure or timeout, the server uses the last available copy. If the catalog request fails without a cached copy, the picker and `/api/catalog` omit the provider. `/api/providers` reports `available: false`.

For global data shared across methods, use `shared('<id>:badges', fetcher)` as in [FFZ](../src/lib/server/providers/ffz/index.ts). Call `renew()` in `catalog` and `get()` elsewhere.

## Resolve ownership and active badges

Use Twitch IDs as strings. For login-only lists, [`findUsers(logins)`](../src/lib/server/users.ts) returns a map keyed by lowercase login.

- In `catalog`, put owners on each badge. Use `users[userId]` (`KnownUser`) for `active?: string[]` of worn IDs and `badges?: BadgeInput[]` of personal badges. In personal titles, `{user}` becomes the display name, as in [Homies](../src/lib/server/providers/homies/index.ts). `titles?: Record<string, string>` replaces the title of a worn catalog badge in the previews, as in [cyex deck](../src/lib/server/providers/cyexdeck/index.ts) (`cyex founder #37`).
- For a per-user endpoint, add `user(user: UserIdentity, locale: string): Promise<UserSource>`. Return `{}` for a missing account. Throw on lookup failure. All fields are optional. `badges` and `paints` are owned catalog IDs (`string[]`). Supply unlisted items as `extraBadges: BadgeInput[]` and `extraPaints: PaintInput[]`.
- Set `activeBadges: string[]` and `activePaint: string | null` to currently usable, owned IDs. `activeBadges` takes precedence over `KnownUser.active`. Pass `[]` to wear none. Omit both badge selections to wear the first owned badge per slot, starting with personal badges.

## Handle channels

These optional async methods run only with a channel. Both `channel` and `user` arguments are [`UserIdentity`](../src/lib/types/cosmetics.ts) objects. `locale` is a string.

- `channel(channel, locale)` returns `ChannelSource` with `badges?: BadgeInput[]` and `overrides?: Record<string, { image: string; color?: string }>` keyed by global reference, e.g. `twitch:vip/1`.
- `channelUser(channel, user, locale)` returns `ChannelUserSource` with owned `badges: BadgeInput[]` and worn IDs in `active: string[]`. By default, active channel badges join global badges and win slot conflicts.
    - Set the optional boolean `complete` to `true` when `active` specifies the entire selection, including global badges, as in [Twitch](../src/lib/server/providers/twitch/index.ts).
    - For `activePaint?: string | null`, supply an owned paint ID, pass `null` to clear the paint or omit the field to inherit the global paint.

## Add paints and previews

`PaintInput` requires `id: string`, `title: string` and `style: PaintStyle`. Supply `count?: number` only for known owner counts. [`PaintStyle`](../src/lib/types/cosmetics.ts) requires `image: string` (CSS background image), `filter: string | null` and `opacity: number | null`. Use `var(--user-color)` for the base color. Validate external URLs, colors and numbers before building CSS, as in [7TV](../src/lib/server/providers/7tv/paint.ts).

Edit `badgeOrder` and `paints` in `src/lib/presets/<client>.json` only for [clients that display these cosmetics](adding-a-preset.md). Leave `src/lib/presets/default.json` unchanged.

## Mark animated cosmetics

`animated` on badges and paints drives the animated/static filter of the picker. Leave it `undefined` when unknown; never guess `false`.

1. Set `animated` from the source whenever it says so, as in [7TV](../src/lib/server/providers/7tv/index.ts) (`frameCount > 1`) and [UChat](../src/lib/server/providers/uchat/index.ts) (separate `animated` and `static` images).
2. Set `animated: false` when the source only serves still images, as in [Twitch](../src/lib/server/providers/twitch/index.ts) and [FrankerFaceZ](../src/lib/server/providers/ffz/index.ts).
3. Only when the source has no flag, list the kind in `detectMotion`, e.g. `detectMotion: ['badge']`. The server then reads the first bytes of each image without a flag, 12 at a time, and remembers the result per URL. Catalogs are stored at once and updated as the images finish. Personal badges are read when someone loads them.

Undeclared kinds are never downloaded, so a missing flag stays unknown. Paints with `style.motion` are always animated and paints without images always static, whether declared or not.

## Mark unpublished cosmetics

Set `unpublished: true` on badges and paints that were never released or were retired, so the published/unpublished filter of the picker can tell them apart. Keep them in the catalog. See [7TV](../src/lib/server/providers/7tv/index.ts) (names and owner counts) and [cyex tv](../src/lib/server/providers/cyextv/index.ts) (owner counts and shop).

## Test

1. Do not add a test that only repeats how a response is mapped. If the provider builds CSS from external values, add it to the unsafe values case in [`providers.test.ts`](../src/lib/server/providers/providers.test.ts).
2. Run `pnpm test`, `pnpm check` and `pnpm lint`.
3. Run `pnpm dev`. Check `/api/providers/<id>` and each item's `active` flag in `/api/users/<login>?fresh=1`. Add `&channel=<login>` for channel cases. `fresh=1` requests a refresh for user and channel data at least 30 seconds old. Catalogs keep their own schedule.
4. Compare **Owned** and **All**. Check the worn cosmetics in `/og/u/<login>.png`, `/og/u/<login>.gif` and `/og/u/<login>.gif?small` (Chatterino).
