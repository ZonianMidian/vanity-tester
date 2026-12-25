<script lang="ts">
	import { createPreferences } from '#lib/tools/preferences.svelte.ts';
	import { untrack } from 'svelte';

	import Shell from '#lib/components/Shell.svelte';

	let { data, children } = $props();

	createPreferences(untrack(() => data.preferences));
</script>

<Shell>
	{@render children()}
</Shell>
