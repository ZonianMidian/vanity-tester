<script lang="ts">
	import type { CustomBadge } from '#lib/types/cosmetics.ts';
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import {
		MAX_DESCRIPTION_LENGTH,
		DEFAULT_CUSTOM_TITLE,
		MAX_TITLE_LENGTH,
		createCustomId,
		MAX_URL_LENGTH,
		parseImageUrl,
		badgeImage,
		cleanText
	} from '#lib/custom.ts';
	import { LoaderCircle, PencilRuler, AlignLeft, ImageOff, Link, Type, X } from '@lucide/svelte';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { UploadSession } from '#lib/tester/uploads.svelte.ts';
	import { DEFAULT_NAME, paintCss } from '#lib/cosmetics.ts';
	import { library } from '#lib/tester/custom.svelte.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { debounce } from '#lib/utils/debounce.ts';
	import { track } from '#lib/tools/analytics.ts';
	import { _ } from 'svelte-i18n';

	import ImageUpload from '#lib/components/custom/ImageUpload.svelte';
	import BadgeImage from '#lib/components/BadgeImage.svelte';
	import TextField from '#lib/components/TextField.svelte';

	let { tester }: { tester: Tester } = $props();

	const preferences = getPreferences();
	const uploads = new UploadSession();

	let dialog = $state<HTMLDialogElement>();
	let editing = $state<string | null>(null);
	let saved = false;
	let url = $state('');
	let title = $state('');
	let description = $state('');
	let source = $state<string | null>(null);
	let status = $state<'idle' | 'loading' | 'ready' | 'broken'>('idle');
	const id = $props.id();
	const urlErrorId = `${id}-url-error`;
	const brokenErrorId = `${id}-broken-error`;

	const image = $derived(source && badgeImage(source));
	const typed = $derived(url.trim().length > 0);
	const invalid = $derived(typed && !parseImageUrl(url));
	const previewTitle = $derived(cleanText(title, MAX_TITLE_LENGTH) || DEFAULT_CUSTOM_TITLE);

	const showSource = debounce((value: string) => (source = parseImageUrl(value)), 400);

	export function open(badge?: CustomBadge) {
		editing = badge?.id ?? null;
		saved = false;
		url = badge?.url ?? '';
		title = badge?.title ?? '';
		description = badge?.description ?? '';
		source = badge ? badge.url : null;
		dialog?.showModal();
	}

	$effect(() => {
		if (!image) {
			status = 'idle';
			return;
		}

		status = 'loading';
		const probe = new Image();
		probe.onload = () => (status = 'ready');
		probe.onerror = () => (status = 'broken');
		probe.src = image;

		return () => {
			probe.onload = probe.onerror = null;
		};
	});

	function useImage(value: string) {
		showSource.cancel();
		url = value;
		source = value || null;
	}

	function handleClose() {
		showSource.cancel();
		uploads.close(saved, tester.custom, library);
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		const parsed = parseImageUrl(url);
		if (!parsed || status !== 'ready' || parsed !== source) return;

		tester.saveCustomBadge({
			id: editing ?? createCustomId(),
			title: cleanText(title, MAX_TITLE_LENGTH),
			description: cleanText(description, MAX_DESCRIPTION_LENGTH),
			url: parsed
		});
		if (!editing) track('custom', { kind: 'badge' });
		saved = true;
		dialog?.close();
	}
</script>

<dialog
	bind:this={dialog}
	class="modal modal-bottom sm:modal-middle"
	aria-labelledby="badge-dialog-title"
	onclose={handleClose}
>
	<form class="modal-box bg-base-200 space-y-4 p-5" onsubmit={save}>
		<div class="flex items-center justify-between gap-2">
			<h2 id="badge-dialog-title" class="flex items-center gap-2.5 text-xl font-semibold">
				<span class="bg-mauve/15 text-ink-mauve rounded-full p-1.5" aria-hidden="true">
					<PencilRuler class="h-4 w-4" />
				</span>
				{$_(editing ? 'custom.edit_badge' : 'custom.create_badge')}
			</h2>
			<button
				type="button"
				class="btn btn-ghost btn-sm btn-circle"
				aria-label={$_('common.close')}
				{@attach tooltip(() => ({ title: $_('common.close') }))}
				onclick={() => dialog?.close()}
			>
				<X class="h-4 w-4" aria-hidden="true" />
			</button>
		</div>

		<div class="space-y-2">
			<TextField
				clearOnEscape={false}
				class="w-full"
				type="url"
				icon={Link}
				label={$_('custom.image_url')}
				clearLabel={$_('common.clear')}
				maxlength={MAX_URL_LENGTH}
				required
				aria-invalid={invalid || status === 'broken' || undefined}
				aria-describedby={invalid
					? urlErrorId
					: status === 'broken'
						? brokenErrorId
						: undefined}
				bind:value={url}
				oninput={(e) => showSource(e.currentTarget.value)}
				onchange={() => showSource.flush()}
				onclear={() => (showSource.cancel(), (source = null))}
			/>
			{#if invalid}
				<p id={urlErrorId} role="alert" class="text-ink-error text-xs">
					{$_('custom.invalid_url')}
				</p>
			{/if}
			<ImageUpload {uploads} kind="badge" {url} target={() => useImage} />
		</div>

		<TextField
			clearOnEscape={false}
			class="w-full"
			icon={Type}
			label={$_('custom.title_label')}
			clearLabel={$_('common.clear')}
			maxlength={MAX_TITLE_LENGTH}
			bind:value={title}
		/>

		<TextField
			clearOnEscape={false}
			class="w-full"
			icon={AlignLeft}
			label={$_('custom.description_label')}
			clearLabel={$_('common.clear')}
			maxlength={MAX_DESCRIPTION_LENGTH}
			bind:value={description}
		/>

		<div class="bg-base-100 rounded-box space-y-3 p-4">
			<div class="flex items-center justify-between gap-2">
				<span class="text-muted text-sm font-semibold">
					{$_('chat.title')}
				</span>
				{#if status === 'loading'}
					<span role="status" class="text-muted flex items-center gap-1.5 text-xs">
						<LoaderCircle
							class="still:animate-none h-3.5 w-3.5 animate-spin"
							aria-hidden="true"
						/>
						{$_('lookup.loading')}
					</span>
				{/if}
			</div>

			<div class="flex flex-wrap items-center gap-3 sm:gap-4">
				<div
					class="bg-base-300 flex w-24 shrink-0 flex-col items-center gap-1 rounded-lg px-2 py-3"
				>
					{#if image}
						<BadgeImage src={image} alt={previewTitle} class="size-16 rounded-xs" />
					{:else}
						<span
							aria-hidden="true"
							class="border-base-content/20 flex size-16 items-center justify-center rounded-lg border-2 border-dashed"
						>
							<ImageOff class="size-3/4 opacity-30" aria-hidden="true" />
						</span>
					{/if}
					<span class="w-full truncate text-center text-sm font-medium">
						{previewTitle}
					</span>
				</div>

				<p
					class="min-w-0 flex-1 basis-36 rounded-lg bg-[#18181B] px-3 py-2 text-[13px] leading-5 text-[#D3D3D9]"
				>
					{#if image}
						<BadgeImage
							src={image}
							alt={previewTitle}
							class="mr-1 inline-flex size-4.5 align-middle"
						/>
					{/if}<span
						class="paint-text inline-block max-w-full align-middle font-bold wrap-anywhere"
						style={paintCss(tester.paint, preferences.nameColor(tester.color, 'dark'))}
					>
						{tester.name || DEFAULT_NAME}
					</span><span class="align-middle">
						: {$_('chat.message', { values: { chat: 'Twitch' } })}
					</span>
				</p>
			</div>

			{#if status === 'broken'}
				<p id={brokenErrorId} role="alert" class="text-ink-error text-xs">
					{$_('custom.broken_image')}
				</p>
			{/if}
		</div>

		<div class="flex justify-end gap-2">
			<button type="button" class="btn btn-ghost" onclick={() => dialog?.close()}>
				{$_('common.cancel')}
			</button>
			<button
				type="submit"
				class="btn btn-primary"
				disabled={status !== 'ready' || parseImageUrl(url) !== source}
			>
				{$_(editing ? 'custom.save' : 'custom.add')}
			</button>
		</div>
	</form>
	<form method="dialog" class="modal-backdrop">
		<button type="submit">{$_('common.close')}</button>
	</form>
</dialog>
