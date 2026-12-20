<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { _, locale } from "#lib/i18n/index.js";
import { DETAILS_LOADED } from "#lib/placeDetailsState.js";
import type { Place } from "#lib/types.js";
import { formatVerifiedHuman } from "#lib/utils.js";
import { isRecentlyVerified } from "#lib/verification.js";
import { shouldAskVerify } from "#lib/verifyAsk.js";
import { verifyLocationHref } from "#lib/verifyLocation.js";
import Icon from "$components/Icon.svelte";
import VerifyAsk from "$components/VerifyAsk.svelte";

// Survey date and the "Verify Location" link, like the map drawer
// (MerchantDetailsContent). The link stays in every state, so a visitor can
// always verify; on a place not verified in a year the drawer's "still
// accepts bitcoin?" ask (#1620) shows under it.
type Props = {
	place: Pick<Place, "id" | "verified_at" | "deleted_at">;
};

let { place }: Props = $props();

const verifiedAt = $derived(place.verified_at);
const upToDate = $derived(isRecentlyVerified(verifiedAt));
const href = $derived(verifyLocationHref(String(place.id)));
const showAsk = $derived(shouldAskVerify(place, DETAILS_LOADED));
</script>

<div>
	<div class="flex items-center gap-2">
		{#if verifiedAt}
			<Icon
				w="16"
				h="16"
				class="shrink-0 text-primary dark:text-white"
				icon={upToDate ? 'verified' : 'error_outline'}
				type="material"
			/>
			<span class="text-sm text-body dark:text-white">{formatVerifiedHuman(verifiedAt, $locale)}</span>
		{:else}
			<Icon
				w="16"
				h="16"
				class="shrink-0 text-body dark:text-white/70"
				icon="error_outline"
				type="material"
			/>
			<span class="text-sm text-body dark:text-white">{$_('verification.notSurveyed')}</span>
		{/if}

		<span class="text-body dark:text-white/50">·</span>
		<a
			href={href}
			onclick={() => trackEvent('verify_location_click', { source: 'merchant_page' })}
			class="text-sm font-semibold text-link transition-colors hover:text-hover"
			title={$_('verification.helpImprove')}
		>
			{$_('verification.verifyLocation')}
		</a>
	</div>

	{#if showAsk}
		<div class="mt-2">
			<VerifyAsk placeId={place.id} source="merchant_page" />
		</div>
	{/if}
</div>
