<script lang="ts">
import { createCountryName } from "#lib/countryNames.svelte.js";
import { locale } from "#lib/i18n/index.js";
import TextLink from "$components/TextLink.svelte";

import { resolve } from "$app/paths";

type Props = {
	id: string;
	name: string;
};

let { id, name }: Props = $props();

// The name in the app language; the OSM name until it is in
const localizedName = createCountryName({
	code: () => id,
	osmName: () => name,
	locale: () => $locale ?? "en",
});

function showFallbackImage(event: Event) {
	(event.currentTarget as HTMLImageElement).src = "/images/bitcoin.svg";
}
</script>

<div
	class="rounded-3xl border border-gray-300 shadow transition-shadow hover:shadow-2xl dark:border-white/95 dark:bg-white/10"
>
	<div class="my-4 space-y-2 p-4">
		<TextLink
			link={resolve(`country/${id}`)}
			style="space-y-2"
		>
			<img
				src={`https://static.btcmap.org/images/countries/${id}.svg`}
				alt={localizedName.current}
				class="mx-auto h-20 w-20 rounded-full object-cover"
				onerror={showFallbackImage}
			/>

			<span
				data-testid="country-name"
				class="block text-center text-lg font-semibold"
				>{localizedName.current}</span
			>
		</TextLink>
	</div>
</div>
