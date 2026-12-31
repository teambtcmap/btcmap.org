<script lang="ts">
import "maplibre-gl/dist/maplibre-gl.css";

import type { GeoJSON } from "geojson";
import type {
	GeoJSONSource,
	MapLayerMouseEvent,
	Map as MapLibreMap,
} from "maplibre-gl";
import { onDestroy, untrack } from "svelte";
import type { Instance } from "tippy.js";
import tippy from "tippy.js";

import { CLUSTERING_DISABLED_ZOOM } from "#lib/constants.js";
import { _ } from "#lib/i18n/index.js";
import { computeBbox } from "#lib/map/bbox.js";
import type { BtcmapMapHandle } from "#lib/map/createMap.js";
import { createBtcmapMap } from "#lib/map/createMap.js";
import {
	ensureCommentBadgeSprite,
	ensureSpritesForPlaces,
} from "#lib/map/maplibreSprites.js";
import { theme } from "#lib/theme.js";
import type { Grade, Place } from "#lib/types.js";
import { getGrade, gradeTable, isBoosted } from "#lib/utils.js";
import AreaMerchantDrawer from "$components/area/AreaMerchantDrawer.svelte";
import Icon from "$components/Icon.svelte";
import MapLoadingEmbed from "$components/MapLoadingEmbed.svelte";
import MapUnsupportedFallback from "$components/MapUnsupportedFallback.svelte";
import ShowTags from "$components/ShowTags.svelte";
import TaggingIssues from "$components/TaggingIssues.svelte";

type Props = {
	name: string;
	geoJSON: GeoJSON;
	filteredPlaces: Place[];
	// Latest report's up_to_date_percent for this area (same source AreaStats
	// renders); undefined when the area has no report rows, or when the reports
	// fetch failed — the stars stay in their loading state rather than
	// fabricating a grade.
	upToDatePercent?: number | undefined;
	// Validated box:* camera hint from the SSR bundle (see areaSectionLoad).
	// Camera-only, never containment; null falls back to fitting the polygon.
	cameraBbox?: [number, number, number, number] | null;
};

let {
	name,
	geoJSON,
	filteredPlaces,
	upToDatePercent = undefined,
	cameraBbox = null,
}: Props = $props();

type PlaceFeature = {
	type: "Feature";
	geometry: { type: "Point"; coordinates: [number, number] };
	properties: {
		id: number;
		boosted: boolean;
		icon: string;
		comments: number;
	};
};

type PlaceFeatureCollection = {
	type: "FeatureCollection";
	features: PlaceFeature[];
};

const EMPTY_COLLECTION: PlaceFeatureCollection = {
	type: "FeatureCollection",
	features: [],
};

const AREA_OUTLINE_COLOR = "#0E95AF";

// Local drawer state — mirrors the legacy Leaflet AreaMap component.
let selectedMerchantId = $state<number | null>(null);

const openDrawer = (id: number) => {
	selectedMerchantId = id;
};

const closeDrawer = () => {
	selectedMerchantId = null;
};

// Round before grading so the stars agree with AreaStats, which displays the
// same value via toFixed(0) — a fractional 94.6 must not show "95%" in Stats
// while the header grades it below the 95% five-star boundary.
const grade: Grade | undefined = $derived(
	upToDatePercent === undefined
		? undefined
		: getGrade(Math.round(upToDatePercent)),
);

let gradeTooltip = $state<HTMLButtonElement>();
let gradeTippy: Instance | undefined;

// The grade table, created once; its text follows the app language
$effect(() => {
	if (!gradeTooltip) return;
	const content = gradeTable($_);
	if (gradeTippy) gradeTippy.setContent(content);
	else gradeTippy = tippy(gradeTooltip, { content, allowHTML: true });
});

let mapContainer = $state<HTMLDivElement>();
// The MapLibre map goes to its own code as is: raw, not a proxy
let map = $state.raw<MapLibreMap>();
let mapHandle: BtcmapMapHandle | undefined;
let mapLoaded = $state(false);
let styleLoaded = $state(false);
// Track last-applied props by reference so the area-change reactive only
// fires on genuine prop turnover, not on theme-swap styleLoaded toggles.
let lastAppliedGeoJSON: GeoJSON | undefined;
let lastAppliedFilteredPlaces: Place[] | undefined;

const buildFeatureCollection = (list: Place[]): PlaceFeatureCollection => ({
	type: "FeatureCollection",
	features: list
		.filter((p) => !p.deleted_at)
		.map((p) => ({
			type: "Feature",
			geometry: { type: "Point", coordinates: [p.lon, p.lat] },
			properties: {
				id: p.id,
				boosted: isBoosted(p),
				icon: p.icon ?? "question_mark",
				comments: p.comments ?? 0,
			},
		})),
});

// Register the area polygon source + outline layer. Re-runs on every style
// reload so a theme swap doesn't strip the overlay. When the source already
// exists, setData updates its geometry — this is the merchants-section
// navigation path (e.g. /community/lugano/merchants → /community/zurich/merchants
// reuses this component instance, see the dataInitialized reactive below).
const addAreaLayer = (m: MapLibreMap) => {
	const existing = m.getSource("area") as GeoJSONSource | undefined;
	if (existing) {
		existing.setData(geoJSON);
	} else {
		m.addSource("area", {
			type: "geojson",
			data: geoJSON,
		});
	}
	if (!m.getLayer("area-outline")) {
		m.addLayer({
			id: "area-outline",
			type: "line",
			source: "area",
			paint: {
				"line-color": AREA_OUTLINE_COLOR,
				"line-width": 2,
			},
		});
	}
};

const addPlacesLayers = (m: MapLibreMap) => {
	if (!m.getSource("places")) {
		m.addSource("places", {
			type: "geojson",
			data: EMPTY_COLLECTION,
			// Source-side clustering. Dense communities (cities with hundreds
			// of merchants) otherwise render every pin individually — both
			// visually noisy at low zoom and a render-perf hit. clusterMaxZoom
			// matches /map: above CLUSTERING_DISABLED_ZOOM (17) all points
			// render unclustered.
			cluster: true,
			clusterRadius: 80,
			clusterMaxZoom: CLUSTERING_DISABLED_ZOOM - 1,
		});
	}

	if (!m.getLayer("cluster-discs")) {
		m.addLayer({
			id: "cluster-discs",
			type: "circle",
			source: "places",
			filter: ["has", "point_count"],
			paint: {
				"circle-color": [
					"step",
					["get", "point_count"],
					"#22c55e", // green-500 (small)
					25,
					"#eab308", // yellow-500
					100,
					"#f97316", // orange-500 (large)
				],
				"circle-radius": ["step", ["get", "point_count"], 16, 25, 22, 100, 28],
				"circle-stroke-width": 2,
				"circle-stroke-color": "rgba(255, 255, 255, 0.85)",
				"circle-opacity": 0.85,
			},
		});
	}

	if (!m.getLayer("cluster-count")) {
		m.addLayer({
			id: "cluster-count",
			type: "symbol",
			source: "places",
			filter: ["has", "point_count"],
			layout: {
				"text-field": ["get", "point_count_abbreviated"],
				"text-font": ["Noto Sans Bold"],
				"text-size": 12,
				"text-allow-overlap": true,
				"text-ignore-placement": true,
			},
			paint: {
				"text-color": "#000",
			},
		});
	}

	if (!m.getLayer("unclustered-point")) {
		m.addLayer({
			id: "unclustered-point",
			type: "symbol",
			source: "places",
			filter: ["!", ["has", "point_count"]],
			layout: {
				// Defensive coalesce — guards against any null icon value
				// surfacing as the "Expected number, found null" tile-compile
				// error we previously hit when clustering met null props.
				"icon-image": [
					"concat",
					"pin-",
					["case", ["coalesce", ["get", "boosted"], false], "b", "r"],
					"-",
					["coalesce", ["get", "icon"], "question_mark"],
				],
				"icon-size": 1,
				"icon-anchor": "bottom",
				"icon-allow-overlap": true,
				"icon-ignore-placement": true,
				"icon-rotation-alignment": "viewport",
				"icon-pitch-alignment": "viewport",
			},
		});
	}

	if (!m.getLayer("comment-badge")) {
		m.addLayer({
			id: "comment-badge",
			type: "symbol",
			source: "places",
			filter: [
				"all",
				["!", ["has", "point_count"]],
				[">", ["coalesce", ["get", "comments"], 0], 0],
			],
			layout: {
				"icon-image": "comment-badge-bg",
				"icon-size": 1,
				"icon-allow-overlap": true,
				"icon-ignore-placement": true,
				"icon-rotation-alignment": "viewport",
				"icon-pitch-alignment": "viewport",
				"icon-offset": [10, -36],
			},
		});
	}

	if (!m.getLayer("comment-badge-count")) {
		m.addLayer({
			id: "comment-badge-count",
			type: "symbol",
			source: "places",
			filter: [
				"all",
				["!", ["has", "point_count"]],
				[">", ["coalesce", ["get", "comments"], 0], 0],
			],
			layout: {
				"text-field": ["to-string", ["coalesce", ["get", "comments"], 0]],
				"text-font": ["Noto Sans Bold"],
				"text-size": 11,
				"text-allow-overlap": true,
				"text-ignore-placement": true,
				"text-rotation-alignment": "viewport",
				"text-pitch-alignment": "viewport",
				"text-offset": [10 / 11, -36 / 11],
			},
			paint: {
				"text-color": "#fff",
			},
		});
	}
};

const syncPlacesSource = (m: MapLibreMap, list: Place[]) => {
	const source = m.getSource("places") as GeoJSONSource | undefined;
	if (!source) return;
	const collection = buildFeatureCollection(list);
	source.setData(collection);
	ensureSpritesForPlaces(m, list);
	// E2E test hook, same idea as /map's __mapPlacesCount: the pins are on a
	// WebGL canvas, so the area specs read how many places this area's map
	// got. No-op outside tests.
	if (typeof window !== "undefined") {
		(
			window as unknown as { __areaMapPlaces?: { name: string; count: number } }
		).__areaMapPlaces = { name, count: collection.features.length };
	}
};

// Register sprites + sources + layers + interaction handlers once per style.
// Called from both the initial `load` event and from subsequent `style.load`
// events fired after `setStyle()` on theme change. Camera placement is
// intentionally NOT done here — see fitToArea below; theme swaps must
// preserve the user's pan/zoom.
const initializeMapContents = (m: MapLibreMap) => {
	ensureCommentBadgeSprite(m);
	addAreaLayer(m);
	addPlacesLayers(m);
	syncPlacesSource(m, filteredPlaces);
};

const fitToArea = (m: MapLibreMap, animate = false) => {
	// The curated box:* hint wins over deriving a box from the polygon —
	// communities author it to frame their area better than a raw bbox.
	const bbox = cameraBbox ?? computeBbox(geoJSON);
	if (!bbox) return;
	m.fitBounds(
		[
			[bbox[0], bbox[1]],
			[bbox[2], bbox[3]],
		],
		{ padding: 40, animate, duration: animate ? 300 : 0 },
	);
};

const handleMarkerClick = (e: MapLayerMouseEvent) => {
	const feature = e.features?.[0];
	const placeId = feature?.properties?.id;
	if (typeof placeId !== "number") return;
	openDrawer(placeId);
	// Stop the click from bubbling to the map-level handler that closes the drawer.
	e.originalEvent?.stopPropagation?.();
};

const setPointerCursor = () => {
	if (map) map.getCanvas().style.cursor = "pointer";
};
const resetCursor = () => {
	if (map) map.getCanvas().style.cursor = "";
};

const attachInteractions = (m: MapLibreMap) => {
	m.on("click", "unclustered-point", handleMarkerClick);
	m.on("mouseenter", "unclustered-point", setPointerCursor);
	m.on("mouseleave", "unclustered-point", resetCursor);

	// Cluster click → zoom into the cluster's expansionZoom (drills through
	// the cluster tree until points unclumped).
	m.on("click", "cluster-discs", async (e: MapLayerMouseEvent) => {
		const feature = e.features?.[0];
		if (!feature) return;
		const clusterId = feature.properties?.cluster_id;
		if (typeof clusterId !== "number") return;
		const source = m.getSource("places") as GeoJSONSource | undefined;
		if (!source) return;
		try {
			const zoom = await source.getClusterExpansionZoom(clusterId);
			const geom = feature.geometry as unknown as {
				coordinates: [number, number];
			};
			m.easeTo({ center: geom.coordinates, zoom, duration: 300 });
		} catch (err) {
			console.error("AreaMap cluster expansion failed", err);
		}
		e.originalEvent?.stopPropagation?.();
	});
	m.on("mouseenter", "cluster-discs", setPointerCursor);
	m.on("mouseleave", "cluster-discs", resetCursor);

	// Bare map click → close any open drawer (mirrors legacy Leaflet behavior).
	m.on("click", (e: MapLayerMouseEvent) => {
		if (!map) return;
		const hits = map.queryRenderedFeatures(e.point, {
			layers: ["unclustered-point", "cluster-discs"],
		});
		if (hits.length > 0) return;
		if (selectedMerchantId !== null) closeDrawer();
	});
};

let dataInitialized = $state(false);
let destroyed = false;
let webglUnsupported = $state(false);

onDestroy(() => {
	destroyed = true;
	gradeTippy?.destroy();
	mapHandle?.destroy();
	mapHandle = undefined;
	map = undefined;
});

// The bring-up (WebGL check, dynamic import, controls, theme-swap state
// machine) lives in createBtcmapMap; this component supplies the area
// overlays and the first-load camera/interaction wiring. The shared sprite
// cache evicts resolved promises on completion, so any sprites that didn't
// survive a theme swap regenerate lazily against the new style.
const initializeMap = async () => {
	// The container is bound before the first effect runs
	if (dataInitialized || !mapContainer) return;
	dataInitialized = true;

	const outcome = await createBtcmapMap({
		container: mapContainer,
		theme: $theme,
		isCancelled: () => destroyed,
		registerOverlays: (m) => initializeMapContents(m),
		onFirstLoad: (m) => {
			fitToArea(m);
			attachInteractions(m);
			mapLoaded = true;
			lastAppliedGeoJSON = geoJSON;
			lastAppliedFilteredPlaces = filteredPlaces;
		},
		onStyleReadyChange: (ready) => {
			styleLoaded = ready;
		},
	});

	if (outcome.status === "unsupported") {
		webglUnsupported = true;
		return;
	}
	if (outcome.status === "cancelled") return;
	// Teardown can interleave with the await above (SvelteKit navigation runs
	// in microtask continuations) — destroy the just-created map instead of
	// leaking a WebGL context onDestroy already missed.
	if (destroyed) {
		outcome.handle.destroy();
		return;
	}
	mapHandle = outcome.handle;
	map = outcome.handle.map;
};

// Effects run in the browser only, after the first render
$effect(() => {
	if (geoJSON && filteredPlaces && !dataInitialized)
		untrack(() => initializeMap());
});

// The merchants section page (community/[area]/merchants,
// country/[area]/merchants) reuses this AreaMap instance across
// community-to-community (and country-to-country) navigation. When the user
// clicks through to another area, geoJSON and filteredPlaces change by
// reference but `dataInitialized` stays true, so initializeMap doesn't
// re-run. Without this reactive the previous area's outline + pins would
// persist over the new area's coordinates.
//
// Compare references (not identity-equality) so that theme-swap-driven
// styleLoaded toggles don't trigger spurious rebuilds — only true prop
// changes do.
$effect(() => {
	// Both props are read on every run, before the guard, as the $: block
	// depended on both: should the new places of another area come after
	// its outline, the effect has to run again for them.
	const currentGeoJSON = geoJSON;
	const currentPlaces = filteredPlaces;
	if (
		map &&
		styleLoaded &&
		dataInitialized &&
		(currentGeoJSON !== lastAppliedGeoJSON ||
			currentPlaces !== lastAppliedFilteredPlaces)
	) {
		const m = map;
		untrack(() => {
			lastAppliedGeoJSON = currentGeoJSON;
			lastAppliedFilteredPlaces = currentPlaces;
			const areaSource = m.getSource("area") as GeoJSONSource | undefined;
			areaSource?.setData(currentGeoJSON);
			syncPlacesSource(m, currentPlaces);
			// Drawer pinned to a merchant that the new area doesn't contain →
			// close it so the user isn't staring at details for a place that's
			// no longer on the map. MultiPlaceMap has the same guard.
			if (
				selectedMerchantId !== null &&
				!currentPlaces.some((p) => p.id === selectedMerchantId)
			) {
				closeDrawer();
			}
			fitToArea(m, true);
		});
	}
});

$effect(() => {
	if (map && styleLoaded) mapHandle?.setTheme($theme);
});
</script>

<section id="map-section">
	<!-- prettier-ignore -->
	<h3
		class="rounded-t-3xl border border-b-0 border-gray-300 p-5 text-center text-lg font-semibold text-primary md:text-left dark:border-white/95 dark:bg-white/10 dark:text-white"
	>
		{$_('area.mapTitle', { values: { name: name || $_('area.defaultName') } })}
		<div class="flex items-center space-x-1 text-link">
			{#if dataInitialized && mapLoaded && grade !== undefined}
				<div class="flex items-center space-x-1">
					{#each Array(grade) as _star, index (index)}
						<Icon type="fa" icon="star" w="16" h="16" />
					{/each}
				</div>

				<div class="flex items-center space-x-1">
					{#each Array(5 - grade) as _star, index (index)}
						<Icon type="fa" icon="star" w="16" h="16" class="opacity-25" />
					{/each}
				</div>
			{:else}
				<div class="flex items-center space-x-1">
					{#each Array(5) as _star, index (index)}
						<Icon type="fa" icon="star" w="16" h="16" class="animate-pulse text-brand/50" />
					{/each}
				</div>
			{/if}

			<button bind:this={gradeTooltip} aria-label={$_('areaLeaderboard.gradeTooltipInfo')}>
				<Icon type="fa" icon="circle-info" w="14" h="14" class="text-sm" />
			</button>
		</div>
	</h3>

	<div class="relative">
		<div class="overflow-hidden rounded-b-3xl">
			<!-- prettier-ignore -->
			<div
				bind:this={mapContainer}
				class="z-10 h-[300px] rounded-b-3xl border border-gray-300 !bg-teal text-left md:h-[600px] dark:border-white/95 dark:!bg-[#202f33]"
			></div>
			{#if webglUnsupported}
				<MapUnsupportedFallback />
			{:else if !mapLoaded}
				<MapLoadingEmbed
					style="h-[300px] md:h-[600px] rounded-b-3xl border border-gray-300 dark:border-white/95"
				/>
			{/if}
		</div>
		<AreaMerchantDrawer
			merchantId={selectedMerchantId}
			onClose={closeDrawer}
			boostSource="area_drawer"
		/>
	</div>

	<ShowTags />
	<TaggingIssues />
</section>
