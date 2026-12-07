<script lang="ts">
export let communities: Area[] | undefined;

import type { Area } from "#lib/types.js";
import LoadingStatus from "$components/LoadingStatus.svelte";

import CommunityCard from "./CommunityCard.svelte";
import CommunitySkeleton from "./CommunitySkeleton.svelte";
</script>

<section>
	<div class="grid gap-10 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
		{#if communities && communities.length}
			{#each communities as community (community.id)}
				<CommunityCard id={community.id} tags={community.tags} />
			{/each}
		{:else}
			<LoadingStatus />
			{#each Array(4) as _, index (index)}
				<CommunitySkeleton />
			{/each}
		{/if}
	</div>
</section>
