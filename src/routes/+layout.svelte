<script lang="ts">
	import { createPreferences } from '#lib/tools/preferences.svelte.ts';
	import { locale } from 'svelte-i18n';
	import { untrack } from 'svelte';

	let { data, children } = $props();

	createPreferences(untrack(() => data.preferences));

	// svelte-ignore state_referenced_locally
	locale.set(data.locale);

	$effect.pre(() => {
		locale.set(data.locale);
	});
</script>

{@render children()}
