<script lang="ts">
	import type { Component } from 'svelte';

	import { CirclePause, Sparkles, Contrast, Monitor, Hash, Type } from '@lucide/svelte';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { _ } from 'svelte-i18n';

	type Icon = Component<{ class?: string; 'aria-hidden'?: 'true' }>;

	let { itemClass }: { itemClass: string } = $props();

	const preferences = getPreferences();
	const headingId = $props.id();

	const motionOptions = [
		{ value: null, key: 'theme.system', icon: Monitor },
		{ value: true, key: 'settings.on', icon: Sparkles },
		{ value: false, key: 'settings.off', icon: CirclePause }
	] as const;
</script>

<p id={headingId} class="text-muted px-2 pt-1 text-sm font-semibold">{$_('toolbar.animations')}</p>
<p class="text-muted px-2 text-xs leading-snug">{$_('toolbar.animations_hint')}</p>

<div role="group" aria-labelledby={headingId} class="space-y-1 pt-1">
	{#each motionOptions as option (option.key)}
		{const active = $derived(preferences.motion === option.value)}
		<button
			type="button"
			aria-pressed={active}
			class="{itemClass} press {active
				? 'tint tint-info'
				: 'btn-ghost hover:bg-base-content/10 hover:border-transparent'}"
			onclick={() => preferences.chooseMotion(option.value)}
		>
			{#key active}
				<span class={['inline-flex shrink-0', { 'animate-icon-pop': active }]}>
					<option.icon class="h-5 w-5" aria-hidden="true" />
				</span>
			{/key}
			<span>{$_(option.key)}</span>
		</button>
	{/each}
</div>

<div class="divider my-1"></div>

{#snippet toggle(
	title: string,
	hint: string,
	checked: boolean,
	onchange: () => void,
	ActiveIcon: Icon,
	activeColor: string,
	InactiveIcon: Icon = ActiveIcon
)}
	{const CurrentIcon = $derived(checked ? ActiveIcon : InactiveIcon)}
	<label
		class="rounded-field hover:bg-base-content/5 flex cursor-pointer items-start gap-3 p-2 transition-colors duration-150"
	>
		<input
			type="checkbox"
			class="toggle toggle-primary toggle-sm mt-0.5 shrink-0"
			{checked}
			{onchange}
		/>
		<span class="min-w-0 flex-1">
			<span class="flex items-center gap-1.5 text-sm font-medium">
				{#key checked}
					<span
						class="animate-icon-pop inline-flex shrink-0 {checked
							? activeColor
							: 'text-muted'}"
					>
						<CurrentIcon class="h-3.5 w-3.5" aria-hidden="true" />
					</span>
				{/key}
				<span>{title}</span>
			</span>
			<span class="text-muted block text-xs leading-snug">{hint}</span>
		</span>
	</label>
{/snippet}

{@render toggle(
	$_('toolbar.user_count'),
	$_('toolbar.user_count_hint'),
	preferences.counts,
	() => preferences.toggleCounts(),
	Hash,
	'text-ink-peach'
)}
{@render toggle(
	$_('toolbar.paint_names'),
	$_('toolbar.paint_names_hint'),
	preferences.paintNames,
	() => preferences.togglePaintNames(),
	Type,
	'text-ink-accent'
)}
{@render toggle(
	$_('toolbar.readable_colors'),
	$_('toolbar.readable_colors_hint'),
	preferences.readableColors,
	() => preferences.toggleReadableColors(),
	Contrast,
	'text-ink-info'
)}
