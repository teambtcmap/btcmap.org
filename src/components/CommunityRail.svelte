<script lang="ts">
import rewind from "@mapbox/geojson-rewind";
import type { Feature, FeatureCollection } from "geojson";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { onMount } from "svelte";
import { fly } from "svelte/transition";

import { MAP_PANEL_MARGIN } from "#lib/constants.js";
import { _ } from "#lib/i18n/index.js";
import { merchantDrawer } from "#lib/merchantDrawerStore.js";
import { merchantList } from "#lib/merchantListStore.js";
import { areas } from "#lib/store.js";
import { areasSync } from "#lib/sync/areas.js";
import type { Area } from "#lib/types.js";
import { areaIconSrc, getCommunitiesAtCoordinates } from "#lib/utils.js";

import { resolve } from "$app/paths";

// Community rail rendered alongside /map. Preview polygon lives on a
// dedicated GeoJSON source + fill/outline layers added once and reused
// — re-using the layer beats re-adding it per hover when the user
// rapid-fires the avatars.

const DESKTOP_FLY = { duration: 280, y: 10 };
const MOBILE_FLY = { duration: 280, y: -10 };

const SOURCE_ID = "community-preview";
const FILL_LAYER_ID = "community-preview-fill";
const OUTLINE_LAYER_ID = "community-preview-outline";

const EMPTY_FC: FeatureCollection = { type: "FeatureCollection", features: [] };

export let lat: number | null = null;
export let lon: number | null = null;
export let zoom: number | null = null;
export let map: MapLibreMap | undefined = undefined;

const MIN_ZOOM = 6;
const MOBILE_VISIBLE_LIMIT = 4;

$: allCommunities =
	lat !== null && lon !== null && zoom !== null && zoom >= MIN_ZOOM
		? getCommunitiesAtCoordinates(lat, lon, $areas)
		: [];

$: mobileVisible = allCommunities.slice(0, MOBILE_VISIBLE_LIMIT);
$: mobileOverflow = Math.max(0, allCommunities.length - MOBILE_VISIBLE_LIMIT);

let previewCommunityId: string | null = null;
let layersAdded = false;

// Clear hover preview if the previewed community is no longer visible
// (rail removed by pan / zoom-out before mouseleave/blur fires).
$: if (
	previewCommunityId &&
	!allCommunities.some((c) => c.id === previewCommunityId)
) {
	clearPreview();
}

const avatarUrl = (community: Area): string =>
	areaIconSrc(community.id, community.tags["icon:square"], 64);

const communityHref = (community: Area): string =>
	resolve(`community/${encodeURIComponent(community.id)}`);

const handleImgError = (e: Event) => {
	const img = e.currentTarget as HTMLImageElement;
	img.src = "/images/bitcoin.svg";
};

const ensureLayers = (m: MapLibreMap) => {
	if (layersAdded) return;
	if (!m.getSource(SOURCE_ID)) {
		m.addSource(SOURCE_ID, { type: "geojson", data: EMPTY_FC });
	}
	if (!m.getLayer(FILL_LAYER_ID)) {
		m.addLayer({
			id: FILL_LAYER_ID,
			type: "fill",
			source: SOURCE_ID,
			paint: {
				"fill-color": "#F7931A",
				"fill-opacity": 0.3,
			},
		});
	}
	if (!m.getLayer(OUTLINE_LAYER_ID)) {
		m.addLayer({
			id: OUTLINE_LAYER_ID,
			type: "line",
			source: SOURCE_ID,
			paint: {
				"line-color": "#000000",
				"line-width": 1,
			},
		});
	}
	layersAdded = true;
};

function clearPreview() {
	previewCommunityId = null;
	if (!map) return;
	const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
	source?.setData(EMPTY_FC);
}

function showPreview(community: Area) {
	if (!map || !community.tags.geo_json) return;
	ensureLayers(map);
	const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
	if (!source) return;
	try {
		// Right-hand-rule winding for fill rendering correctness.
		const gj = rewind(community.tags.geo_json, true) as
			| Feature
			| FeatureCollection;
		source.setData(gj);
		previewCommunityId = community.id;
	} catch (e) {
		console.error("CommunityRail: failed to draw preview", e);
	}
}

onMount(() => {
	// /map doesn't otherwise sync the areas store; trigger it here so the
	// rail has data. areasSync has its own 5-min cache.
	areasSync();
});

// No onDestroy map cleanup: /map (the owner) calls map.remove() in its
// own onDestroy, which runs before this child component's fragment is
// torn down. By that point the MapLibre Map's internal `style` is
// undefined, so any m.getLayer / m.getSource here threw
//   Cannot read properties of undefined (reading 'getLayer')
// even though `if (!map) return` passed — the JS object still exists,
// the bare-method `m.getLayer` just deferences a now-undefined `m.style`.
// map.remove() already disposes our sources and layers.
</script>

{#if allCommunities.length > 0}
	<!-- Desktop: bottom-right, above the attribution. The merchant drawer + list
	     panel live on the left side of the map, so the rail's right offset is
	     fixed. -->
	<div
		class="pointer-events-none absolute bottom-10 z-[1001] hidden flex-col-reverse gap-2 md:flex"
		style="right: {MAP_PANEL_MARGIN}px"
	>
		{#each allCommunities as community (community.id)}
			<a
				href={communityHref(community)}
				title={community.tags.name}
				aria-label={community.tags.name}
				on:mouseenter={() => showPreview(community)}
				on:mouseleave={clearPreview}
				on:focus={() => showPreview(community)}
				on:blur={clearPreview}
				transition:fly={DESKTOP_FLY}
				class="pointer-events-auto block h-10 w-10 overflow-hidden rounded-full border border-white bg-white shadow-md hover:ring-2 hover:ring-link dark:border-dark dark:bg-dark"
			>
				<img
					loading="lazy"
					src={avatarUrl(community)}
					alt={community.tags.name}
					class="h-full w-full object-cover"
					on:error={handleImgError}
				/>
			</a>
		{/each}
	</div>

	<!-- Mobile: top-left. Hidden when drawer or list panel is open. -->
	<div
		class="pointer-events-none absolute top-3 left-3 z-[1001] flex flex-col gap-1.5 md:hidden"
		class:hidden={$merchantDrawer.isOpen || $merchantList.isOpen}
	>
		{#each mobileVisible as community (community.id)}
			<a
				href={communityHref(community)}
				title={community.tags.name}
				aria-label={community.tags.name}
				transition:fly={MOBILE_FLY}
				class="pointer-events-auto block h-8 w-8 overflow-hidden rounded-full border border-white bg-white shadow-md dark:border-dark dark:bg-dark"
			>
				<img
					loading="lazy"
					src={avatarUrl(community)}
					alt={community.tags.name}
					class="h-full w-full object-cover"
					on:error={handleImgError}
				/>
			</a>
		{/each}
		{#if mobileOverflow > 0}
			<a
				href={resolve('/communities/map')}
				title={$_('communityMap.moreCommunities', { values: { count: mobileOverflow } })}
				aria-label={$_('communityMap.viewAllCommunities')}
				transition:fly={MOBILE_FLY}
				class="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-white bg-white text-xs font-semibold text-primary shadow-md dark:border-dark dark:bg-dark dark:text-white"
			>
				+{mobileOverflow}
			</a>
		{/if}
	</div>
{/if}
