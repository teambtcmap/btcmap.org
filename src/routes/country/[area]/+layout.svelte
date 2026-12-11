<script lang="ts">
import { createCountryName } from "#lib/countryNames.svelte.js";
import { _, locale } from "#lib/i18n/index.js";
import type { AreaPageProps } from "#lib/types.js";
import { buildMetaDescription } from "#lib/utils.js";
import AreaLayout from "$components/area/AreaLayout.svelte";
import Breadcrumbs from "$components/Breadcrumbs.svelte";

import { page } from "$app/state";

let { children } = $props();

// page.data is rune-backed — directly reactive in runes mode, no bridge.
// Cast restores static typing: SvelteKit's page.data is App.PageData &
// Record<string, any>, so a bare read flows every field as any.
const data = $derived(page.data as AreaPageProps);

// The country name in the app language: a new country starts from its OSM
// name, a language switch keeps the current name until the new one is in, so
// it does not flash back to English
const countryDisplayName = createCountryName({
	code: () => data.id ?? "",
	osmName: () => data.name ?? "",
	locale: () => $locale ?? "en",
});

const routes = $derived([
	{ name: $_("nav.countries"), url: "/countries" },
	{
		name: countryDisplayName.current,
		url: `/country/${encodeURIComponent(data.id)}`,
	},
]);

const metaDescription = $derived(
	buildMetaDescription(
		data.description,
		$_("meta.countryFallbackDescription", {
			values: { name: countryDisplayName.current },
		}),
		200,
	),
);

const canonicalUrl = $derived(
	`https://btcmap.org/country/${encodeURIComponent(data.id)}/merchants`,
);
</script>

<svelte:head>
	<title>{countryDisplayName.current || $_('meta.country')}</title>
	<link rel="canonical" href={canonicalUrl} />
	<meta name="description" content={metaDescription} />
	<meta property="og:image" content="https://btcmap.org/images/og/countries.png" />
	<meta property="og:title" content={countryDisplayName.current || $_('meta.country')} />
	<meta property="og:description" content={metaDescription} />
	<meta name="twitter:title" content={countryDisplayName.current || $_('meta.country')} />
	<meta name="twitter:description" content={metaDescription} />
	<meta name="twitter:image" content="https://btcmap.org/images/og/countries.png" />
</svelte:head>

<Breadcrumbs {routes} />
<!-- The header and the section titles show the same name -->
<AreaLayout type="country" name={countryDisplayName.current}>
	{@render children()}
</AreaLayout>
