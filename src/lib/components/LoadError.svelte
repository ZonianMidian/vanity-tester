<script lang="ts">
	import { describeError } from '#lib/utils/errors.ts';
	import { resolve } from '$app/paths';
	import { _ } from 'svelte-i18n';

	import Error from '#lib/components/Error.svelte';
	import Seo from '#lib/components/Seo.svelte';

	let { error, status }: { error: unknown; status?: number } = $props();
</script>

<Seo title={$_('common.error')} noindex />

<div class="container-general container-h gap-5">
	<Error error={describeError(error, $_, status)} />
	<a href={resolve('/(tester)')} class="btn btn-primary btn-sm sm:btn-md">
		{$_('common.back_home')}
	</a>
</div>
