<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { _, getDisplayLang, locale } from "#lib/i18n/index.js";
import type { NearbyListing } from "#lib/nearbyPlaces.js";
import { nameInLanguage } from "#lib/placeName.js";
import { formatDistance, isInUnitedStates } from "#lib/utils.js";
import OpenStatusPill from "$components/OpenStatusPill.svelte";
import PlaceAvatar from "$components/PlaceAvatar.svelte";

import { resolve } from "$app/paths";

// The places nearest to this one, each linked to its page (#1782): a way on
// when this one is closed, without going back to the map. Distances in the
// units of the place's country, as the map list does for the visitor's.
// On a removed place the list is the way on, so it leads the page and says
// so; with nobody nearby, or when the search failed, it points at the map
// around the place instead.
type Props = {
	places: NearbyListing[];
	lat: number;
	lon: number;
	deleted?: boolean;
	failed?: boolean;
};

let { places, lat, lon, deleted = false, failed = false }: Props = $props();

const mapHref = $derived(`${resolve("map")}#14/${lat}/${lon}`);

const metric = $derived(!isInUnitedStates(lat, lon));
const language = $derived(getDisplayLang($locale));
</script>

<section aria-labelledby="merchant-nearby-heading">
	<h3
		id="merchant-nearby-heading"
		class="mb-3 text-lg font-semibold text-primary dark:text-white"
	>
		{deleted ? $_('merchant.nearbyInstead') : $_('merchant.nearby')}
	</h3>
	{#if places.length === 0}
		<p class="text-sm text-body dark:text-white/70">
			{failed ? $_('merchant.nearbyFailed') : $_('merchant.nearbyNone')}
			<a
				href={mapHref}
				onclick={() => trackEvent('merchant_nearby_map_click')}
				class="font-semibold text-link hover:text-hover"
			>
				{$_('merchant.nearbyNoneMap')}
			</a>
		</p>
	{:else}
		<ul class="space-y-2">
			{#each places as place (place.id)}
				{@const distance = formatDistance(place.distanceKm, metric)}
				<li>
					<a
						href={resolve(`merchant/${place.id}`)}
						onclick={() => trackEvent('merchant_nearby_click', { deleted })}
						class="flex items-start gap-3 rounded-2xl border border-gray-300 p-3 transition-colors hover:border-link dark:border-white/20 dark:bg-white/5 dark:hover:border-link"
					>
						<PlaceAvatar placeId={place.id} icon={place.icon} photoId={place.photoId} />
						<span class="min-w-0 flex-1">
							<span class="flex items-baseline justify-between gap-2">
								<span class="truncate text-sm font-medium text-primary dark:text-white">
									{nameInLanguage(place.name, place.localizedName, language)}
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
	{/if}
</section>
