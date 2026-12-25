<script lang="ts">
	import { number, _ } from 'svelte-i18n';
	import { Users } from '@lucide/svelte';

	let { count, compact = false }: { count: number; compact?: boolean } = $props();

	const full = $derived($_('section.users', { values: { count, amount: $number(count) } }));
</script>

<span
	class="bg-peach/12 text-base-content inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs leading-tight font-medium whitespace-nowrap tabular-nums"
>
	<Users class="text-ink-peach h-3 w-3 shrink-0" aria-hidden="true" />
	{#if compact}
		<span aria-hidden="true">{$number(count, { notation: 'compact' })}</span>
		<span class="sr-only">{full}</span>
	{:else}
		{full}
	{/if}
</span>
