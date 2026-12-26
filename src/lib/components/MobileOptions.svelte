<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { ChevronsDownUp, RotateCcw, Eraser, X } from '@lucide/svelte';
	import { _ } from 'svelte-i18n';

	import OverridesToggle from '#lib/components/OverridesToggle.svelte';
	import ProviderFilter from '#lib/components/ProviderFilter.svelte';
	import FilterPicker from '#lib/components/FilterPicker.svelte';
	import ColorPicker from '#lib/components/ColorPicker.svelte';
	import SortPicker from '#lib/components/SortPicker.svelte';

	let { tester, onCollapse }: { tester: Tester; onCollapse: (() => void) | null } = $props();

	const titleId = $props.id();

	let dialog = $state<HTMLDialogElement>();

	export function open() {
		dialog?.showModal();
	}

	function close() {
		dialog?.close();
	}
</script>

<dialog bind:this={dialog} class="modal modal-bottom sm:modal-middle" aria-labelledby={titleId}>
	<div class="modal-box bg-base-200 max-h-[85vh] space-y-5 overflow-y-auto p-4">
		<div class="flex items-center justify-between">
			<h2 id={titleId} class="text-xl font-semibold">
				{$_('toolbar.options_title')}
			</h2>
			<button
				type="button"
				class="btn btn-ghost btn-sm btn-circle min-h-11 min-w-11"
				aria-label={$_('common.close')}
				onclick={close}
			>
				<X class="h-4 w-4" aria-hidden="true" />
			</button>
		</div>

		<div class="grid grid-cols-2 gap-2">
			{#if onCollapse}
				<button
					type="button"
					class="btn btn-surface col-span-2 h-auto min-h-10 gap-2 font-normal"
					onclick={() => (onCollapse(), close())}
				>
					<ChevronsDownUp class="h-4 w-4" aria-hidden="true" />
					{$_('toolbar.collapse')}
				</button>
			{/if}
			<button
				type="button"
				class="btn btn-surface h-auto min-h-10 gap-2 font-normal"
				disabled={!tester.canReset}
				onclick={() => (tester.reset(), close())}
			>
				<RotateCcw class="h-4 w-4" aria-hidden="true" />
				{$_('toolbar.reset')}
			</button>
			<button
				type="button"
				class="btn btn-surface h-auto min-h-10 gap-2 font-normal"
				disabled={!tester.canClear}
				onclick={() => (tester.clear(), close())}
			>
				<Eraser class="h-4 w-4" aria-hidden="true" />
				{$_('toolbar.clear')}
			</button>
		</div>

		<div class="divider my-0"></div>

		<ColorPicker {tester} inline />

		<div class="divider my-0"></div>

		<ProviderFilter {tester} inline />

		<div class="divider my-0"></div>

		<SortPicker inline />

		<div class="divider my-0"></div>

		<FilterPicker {tester} inline />

		{#if tester.overridden.length > 0}
			<div class="divider my-0"></div>

			<OverridesToggle {tester} inline />
		{/if}
	</div>
	<form method="dialog" class="modal-backdrop">
		<button type="submit">{$_('common.close')}</button>
	</form>
</dialog>
