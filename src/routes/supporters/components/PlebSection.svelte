<script lang="ts">
import { _ } from "#lib/i18n/index.js";

import type { Pleb, SponsorshipTier } from "../sponsors";

let t = $derived($_);

type Props = {
	tier: SponsorshipTier;
	plebs: Pleb[];
	ctaHref: string;
};

let { tier, plebs, ctaHref }: Props = $props();

const tierStyles: Partial<Record<SponsorshipTier["level"], string>> = {
	// Bitcoin orange is an official brand color (#F7931A)
	Pleb: "border-[#F7931A]/40 bg-[#F7931A]/5 dark:border-[#F7931A]/40 dark:bg-[#F7931A]/[0.08]",
};

let activeTooltip: string | null = $state(null);
// tracks plebs whose avatar and robohash both failed
let brokenAvatars = $state(new Set<string>());

function onAvatarError(e: Event, pleb: Pleb) {
	const img = e.currentTarget as HTMLImageElement;
	const robohash = `https://robohash.org/${pleb.id}?set=set1&size=64x64`;
	if (img.src !== robohash) {
		img.src = robohash;
	} else {
		// robohash also failed — fall back to initials
		brokenAvatars = new Set(brokenAvatars).add(pleb.id);
	}
}

function onTouchEnd(pleb: Pleb, e: TouchEvent) {
	// Keep the tap from bubbling to the svelte:window handler below,
	// which would immediately clear the tooltip this tap just opened
	// (was the |stopPropagation modifier pre-runes)
	e.stopPropagation();
	if (activeTooltip === pleb.id) {
		// Already showing — let the tap through to follow the link
		activeTooltip = null;
	} else {
		// First tap — show tooltip, block navigation
		e.preventDefault();
		activeTooltip = pleb.id;
	}
}
</script>

<svelte:window
	ontouchend={() => {
		activeTooltip = null;
	}}
/>

<div class="rounded-2xl border px-3 py-6 text-left shadow-sm sm:px-6 {tierStyles[tier.level] ?? ''}">
	<div class="mb-6 space-y-1">
		<h3 class="text-2xl font-bold text-primary dark:text-white">{tier.level}s</h3>
		<p class="text-base text-body/70 dark:text-slate-400">{t(tier.headlineKey)}</p>
	</div>

	<div class="flex flex-wrap justify-center gap-4">
		{#each plebs as pleb (pleb.id)}
			{#if pleb.url}
				<a
					href={pleb.url}
					target="_blank"
					rel="noopener noreferrer"
					class="group relative transition-transform duration-150 hover:-translate-y-0.5"
					ontouchend={(e) => onTouchEnd(pleb, e)}
				>
					{#if brokenAvatars.has(pleb.id)}
						<div
							class="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/60 bg-[#F7931A]/20 text-xl font-bold text-[#F7931A] shadow-md dark:border-white/20 dark:bg-[#F7931A]/15 dark:text-[#F9A136]"
						>
							{pleb.name[0]}
						</div>
					{:else}
						<img
							src={pleb.avatar ?? `https://robohash.org/${pleb.id}?set=set1&size=64x64`}
							alt={pleb.name}
							class="h-16 w-16 rounded-full border-2 border-white/60 object-cover shadow-md group-hover:border-link dark:border-white/20"
							onerror={(e) => onAvatarError(e, pleb)}
						/>
					{/if}
					<!-- Desktop: CSS hover. Mobile: controlled by activeTooltip -->
					<span
						class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-center text-xs text-white transition-opacity dark:bg-gray-700
					{activeTooltip === pleb.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}"
					>
						<span class="block font-medium">{pleb.name}</span>
						{#if pleb.sats}
							<span class="block opacity-75">{pleb.sats.toLocaleString()} sats</span>
						{/if}
					</span>
				</a>
			{:else}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class="group relative"
					ontouchend={(e) => onTouchEnd(pleb, e)}
				>
					{#if brokenAvatars.has(pleb.id)}
						<div
							class="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/60 bg-[#F7931A]/20 text-xl font-bold text-[#F7931A] shadow-md dark:border-white/20 dark:bg-[#F7931A]/15 dark:text-[#F9A136]"
						>
							{pleb.name[0]}
						</div>
					{:else}
						<img
							src={pleb.avatar ?? `https://robohash.org/${pleb.id}?set=set1&size=64x64`}
							alt={pleb.name}
							class="h-16 w-16 rounded-full border-2 border-white/60 object-cover shadow-md dark:border-white/20"
							onerror={(e) => onAvatarError(e, pleb)}
						/>
					{/if}
					<span
						class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-center text-xs text-white transition-opacity dark:bg-gray-700
							{activeTooltip === pleb.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}"
					>
						<span class="block font-medium">{pleb.name}</span>
						{#if pleb.sats}
							<span class="block opacity-75">{pleb.sats.toLocaleString()} sats</span>
						{/if}
					</span>
				</div>
			{/if}
		{/each}

		<!-- CTA -->
		<a
			href={ctaHref}
			target="_blank"
			rel="noopener noreferrer"
			class="group relative transition-transform duration-150 hover:-translate-y-0.5"
		>
			<div
				class="flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-link/50 bg-white/60 text-2xl font-light text-link shadow-md transition-colors group-hover:border-link group-hover:bg-white dark:bg-slate-900/40 dark:group-hover:bg-slate-900/70"
			>
				+
			</div>
		</a>
	</div>

	<div
		class="mt-6 flex items-center justify-center gap-2 border-t border-black/10 pt-4 dark:border-white/10"
	>
		<span class="text-xs text-body/50 dark:text-slate-500">{t("supporters.individual.poweredBy")}</span>
		<a
			href="https://geyser.fund/project/btcmap/leaderboard"
			target="_blank"
			rel="noopener noreferrer"
			class="flex items-center gap-1.5 opacity-50 transition-opacity hover:opacity-80"
		>
			<img src="https://geyser.fund/logo-brand.svg" alt="Geyser" class="h-4 w-auto" />
		</a>
	</div>
</div>
