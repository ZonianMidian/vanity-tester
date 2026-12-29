<script lang="ts">
	import { type UploadSession, UploadError, isUploaded } from '#lib/tester/uploads.svelte.ts';
	import { type UploadKind, MAX_UPLOAD_MB } from '#lib/custom.ts';
	import { LoaderCircle, Upload, Trash } from '@lucide/svelte';
	import { track } from '#lib/tools/analytics.ts';
	import { page } from '$app/state';
	import { _ } from 'svelte-i18n';

	let {
		uploads,
		kind,
		url,
		target
	}: {
		uploads: UploadSession;
		kind: UploadKind;
		url: string;
		/** Asked before uploading, because what is being edited can move in the meantime */
		target: () => (url: string) => void;
	} = $props();

	const TYPES = [
		'image/png',
		'image/apng',
		'image/jpeg',
		'image/webp',
		'image/gif',
		'image/avif',
		'video/mp4',
		'video/webm',
		'video/quicktime'
	].join();

	let input = $state<HTMLInputElement>();
	let pending = $state<number | null>(null);
	let failure = $state<{ session: number; key: string } | null>(null);

	const loading = $derived(pending === uploads.current);
	const error = $derived(failure?.session === uploads.current ? failure.key : null);
	const errorId = $props.id();

	async function upload(event: Event & { currentTarget: HTMLInputElement }) {
		const [file] = event.currentTarget.files ?? [];
		event.currentTarget.value = '';
		if (!file || loading) return;

		const change = target();
		const session = uploads.current;
		pending = session;
		failure = null;

		try {
			const uploaded = await uploads.upload(file, kind, page.data.uploader);
			if (!uploaded) return;
			change(uploaded);
			track('upload', { kind });
		} catch (err) {
			const key = err instanceof UploadError ? err.message : 'custom.upload_failed';
			if (session === uploads.current) failure = { session, key };
		} finally {
			if (pending === session) pending = null;
		}
	}

	function remove() {
		uploads.remove(url);
		target()('');
		input?.focus();
	}
</script>

<div class="space-y-2">
	<div class="flex flex-wrap items-center gap-2">
		<label
			class={[
				'btn btn-sm btn-surface press focus-within:outline-primary gap-1.5 font-normal focus-within:outline-2 focus-within:outline-offset-2',
				{ 'btn-disabled': loading }
			]}
		>
			{#if loading}
				<LoaderCircle class="still:animate-none h-4 w-4 animate-spin" aria-hidden="true" />
			{:else}
				<Upload class="h-4 w-4" aria-hidden="true" />
			{/if}
			{$_(loading ? 'custom.uploading' : 'custom.upload')}
			<input
				bind:this={input}
				type="file"
				class="sr-only"
				accept={TYPES}
				disabled={loading}
				aria-describedby={error ? errorId : undefined}
				onchange={upload}
			/>
		</label>
		{#if url && !loading && isUploaded(url)}
			<button
				type="button"
				class="btn btn-sm btn-ghost hover:bg-base-content/10 gap-1.5 font-normal hover:border-transparent"
				onclick={remove}
			>
				<Trash class="h-4 w-4" aria-hidden="true" />
				{$_('custom.upload_remove')}
			</button>
		{/if}
		<span class="sr-only" role="status">{loading ? $_('custom.uploading') : ''}</span>
	</div>

	{#if error}
		<p id={errorId} role="alert" class="text-ink-error text-xs">
			{$_(error, { values: { size: MAX_UPLOAD_MB } })}
		</p>
	{/if}

	<p class="text-muted text-xs">
		{$_('custom.upload_hint', { values: { size: MAX_UPLOAD_MB } })}
		<a
			href="{page.data.uploader}/aup"
			target="_blank"
			rel="external noopener noreferrer"
			class="hover:text-ink-accent focus-visible:text-ink-accent underline"
		>
			{$_('custom.upload_rules')}
		</a>
	</p>
</div>
