<script lang="ts">
import { _ } from "svelte-i18n";

import { trackEvent } from "#lib/analytics.js";
import { areaBbox } from "#lib/area/placesInArea.js";
import { getAreaSectionContext } from "#lib/area/sectionContext.js";
import { latLongBoundsQuery } from "#lib/map/queryViewport.js";
import { ISSUES_MAP_URL } from "#lib/placeIssues.js";
import type { AreaPageProps } from "#lib/types.js";
import AreaTickets from "$components/area/AreaTickets.svelte";
import VerifyCommunityForm from "$components/area/VerifyCommunityForm.svelte";
import IssuesTable from "$components/IssuesTable.svelte";
import PrimaryButton from "$components/PrimaryButton.svelte";

let {
	data,
	showVerifyForm = false,
}: { data: AreaPageProps; showVerifyForm?: boolean } = $props();

const { name } = getAreaSectionContext();

const issues = $derived(data.issues ?? []);
// The worklist fitted to the area's polygon, not wherever the visitor last
// left the map
const issuesMapBbox = $derived(areaBbox(data.tags.geo_json));
</script>

<div class="space-y-5">
	{#if issues.length && issuesMapBbox}
		<!-- data-sveltekit-reload: see ISSUES_MAP_URL -->
		<PrimaryButton
			style="mx-auto w-fit rounded-xl px-6 py-3 md:mx-0"
			link="{ISSUES_MAP_URL}&{latLongBoundsQuery(issuesMapBbox)}"
			data-sveltekit-reload
			onclick={() => trackEvent("issues_map_click", { source: "area_maintain" })}
		>
			{$_('maintain.viewIssuesMap')}
		</PrimaryButton>
	{/if}
	<IssuesTable
		title={$_('area.taggingIssues', { values: { name: $name || $_('area.defaultName') } })}
		{issues}
		loading={false}
	/>
</div>
<AreaTickets
	tickets={data.tickets}
	title={$_('area.openTickets', { values: { name: $name || $_('area.defaultName') } })}
/>
{#if showVerifyForm}
	<div
		id="verify-form"
		class="mx-auto w-full max-w-[1000px] rounded-3xl border border-link/25 p-8 xl:w-[1000px]"
	>
		<VerifyCommunityForm communityName={data.name} communityAlias={data.id} />
	</div>
{/if}
