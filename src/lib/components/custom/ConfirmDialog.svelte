<script lang="ts">
	import { _ } from 'svelte-i18n';

	let dialog = $state<HTMLDialogElement>();
	let title = $state('');
	let message = $state('');
	let action = $state('');
	let confirm: (() => void) | null = null;

	export function ask(options: {
		title: string;
		message: string;
		action: string;
		onconfirm: () => void;
	}) {
		({ title, message, action } = options);
		confirm = options.onconfirm;
		dialog?.showModal();
	}

	function accept() {
		confirm?.();
		dialog?.close();
	}
</script>

<dialog
	bind:this={dialog}
	class="modal modal-bottom sm:modal-middle"
	aria-labelledby="confirm-title"
	aria-describedby="confirm-message"
	onclose={() => (confirm = null)}
>
	<div class="modal-box bg-base-200 space-y-4 p-5 sm:max-w-sm">
		<h2 id="confirm-title" class="text-lg font-semibold wrap-anywhere">{title}</h2>
		<p id="confirm-message" class="text-muted text-sm">{message}</p>
		<div class="flex justify-end gap-2">
			<button type="button" class="btn btn-ghost" onclick={() => dialog?.close()}>
				{$_('common.cancel')}
			</button>
			<button type="button" class="btn btn-error" onclick={accept}>{action}</button>
		</div>
	</div>
	<form method="dialog" class="modal-backdrop">
		<button type="submit">{$_('common.close')}</button>
	</form>
</dialog>
