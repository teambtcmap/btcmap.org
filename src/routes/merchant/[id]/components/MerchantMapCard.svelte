<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import { buildMerchantMapHref } from "#lib/merchantDrawerHash.js";
import type { MerchantPageData } from "#lib/types.js";
import CopyButton from "$components/CopyButton.svelte";
import StaticMapPreview from "$components/StaticMapPreview.svelte";

// A non-interactive map preview with "Open map" on top. On the phone it
// leads the page above the header, or, with `strip` (a place with photos,
// #1779), follows the actions as a strip with the address and Copy. At lg+
// it heads the sidebar with the address and Copy below the map (#1793).
type Props = {
	id: MerchantPageData["id"];
	address?: string;
	lat: number;
	long: number;
	boosted?: boolean;
	deleted?: boolean;
	// Phone only: a short strip that shows the address
	strip?: boolean;
};

let {
	id,
	address,
	lat,
	long,
	boosted = false,
	deleted = false,
	strip = false,
}: Props = $props();
</script>

<!-- Composited WebGL canvases escape ancestor rounded clipping: `isolate`
     fixes Blink/WebKit, but Firefox's GPU compositor ignores ancestor
     overflow AND clip-path for the canvas layer — only a radius on the
     canvas itself clips reliably everywhere. 23px = the section's 1.5rem
     minus its 1px border, so the curves stay concentric. At lg+ only the
     top corners: the address row closes the card below the map. -->
<section
	class="isolate overflow-hidden rounded-3xl border border-gray-300 dark:border-white/20 dark:bg-white/5 [&_.maplibregl-canvas]:rounded-[23px] {address
		? strip
			? '[&_.maplibregl-canvas]:rounded-b-none'
			: 'lg:[&_.maplibregl-canvas]:rounded-b-none'
		: ''}"
>
	<div class="relative lg:h-40 {strip ? 'h-24' : 'h-40'}">
		<StaticMapPreview {lat} {long} />

		<!-- location marker, centred on the merchant -->
		<div
			class="pointer-events-none absolute top-1/2 left-1/2 z-[1] -translate-x-1/2 -translate-y-full drop-shadow-md"
		>
			<svg width="30" height="38" viewBox="0 0 32 40" class={deleted ? 'text-gray-500' : boosted ? 'text-bitcoin' : 'text-brand'}>
				<path
					d="M16 1C8.27 1 2 7.27 2 15c0 9.5 14 24 14 24s14-14.5 14-24C30 7.27 23.73 1 16 1z"
					fill="currentColor"
					stroke="#fff"
					stroke-width="1.5"
				/>
				<circle cx="16" cy="15" r="5" fill="#fff" />
			</svg>
		</div>

		<a
			href={buildMerchantMapHref(id, lat, long)}
			class="absolute top-3 right-3 z-10 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-1 rounded-lg border border-gray-300 bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-primary shadow-sm backdrop-blur transition-colors hover:text-link dark:border-white/20 dark:bg-black/40 dark:text-white"
		>
			{$_('info.openMap')}
			<svg class="w-3 shrink-0" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
				<path d="M3 13L13 3M13 3H5.5M13 3V10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
			</svg>
		</a>
	</div>

	<!-- With the map on top, the phone shows the address in the header right
	     below it; the strip further down repeats it with Copy -->
	{#if address}
		<div class="items-end gap-2 p-4 lg:flex {strip ? 'flex' : 'hidden'}">
			<div class="min-w-0 flex-1">
				<p class="text-xs font-semibold tracking-wide text-body uppercase dark:text-white/60">
					{$_('merchant.address')}
				</p>
				<p class="mt-1 text-sm break-words text-primary dark:text-white">{address}</p>
			</div>
			<CopyButton
				value={address}
				label={$_('merchant.copyAddress')}
				copiedLabel={$_('merchant.addressCopied')}
				text={$_('merchant.copy')}
				copiedText={$_('merchant.copied')}
				class="-mx-2 -my-1 w-fit shrink-0 rounded-md px-2 py-1 text-sm font-semibold whitespace-nowrap text-link transition-colors hover:bg-link/10 hover:text-hover dark:hover:bg-white/10"
			/>
		</div>
	{/if}
</section>
