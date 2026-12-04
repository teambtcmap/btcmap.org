<script lang="ts">
import { _ } from "svelte-i18n";

import { getAreaSectionContext } from "#lib/area/sectionContext.js";
import type { AreaPageProps } from "#lib/types.js";
import AreaTickets from "$components/area/AreaTickets.svelte";
import VerifyCommunityForm from "$components/area/VerifyCommunityForm.svelte";
import IssuesTable from "$components/IssuesTable.svelte";

let {
	data,
	showVerifyForm = false,
}: { data: AreaPageProps; showVerifyForm?: boolean } = $props();

const { name } = getAreaSectionContext();
</script>

<IssuesTable
	title={$_('area.taggingIssues', { values: { name: $name || $_('area.defaultName') } })}
	issues={data.issues ?? []}
	loading={false}
/>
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
