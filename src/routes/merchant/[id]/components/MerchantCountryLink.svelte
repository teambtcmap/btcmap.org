<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { createCountryName } from "#lib/countryNames.svelte.js";
import { locale } from "#lib/i18n/index.js";
import type { MerchantCountry } from "#lib/types.js";

import MerchantAreaRow from "./MerchantAreaRow.svelte";
import { resolve } from "$app/paths";

// The place's country, linked to its country page, as a wide row with its
// flag, like the community rows below it (#1784, #1793). Mounted only for a place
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

<MerchantAreaRow
	href={resolve(`country/${encodeURIComponent(country.alias)}`)}
	name={name.current}
	image={`https://static.btcmap.org/images/countries/${encodeURIComponent(country.alias)}.svg`}
	shape="flag"
	onclick={() => trackEvent('merchant_country_click')}
/>
