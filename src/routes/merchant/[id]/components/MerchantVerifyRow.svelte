<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { _, locale } from "#lib/i18n/index.js";
import type { Place } from "#lib/types.js";
import { formatVerifiedHuman } from "#lib/utils.js";
import { isRecentlyVerified } from "#lib/verification.js";
import { verifyLocationHref } from "#lib/verifyLocation.js";
import Icon from "$components/Icon.svelte";

// Survey date and the "Verify Location" link, like the map drawer
// (MerchantDetailsContent). The link stays in every state, so a visitor can
// always verify, except on a deleted place, which keeps only the survey date.
// The drawer's "still accepts bitcoin?" ask (#1620) sits
// under the page's comment box instead (#1793).
type Props = {
	place: Pick<Place, "id" | "verified_at">;
	canVerify?: boolean;
};

let { place, canVerify = true }: Props = $props();

const verifiedAt = $derived(place.verified_at);
const upToDate = $derived(isRecentlyVerified(verifiedAt));
const href = $derived(verifyLocationHref(String(place.id)));
</script>

<div class="flex items-center gap-2">
	{#if verifiedAt}
		<Icon
			w="16"
			h="16"
			class="shrink-0 {upToDate ? 'text-primary dark:text-white' : 'text-amber-700 dark:text-amber-400'}"
			icon={upToDate ? 'verified' : 'schedule'}
			type="material"
		/>
		<span class="text-sm text-body dark:text-white"
			>{$_('verification.verifiedWhen', { values: { date: formatVerifiedHuman(verifiedAt, $locale, { inSentence: true }) } })}</span
		>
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

	{#if canVerify}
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
