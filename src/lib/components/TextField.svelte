<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import type { Component } from 'svelte';

	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { noAutofill } from '#lib/utils/autofill.ts';
	import { X } from '@lucide/svelte';

	let {
		value = $bindable(''),
		label,
		placeholder = undefined,
		clearLabel,
		icon: Icon,
		class: className = '',
		oninput = undefined,
		onkeydown = undefined,
		onclear = undefined,
		clearOnEscape = true,
		...rest
	}: Omit<HTMLInputAttributes, 'value' | 'class' | 'oninput' | 'onkeydown'> & {
		value?: string;
		label: string;
		placeholder?: string;
		clearLabel: string;
		icon: Component<{ class?: string; 'aria-hidden'?: 'true' }>;
		class?: string;
		oninput?: HTMLInputAttributes['oninput'];
		onkeydown?: HTMLInputAttributes['onkeydown'];
		onclear?: () => void;
		/** Escape clears the text; turn it off where Escape should close a dialog */
		clearOnEscape?: boolean;
	} = $props();

	let input = $state<HTMLInputElement>();

	function clear() {
		value = '';
		onclear?.();
		input?.focus();
	}

	function handleKeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		onkeydown?.(event);
		if (!clearOnEscape || event.key !== 'Escape' || !value || event.defaultPrevented) return;
		event.preventDefault();
		event.stopPropagation();
		clear();
	}
</script>

<div class="input {className}">
	<label class="flex h-full min-w-0 flex-1 cursor-text items-center gap-2">
		<Icon class="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
		<span class="sr-only">{label}</span>
		<input
			bind:this={input}
			{value}
			type="text"
			{...noAutofill}
			{...rest}
			placeholder={placeholder ?? label}
			class="h-full min-w-0 flex-1 [&::-webkit-search-cancel-button]:hidden"
			oninput={(event) => {
				value = event.currentTarget.value;
				oninput?.(event);
			}}
			onkeydown={handleKeydown}
		/>
	</label>
	{#if value}
		<button
			type="button"
			class="animate-reveal btn btn-ghost btn-xs btn-circle hover:bg-base-content/10 hover:border-transparent"
			aria-label={clearLabel}
			{@attach tooltip(() => ({ title: clearLabel }))}
			onclick={clear}
		>
			<X class="h-3.5 w-3.5" aria-hidden="true" />
		</button>
	{/if}
</div>
