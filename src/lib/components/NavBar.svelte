<script lang="ts">
	import type { Theme } from '#lib/types/common.ts';

	import {
		TextAlignJustify,
		ChevronDown,
		Languages,
		Settings,
		Monitor,
		Moon,
		Flag,
		Sun
	} from '@lucide/svelte';
	import { getStoredTheme, isDarkMode, setTheme } from '#lib/tools/theme.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { setLocale } from '#lib/tools/preferences.ts';
	import { getFlagImage } from '#lib/tools/language.ts';
	import { popover } from '#lib/tools/motion.ts';
	import { locale, _ } from 'svelte-i18n';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';

	import SettingsMenu from '#lib/components/SettingsMenu.svelte';

	type MenuKind = 'theme' | 'language' | 'settings' | 'nav';

	const homeHref = resolve('/(tester)');
	const navLinks = [{ href: resolve('/api'), label: 'API' }];
	const menuId = $props.id();

	const themeOptions: { value: Theme; key: string; icon: typeof Monitor }[] = [
		{ value: 'system', key: 'theme.system', icon: Monitor },
		{ value: 'dark', key: 'theme.dark', icon: Moon },
		{ value: 'light', key: 'theme.light', icon: Sun }
	];

	const triggerClass =
		'btn btn-ghost hover:bg-base-100 press min-h-11 min-w-11 gap-1 px-2.5 lg:min-h-10 lg:min-w-0';
	const itemClass = 'btn btn-sm btn-block press justify-start gap-3 text-lg font-medium';
	const linkClass =
		'text-base-content/80 hover:text-base-content focus-visible:text-base-content aria-[current=page]:text-base-content font-medium transition-colors aria-[current=page]:font-semibold';

	let brokenFlags = $state<Record<string, boolean>>({});
	let openMenu = $state<MenuKind | null>(null);
	let navEl = $state<HTMLElement>();
	let triggers = $state<Partial<Record<MenuKind, HTMLButtonElement>>>({});

	let currentTheme = $state<Theme>(page.data.theme ?? 'system');
	let darkSchema = $state(page.data.theme !== 'light');

	const currentLocale = $derived($locale ?? page.data.locale);
	const ModeIcon = $derived(darkSchema ? Moon : Sun);

	function toggleMenu(kind: MenuKind) {
		openMenu = openMenu === kind ? null : kind;
	}

	function changeTheme(theme: Theme) {
		currentTheme = theme;
		setTheme(theme);
		closeMenu();
	}

	function changeLocale(code: string) {
		closeMenu();
		void setLocale(code);
	}

	function closeMenu() {
		openMenu = null;
	}

	function handlePointerDown(event: PointerEvent) {
		if (openMenu && navEl && !navEl.contains(event.target as Node)) {
			openMenu = null;
		}
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && openMenu) {
			const trigger = triggers[openMenu];
			openMenu = null;
			trigger?.focus();
		}
	}

	function isActiveLocale(code: string): boolean {
		return currentLocale === code || currentLocale.startsWith(`${code}-`);
	}

	onMount(() => {
		currentTheme = getStoredTheme() ?? 'system';

		return isDarkMode.subscribe((dark) => {
			darkSchema = dark;
			document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
		});
	});
</script>

<svelte:window onpointerdown={handlePointerDown} onkeydown={handleWindowKeydown} />

<header class="bg-base-200 border-base-content/10 sticky top-0 z-50 border-b">
	<nav bind:this={navEl} aria-label={$_('common.navigation')} class="navbar">
		<div class="navbar-start w-fit lg:w-auto">
			<a
				href={homeHref}
				aria-current={page.url.pathname === homeHref ? 'page' : undefined}
				class="flex items-center gap-2 transition-opacity hover:opacity-80"
			>
				<img src="/favicon.svg" alt="" width="40" height="40" class="h-10 w-10" />
				<span
					class="text-xl font-bold whitespace-nowrap max-[399px]:sr-only min-[420px]:text-2xl"
				>
					Vanity Tester
				</span>
			</a>
		</div>

		<div class="navbar-end flex-1 justify-end gap-1 sm:gap-2">
			<ul class="hidden lg:flex">
				{#each navLinks as link (link.href)}
					<li>
						<a
							href={link.href}
							aria-current={page.url.pathname === link.href ? 'page' : undefined}
							class="rounded-field hover:bg-base-100 aria-[current=page]:bg-base-100 flex h-10 w-24 items-center justify-center text-xl {linkClass}"
						>
							{link.label}
						</a>
					</li>
				{/each}
			</ul>

			<div class="relative">
				<button
					bind:this={triggers.theme}
					type="button"
					class={triggerClass}
					aria-label={$_('theme.label')}
					aria-controls={`${menuId}-theme`}
					aria-expanded={openMenu === 'theme'}
					{@attach tooltip(() =>
						openMenu === 'theme' ? null : { title: $_('theme.label') }
					)}
					onclick={() => toggleMenu('theme')}
				>
					{#key darkSchema}
						<span class="animate-icon-pop inline-flex">
							<ModeIcon class="h-7 w-7" aria-hidden="true" />
						</span>
					{/key}
					<ChevronDown
						class="hidden h-3 w-3 opacity-60 transition-transform duration-200 lg:block {openMenu ===
						'theme'
							? 'rotate-180'
							: ''}"
						aria-hidden="true"
					/>
				</button>

				{#if openMenu === 'theme'}
					<div
						id={`${menuId}-theme`}
						transition:popover
						class="bg-base-300 rounded-box border-base-content/10 shadow-popover absolute right-0 z-20 mt-2 w-52 space-y-1 border p-2"
					>
						{#each themeOptions as option (option.value)}
							{const active = $derived(currentTheme === option.value)}
							<button
								type="button"
								aria-current={active ? 'true' : undefined}
								class="{itemClass} {active
									? 'tint tint-info'
									: 'btn-ghost hover:bg-base-content/10 hover:border-transparent'}"
								onclick={() => changeTheme(option.value)}
							>
								<option.icon
									class="h-5 w-5 shrink-0 {active ? 'animate-icon-pop' : ''}"
									aria-hidden="true"
								/>
								<span>{$_(option.key)}</span>
							</button>
						{/each}
					</div>
				{/if}
			</div>

			<div class="relative">
				<button
					bind:this={triggers.language}
					type="button"
					class={triggerClass}
					aria-label={$_('common.select_language')}
					aria-controls={`${menuId}-language`}
					aria-expanded={openMenu === 'language'}
					{@attach tooltip(() =>
						openMenu === 'language' ? null : { title: $_('common.select_language') }
					)}
					onclick={() => toggleMenu('language')}
				>
					<Languages class="h-7 w-7" aria-hidden="true" />
					<ChevronDown
						class="hidden h-3 w-3 opacity-60 transition-transform duration-200 lg:block {openMenu ===
						'language'
							? 'rotate-180'
							: ''}"
						aria-hidden="true"
					/>
				</button>

				{#if openMenu === 'language'}
					<div
						id={`${menuId}-language`}
						transition:popover
						class="bg-base-300 rounded-box border-base-content/10 shadow-popover absolute right-0 z-20 mt-2 max-h-72 w-64 max-w-[calc(100vw-2rem)] space-y-1 overflow-y-auto border p-2"
					>
						<a
							target="_blank"
							rel="external noopener noreferrer"
							href="https://crowdin.com/project/vanity-tester"
							class="hover:text-ink-accent focus-visible:text-ink-accent rounded-field block py-1 text-center text-base font-medium transition-colors"
							onclick={closeMenu}
						>
							{$_('common.translate')}
						</a>
						<div class="divider my-1"></div>
						{#each page.data.locales as option (option.code)}
							{const active = $derived(isActiveLocale(option.code))}
							<button
								type="button"
								aria-current={active ? 'true' : undefined}
								class="{itemClass} {active
									? 'tint tint-info'
									: 'btn-ghost hover:bg-base-content/10 hover:border-transparent'}"
								onclick={() => changeLocale(option.code)}
							>
								<span class="flex h-4 w-6 shrink-0 items-center justify-center">
									{#if brokenFlags[option.code]}
										<Flag class="h-4 w-4 opacity-70" aria-hidden="true" />
									{:else}
										<img
											src={getFlagImage(option.code)}
											alt=""
											width="24"
											height="16"
											class="h-4 w-6 rounded-sm object-cover"
											loading="lazy"
											onerror={() => (brokenFlags[option.code] = true)}
										/>
									{/if}
								</span>
								<span class="truncate">{option.language}</span>
							</button>
						{/each}
					</div>
				{/if}
			</div>

			<div class="relative">
				<button
					bind:this={triggers.settings}
					type="button"
					class={triggerClass}
					aria-label={$_('settings.label')}
					aria-controls={`${menuId}-settings`}
					aria-expanded={openMenu === 'settings'}
					{@attach tooltip(() =>
						openMenu === 'settings' ? null : { title: $_('settings.label') }
					)}
					onclick={() => toggleMenu('settings')}
				>
					<Settings
						class="h-7 w-7 transition-transform duration-200 {openMenu === 'settings'
							? 'rotate-45'
							: ''}"
						aria-hidden="true"
					/>
					<ChevronDown
						class="hidden h-3 w-3 opacity-60 transition-transform duration-200 lg:block {openMenu ===
						'settings'
							? 'rotate-180'
							: ''}"
						aria-hidden="true"
					/>
				</button>

				{#if openMenu === 'settings'}
					<div
						id={`${menuId}-settings`}
						transition:popover
						class="bg-base-300 rounded-box border-base-content/10 shadow-popover absolute right-0 z-20 mt-2 max-h-[calc(100dvh-6rem)] w-72 max-w-[calc(100vw-2rem)] space-y-1 overflow-y-auto border p-2"
					>
						<SettingsMenu {itemClass} />
					</div>
				{/if}
			</div>

			<div class="relative lg:hidden">
				<button
					bind:this={triggers.nav}
					type="button"
					class={triggerClass}
					aria-label={$_('common.menu')}
					aria-controls={`${menuId}-nav`}
					aria-expanded={openMenu === 'nav'}
					{@attach tooltip(() =>
						openMenu === 'nav' ? null : { title: $_('common.menu') }
					)}
					onclick={() => toggleMenu('nav')}
				>
					<TextAlignJustify class="h-7 w-7" aria-hidden="true" />
				</button>

				{#if openMenu === 'nav'}
					<div
						id={`${menuId}-nav`}
						transition:popover
						class="bg-base-300 rounded-box border-base-content/10 shadow-popover absolute right-0 z-20 mt-2 w-52 space-y-1 border p-2"
					>
						{#each navLinks as link (link.href)}
							<a
								href={link.href}
								aria-current={page.url.pathname === link.href ? 'page' : undefined}
								class="btn btn-sm btn-ghost btn-block hover:bg-base-content/10 aria-[current=page]:bg-base-100 text-xl hover:border-transparent {linkClass}"
								onclick={closeMenu}
							>
								{link.label}
							</a>
						{/each}
					</div>
				{/if}
			</div>
		</div>
	</nav>
</header>
