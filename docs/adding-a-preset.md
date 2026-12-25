# Adding a preset

A preset controls which cosmetics **Preview** shows and how it styles a chat message.

Create `src/lib/presets/<id>.json` using the client's badge order, sizes and colors. [`index.ts`](../src/lib/presets/index.ts) bundles each JSON file automatically. The `preset` cookie stores the filename without `.json`. Presets use existing provider data and need no server cache.

## Example

Adapt [`7tv.json`](../src/lib/presets/7tv.json) for a client that displays Twitch and 7TV badges.

```json
{
	"name": "7TV",
	"badgeOrder": ["twitch/staff", "twitch/role", "twitch/subscriber", "twitch/base", "7tv/base"],
	"paints": ["7tv"],
	"channelBadges": false,
	"font": "'Inter Variable', Roobert, sans-serif",
	"fontSize": 13,
	"lineHeight": 20,
	"badgeSize": 18,
	"dark": { "background": "#18181B", "text": "#D3D3D9" },
	"light": { "background": "#FFFFFF", "text": "#3B3B44" }
}
```

## Fields

Only `logo`, `order` and `singleBadge` are optional.

- `name: string` labels the menu entry.
- `logo?: string` maps `/logos/<id>.svg` to `static/logos/<id>.svg`.
- `order?: number` sorts ascending, then by name, with unnumbered presets last. Missing or unknown saved IDs select the first preset. Keep [`default.json`](../src/lib/presets/default.json) first (`order: 0`).
- `badgeOrder: string[]` lists visible slots left to right. `["bttv/pro"]` shows only Pro. `["bttv/pro", "bttv"]` puts Pro first, then all remaining BetterTTV slots in worn order. Explicit slots take precedence. Unmatched provider badges stay hidden. Custom badges always come first.
- `singleBadge?: string[]` lists provider IDs that show one badge per user, the first in `badgeOrder`. List their slots by priority, as in [`twirchat.json`](../src/lib/presets/twirchat.json).
- `paints: string[]` allows provider IDs. Preview uses the first allowed worn paint in provider order. `[]` hides all provider paints. Custom paints always qualify.
- `channelBadges: boolean` controls FFZ image replacements for Twitch moderators and VIPs. Set it to `true` to use the channel's images when FFZ is visible and **FrankerFaceZ badges** is enabled. `false` keeps the Twitch images.
- `font: string` is a CSS font stack. The app bundles Inter. `fontSize` and `lineHeight` accept numbers in pixels or CSS strings such as `"10pt"`. `badgeSize: number` sets both sides in pixels.
- `dark` and `light` each require `background` and `text` as `#RRGGBB` strings.

Look up [provider](adding-a-provider.md) IDs and slots in `/api/providers`. Providers without declared slots use `base`. Add each new provider only to presets for clients that display it. Keep **Default** limited to Twitch, BetterTTV, FrankerFaceZ, FFZ:AP and 7TV.

## Test

1. Run `pnpm test`, `pnpm check` and `pnpm lint`. [`src/lib/presets/presets.test.ts`](../src/lib/presets/presets.test.ts) checks provider and slot references and logo paths. Copy its `arrangeBadges` cases to assert specific ordering.
2. Run `pnpm dev`. Select the preset in **Preview**. Check both themes, supported and hidden slots, paint selection and FFZ images in a channel with custom badges.
