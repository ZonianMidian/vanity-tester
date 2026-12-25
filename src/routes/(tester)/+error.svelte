<script lang="ts">
	import { describeError } from '#lib/utils/errors.ts';
	import { readChannel } from '#lib/utils/links.ts';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { _ } from 'svelte-i18n';

	import LookupForm from '#lib/components/LookupForm.svelte';
	import Error from '#lib/components/Error.svelte';
	import Seo from '#lib/components/Seo.svelte';

	const user = $derived(page.params.login ?? '');
	const channel = $derived(readChannel(page.url) ?? '');
</script>

<Seo title={$_('common.error')} noindex />

<div class="container-general container-h gap-5">
	<div class="page-panel">
		<LookupForm {user} {channel} />
	</div>
	<Error error={describeError(page.error, $_, page.status)} />
	<a href={resolve('/(tester)')} class="btn btn-primary btn-sm sm:btn-md">
		{$_('common.back_home')}
	</a>
</div>
