<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { TriangleAlert, RotateCcw, Share2, Check, Copy, X } from '@lucide/svelte';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { track } from '#lib/tools/analytics.ts';
	import { resolve } from '$app/paths';
	import { _ } from 'svelte-i18n';

	let { tester }: { tester: Tester } = $props();

	let dialog = $state<HTMLDialogElement>();
	let inputEl = $state<HTMLInputElement>();
	let loading = $state(false);
	let errorText = $state<string | null>(null);
	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;

	/** Off by default: links carry only the custom items the look wears */
	let inactive = $state(false);
	/** One link per choice, so switching back doesn't create another */
	let links = $state<{ active?: string; all?: string }>({});
	let request = 0;

	const shareUrl = $derived((inactive ? links.all : links.active) ?? null);
	const included = $derived(inactive ? tester.custom.toJSON() : tester.activeCustom);

	const canNativeShare = $derived(
		typeof navigator !== 'undefined' && typeof navigator.share === 'function'
	);

	export function open() {
		inactive = false;
		links = {};
		dialog?.showModal();
		void createShare();
	}

	function close() {
		dialog?.close();
	}

	function chooseInactive(value: boolean) {
		inactive = value;
		copied = false;
		if (!shareUrl) void createShare();
	}

	async function createShare() {
		const all = inactive;
		const current = ++request;

		loading = true;
		errorText = null;
		copied = false;

		try {
			const res = await fetch('/api/shares', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(tester.toShare({ inactive: all }))
			});
			if (current !== request) return;

			if (res.status === 429) {
				errorText = $_('share.rate_limited');
				return;
			}

			if (!res.ok) {
				errorText = $_('share.failed');
				return;
			}

			const { id } = (await res.json()) as { id: string };
			if (current !== request) return;

			const url = new URL(resolve('/(tester)/s/[id]', { id }), window.location.origin).href;
			links = all ? { ...links, all: url } : { ...links, active: url };
			track('share');
		} catch {
			if (current === request) errorText = $_('share.failed');
		} finally {
			if (current === request) loading = false;
		}
	}

	async function copyLink() {
		if (!shareUrl) return;

		try {
			await navigator.clipboard.writeText(shareUrl);
		} catch {
			inputEl?.select();
			document.execCommand('copy');
		}

		copied = true;
		if (copyTimer) clearTimeout(copyTimer);
		copyTimer = setTimeout(() => {
			copied = false;
		}, 2000);
	}

	async function nativeShare() {
		if (!shareUrl || !canNativeShare) return;

		try {
			await navigator.share({
				title: document.title,
				url: shareUrl
			});
		} catch {
			// User cancelled native share sheet
		}
	}

	$effect(() => () => {
		if (copyTimer) clearTimeout(copyTimer);
	});
</script>

<dialog
	bind:this={dialog}
	class="modal modal-bottom sm:modal-middle"
	aria-labelledby="share-dialog-title"
>
	<div class="modal-box bg-base-200 space-y-4 p-5">
		<div class="flex items-center justify-between gap-2">
			<h2 id="share-dialog-title" class="text-xl font-semibold">{$_('share.title')}</h2>
			<button
				type="button"
				class="btn btn-ghost btn-sm btn-circle"
				aria-label={$_('common.close')}
				{@attach tooltip(() => ({ title: $_('common.close') }))}
				onclick={close}
			>
				<X class="h-4 w-4" aria-hidden="true" />
			</button>
		</div>

		{#if tester.inactiveCustom > 0}
			<label
				class="rounded-field hover:bg-base-content/5 flex cursor-pointer items-start gap-3 p-2 transition-colors duration-150"
			>
				<input
					type="checkbox"
					class="toggle toggle-primary toggle-sm mt-0.5 shrink-0"
					checked={inactive}
					onchange={(event) => chooseInactive(event.currentTarget.checked)}
				/>
				<span class="min-w-0 flex-1">
					<span class="block text-sm font-medium tabular-nums">
						{$_('share.include_inactive', { values: { count: tester.inactiveCustom } })}
					</span>
					<span
						class="text-muted block text-xs leading-snug tabular-nums"
						aria-live="polite"
					>
						{$_('share.custom_summary', {
							values: {
								badges: included.badges.length,
								paints: included.paints.length
							}
						})}
					</span>
				</span>
			</label>
		{/if}

		{#if loading}
			<div role="status" class="flex items-center justify-center gap-2 py-6">
				<span class="loading loading-spinner loading-md text-primary" aria-hidden="true"
				></span>
				<span class="text-sm">{$_('share.creating')}</span>
			</div>
		{:else if errorText}
			<div
				role="alert"
				class="animate-reveal alert alert-error alert-soft text-base-content text-sm"
			>
				<TriangleAlert class="text-ink-error h-5 w-5 shrink-0" aria-hidden="true" />
				<span>{errorText}</span>
			</div>
			<div class="flex justify-end gap-2">
				<button type="button" class="btn btn-ghost btn-sm" onclick={close}>
					{$_('common.close')}
				</button>
				<button
					type="button"
					class="btn btn-primary btn-sm group press gap-1.5"
					onclick={createShare}
				>
					<RotateCcw class="nudge h-4 w-4 [--nudge-rotate:-50deg]" aria-hidden="true" />
					{$_('common.retry')}
				</button>
			</div>
		{:else if shareUrl}
			<div class="animate-rise space-y-3">
				<div class="space-y-1">
					<label for="share-link" class="text-muted text-xs font-medium">
						{$_('share.link_label')}
					</label>
					<div class="flex gap-2">
						<input
							id="share-link"
							bind:this={inputEl}
							type="text"
							readonly
							value={shareUrl}
							class="input input-sm btn-surface min-w-0 flex-1 font-mono text-xs sm:text-sm"
							onclick={(e) => e.currentTarget.select()}
						/>
						<button
							type="button"
							class="btn btn-sm press shrink-0 gap-1.5 {copied
								? 'btn-success'
								: 'btn-primary'}"
							onclick={copyLink}
						>
							{#if copied}
								<Check class="animate-pop h-4 w-4" aria-hidden="true" />
								<span>{$_('share.copied')}</span>
							{:else}
								<Copy class="animate-pop h-4 w-4" aria-hidden="true" />
								<span>{$_('share.copy')}</span>
							{/if}
						</button>
					</div>
				</div>

				<span class="sr-only" aria-live="polite">{copied ? $_('share.copied') : ''}</span>

				{#if canNativeShare}
					<button
						type="button"
						class="btn btn-sm btn-block btn-surface group press gap-1.5"
						onclick={nativeShare}
					>
						<Share2
							class="nudge h-4 w-4 [--nudge-x:2px] [--nudge-y:-2px]"
							aria-hidden="true"
						/>
						<span>{$_('toolbar.share')}</span>
					</button>
				{/if}
			</div>
		{/if}
	</div>
	<form method="dialog" class="modal-backdrop">
		<button type="submit">{$_('common.close')}</button>
	</form>
</dialog>
