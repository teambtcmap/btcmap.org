<script lang="ts">
import { setAreaName } from "#lib/area/areaName.js";
import { getCountryName } from "#lib/countryNames.js";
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

let _nameGen = 0;
let countryDisplayName = $state((page.data as AreaPageProps).name ?? "");
// The country the name belongs to (not state: only the effect reads it)
let nameFor: string | undefined;
// The header and the sections show this name too
setAreaName(() => countryDisplayName);

// $derived can't express an async lookup, so the old reactive block's
// generation guard is ported verbatim: bump the token, then only apply the
// resolved name if no newer run has started (stale promises from a fast X→Y
// area switch never clobber it). A new country starts from its OSM name; a
// language switch keeps the current name until the new one is in, so it
// does not flash back to English.
$effect(() => {
	const gen = ++_nameGen;
	const fallback = data.name ?? "";
	if (data.id !== nameFor) {
		nameFor = data.id;
		countryDisplayName = fallback;
	}
	getCountryName(data.id ?? "", $locale ?? "en", fallback)
		.then((n) => {
			if (gen === _nameGen) countryDisplayName = n;
		})
		.catch(() => {
			// Keep fallback on error
		});
});

const routes = $derived([
	{ name: $_("nav.countries"), url: "/countries" },
	{
		name: countryDisplayName,
		url: `/country/${encodeURIComponent(data.id)}`,
	},
]);

const metaDescription = $derived(
	buildMetaDescription(
		data.description,
		$_("meta.countryFallbackDescription", {
			values: { name: countryDisplayName },
		}),
		200,
	),
);

const canonicalUrl = $derived(
	`https://btcmap.org/country/${encodeURIComponent(data.id)}/merchants`,
);
</script>

<svelte:head>
	<title>{countryDisplayName || $_('meta.country')}</title>
	<link rel="canonical" href={canonicalUrl} />
	<meta name="description" content={metaDescription} />
	<meta property="og:image" content="https://btcmap.org/images/og/countries.png" />
	<meta property="og:title" content={countryDisplayName || $_('meta.country')} />
	<meta property="og:description" content={metaDescription} />
	<meta name="twitter:title" content={countryDisplayName || $_('meta.country')} />
	<meta name="twitter:description" content={metaDescription} />
	<meta name="twitter:image" content="https://btcmap.org/images/og/countries.png" />
</svelte:head>

<Breadcrumbs {routes} />
<AreaLayout type="country">
	{@render children()}
</AreaLayout>
