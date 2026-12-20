<script lang="ts">
import { onDestroy } from "svelte";

import { trackEvent } from "#lib/analytics.js";
import type { DirectionsPlace } from "#lib/directions.js";
import { _ } from "#lib/i18n/index.js";
import type { MerchantPageData } from "#lib/types.js";
import { shareMerchant } from "#lib/utils.js";
import Icon from "$components/Icon.svelte";
import NavigateLink from "$components/NavigateLink.svelte";

// Primary traveller actions (#1793): on the phone a row of equal tiles with
// the icon over the label, at lg+ pills that fit their labels. Share is here
// as well as in the header, which the phone leaves out; socials, pay and
// tagger tools live in the sidebar.
type Props = {
	id: MerchantPageData["id"];
	// Where Navigate leads; its name labels the pin in the Android map app
	place: DirectionsPlace;
	phone?: string;
	osmEditUrl?: string;
};

let { id, place, phone, osmEditUrl }: Props = $props();

// Share copies the page link; the icon confirms for two seconds, like the
// header's
let shareConfirm = $state(false);
let shareTimeout: ReturnType<typeof setTimeout>;

const share = () => {
	trackEvent("merchant_share_click", { source: "actions" });
	shareMerchant(id);
	clearTimeout(shareTimeout);
	shareConfirm = true;
	shareTimeout = setTimeout(() => (shareConfirm = false), 2000);
};

onDestroy(() => clearTimeout(shareTimeout));

const chip =
	"flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-link/60 px-2 py-2.5 text-xs font-semibold text-link transition-colors hover:bg-link/10 lg:w-fit lg:flex-row lg:gap-2 lg:px-4 lg:text-sm lg:whitespace-nowrap dark:border-white/40 dark:text-white dark:hover:bg-white/10";
</script>

<!-- auto-fit: a place without a phone or an edit link still fills the row -->
<div class="grid grid-cols-[repeat(auto-fit,minmax(0,1fr))] gap-2 lg:flex lg:flex-wrap">
	<NavigateLink {place} source="merchant_page" class={chip}>
		<Icon w="20" h="20" icon="explore" type="material" class="shrink-0" />
		{$_('merchant.navigate')}
	</NavigateLink>

	{#if phone}
		<a href={`tel:${phone}`} class={chip}>
			<Icon w="20" h="20" icon="phone" type="material" class="shrink-0" />
			{$_('merchant.call')}
		</a>
	{/if}

	<button type="button" onclick={share} class={chip}>
		<Icon w="20" h="20" icon={shareConfirm ? 'check_circle' : 'share'} type="material" class="shrink-0" />
		{$_('merchant.share')}
	</button>

	{#if osmEditUrl}
		<a href={osmEditUrl} target="_blank" rel="noopener noreferrer" class={chip}>
			<Icon w="20" h="20" icon="edit" type="material" class="shrink-0" />
			{$_('merchant.edit')}
		</a>
	{/if}
</div>
