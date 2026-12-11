<script lang="ts">
import type { Snippet } from "svelte";

import { createCountryName } from "#lib/countryNames.svelte.js";
import { locale } from "#lib/i18n/index.js";

type Props = {
	countryCode: string;
	name: string;
	children: Snippet<[string]>;
};

let { countryCode, name, children }: Props = $props();

// The name in the app language; the OSM name until it is in
const localizedName = createCountryName({
	code: () => countryCode,
	osmName: () => name || "Unknown",
	locale: () => $locale ?? "en",
});
</script>

{@render children(localizedName.current)}
