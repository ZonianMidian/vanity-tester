<script lang="ts">
	import Shell from '#lib/components/Shell.svelte';

	let { children } = $props();
</script>

<Shell>
	<div class="container-general">
		<div class="page-panel">
			{@render children()}
		</div>
	</div>
</Shell>
