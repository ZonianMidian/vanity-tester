<script lang="ts">
	import type { ProviderInfo, SharedLook } from '#lib/types/cosmetics.ts';
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { deleteDiscarded, discardUploads, unusedUploads } from '#lib/tester/uploads.svelte.ts';
	import { TriangleAlert, PencilRuler, Pencil, Trash } from '@lucide/svelte';
	import { CUSTOM_PROVIDER, customImages, pickCustom } from '#lib/custom.ts';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { library } from '#lib/tester/custom.svelte.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { debounce } from '#lib/utils/debounce.ts';
	import { isDarkMode } from '#lib/tools/theme.ts';
	import { track } from '#lib/tools/analytics.ts';
	import { sortItems } from '#lib/utils/sort.ts';
	import { createRef } from '#lib/cosmetics.ts';
	import { navigating, page } from '$app/state';
	import { locale, _ } from 'svelte-i18n';
	import { onMount } from 'svelte';

	import ConfirmDialog from '#lib/components/custom/ConfirmDialog.svelte';
	import SharedNotice from '#lib/components/custom/SharedNotice.svelte';
	import BadgeDialog from '#lib/components/custom/BadgeDialog.svelte';
	import PaintDialog from '#lib/components/custom/PaintDialog.svelte';
	import PaintFilters from '#lib/components/PaintFilters.svelte';
	import ChatPreview from '#lib/components/ChatPreview.svelte';
	import ShareDialog from '#lib/components/ShareDialog.svelte';
	import LookupForm from '#lib/components/LookupForm.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import BadgeGrid from '#lib/components/BadgeGrid.svelte';
	import PaintGrid from '#lib/components/PaintGrid.svelte';
	import Preview from '#lib/components/Preview.svelte';
	import Toolbar from '#lib/components/Toolbar.svelte';
	import Section from '#lib/components/Section.svelte';

	let {
		tester,
		heading,
		missingChannel = null,
		shared = null
	}: {
		tester: Tester;
		heading: string;
		missingChannel?: string | null;
		shared?: SharedLook | null;
	} = $props();

	const preferences = getPreferences();

	const loading = $derived(navigating.to?.route.id?.startsWith('/(tester)') ?? false);

	let tab = $state<'badges' | 'paints'>('badges');
	let shareDialog = $state<ShareDialog>();
	let badgeDialog = $state<BadgeDialog>();
	let paintDialog = $state<PaintDialog>();
	let confirmDialog = $state<ConfirmDialog>();
	let background = $state<'dark' | 'light'>();
	let previewHeight = $state<number>();
	let statusMessage = $state('');
	let wasLoading = false;
	let lastQuery = '';

	onMount(() => library.restore());

	onMount(() => void deleteDiscarded());

	onMount(() => isDarkMode.subscribe((dark) => (background = dark ? 'dark' : 'light')));

	$effect(() => tester.followMotion(page.data.catalogMotion, page.data.lookMotion));

	$effect(() => {
		tester.customName = $_('custom.section');
	});

	const hasPaints = $derived(
		tester.providers.some((p) => p.paints.length > 0) ||
			(tester.user?.paints.length ?? 0) > 0 ||
			tester.customPaints.length > 0
	);
	const activeTab = $derived(tab === 'paints' && !hasPaints ? 'badges' : tab);
	const searching = $derived(tester.query.trim().length > 0);

	const badgeCount = $derived(
		tester.badgeSections.reduce(
			(sum, section) => sum + section.badges.length,
			tester.customBadgesFound.length
		)
	);
	const paintCount = $derived(
		tester.paintSections.reduce(
			(sum, section) => sum + section.paints.length,
			tester.customPaintsFound.length
		)
	);

	const customFound = $derived(
		activeTab === 'badges' ? tester.customBadgesFound : tester.customPaintsFound
	);

	const activeSectionsCount = $derived(
		(activeTab === 'badges' ? tester.badgeSections.length : tester.paintSections.length) +
			(customFound.length > 0 ? 1 : 0)
	);

	const lookupUser = $derived(tester.user?.user.login ?? shared?.user?.login ?? '');
	const lookupChannel = $derived(
		tester.channel?.channel.login ?? shared?.channel?.login ?? missingChannel ?? ''
	);

	interface Collapsible {
		provider: ProviderInfo;
		channel?: string | null;
	}

	/** Every channel shares the choice */
	const sectionId = ({ provider, channel }: Collapsible): string =>
		channel ? `${provider.id}@` : provider.id;

	const isCollapsed = (section: Collapsible): boolean =>
		preferences.isCollapsed(
			sectionId(section),
			section.provider.order === null && (tester.showsEverything || !tester.filtered)
		);

	const canCollapse = $derived(
		!searching &&
			((customFound.length > 0 && !preferences.isCollapsed(`custom-${activeTab}`)) ||
				(activeTab === 'badges' ? tester.badgeSections : tester.paintSections).some(
					(section) => !isCollapsed(section)
				))
	);

	/** A search keeps every section open */
	function toggleSection(id: string, collapsed: boolean) {
		if (!searching) preferences.collapse(id, !collapsed);
	}

	function sectionTitle(providerName: string, channel: string | null): string {
		return channel ? `${providerName} · ${channel}` : providerName;
	}

	function sectionCounter(
		kind: 'badges' | 'paints',
		owned: number,
		total: number,
		shown: number
	): string {
		if (tester.user && !tester.everything) {
			return $_('section.owned_of_total', { values: { owned, total } });
		}
		return $_(kind === 'badges' ? 'section.count_badges' : 'section.count_paints', {
			values: { count: shown }
		});
	}

	function create() {
		if (activeTab === 'badges') badgeDialog?.open();
		else paintDialog?.open();
	}

	function editCustom(kind: 'badges' | 'paints', id: string) {
		if (kind === 'badges')
			badgeDialog?.open(tester.custom.badges.find((badge) => badge.id === id));
		else paintDialog?.open(tester.custom.paints.find((paint) => paint.id === id));
	}

	function removeCustom(kind: 'badges' | 'paints', id: string, title: string) {
		const all = tester.custom.toJSON();
		const removed = pickCustom(all, [createRef(CUSTOM_PROVIDER, id)]);
		const rest = { ...all, [kind]: all[kind].filter((item) => item.id !== id) };
		const saved = tester.custom === library ? [] : [library];
		const images = unusedUploads(customImages(removed), rest, ...saved);

		confirmDialog?.ask({
			title: $_('custom.delete_confirm', { values: { title } }),
			message: $_(images.length ? 'custom.irreversible_upload' : 'custom.irreversible'),
			action: $_('custom.remove'),
			onconfirm: () => {
				tester.removeCustom(kind, id);
				discardUploads(images);
			}
		});
	}

	const announceSearch = debounce((query: string, count: number, kind: 'badges' | 'paints') => {
		if (!query) {
			statusMessage = '';
			return;
		}
		statusMessage =
			count === 0
				? $_('empty.search_title', { values: { query } })
				: $_(kind === 'badges' ? 'section.count_badges' : 'section.count_paints', {
						values: { count }
					});
	}, 300);

	$effect(() => () => announceSearch.cancel());

	$effect(() => {
		if (loading) {
			wasLoading = true;
			announceSearch.cancel();
			statusMessage = '';
		} else if (wasLoading) {
			wasLoading = false;
			statusMessage = $_('lookup.results', {
				values: {
					heading,
					badges: $_('section.count_badges', { values: { count: badgeCount } }),
					paints: $_('section.count_paints', { values: { count: paintCount } })
				}
			});
		}
	});

	$effect(() => {
		const query = tester.query.trim();
		const count = activeTab === 'badges' ? badgeCount : paintCount;
		if (query === lastQuery) return;
		lastQuery = query;
		if (!loading) announceSearch(query, count, activeTab);
	});

	function showEverything() {
		tester.everything = true;
		track('vanity-mode', { mode: 'all' });
	}
</script>

<h1 class="sr-only">{heading}</h1>

<PaintFilters {tester} />

<div class="container-general">
	<div class="page-panel space-y-6">
		<LookupForm user={lookupUser} channel={lookupChannel} />

		<p class="sr-only" role="status" aria-live="polite" aria-atomic="true">
			{statusMessage}
		</p>

		<div
			class="space-y-6 transition-opacity aria-busy:opacity-90 aria-busy:delay-200"
			inert={loading}
			aria-busy={loading}
			style:--preview-height={previewHeight ? `${previewHeight}px` : undefined}
		>
			{#if missingChannel}
				<div
					role="alert"
					class="animate-reveal alert alert-warning alert-soft text-base-content"
				>
					<TriangleAlert class="text-ink-warning h-5 w-5 shrink-0" aria-hidden="true" />
					<span>
						{$_('notice.missing_channel', { values: { channel: missingChannel } })}
					</span>
				</div>
			{/if}

			{#if tester.failed.length > 0}
				<div
					role="status"
					class="animate-reveal alert alert-warning alert-soft text-base-content"
				>
					<TriangleAlert class="text-ink-warning h-5 w-5 shrink-0" aria-hidden="true" />
					<span>
						{$_('notice.failed_providers', {
							values: { providers: tester.failed.join(', ') }
						})}
					</span>
				</div>
			{/if}

			<Preview {tester} theme={background} bind:height={previewHeight} />

			<ChatPreview {tester} bind:background />

			<Toolbar
				{tester}
				tab={activeTab}
				onTabChange={(next) => (tab = next)}
				{hasPaints}
				{badgeCount}
				{paintCount}
				onShare={() => shareDialog?.open()}
				onCreate={create}
				onCollapse={canCollapse ? () => preferences.collapseAll() : null}
			/>

			{#if activeSectionsCount > 0}
				<div class="space-y-4">
					{#if customFound.length > 0}
						{const id = $derived(`custom-${activeTab}`)}
						{const collapsed = $derived(preferences.isCollapsed(id))}
						<Section
							icon={PencilRuler}
							iconClass="text-ink-mauve"
							title={$_('custom.section')}
							counter={$_(
								activeTab === 'badges'
									? 'section.count_badges'
									: 'section.count_paints',
								{ values: { count: customFound.length } }
							)}
							open={searching || !collapsed}
							onToggle={() => toggleSection(id, collapsed)}
						>
							{#if activeTab === 'badges'}
								<BadgeGrid
									badges={sortItems(
										tester.customBadgesFound,
										preferences.sort,
										$locale
									)}
									{tester}
								>
									{#snippet actions(badge)}
										{@render controls('badges', badge.id, badge.title)}
									{/snippet}
								</BadgeGrid>
							{:else}
								<PaintGrid
									paints={sortItems(
										tester.customPaintsFound,
										preferences.sort,
										$locale
									)}
									{tester}
								>
									{#snippet actions(paint)}
										{@render controls('paints', paint.id, paint.title)}
									{/snippet}
								</PaintGrid>
							{/if}
						</Section>
					{/if}

					{#if activeTab === 'badges'}
						{#each tester.badgeSections as section (section.key)}
							<Section
								logo={section.provider.logo}
								title={sectionTitle(section.provider.name, section.channel)}
								counter={sectionCounter(
									'badges',
									section.owned,
									section.total,
									section.badges.length
								)}
								open={searching || !isCollapsed(section)}
								onToggle={() =>
									toggleSection(sectionId(section), isCollapsed(section))}
							>
								<BadgeGrid
									badges={sortItems(section.badges, preferences.sort, $locale)}
									{tester}
								/>
							</Section>
						{/each}
					{:else}
						{#each tester.paintSections as section (section.key)}
							<Section
								logo={section.provider.logo}
								title={section.provider.name}
								counter={sectionCounter(
									'paints',
									section.owned,
									section.total,
									section.paints.length
								)}
								open={searching || !isCollapsed(section)}
								onToggle={() =>
									toggleSection(sectionId(section), isCollapsed(section))}
							>
								<PaintGrid
									paints={sortItems(section.paints, preferences.sort, $locale)}
									{tester}
								/>
							</Section>
						{/each}
					{/if}
				</div>
			{:else}
				<EmptyState
					{tester}
					tab={activeTab}
					onShowProviders={() => preferences.showProviders(tester, true)}
					onShowOwned={() => preferences.chooseUsage(tester, 'owned')}
					onShowEverything={showEverything}
				/>
			{/if}
		</div>
	</div>
</div>

<ShareDialog bind:this={shareDialog} {tester} />
<BadgeDialog bind:this={badgeDialog} {tester} />
<PaintDialog bind:this={paintDialog} {tester} />
<ConfirmDialog bind:this={confirmDialog} />
<SharedNotice {tester} />

{#snippet controls(kind: 'badges' | 'paints', id: string, title: string)}
	<button
		type="button"
		class="btn btn-xs btn-square btn-surface press hover:text-ink-accent"
		aria-label={$_('custom.edit', { values: { title } })}
		{@attach tooltip(() => ({ title: $_('custom.edit', { values: { title } }) }))}
		onclick={() => editCustom(kind, id)}
	>
		<Pencil class="size-4" aria-hidden="true" />
	</button>
	<button
		type="button"
		class="btn btn-xs btn-square btn-surface press hover:text-ink-error"
		aria-label={$_('custom.delete', { values: { title } })}
		{@attach tooltip(() => ({ title: $_('custom.delete', { values: { title } }) }))}
		onclick={() => removeCustom(kind, id, title)}
	>
		<Trash class="size-4" aria-hidden="true" />
	</button>
{/snippet}
