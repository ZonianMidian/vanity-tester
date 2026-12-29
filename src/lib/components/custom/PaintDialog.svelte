<script lang="ts">
	import type { CustomPaintDesign, CustomPaint } from '#lib/types/cosmetics.ts';
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import {
		MAX_TITLE_LENGTH,
		createCustomId,
		writePaintCode,
		readPaintCode,
		toCustomPaint,
		toPackedColor,
		createDesign,
		createShadow,
		createLayer,
		MAX_SHADOWS,
		MAX_LAYERS,
		readDesign,
		cleanText
	} from '#lib/custom.ts';
	import {
		ClipboardPaste,
		PencilRuler,
		Trash,
		Check,
		Code,
		Copy,
		Plus,
		Type,
		X
	} from '@lucide/svelte';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { UploadSession } from '#lib/tester/uploads.svelte.ts';
	import { DEFAULT_NAME, paintCss } from '#lib/cosmetics.ts';
	import { library } from '#lib/tester/custom.svelte.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { track } from '#lib/tools/analytics.ts';
	import { _ } from 'svelte-i18n';

	import LayerEditor from '#lib/components/custom/LayerEditor.svelte';
	import ColorField from '#lib/components/custom/ColorField.svelte';
	import Slider from '#lib/components/custom/Slider.svelte';
	import TextField from '#lib/components/TextField.svelte';

	const UNNAMED = /^(untitled|unnamed) paint$/i;
	const chats = [
		{ theme: 'dark', background: '#18181B', text: '#D3D3D9' },
		{ theme: 'light', background: '#FFFFFF', text: '#3B3B44' }
	] as const;

	let { tester }: { tester: Tester } = $props();

	const preferences = getPreferences();
	const uploads = new UploadSession();

	let dialog = $state<HTMLDialogElement>();
	let editing = $state<string | null>(null);
	let saved = false;
	let title = $state('');
	let design = $state<CustomPaintDesign>(createDesign());
	let code = $state<string | null>(null);
	let codeError = $state<string | null>(null);
	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;
	const codeErrorId = $props.id();

	const name = $derived(tester.name || DEFAULT_NAME);
	const paint = $derived(
		toCustomPaint({
			id: 'preview',
			title,
			design: $state.snapshot(design) as CustomPaintDesign
		})
	);

	export function open(custom?: CustomPaint) {
		editing = custom?.id ?? null;
		saved = false;
		title = custom?.title ?? '';
		design = structuredClone(custom?.design ?? createDesign());
		code = null;
		codeError = null;
		copied = false;
		dialog?.showModal();
	}

	function current(): CustomPaint {
		return {
			id: editing ?? createCustomId(),
			title: cleanText(title, MAX_TITLE_LENGTH),
			design: readDesign($state.snapshot(design))
		};
	}

	function moveLayer(from: number, to: number) {
		const layers = [...design.gradients];
		layers.splice(to, 0, ...layers.splice(from, 1));
		design.gradients = layers;
	}

	function apply(text: string): boolean {
		const imported = readPaintCode(text);
		if (!imported) {
			codeError = $_('custom.code_invalid');
			return false;
		}

		design = imported.design;
		if (imported.title && !UNNAMED.test(imported.title)) title = imported.title;
		codeError = null;
		return true;
	}

	async function exportCode() {
		const text = writePaintCode(current());
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
			if (copyTimer) clearTimeout(copyTimer);
			copyTimer = setTimeout(() => (copied = false), 2000);
		} catch {
			code = text;
		}
	}

	async function importCode() {
		try {
			if (apply(await navigator.clipboard.readText())) code = null;
		} catch {
			code = '';
		}
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		tester.saveCustomPaint(current());
		if (!editing) track('custom', { kind: 'paint' });
		saved = true;
		dialog?.close();
	}

	$effect(() => () => {
		if (copyTimer) clearTimeout(copyTimer);
	});
</script>

{#snippet details(scope: 'desktop' | 'mobile')}
	{const errorId = $derived(`${codeErrorId}-${scope}`)}
	<TextField
		clearOnEscape={false}
		class="w-full"
		icon={Type}
		label={$_('custom.title_label')}
		clearLabel={$_('common.clear')}
		maxlength={MAX_TITLE_LENGTH}
		bind:value={title}
	/>

	<div class="space-y-2">
		<div class="flex flex-wrap gap-2">
			<button
				type="button"
				class="btn btn-sm press gap-1.5 font-normal {copied
					? 'btn-success'
					: 'btn-surface'}"
				onclick={exportCode}
			>
				{#if copied}
					<Check class="animate-pop h-4 w-4" aria-hidden="true" />
					{$_('share.copied')}
				{:else}
					<Copy class="h-4 w-4" aria-hidden="true" />
					{$_('custom.export')}
				{/if}
			</button>
			<button
				type="button"
				class="btn btn-sm btn-surface gap-1.5 font-normal"
				onclick={importCode}
			>
				<ClipboardPaste class="h-4 w-4" aria-hidden="true" />
				{$_('custom.import')}
			</button>
			<button
				type="button"
				class="btn btn-sm btn-ghost hover:bg-base-content/10 gap-1.5 font-normal hover:border-transparent"
				aria-expanded={code !== null}
				onclick={() => {
					code = code === null ? writePaintCode(current()) : null;
					codeError = null;
				}}
			>
				<Code class="h-4 w-4" aria-hidden="true" />
				{$_('custom.code')}
			</button>
		</div>

		{#if code !== null}
			<textarea
				class="textarea btn-surface h-40 w-full font-mono text-xs"
				spellcheck="false"
				aria-label={$_('custom.code')}
				aria-invalid={codeError ? true : undefined}
				aria-describedby={codeError ? errorId : undefined}
				bind:value={code}
				oninput={() => (codeError = null)}></textarea>
			<button
				type="button"
				class="btn btn-sm btn-primary"
				disabled={!code.trim()}
				onclick={() => apply(code ?? '')}
			>
				{$_('custom.apply')}
			</button>
		{/if}

		{#if codeError}
			<p id={errorId} role="alert" class="text-ink-error text-xs">{codeError}</p>
		{/if}
	</div>
{/snippet}

<dialog
	bind:this={dialog}
	class="modal modal-bottom sm:modal-middle"
	aria-labelledby="paint-dialog-title"
	onclose={() => uploads.close(saved, tester.custom, library)}
>
	<form
		class="modal-box bg-base-200 flex h-[92dvh] max-h-none w-full flex-col overflow-hidden p-0 sm:h-[88vh] sm:max-w-3xl lg:max-w-5xl"
		onsubmit={save}
	>
		<div class="flex shrink-0 items-center justify-between gap-2 p-4 pb-3 sm:px-5">
			<h2 id="paint-dialog-title" class="flex items-center gap-2.5 text-xl font-semibold">
				<span class="bg-mauve/15 text-ink-mauve rounded-full p-1.5" aria-hidden="true">
					<PencilRuler class="h-4 w-4" />
				</span>
				{$_(editing ? 'custom.edit_paint' : 'custom.create_paint')}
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

		<div class="flex min-h-0 flex-1 flex-col lg:flex-row">
			<div class="shrink-0 space-y-4 px-4 pb-3 sm:px-5 lg:w-[42%] lg:overflow-y-auto lg:pb-5">
				<section
					class="bg-base-100 rounded-box overflow-hidden"
					aria-label={$_('chat.title')}
				>
					<div class="flex min-h-20 items-center justify-center px-4 py-4 lg:min-h-32">
						<span
							class="paint-text inline-block max-w-full truncate px-1 text-3xl font-extrabold lg:text-5xl"
							style={paintCss(paint, tester.color)}
						>
							{name}
						</span>
					</div>
					<div class="grid grid-cols-2 text-[13px] leading-5">
						{#each chats as chat (chat.background)}
							<p
								class="truncate px-3 py-2"
								style:background-color={chat.background}
								style:color={chat.text}
							>
								<span
									class="paint-text inline-block align-middle font-bold"
									style={paintCss(
										paint,
										preferences.nameColor(tester.color, chat.theme)
									)}
								>
									{name}
								</span><span class="align-middle">
									: {$_('chat.message', { values: { chat: 'Twitch' } })}
								</span>
							</p>
						{/each}
					</div>
				</section>

				<div
					class="rounded-box hidden h-14 bg-size-[100%_100%] lg:block"
					style={paintCss(paint, tester.color)}
					aria-hidden="true"
				></div>

				<div class="hidden space-y-4 lg:block">{@render details('desktop')}</div>
			</div>

			<div
				class="border-base-content/10 min-h-0 flex-1 space-y-6 overflow-y-auto border-t px-4 py-4 sm:px-5 lg:border-t-0 lg:border-l"
			>
				<div class="space-y-4 lg:hidden">{@render details('mobile')}</div>
				<span class="sr-only" aria-live="polite">{copied ? $_('share.copied') : ''}</span>

				<section class="space-y-3" aria-labelledby="paint-base-color">
					<div class="flex items-center justify-between gap-3">
						<h3 id="paint-base-color" class="font-semibold">
							{$_('custom.base_color')}
						</h3>
						<input
							type="checkbox"
							class="toggle toggle-sm toggle-primary"
							aria-label={$_('custom.base_color')}
							checked={design.color !== null}
							onchange={(e) =>
								(design.color = e.currentTarget.checked
									? toPackedColor(tester.color)
									: null)}
						/>
					</div>
					{#if design.color !== null}
						<ColorField
							label={$_('custom.base_color')}
							color={design.color}
							onchange={(color) => (design.color = color)}
						/>
					{/if}
					<p class="text-muted text-xs">{$_('custom.base_color_hint')}</p>
				</section>

				<section class="space-y-3" aria-labelledby="paint-layers">
					<div>
						<h3 id="paint-layers" class="font-semibold">{$_('custom.layers')}</h3>
						<p class="text-muted text-xs">{$_('custom.layers_hint')}</p>
					</div>
					{#each design.gradients, i (i)}
						<LayerEditor
							bind:layer={design.gradients[i]}
							{uploads}
							index={i}
							count={design.gradients.length}
							onmove={(to) => moveLayer(i, to)}
							onremove={() => design.gradients.splice(i, 1)}
						/>
					{/each}
					<button
						type="button"
						class="btn btn-sm btn-surface group press gap-1.5 font-normal"
						disabled={design.gradients.length >= MAX_LAYERS}
						onclick={() => design.gradients.push(createLayer())}
					>
						<Plus class="nudge h-4 w-4 [--nudge-rotate:90deg]" aria-hidden="true" />
						{$_('custom.add_layer')}
					</button>
				</section>

				<section class="space-y-3" aria-labelledby="paint-shadows">
					<h3 id="paint-shadows" class="font-semibold">{$_('custom.shadows')}</h3>
					{#each design.shadows as shadow, i (i)}
						{const shadowLabel = $derived(
							$_('custom.shadow', { values: { number: i + 1 } })
						)}
						<div class="bg-base-100 rounded-box space-y-3 p-3 sm:p-4">
							<div class="flex flex-wrap items-center gap-2">
								<span class="text-sm font-semibold tabular-nums">
									{shadowLabel}
								</span>
								<ColorField
									label={shadowLabel}
									color={shadow.color}
									onchange={(color) => (shadow.color = color)}
								/>
								<button
									type="button"
									class="btn btn-ghost btn-sm btn-square hover:bg-base-content/10 ml-auto hover:border-transparent"
									aria-label={$_('custom.delete', {
										values: { title: shadowLabel }
									})}
									{@attach tooltip(() => ({
										title: $_('custom.delete', {
											values: { title: shadowLabel }
										})
									}))}
									onclick={() => design.shadows.splice(i, 1)}
								>
									<Trash class="h-4 w-4" aria-hidden="true" />
								</button>
							</div>
							<Slider
								label={$_('custom.x')}
								value={shadow.x_offset}
								min={-10}
								max={10}
								step={0.5}
								unit="px"
								onchange={(x) => (shadow.x_offset = x)}
							/>
							<Slider
								label={$_('custom.y')}
								value={shadow.y_offset}
								min={-10}
								max={10}
								step={0.5}
								unit="px"
								onchange={(y) => (shadow.y_offset = y)}
							/>
							<Slider
								label={$_('custom.blur')}
								value={shadow.radius}
								min={0}
								max={10}
								step={0.5}
								unit="px"
								onchange={(radius) => (shadow.radius = radius)}
							/>
						</div>
					{/each}
					<button
						type="button"
						class="btn btn-sm btn-surface group press gap-1.5 font-normal"
						disabled={design.shadows.length >= MAX_SHADOWS}
						onclick={() => design.shadows.push(createShadow())}
					>
						<Plus class="nudge h-4 w-4 [--nudge-rotate:90deg]" aria-hidden="true" />
						{$_('custom.add_shadow')}
					</button>
				</section>
			</div>
		</div>

		<div
			class="border-base-content/10 flex shrink-0 justify-end gap-2 border-t px-4 py-3 sm:px-5"
		>
			<button type="button" class="btn btn-ghost" onclick={() => dialog?.close()}>
				{$_('common.cancel')}
			</button>
			<button type="submit" class="btn btn-primary">
				{$_(editing ? 'custom.save' : 'custom.add')}
			</button>
		</div>
	</form>
	<form method="dialog" class="modal-backdrop">
		<button type="submit">{$_('common.close')}</button>
	</form>
</dialog>
