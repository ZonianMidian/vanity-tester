<script lang="ts">
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { locale, _ } from 'svelte-i18n';

	const repository = 'https://github.com/ZonianMidian/vanity-tester';

	const translators = $derived(
		$locale && !$locale.startsWith('en') ? $_('footer.translator_username').split(';') : []
	);
</script>

<footer class="from-base-200 to-base-300 bg-linear-to-br py-8">
	<div class="container mx-auto space-y-3 px-6 text-center">
		<p class="text-muted mx-auto max-w-2xl text-sm leading-relaxed">
			{$_('footer.disclaimer')}
		</p>

		<div class="text-muted flex flex-col items-center justify-center gap-4 text-xs sm:flex-row">
			<a
				href={__COMMIT__ ? `${repository}/commit/${__COMMIT__}` : `${repository}/commits`}
				target="_blank"
				rel="external noopener noreferrer"
				class="link link-hover"
				{@attach tooltip(() => (__COMMIT__ ? { title: __COMMIT__.slice(0, 7) } : null))}
			>
				v{__VERSION__}
			</a>
			{#if translators.length > 0}
				<span class="hidden sm:block" aria-hidden="true">•</span>
				<span>
					{$_('footer.translated_by')}:
					{#each translators as translator, i (translator)}
						<a
							href={`https://twitch.tv/${translator}`}
							target="_blank"
							rel="external noopener noreferrer"
							class="link text-ink-accent hover:text-ink-primary transition-colors"
						>
							{translator}
						</a>{i < translators.length - 2
							? ', '
							: i === translators.length - 2
								? ' & '
								: ''}
					{/each}
				</span>
			{/if}
		</div>
	</div>
</footer>
