<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import { buildMerchantMapHref } from "#lib/merchantDrawerHash.js";
import type { PlaceFeature } from "#lib/placeKind.js";
import type { MerchantPageData } from "#lib/types.js";
import Icon from "$components/Icon.svelte";
import SaveButton from "$components/SaveButton.svelte";
import StaticMapPreview from "$components/StaticMapPreview.svelte";

import MerchantFeatures from "./MerchantFeatures.svelte";

// Compact identity hero: a non-interactive map preview with Save +
// "Open map" overlaid on top, and the name and address below the map, where
// they wrap instead of being cut off (#1777).
type Props = {
	id: MerchantPageData["id"];
	name: string;
	// Translated category name ("Café"), when the tags name a known one
	category?: string;
	address?: string;
	features?: PlaceFeature[];
	// Already-resolved Material icon name for the category marker.
	icon: string;
	lat: number;
	long: number;
	boosted?: boolean;
	deleted?: boolean;
};

let {
	id,
	name,
	category,
	address,
	features = [],
	icon,
	lat,
	long,
	boosted = false,
	deleted = false,
}: Props = $props();
</script>

<!-- Composited WebGL canvases escape ancestor rounded clipping: `isolate`
     fixes Blink/WebKit, but Firefox's GPU compositor ignores ancestor
     overflow AND clip-path for the canvas layer — only a radius on the
     canvas itself clips reliably everywhere. 23px = the section's 1.5rem
     minus its 1px border, so the curves stay concentric. Only the top
     corners: the name block closes the card below the map. -->
<section
	class="isolate overflow-hidden rounded-3xl border border-gray-300 dark:border-white/20 dark:bg-white/5 [&_.maplibregl-canvas]:rounded-t-[23px]"
>
	<div class="relative h-40">
		<StaticMapPreview {lat} {long} />

		<!-- location marker, centred on the merchant -->
		<div
			class="pointer-events-none absolute top-1/2 left-1/2 z-[1] -translate-x-1/2 -translate-y-full drop-shadow-md"
		>
			<svg width="30" height="38" viewBox="0 0 32 40" class={deleted ? 'text-gray-500' : boosted ? 'text-bitcoin' : 'text-link'}>
				<path
					d="M16 1C8.27 1 2 7.27 2 15c0 9.5 14 24 14 24s14-14.5 14-24C30 7.27 23.73 1 16 1z"
					fill="currentColor"
					stroke="#fff"
					stroke-width="1.5"
				/>
				<circle cx="16" cy="15" r="5" fill="#fff" />
			</svg>
		</div>

		<!-- Save and the map link share one row: Save keeps its width and the
		     link wraps in the rest, so a long label does not cover Save -->
		<div class="absolute inset-x-3 top-3 z-10 flex items-start gap-2">
			{#if !deleted}
				<div class="shrink-0">
					<SaveButton id={Number(id)} type="place" class="!mx-0 !w-auto shadow-md" />
				</div>
			{/if}

			<a
				href={buildMerchantMapHref(id, lat, long)}
				class="ml-auto inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-primary shadow-sm backdrop-blur transition-colors hover:text-link dark:border-white/20 dark:bg-black/40 dark:text-white"
			>
				{$_('info.openMap')}
				<svg class="w-3 shrink-0" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
					<path d="M3 13L13 3M13 3H5.5M13 3V10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
				</svg>
			</a>
		</div>
	</div>

	<div class="flex items-start gap-3 p-4">
		<div
			class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full {deleted
				? 'bg-gray-400 dark:bg-gray-600'
				: boosted
					? 'bg-bitcoin'
					: 'bg-link'}"
		>
			<Icon w="26" h="26" class="text-white" {icon} type="material" />
		</div>
		<div class="min-w-0">
			<h1 class="text-2xl leading-tight font-semibold break-words text-primary dark:text-white">
				{name}
				{#if deleted}
					<span class="text-base text-red-600 dark:text-red-400">({$_('merchant.deleted')})</span>
				{/if}
			</h1>
			{#if category}
				<p class="mt-0.5 text-sm font-medium text-body dark:text-white/80">{category}</p>
			{/if}
			{#if address}
				<p class="mt-1 text-sm break-words text-body dark:text-white/70">{address}</p>
			{/if}
			{#if features.length}
				<div class="mt-3">
					<MerchantFeatures {features} />
				</div>
			{/if}
		</div>
	</div>
</section>
