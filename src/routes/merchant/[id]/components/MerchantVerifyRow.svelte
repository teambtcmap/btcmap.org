<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { _, locale } from "#lib/i18n/index.js";
import type { MerchantPageData } from "#lib/types.js";
import { formatVerifiedHuman } from "#lib/utils.js";
import { isRecentlyVerified } from "#lib/verification.js";
import { verifyLocationHref } from "#lib/verifyLocation.js";
import Icon from "$components/Icon.svelte";

// Survey-date + inline "Verify Location" link, like the map drawer
// (MerchantDetailsContent) shows for an up-to-date place; the drawer asks
// "still accepts bitcoin?" on an outdated one instead (#1620). Neutral
// styling — here the verify link shows in every state so a user can verify
// anytime, except on a deleted place, which keeps only the survey date.
type Props = {
	id: MerchantPageData["id"];
	verifiedAt?: string | null;
	canVerify?: boolean;
};

let { id, verifiedAt, canVerify = true }: Props = $props();

const upToDate = $derived(isRecentlyVerified(verifiedAt));
const href = $derived(verifyLocationHref(id));
</script>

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
