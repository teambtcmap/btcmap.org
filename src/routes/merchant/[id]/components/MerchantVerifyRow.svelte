<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { _, locale } from "#lib/i18n/index.js";
import type { Place } from "#lib/types.js";
import { formatVerifiedHuman } from "#lib/utils.js";
import { isRecentlyVerified } from "#lib/verification.js";
import { shouldAskVerify } from "#lib/verifyAsk.js";
import { verifyLocationHref } from "#lib/verifyLocation.js";
import Icon from "$components/Icon.svelte";
import VerifyAsk from "$components/VerifyAsk.svelte";

// Survey date and the "Verify Location" link, like the map drawer
// (MerchantDetailsContent). On a place not verified in a year the drawer's
// "still accepts bitcoin?" ask (#1620) takes the link's place, here too.
type Props = {
	place: Pick<Place, "id" | "verified_at" | "deleted_at">;
};

let { place }: Props = $props();

const verifiedAt = $derived(place.verified_at);
const upToDate = $derived(isRecentlyVerified(verifiedAt));
const href = $derived(verifyLocationHref(String(place.id)));
// The page has its details from the server: nothing to wait for
const showAsk = $derived(
	shouldAskVerify(place, { loading: false, failed: false }),
);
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

		{#if !showAsk}
			<span class="text-body dark:text-white/50">·</span>
			<a
				href={href}
				onclick={() => trackEvent('verify_location_click', { source: 'merchant_page' })}
				class="text-sm font-semibold text-link transition-colors hover:text-hover"
				title={$_('verification.helpImprove')}
			>
				{$_('verification.verifyLocation')}
			</a>
		{/if}
	</div>

	{#if showAsk}
		<div class="mt-2">
			<VerifyAsk placeId={place.id} source="merchant_page" />
		</div>
	{/if}
</div>
