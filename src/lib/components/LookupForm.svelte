<script lang="ts">
	import { track } from '#lib/tools/analytics.ts';
	import { Hash, User } from '@lucide/svelte';
	import { navigating } from '$app/state';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { _ } from 'svelte-i18n';

	import TextField from '#lib/components/TextField.svelte';

	const USER = /^(?:id:\d{1,20}|@?\w{1,25})$/i;

	const clean = (value: string): string => value.replace(/^@/, '').toLowerCase();

	let {
		user = '',
		channel = ''
	}: {
		user?: string;
		channel?: string;
	} = $props();

	let userInput = $derived(user);
	let channelInput = $derived(channel);
	let errorText = $state<string | null>(null);
	const errorId = $props.id();

	const isNavigating = $derived(Boolean(navigating.to));
	const userInvalid = $derived(errorText === $_('error.username'));
	const channelInvalid = $derived(errorText === $_('error.channel'));

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		errorText = null;

		const rawUser = userInput.trim();
		const rawChannel = channelInput.trim();

		if (!rawUser) {
			await goto(resolve('/(tester)'));
			return;
		}

		if (!USER.test(rawUser)) {
			errorText = $_('error.username');
			return;
		}
		if (rawChannel && !USER.test(rawChannel)) {
			errorText = $_('error.channel');
			return;
		}

		const login = clean(rawUser);
		const cleanChannel = clean(rawChannel);
		track('vanity', cleanChannel ? { user: login, channel: cleanChannel } : { user: login });

		await goto(
			cleanChannel
				? resolve(`/(tester)/user/[login]?channel=${encodeURIComponent(cleanChannel)}`, {
						login
					})
				: resolve('/(tester)/user/[login]', { login })
		);

		// The same look keeps its props, so the ID would stay written
		userInput = user;
		channelInput = channel;
	}
</script>

<form action={resolve('/(tester)')} onsubmit={handleSubmit} class="w-full" novalidate>
	<div class="flex flex-col gap-2 sm:flex-row sm:items-center">
		<TextField
			class="w-full sm:flex-1"
			icon={User}
			label={$_('lookup.user')}
			clearLabel={$_('lookup.user_clear')}
			name="u"
			autocapitalize="off"
			spellcheck="false"
			maxlength={26}
			aria-invalid={userInvalid ? 'true' : undefined}
			aria-describedby={userInvalid ? errorId : undefined}
			bind:value={userInput}
			oninput={() => (errorText = null)}
			onclear={() => (errorText = null)}
		/>

		<div class="flex gap-2 sm:flex-1">
			<TextField
				class="min-w-0 flex-1"
				icon={Hash}
				label={$_('lookup.channel')}
				clearLabel={$_('lookup.channel_clear')}
				name="c"
				autocapitalize="off"
				spellcheck="false"
				maxlength={26}
				aria-invalid={channelInvalid ? 'true' : undefined}
				aria-describedby={channelInvalid ? errorId : undefined}
				bind:value={channelInput}
				oninput={() => (errorText = null)}
				onclear={() => (errorText = null)}
			/>

			<button type="submit" class="btn btn-primary shrink-0 gap-1.5" disabled={isNavigating}>
				{#if isNavigating}
					<span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
					<span class="sr-only sm:not-sr-only">{$_('lookup.loading')}</span>
				{:else}
					<span>{$_('lookup.submit')}</span>
				{/if}
			</button>
		</div>
	</div>

	<p class="sr-only" role="status" aria-live="polite">
		{isNavigating ? $_('lookup.loading') : ''}
	</p>

	{#if errorText}
		<p
			id={errorId}
			role="alert"
			class="animate-reveal text-ink-error mt-2 text-xs font-medium sm:text-sm"
		>
			{errorText}
		</p>
	{/if}
</form>
