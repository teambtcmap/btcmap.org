<script lang="ts">
import type { Snippet } from "svelte";
import { untrack } from "svelte";

import { getCountryName } from "#lib/countryNames.js";
import { locale } from "#lib/i18n/index.js";

type Props = {
	countryCode: string;
	name: string;
	children: Snippet<[string]>;
};

let { countryCode, name, children }: Props = $props();

let _nameGen = 0;
let localizedName = $state(untrack(() => name) || "Unknown");
// $effect.pre keeps the timing of the legacy $: block: the name is set
// before the first render
$effect.pre(() => {
	const gen = ++_nameGen;
	const fallback = name || "Unknown";
	localizedName = fallback;
	if (countryCode) {
		getCountryName(countryCode, $locale ?? "en", fallback)
			.then((n) => {
				if (gen === _nameGen) localizedName = n;
			})
			.catch(() => {});
	}
});
</script>

{@render children(localizedName)}
