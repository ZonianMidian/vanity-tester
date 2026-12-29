<script lang="ts">
	import Shell from '#lib/components/Shell.svelte';

	let { children } = $props();
</script>

<Shell>
	{@render children()}
</Shell>
