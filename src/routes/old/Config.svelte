<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { MAX_NAME_LENGTH } from '#lib/cosmetics.ts';
	import { noAutofill } from '#lib/utils/autofill.ts';
	import { debounce } from '#lib/utils/debounce.ts';
	import { track } from '#lib/tools/analytics.ts';

	import ColorPicker from './ColorPicker.svelte';
	import Icon from './Icon.svelte';

	let {
		tester,
		channel = $bindable(),
		badges = $bindable(),
		paints = $bindable(),
		loading,
		onchannel,
		onclose
	}: {
		tester: Tester;
		channel: string;
		badges: boolean;
		paints: boolean;
		loading: boolean;
		onchannel: (value: string, now?: boolean) => void;
		onclose: () => void;
	} = $props();

	const locked = $derived(!tester.user);

	const trackColor = debounce((color: string) => track('vanity-color', { color }), 1000);

	function changeColor(color: string) {
		tester.setColor(color);
		trackColor(tester.color);
	}

	function toggleMode() {
		tester.everything = !tester.everything;
		track('vanity-mode', { mode: tester.everything ? 'User Mode' : 'Free Mode' });
	}

	function toggleOverrides() {
		tester.overrides = !tester.overrides;
		track('toggle-ffz-custom', { value: tester.overrides });
	}

	function toggleProvider(id: string) {
		tester.toggleProvider(id);
		track(`provider-${id}`, { value: !tester.hidden.has(id) });
	}
</script>

<div id="menu">
	<button type="button" class="close-button" aria-label="Close" onclick={onclose}>
		<Icon name="close" />
	</button>
	<h2>Config</h2>

	{#if !locked}
		<div class="menu-section">
			<button
				type="button"
				class={['blue-button', { off: !badges }]}
				aria-pressed={badges}
				onclick={() => {
					badges = !badges;
					track('button-badgesSection', { value: badges });
				}}
			>
				Badges
			</button>
			<button
				type="button"
				class={['blue-button', { off: !paints }]}
				aria-pressed={paints}
				onclick={() => {
					paints = !paints;
					track('button-paintsSection', { value: paints });
				}}
			>
				Paints
			</button>
			<button type="button" class="purple-button" onclick={toggleMode}>
				{tester.everything ? 'User Mode' : 'Free Mode'}
			</button>
		</div>
	{/if}

	<div class="menu-section">
		<p>Display:</p>
		<div class="text-div">
			<input
				type="text"
				class="text-box"
				aria-label="Display"
				maxlength={MAX_NAME_LENGTH}
				{...noAutofill}
				value={tester.name}
				oninput={(event) => {
					tester.setName(event.currentTarget.value);
					event.currentTarget.value = tester.name;
				}}
			/>
		</div>
	</div>

	<div class="menu-section">
		<p>Color:</p>
		<div class="text-div">
			<ColorPicker
				color={tester.color}
				own={tester.user?.user.color}
				onchange={changeColor}
			/>
		</div>
	</div>

	<div class="menu-section">
		<p>Channel:</p>
		<div class="text-div">
			<input
				type="text"
				class="text-box"
				aria-label="Channel"
				maxlength={MAX_NAME_LENGTH}
				{...noAutofill}
				disabled={locked || loading}
				bind:value={channel}
				oninput={() => onchannel(channel.trim())}
				onkeydown={({ key }) => key === 'Enter' && onchannel(channel.trim(), true)}
			/>
		</div>
	</div>

	<div class="menu-section">
		<label>
			<input
				type="checkbox"
				checked={tester.overrides}
				disabled={locked || tester.hidden.has('ffz')}
				onchange={toggleOverrides}
			/>FFZ Custom Badges
		</label>
	</div>

	<div class="menu-section providers">
		<p>Providers:</p>
		<div class="provider-list">
			{#each tester.providers as { id, name } (id)}
				<label>
					<input
						type="checkbox"
						checked={!tester.hidden.has(id)}
						disabled={locked}
						onchange={() => toggleProvider(id)}
					/>{name}
				</label>
			{/each}
		</div>
	</div>

	{#if locked}
		<div class="menu-section hint">
			<p>Type a username and wait to unlock all options</p>
		</div>
	{/if}
</div>
