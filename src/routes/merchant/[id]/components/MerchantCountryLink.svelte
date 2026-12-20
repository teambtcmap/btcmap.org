<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { createCountryName } from "#lib/countryNames.svelte.js";
import { locale } from "#lib/i18n/index.js";
import type { MerchantCountry } from "#lib/types.js";

import { resolve } from "$app/paths";

// The place's country, linked to its country page, as a wide row with its
// flag, like the community rows below it (#1784). Mounted only for a place
// with a country, so the name lookup always has a code.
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
	class="flex items-center gap-3 rounded-xl border border-gray-300 px-2.5 py-2 text-sm font-semibold text-primary transition-colors hover:border-link hover:text-link dark:border-white/20 dark:text-white dark:hover:border-link dark:hover:text-link"
>
	<img
		src={`https://static.btcmap.org/images/countries/${encodeURIComponent(country.alias)}.svg`}
		alt=""
		loading="lazy"
		class="h-5 w-7 shrink-0 rounded-sm border border-gray-200 object-cover dark:border-white/10"
		onerror={(event) => {
			const target = event.target;
			if (target instanceof HTMLImageElement) {
				target.src = '/images/bitcoin.svg';
			}
		}}
	/>
	<span class="min-w-0 break-words">{name.current}</span>
</a>
