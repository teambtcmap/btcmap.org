<script lang="ts">
import { onDestroy } from "svelte";

import type { DirectionsPlace } from "#lib/directions.js";
import { _ } from "#lib/i18n/index.js";
import type { MerchantPageData } from "#lib/types.js";
import { shareMerchant } from "#lib/utils.js";
import Icon from "$components/Icon.svelte";
import NavigateLink from "$components/NavigateLink.svelte";

// Primary traveller actions, rendered as an equal-width chip row. Secondary
// actions (socials, pay) and tagger tools live in the Details tab instead.
type Props = {
	merchantId: MerchantPageData["id"];
	// Where Navigate leads; its name labels the pin in the Android map app
	place: DirectionsPlace;
	phone?: string;
	osmEditUrl?: string;
};

let { merchantId, place, phone, osmEditUrl }: Props = $props();

let shareConfirm = $state(false);
let shareTimeout: ReturnType<typeof setTimeout>;

const share = () => {
	shareMerchant(merchantId);
	clearTimeout(shareTimeout);
	shareConfirm = true;
	shareTimeout = setTimeout(() => (shareConfirm = false), 2000);
};

onDestroy(() => clearTimeout(shareTimeout));

const chip =
	"flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-linkText/60 px-2 py-2.5 text-link transition-colors hover:bg-link/10 dark:border-white/40 dark:text-white dark:hover:bg-white/10";
</script>

<div class="flex gap-2">
	<NavigateLink {place} source="merchant_page" class={chip}>
		<Icon w="22" h="22" icon="explore" type="material" />
		<span class="text-xs font-semibold">{$_('merchant.navigate')}</span>
	</NavigateLink>

	{#if phone}
		<a href={`tel:${phone}`} class={chip}>
			<Icon w="22" h="22" icon="phone" type="material" />
			<span class="text-xs font-semibold">{$_('merchant.call')}</span>
		</a>
	{/if}

	<button type="button" onclick={share} class={chip}>
		<Icon w="22" h="22" icon={shareConfirm ? 'check_circle' : 'share'} type="material" />
		<span class="text-xs font-semibold">{$_('merchant.share')}</span>
	</button>

	{#if osmEditUrl}
		<a href={osmEditUrl} target="_blank" rel="noopener noreferrer" class={chip}>
			<Icon w="22" h="22" icon="edit" type="material" />
			<span class="text-xs font-semibold">{$_('merchant.edit')}</span>
		</a>
	{/if}
</div>
