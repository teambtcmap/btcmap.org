<script lang="ts">
import { getAreaName } from "#lib/area/areaName.js";
import { getAreaSectionContext } from "#lib/area/sectionContext.js";
import type { AreaPageProps } from "#lib/types.js";
import AreaMap from "$components/area/AreaMap.svelte";
import AreaMerchantHighlights from "$components/area/AreaMerchantHighlights.svelte";
import Boost from "$components/Boost.svelte";

import { browser } from "$app/env";

let { data }: { data: AreaPageProps } = $props();

const areaName = getAreaName(() => data);

const { filteredPlaces, sweepDone, areaReports } = getAreaSectionContext();
</script>

<AreaMap
	name={areaName()}
	geoJSON={data.tags?.geo_json}
	filteredPlaces={$filteredPlaces}
	cameraBbox={data.cameraBbox}
	upToDatePercent={$areaReports[0]?.tags.up_to_date_percent}
/>
<!-- Gate on sweep completion: an empty filteredPlaces mid-sweep is
     "still loading", not "no merchants here". -->
<AreaMerchantHighlights
	dataInitialized={$sweepDone}
	filteredPlaces={$filteredPlaces}
/>
{#if browser}
	<Boost />
{/if}
