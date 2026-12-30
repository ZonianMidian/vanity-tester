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

	let section = $state<HTMLElement>();
	let header = $state<HTMLElement>();
	let brokenLogo = $state(false);
	const id = $props.id();
	const headingId = `${id}-heading`;
	const panelId = `${id}-panel`;

	/** Closing a section halfway through leaves its header where it was, not further down the page */
	function keepInPlace() {
		if (!section || !header) return;
		const hidden = header.getBoundingClientRect().top - section.getBoundingClientRect().top;
		if (hidden > 0) scrollBy({ top: -hidden, behavior: 'instant' });
	}
</script>

<section
	bind:this={section}
	aria-labelledby={headingId}
	class="bg-base-100 overflow-clip rounded-xl"
>
	<h2
		bind:this={header}
		id={headingId}
		class="bg-neutral before:bg-neutral sticky top-[calc(4.5rem+var(--preview-height,4.5rem))] z-10 m-0 before:absolute before:inset-x-0 before:bottom-full before:h-[calc(0.5rem+var(--preview-height,4.5rem))]"
	>
		<div class="bg-base-100 rounded-t-xl">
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

				<span class="min-w-0 flex-1 truncate text-lg font-semibold sm:text-xl">
					{title}
				</span>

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
			{#if open}
				<span class="border-base-content/10 mx-3 block border-t sm:mx-4"></span>
			{/if}
		</div>
	</h2>

	{#if open}
		<div
			id={panelId}
			transition:expand
			onoutroend={keepInPlace}
			class="isolate p-3 [--focus-margin:10.5rem] sm:p-4"
		>
			{@render children()}
		</div>
	{/if}
</section>
