<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { createCountryName } from "#lib/countryNames.svelte.js";
import { locale } from "#lib/i18n/index.js";
import type { MerchantCountry } from "#lib/types.js";

import { resolve } from "$app/paths";

// The place's country, linked to its country page, in the community tiles'
// shape (#1784). Mounted only for a place with a country, so the name lookup
// always has a code.
type Props = {
	country: MerchantCountry;
};

let { country }: Props = $props();

// The name in the app language; the OSM name until it is in
const name = createCountryName({
	code: () => country.alias,
	osmName: () => country.name,
	locale: () => $locale ?? "en",
});
</script>

<a
	href={resolve(`country/${encodeURIComponent(country.alias)}`)}
	onclick={() => trackEvent('merchant_country_click')}
	class="flex w-20 flex-col items-center gap-1 transition-transform hover:scale-105"
>
	<img
		src={`https://static.btcmap.org/images/countries/${encodeURIComponent(country.alias)}.svg`}
		alt=""
		loading="lazy"
		class="h-16 w-16 rounded-full object-cover"
		onerror={(event) => {
			const target = event.target;
			if (target instanceof HTMLImageElement) {
				target.src = '/images/bitcoin.svg';
			}
		}}
	/>
	<span class="text-center text-xs font-semibold text-body dark:text-white/80">
		{name.current}
	</span>
</a>
