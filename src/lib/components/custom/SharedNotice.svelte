<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { ShieldAlert } from '@lucide/svelte';
	import { _ } from 'svelte-i18n';

	let { tester }: { tester: Tester } = $props();

	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		if (tester.veiled && !dialog?.open) dialog?.showModal();
	});
</script>

<dialog
	bind:this={dialog}
	class="modal modal-bottom sm:modal-middle"
	aria-labelledby="shared-notice-title"
	aria-describedby="shared-notice-message"
	onclose={() => tester.unveil()}
>
	<div class="modal-box bg-base-200 space-y-4 p-5 sm:max-w-md">
		<div class="flex items-center gap-3">
			<span class="bg-warning/15 text-ink-warning rounded-full p-2">
				<ShieldAlert class="h-6 w-6" aria-hidden="true" />
			</span>
			<h2 id="shared-notice-title" class="text-lg font-semibold">
				{$_('custom.notice_title')}
			</h2>
		</div>
		<p id="shared-notice-message" class="text-muted text-sm">
			{$_('custom.notice')}
		</p>
		<div class="flex justify-end">
			<button type="button" class="btn btn-primary" onclick={() => dialog?.close()}>
				{$_('custom.notice_accept')}
			</button>
		</div>
	</div>
</dialog>
