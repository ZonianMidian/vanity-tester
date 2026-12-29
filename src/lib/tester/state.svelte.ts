import type {
	ChannelCosmetics,
	ProviderCatalog,
	MotionUpdates,
	UserCosmetics,
	ShareRequest,
	CosmeticRef,
	CustomBadge,
	CustomPaint,
	SharedLook,
	Catalog,
	Badge,
	Paint
} from '#lib/types/cosmetics.ts';
import type { TooltipContent } from '#lib/tools/tooltip.svelte.ts';
import type { Usage } from '#lib/utils/usages.ts';

import {
	withoutChannel,
	applyOverride,
	DEFAULT_COLOR,
	findOverride,
	parseColor,
	cleanName,
	createRef,
	slotKey,
	bySlot
} from '#lib/cosmetics.ts';
import {
	DEFAULT_CUSTOM_TITLE,
	CUSTOM_PROVIDER,
	toCustomBadge,
	toCustomPaint,
	PAINT_BLUR,
	pickCustom,
	blurStyle
} from '#lib/custom.ts';
import { CustomCollection, acknowledged, library } from './custom.svelte';
import { matchesRelease, type Release } from '#lib/utils/releases.ts';
import { matchesFormat, type Format } from '#lib/utils/formats.ts';
import { SvelteMap, SvelteSet } from 'svelte/reactivity';

export interface BadgeSection {
	key: string;
	provider: ProviderCatalog;
	channel: string | null;
	badges: Badge[];
	total: number;
	owned: number;
}

export interface PaintSection {
	key: string;
	provider: ProviderCatalog;
	paints: Paint[];
	total: number;
	owned: number;
}

interface TesterData {
	catalog: Catalog;
	user?: UserCosmetics | null;
	channel?: ChannelCosmetics | null;
	shared?: SharedLook | null;
}

interface TesterPreferences {
	hidden?: Iterable<string>;
	order?: readonly string[];
	format?: Format;
	release?: Release;
	usage?: Usage;
}

const sameColor = (a: string, b: string): boolean => a.toUpperCase() === b.toUpperCase();

export class Tester {
	catalog = $state.raw<Catalog>({ providers: [] });
	user = $state.raw<UserCosmetics | null>(null);
	channel = $state.raw<ChannelCosmetics | null>(null);
	shared = $state.raw<SharedLook | null>(null);
	custom = $state.raw<CustomCollection>(library);
	customName = $state(DEFAULT_CUSTOM_TITLE);
	/** Blur shared custom images until the visitor accepts the warning */
	veiled = $state(false);

	name = $state('');
	color = $state(DEFAULT_COLOR);
	query = $state('');
	format = $state<Format>('all');
	release = $state<Release>('all');
	usage = $state<Usage>('owned');
	everything = $state(false);
	overrides = $state(true);

	readonly hidden = new SvelteSet<string>();
	order = $state.raw<readonly string[]>([]);

	#worn = new SvelteMap<string, Badge>();
	#order = $state.raw<string[]>([]);

	#paints = $state.raw<Paint[]>([]);

	constructor(
		data: TesterData,
		previous?: Tester,
		{
			hidden = [],
			order = [],
			format = 'all',
			release = 'all',
			usage = 'owned'
		}: TesterPreferences = {}
	) {
		this.order = order;
		this.format = format;
		this.release = release;
		this.usage = usage;
		this.load(data);
		if (previous?.context === this.context) this.#copy(previous);
		else this.#hide(hidden);
	}

	readonly context = $derived(
		[this.user?.user.id, this.channel?.channel.id, this.shared?.id].join('/')
	);

	readonly showsEverything = $derived(this.everything || !this.user);

	/** The full catalog of a loaded user marks what they own */
	readonly marksOwned = $derived(this.everything && !!this.user);

	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	readonly #owned = $derived(new Set(this.user?.owned));

	readonly providers = $derived.by(() => {
		const rank = (id: string) => {
			const index = this.order.indexOf(id);
			return index === -1 ? this.order.length : index;
		};
		return this.catalog.providers.toSorted((a, b) => rank(a.id) - rank(b.id));
	});

	readonly customOrder = $derived(
		this.providers.some(({ id }, index) => this.catalog.providers[index].id !== id)
	);

	readonly customBadges = $derived(this.custom.badges.map(toCustomBadge));

	readonly customPaints = $derived(
		this.custom.paints.map((custom) => {
			const paint = toCustomPaint(custom);
			return this.veiled ? { ...paint, style: blurStyle(paint.style, PAINT_BLUR) } : paint;
		})
	);

	readonly #naturally = $derived(
		bySlot([
			{ id: CUSTOM_PROVIDER, slots: this.customBadges.map(({ slot }) => slot) },
			...this.providers
		])
	);

	readonly worn = $derived.by((): Badge[] => {
		const rank = (key: string) => {
			const custom = this.#order.indexOf(key);
			return custom === -1 ? this.#order.length : custom;
		};

		return [...this.#worn.entries()]
			.filter(([, badge]) => !this.hidden.has(badge.provider))
			.sort(([a, first], [b, second]) => rank(a) - rank(b) || this.#naturally(first, second))
			.map(([, badge]) => badge);
	});

	readonly badges = $derived(this.worn.map((badge) => this.display(badge)));

	readonly paints = $derived.by(() => {
		const rank = (paint: Paint) => this.providers.findIndex(({ id }) => id === paint.provider);
		return this.#paints
			.filter(({ provider }) => !this.hidden.has(provider))
			.map((paint) => this.customPaints.find(({ ref }) => ref === paint.ref) ?? paint)
			.toSorted((a, b) => rank(a) - rank(b));
	});

	readonly paint = $derived(this.paints.at(0) ?? null);

	readonly #original = $derived.by(() => {
		const active = this.user?.active ?? [];
		const paints = this.#allPaints();

		return {
			color: this.user?.user.color ?? DEFAULT_COLOR,
			badges: this.#allBadges().filter((badge) => active.includes(badge.ref)),
			paints: active.flatMap((ref) => paints.find((paint) => paint.ref === ref) ?? [])
		};
	});

	readonly canReset = $derived.by(() => {
		const { color, badges, paints } = this.#original;
		const worn: Record<string, string> = Object.fromEntries(
			badges.map((badge) => [slotKey(badge), badge.ref])
		);
		const refs = (list: Paint[]) => list.map(({ ref }) => ref).join();

		return (
			!sameColor(this.color, color) ||
			this.#order.length > 0 ||
			Object.keys(worn).length !== this.#worn.size ||
			[...this.#worn].some(([key, badge]) => worn[key] !== badge.ref) ||
			refs(paints) !== refs(this.#paints)
		);
	});

	readonly canClear = $derived(
		this.#worn.size > 0 || this.#paints.length > 0 || !sameColor(this.color, DEFAULT_COLOR)
	);

	readonly blank = $derived(
		!this.name && !this.badges.length && !this.paint && sameColor(this.color, DEFAULT_COLOR)
	);

	#motion = new SvelteMap<Badge | Paint, boolean>();

	followMotion(...groups: (MotionUpdates | undefined)[]): () => void {
		let active = true;
		for (const group of groups) {
			for (const [item, result] of group ?? []) {
				void result.then((animated) => {
					if (active && animated !== undefined) this.#motion.set(item, animated);
				});
			}
		}
		return () => {
			active = false;
		};
	}

	/** Only the view of what the user owns can be reduced to what is being worn */
	readonly onlyWorn = $derived(this.usage === 'worn' && !this.showsEverything);

	readonly filtered = $derived(this.format !== 'all' || this.release !== 'all' || this.onlyWorn);

	readonly #matches = $derived.by(() => {
		const query = this.query.trim().toLowerCase();
		const { format, release, onlyWorn } = this;
		const found = this.providers
			.filter(({ id, name }) => [id, name.toLowerCase()].some((text) => text.includes(query)))
			.map(({ id }) => id);
		return (item: Badge | Paint) =>
			(item.title.toLowerCase().includes(query) || found.includes(item.provider)) &&
			matchesRelease(item, release) &&
			(!onlyWorn || ('slot' in item ? this.isWorn(item) : this.paint?.ref === item.ref)) &&
			(format === 'all' ||
				matchesFormat({ animated: item.animated ?? this.#motion.get(item) }, format));
	});

	readonly customBadgesFound = $derived(this.customBadges.filter(this.#matches));

	readonly customPaintsFound = $derived(this.customPaints.filter(this.#matches));

	readonly badgeSections = $derived.by((): BadgeSection[] => {
		const personal = this.user?.badges ?? [];
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const inChannel = new Set(this.channel?.badges.map(({ ref }) => withoutChannel(ref)));
		const sections: BadgeSection[] = [];

		const add = (provider: ProviderCatalog, channel: string | null, all: Badge[]) => {
			const owned = all.filter((badge) => this.#owned.has(badge.ref));
			const badges = (this.showsEverything ? all : owned).filter(this.#matches);

			if (badges.length) {
				sections.push({
					key: channel ? `${provider.id}@${channel}` : provider.id,
					provider,
					channel,
					badges,
					total: all.length,
					owned: owned.length
				});
			}
		};

		for (const provider of this.providers) {
			if (this.hidden.has(provider.id)) continue;

			const own = personal.filter((badge) => badge.provider === provider.id);
			add(
				provider,
				null,
				[...own.filter((badge) => !badge.channel), ...provider.badges].filter(
					(badge) => !inChannel.has(badge.ref)
				)
			);

			if (this.channel) {
				const listed = this.channel.badges.filter(
					(badge) => badge.provider === provider.id
				);
				add(provider, this.channel.channel.name, [
					...own.filter((badge) => badge.channel),
					...listed
				]);
			}
		}

		return sections;
	});

	readonly paintSections = $derived.by((): PaintSection[] =>
		this.providers.flatMap((provider) => {
			if (this.hidden.has(provider.id)) return [];

			const personal = (this.user?.paints ?? []).filter(
				(paint) => paint.provider === provider.id
			);
			const all = [...personal, ...provider.paints];
			const owned = all.filter((paint) => this.#owned.has(paint.ref));
			const paints = (this.showsEverything ? all : owned).filter(this.#matches);

			return paints.length
				? [{ key: provider.id, provider, paints, total: all.length, owned: owned.length }]
				: [];
		})
	);

	readonly overridden = $derived.by(() =>
		(this.channel?.badges ?? []).flatMap((badge) => {
			const override = findOverride(badge, this.channel);
			return override && !this.hidden.has(override.provider)
				? [{ original: badge, custom: applyOverride(badge, override) }]
				: [];
		})
	);

	readonly failed = $derived(
		this.providers.flatMap((provider) =>
			this.user?.failed.includes(provider.id) ? provider.name : []
		)
	);

	load({ catalog, user = null, channel = null, shared = null }: TesterData): void {
		this.catalog = catalog;
		this.user = user;
		this.channel = channel;
		this.shared = shared;
		this.custom = shared ? new CustomCollection(shared.custom) : library;
		this.veiled = !!shared && this.custom.size > 0 && !acknowledged.has(shared.id);
		this.everything = !!shared;
		this.#order = [];

		if (shared) {
			this.name = shared.name;
			this.color = shared.color;
			const current = this.#badgesByRef();
			this.#wear(
				shared.badges.map((badge) =>
					this.#restore(badge, current.get(badge.ref), shared.overrides)
				)
			);
			this.#order = shared.badges.map(slotKey);
			this.#paints = shared.paint ? [this.#findPaint(shared.paint)] : [];
			this.overrides = shared.overrides || !shared.channel;
		} else {
			this.name = user?.user.name ?? '';
			this.reset();
		}
	}

	reset(): void {
		const { color, badges, paints } = this.#original;

		this.color = color;
		this.#order = [];
		this.#wear(badges);
		this.#paints = paints;
	}

	clear(): void {
		this.color = DEFAULT_COLOR;
		this.#order = [];
		this.#worn.clear();
		this.#paints = [];
	}

	display(badge: Badge): Badge {
		if (!this.overrides) return badge;

		const override = findOverride(badge, this.channel);
		return applyOverride(
			badge,
			override && !this.hidden.has(override.provider) ? override : null
		);
	}

	describe(badge: Badge): TooltipContent {
		const { title, description, image, color, count } = this.display(badge);
		const provider = this.#providerName(badge.provider);
		const channel = badge.channel && (this.channel?.channel.name ?? badge.channel);

		return {
			title,
			description,
			image,
			color,
			count,
			note: provider,
			channel: channel || undefined,
			custom: badge.provider === CUSTOM_PROVIDER
		};
	}

	describeWorn(badge: Badge): TooltipContent {
		const content = this.describe(badge);
		return { ...content, title: this.user?.titles?.[badge.ref] ?? content.title };
	}

	describePaint({ title, description, provider, count }: Paint): TooltipContent {
		return {
			title,
			description,
			count,
			note: this.#providerName(provider),
			custom: provider === CUSTOM_PROVIDER
		};
	}

	owns({ ref }: Badge | Paint): boolean {
		return this.#owned.has(ref);
	}

	isWorn(badge: Badge): boolean {
		return this.#worn.get(slotKey(badge))?.ref === badge.ref;
	}

	toggleBadge(badge: Badge): void {
		if (this.isWorn(badge)) this.#worn.delete(slotKey(badge));
		else this.#worn.set(slotKey(badge), badge);
	}

	removeBadge(badge: Pick<Badge, 'provider' | 'slot'>): void {
		this.#worn.delete(slotKey(badge));
	}

	moveBadge(from: number, to: number): void {
		const keys = this.badges.map(slotKey);
		if (!keys[from] || !keys[to] || from === to) return;

		const [moved] = keys.splice(from, 1);
		keys.splice(to, 0, moved);
		const natural = this.badges.toSorted(this.#naturally).map(slotKey);
		this.#order = keys.join() === natural.join() ? [] : keys;
	}

	isVeiled(badge: Badge): boolean {
		return this.veiled && badge.provider === CUSTOM_PROVIDER;
	}

	unveil(): void {
		if (this.shared) acknowledged.add(this.shared.id);
		this.veiled = false;
	}

	saveCustomBadge(custom: CustomBadge): void {
		this.custom.saveBadge(custom);

		const badge = toCustomBadge(custom);
		if (this.#worn.has(slotKey(badge))) this.#worn.set(slotKey(badge), badge);
	}

	saveCustomPaint(custom: CustomPaint): void {
		this.custom.savePaint(custom);

		const paint = toCustomPaint(custom);
		this.#paints = this.#paints.map((worn) => (worn.ref === paint.ref ? paint : worn));
	}

	removeCustom(kind: 'badges' | 'paints', id: string): void {
		this.custom.remove(kind, id);

		if (kind === 'badges') this.#worn.delete(slotKey({ provider: CUSTOM_PROVIDER, slot: id }));
		else
			this.#paints = this.#paints.filter(
				(paint) => paint.ref !== createRef(CUSTOM_PROVIDER, id)
			);
	}

	togglePaint(paint: Paint): void {
		this.#paints = this.paint?.ref === paint.ref ? [] : [paint];
	}

	toggleProvider(id: string): void {
		if (!this.hidden.delete(id)) this.hidden.add(id);
	}

	moveProvider(from: number, to: number): readonly string[] {
		const ids = this.providers.map(({ id }) => id);
		if (!ids[from] || !ids[to] || from === to) return this.order;

		ids.splice(to, 0, ...ids.splice(from, 1));
		this.order = ids;
		if (!this.customOrder) this.order = [];
		return this.order;
	}

	setName(value: string): void {
		this.name = cleanName(value);
	}

	setColor(value: string | null): void {
		this.color = parseColor(value) ?? this.user?.user.color ?? DEFAULT_COLOR;
	}

	/** The custom badges and paint this look wears */
	readonly activeCustom = $derived(
		pickCustom(this.custom.toJSON(), [
			...this.badges.map(({ ref }) => ref),
			...(this.paint ? [this.paint.ref] : [])
		])
	);

	/** How many custom items exist that this look doesn't wear */
	readonly inactiveCustom = $derived(
		this.custom.size - this.activeCustom.badges.length - this.activeCustom.paints.length
	);

	/** Links carry only the custom items in use unless `inactive` asks for all of them */
	toShare({ inactive = false }: { inactive?: boolean } = {}): ShareRequest {
		const refs: CosmeticRef[] = this.badges.map((badge) => badge.ref);

		return {
			name: this.name,
			user: this.user && `id:${this.user.user.id}`,
			channel: this.channel && `id:${this.channel.channel.id}`,
			color: this.color,
			badges: refs,
			paint: this.paint?.ref ?? null,
			overrides: this.overrides,
			custom: inactive ? this.custom.toJSON() : this.activeCustom
		};
	}

	#copy(previous: Tester): void {
		this.custom = previous.custom;
		this.veiled = previous.veiled;
		this.name = previous.name;
		this.color = previous.color;
		this.query = previous.query;
		this.everything = previous.everything;
		this.overrides = previous.overrides;
		for (const id of previous.hidden) this.hidden.add(id);

		const badges = this.#badgesByRef();
		this.#wear([...previous.#worn.values()].map((badge) => badges.get(badge.ref) ?? badge));
		this.#order = previous.#order;
		this.#paints = previous.#paints.map((paint) => this.#findPaint(paint));
	}

	#hide(ids: Iterable<string>): void {
		const { badges = [], paint = null } = this.shared ?? {};
		const used = [...badges, ...(paint ? [paint] : [])].map(({ provider }) => provider);

		for (const id of ids) {
			const exists = this.providers.some((provider) => provider.id === id);
			if (exists && !used.includes(id)) this.hidden.add(id);
		}
	}

	#providerName(id: string): string {
		if (id === CUSTOM_PROVIDER) return this.customName;
		return this.catalog.providers.find((provider) => provider.id === id)?.name ?? id;
	}

	#restore(badge: Badge, current: Badge | undefined, overrides: boolean): Badge {
		if (!current) return badge;

		const replaced = overrides && badge.image !== current.image;
		return replaced && !findOverride(current, this.channel) ? badge : current;
	}

	#findPaint(paint: Paint): Paint {
		return this.#allPaints().find(({ ref }) => ref === paint.ref) ?? paint;
	}

	#badgesByRef(): Map<CosmeticRef, Badge> {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		return new Map(this.#allBadges().map((badge) => [badge.ref, badge]));
	}

	#wear(badges: Badge[]): void {
		this.#worn.clear();
		for (const badge of badges) this.#worn.set(slotKey(badge), badge);
	}

	#allBadges(): Badge[] {
		return [
			...this.customBadges,
			...this.catalog.providers.flatMap((provider) => provider.badges),
			...(this.channel?.badges ?? []),
			...(this.user?.badges ?? [])
		];
	}

	#allPaints(): Paint[] {
		return [
			...this.customPaints,
			...this.catalog.providers.flatMap((provider) => provider.paints),
			...(this.user?.paints ?? [])
		];
	}
}
