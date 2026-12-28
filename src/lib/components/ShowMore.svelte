<script lang="ts">
	import { appear } from '#lib/tools/motion.ts';
	import { _ } from 'svelte-i18n';

	let { remaining, onmore }: { remaining: number; onmore: () => void } = $props();

	let sentinel = $state<HTMLElement>();

	$effect(() => {
		if (!sentinel || remaining === 0) return;

		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) onmore();
			},
			{ rootMargin: '600px 0px' }
		);

		observer.observe(sentinel);
		return () => observer.disconnect();
	});
</script>

{#if remaining > 0}
	<div bind:this={sentinel} in:appear class="show-more mt-4 flex min-h-10 justify-center">
		<span
			role="status"
			aria-label={$_('lookup.loading')}
			class="loading loading-dots loading-md text-secondary"
		></span>
	</div>
{/if}
