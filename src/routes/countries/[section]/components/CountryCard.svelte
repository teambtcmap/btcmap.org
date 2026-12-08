<script lang="ts">
import { untrack } from "svelte";

import { getCountryName } from "#lib/countryNames.js";
import { locale } from "#lib/i18n/index.js";
import TextLink from "$components/TextLink.svelte";

import { resolve } from "$app/paths";

type Props = {
	id: string;
	name: string;
};

let { id, name }: Props = $props();

let localizedName = $state(untrack(() => name));
let nameRequestId = 0;
const currentLocale = $derived($locale ?? "en");
// $effect.pre keeps the timing of the legacy $: block: the name is set
// before the first render
$effect.pre(() => {
	const requestId = ++nameRequestId;
	localizedName = name;
	getCountryName(id, currentLocale, name)
		.then((n) => {
			if (requestId === nameRequestId) localizedName = n;
		})
		.catch(() => {
			if (requestId === nameRequestId) localizedName = name;
		});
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
				alt={localizedName}
				class="mx-auto h-20 w-20 rounded-full object-cover"
				onerror={showFallbackImage}
			/>

			<span
				data-testid="country-name"
				class="block text-center text-lg font-semibold"
				>{localizedName}</span
			>
		</TextLink>
	</div>
</div>
