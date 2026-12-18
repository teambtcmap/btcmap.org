<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import {
	CATEGORY_COLOR_CLASSES,
	getIconColorWithFallback,
} from "#lib/categoryMapping.js";
import { _, getDisplayLang, locale } from "#lib/i18n/index.js";
import type { NearbyListing } from "#lib/nearbyPlaces.js";
import { formatDistance, isInUnitedStates } from "#lib/utils.js";
import Icon from "$components/Icon.svelte";
import OpenStatusPill from "$components/OpenStatusPill.svelte";

import { resolve } from "$app/paths";

// The places nearest to this one, each linked to its page (#1782): a way on
// when this one is closed, without going back to the map. Distances in the
// units of the place's country, as the map list does for the visitor's.
type Props = {
	places: NearbyListing[];
	lat: number;
	lon: number;
};

let { places, lat, lon }: Props = $props();

const metric = $derived(!isInUnitedStates(lat, lon));
const language = $derived(getDisplayLang($locale));
</script>

<section aria-labelledby="merchant-nearby-heading">
	<h3
		id="merchant-nearby-heading"
		class="mb-3 text-lg font-semibold text-primary dark:text-white"
	>
		{$_('merchant.nearby')}
	</h3>
	<ul class="space-y-2">
		{#each places as place (place.id)}
			{@const distance = formatDistance(place.distanceKm, metric)}
			<li>
				<a
					href={resolve(`merchant/${place.id}`)}
					onclick={() => trackEvent('merchant_nearby_click')}
					class="flex items-start gap-3 rounded-2xl border border-gray-300 p-3 transition-colors hover:border-link dark:border-white/20 dark:bg-white/5 dark:hover:border-link"
				>
					<span
						class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg {CATEGORY_COLOR_CLASSES[
							getIconColorWithFallback(place.icon)
						] || 'bg-primary/10 text-primary dark:bg-white/10 dark:text-white'}"
					>
						<Icon w="22" h="22" icon={place.icon || 'currency_bitcoin'} type="material" />
					</span>
					<span class="min-w-0 flex-1">
						<span class="flex items-baseline justify-between gap-2">
							<span class="truncate text-sm font-medium text-primary dark:text-white">
								{place.localizedName?.[language] || place.name}
							</span>
							<span class="shrink-0 text-xs text-body dark:text-white/60" aria-hidden="true">
								{distance}
							</span>
							<span class="sr-only">
								{$_('merchant.distanceAway', { values: { distance } })}
							</span>
						</span>
						{#if place.address}
							<span class="mt-0.5 block truncate text-xs text-body dark:text-white/70">
								{place.address}
							</span>
						{/if}
						{#if place.openingHours}
							<span class="mt-1.5 block">
								<OpenStatusPill hours={place.openingHours} lat={place.lat} long={place.lon} />
							</span>
						{/if}
					</span>
				</a>
			</li>
		{/each}
	</ul>
</section>
