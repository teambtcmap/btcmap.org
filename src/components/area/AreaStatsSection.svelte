<script lang="ts">
import { _ } from "svelte-i18n";

import { getAreaName } from "#lib/area/areaName.js";
import { getAreaSectionContext } from "#lib/area/sectionContext.js";
import type { AreaPageProps } from "#lib/types.js";
import AreaStats from "$components/area/AreaStats.svelte";

let { data }: { data: AreaPageProps } = $props();

const areaName = getAreaName(() => data);

const { areaReports, reportsError } = getAreaSectionContext();
</script>

{#if $reportsError}
	<div class="text-center text-primary dark:text-white">
		<p>{$_('area.errorLoadingData')}</p>
	</div>
{:else if $areaReports.length > 0}
	<AreaStats name={areaName()} areaReports={$areaReports} areaTags={data.tags} />
{:else}
	<div class="text-center text-primary dark:text-white">
		<p class="text-xl">{$_('area.dataWithin24Hours')}</p>
	</div>
{/if}
