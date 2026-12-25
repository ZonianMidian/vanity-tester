<script lang="ts">
	import type { Component, Snippet } from 'svelte';

	import { expand } from '#lib/tools/motion.ts';
	import { ChevronDown } from '@lucide/svelte';

	let {
		logo = null,
		icon: Icon = undefined,
		iconClass = 'text-primary',
		title,
		counter,
		open = true,
		onToggle,
		children
	}: {
		logo?: string | null;
		icon?: Component<{ class?: string; 'aria-hidden'?: 'true' }>;
		iconClass?: string;
		title: string;
		counter: string;
		open?: boolean;
		onToggle: () => void;
		children: Snippet;
	} = $props();

	let brokenLogo = $state(false);
	const id = $props.id();
	const headingId = `${id}-heading`;
	const panelId = `${id}-panel`;
</script>

<section aria-labelledby={headingId} class="bg-base-100 rounded-xl">
	<h2 id={headingId} class="m-0">
		<button
			type="button"
			class="hover:bg-base-content/5 focus-visible:outline-accent flex w-full cursor-pointer items-center gap-2 rounded-xl p-3 text-left transition-colors select-none focus-visible:outline-2 focus-visible:-outline-offset-2 sm:gap-3 sm:p-4"
			aria-expanded={open}
			aria-controls={open ? panelId : undefined}
			onclick={onToggle}
		>
			{#if Icon}
				<Icon class="{iconClass} h-7 w-7 shrink-0 p-0.5" aria-hidden="true" />
			{:else if logo && !brokenLogo}
				<img
					src={logo}
					alt=""
					width="28"
					height="28"
					loading="lazy"
					class="h-7 w-7 shrink-0 object-contain"
					onerror={() => (brokenLogo = true)}
				/>
			{/if}

			<span class="min-w-0 flex-1 truncate text-lg font-semibold sm:text-xl">{title}</span>

			<span class="text-ink-secondary shrink-0 text-sm font-medium tabular-nums">
				{counter}
			</span>

			<ChevronDown
				class="still:transition-none h-4 w-4 shrink-0 opacity-70 transition-transform duration-200 {open
					? 'rotate-180'
					: ''}"
				aria-hidden="true"
			/>
		</button>
	</h2>

	{#if open}
		<div id={panelId} transition:expand class="px-3 pb-3 sm:px-4 sm:pb-4">
			<div class="border-base-content/10 border-t pt-3 sm:pt-4">
				{@render children()}
			</div>
		</div>
	{/if}
</section>
