<script lang="ts">
	import type { Snippet } from 'svelte';

	import '@fontsource-variable/inter';
	import { _ } from 'svelte-i18n';
	import '../../app.css';

	import Tooltip from '#lib/components/Tooltip.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import NavBar from '#lib/components/NavBar.svelte';

	let { children }: { children: Snippet } = $props();
</script>

<a
	href="#main"
	class="bg-base-100 text-base-content border-base-content/20 focus:shadow-popover sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-60 focus:rounded-md focus:border focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
>
	{$_('common.skip_to_content')}
</a>
<div class="flex min-h-dvh flex-col">
	<NavBar />
	<main id="main" tabindex="-1" class="flex-1 outline-none">
		{@render children()}
	</main>
	<Footer />
</div>
<Tooltip />
