<script lang="ts">
	import { locale } from 'svelte-i18n';

	let { data, children } = $props();

	// svelte-ignore state_referenced_locally
	locale.set(data.locale);

	$effect.pre(() => {
		locale.set(data.locale);
	});
</script>

{@render children()}
