<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { track } from '#lib/tools/analytics.ts';
	import { Shield } from '@lucide/svelte';
	import { _ } from 'svelte-i18n';

	import BadgeImage from '#lib/components/BadgeImage.svelte';

	let { tester, inline = false }: { tester: Tester; inline?: boolean } = $props();

	const PREVIEW = 3;

	const hintId = $props.id();

	function toggle() {
		tester.overrides = !tester.overrides;
		track('toggle-ffz-custom', { value: tester.overrides });
	}
</script>

{#snippet preview(limit?: number)}
	{#each tester.overridden.slice(0, limit) as { original, custom } (original.ref)}
		{const shown = $derived(tester.overrides ? custom : original)}
		<BadgeImage src={shown.image} color={shown.color} class="size-5 rounded-xs" />
	{/each}
{/snippet}

{#if inline}
	<label
		class="rounded-field hover:bg-base-content/5 flex cursor-pointer flex-wrap items-start gap-x-3 p-2 transition-colors duration-150"
	>
		<input
			type="checkbox"
			class="toggle toggle-primary toggle-sm mt-0.5 shrink-0"
			checked={tester.overrides}
			onchange={toggle}
		/>
		<span class="min-w-0 flex-1">
			<span class="flex items-center gap-1.5 text-sm font-medium">
				{#key tester.overrides}
					<span
						class="animate-icon-pop inline-flex shrink-0 {tester.overrides
							? 'text-ink-mauve'
							: 'text-muted'}"
					>
						<Shield class="h-3.5 w-3.5" aria-hidden="true" />
					</span>
				{/key}
				<span>{$_('toolbar.channel_badges')}</span>
			</span>
			<span class="text-muted block text-xs leading-snug">
				{$_('toolbar.channel_badges_hint')}
			</span>
		</span>
		<span class="mt-2 flex basis-full flex-wrap justify-center gap-1" aria-hidden="true">
			{@render preview()}
		</span>
	</label>
{:else}
	<label
		class="btn btn-surface gap-2 font-normal"
		{@attach tooltip(() => ({
			title: $_('toolbar.channel_badges'),
			description: $_('toolbar.channel_badges_hint')
		}))}
	>
		<input
			type="checkbox"
			class="toggle toggle-primary toggle-xs"
			checked={tester.overrides}
			aria-describedby={hintId}
			onchange={toggle}
		/>
		<span>{$_('toolbar.channel_badges')}</span>
		<span class="flex items-center gap-0.5" aria-hidden="true">
			{@render preview(PREVIEW)}
		</span>
	</label>
	<span id={hintId} class="sr-only">{$_('toolbar.channel_badges_hint')}</span>
{/if}
