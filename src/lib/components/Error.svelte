<script lang="ts">
	import { _ } from 'svelte-i18n';

	let { error, heading = 'h1' }: { error: string; heading?: 'h1' | 'h2' } = $props();
</script>

<div
	role="alert"
	class="alert alert-error alert-soft text-base-content animate-rise flex max-w-7xl flex-col items-center justify-center gap-4 rounded-xl p-6 text-center sm:flex-row sm:gap-6"
>
	<img
		src="/assets/dank.svg"
		alt=""
		width="280"
		height="280"
		draggable="false"
		class="h-30 w-auto shrink-0 object-contain sm:h-52"
	/>
	<div class="min-w-0 space-y-2">
		<svelte:element this={heading} class="text-ink-error text-3xl font-semibold sm:text-4xl">
			{$_('common.error')}
		</svelte:element>
		<p class="text-base wrap-anywhere sm:text-xl">{error}</p>
	</div>
</div>
