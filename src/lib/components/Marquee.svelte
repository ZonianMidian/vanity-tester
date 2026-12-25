<script lang="ts">
	import { marquee } from '#lib/tools/marquee.ts';

	let {
		text,
		class: className = '',
		style = undefined,
		always = false
	}: {
		text: string;
		class?: string;
		style?: string;
		/** Scroll whenever the text overflows, not only on hover or focus */
		always?: boolean;
	} = $props();
</script>

<span class="marquee" data-always={always || undefined} {@attach marquee}>
	<span class="marquee-track">
		<span class="marquee-text {className}" {style}>{text}</span>
	</span>
</span>
