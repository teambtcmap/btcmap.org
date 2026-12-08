<script lang="ts">
import { locale } from "#lib/i18n/index.js";
import type { Area } from "#lib/types.js";
import LoadingStatus from "$components/LoadingStatus.svelte";

import CountryCard from "./CountryCard.svelte";
import CountrySkeleton from "./CountrySkeleton.svelte";

type Props = {
	countries: Area[] | undefined;
};

let { countries }: Props = $props();
</script>

<section>
	<div class="grid gap-10 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
		{#key $locale}
			{#if countries && countries.length}
				{#each countries as country (country.id)}
					<CountryCard id={country.id} name={country.tags.name} />
				{/each}
			{:else}
				<LoadingStatus />
				{#each Array(4) as _, index (index)}
					<CountrySkeleton />
				{/each}
			{/if}
		{/key}
	</div>
</section>
