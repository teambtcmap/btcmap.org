<script lang="ts">
import type { VerifyLocationSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { _, locale } from "#lib/i18n/index.js";
import type { DetailsState } from "#lib/placeDetailsState.js";
import type { PlaceLayout } from "#lib/placeLayout.js";
import type { Place } from "#lib/types.js";
import { verificationLine } from "#lib/verificationLine.js";
import { verifyLocationHref } from "#lib/verifyLocation.js";
import Icon from "$components/Icon.svelte";
import Skeleton from "$components/Skeleton.svelte";

// "Verified 17 November · Verify location" on the place page and in the
// drawers. What it says in each state is verificationLine's call
// (src/lib/verificationLine.ts); this draws it. The "still accepts bitcoin?"
// ask (#1620) is the caller's to place: under the line in the drawer, under
// the comment box on the page (#1793).
type Props = {
	place: Pick<Place, "id" | "verified_at" | "deleted_at">;
	details: DetailsState;
	layout: PlaceLayout;
	source: VerifyLocationSource;
};

let { place, details, layout, source }: Props = $props();

const line = $derived(verificationLine(place, details, layout, $locale));
const href = $derived(verifyLocationHref(String(place.id)));
</script>

<div class="flex items-center gap-2">
	{#if line.state === 'loading'}
		<Skeleton class="h-5 w-32 rounded" />
	{:else if line.state === 'never'}
		<Icon
			w="16"
			h="16"
			class="shrink-0 text-body dark:text-white/70"
			icon="error_outline"
			type="material"
		/>
		{#if layout === 'page'}
			<span class="text-sm text-body dark:text-white">{$_('verification.notSurveyed')}</span>
		{:else}
			<span class="text-sm text-body dark:text-white" title={$_('verification.outdatedTooltip')}
				>---</span
			>
		{/if}
	{:else}
		<Icon
			w="16"
			h="16"
			class="shrink-0 {line.state === 'fresh' ? 'text-primary dark:text-white' : 'text-amber-700 dark:text-amber-400'}"
			icon={line.staleIcon ?? 'verified'}
			type="material"
		/>
		<span class="text-sm text-body dark:text-white"
			>{$_('verification.verifiedWhen', { values: { date: line.date } })}</span
		>
	{/if}

	{#if line.offerVerify}
		<span class="text-body dark:text-white/50">·</span>
		<a
			{href}
			onclick={() => trackEvent('verify_location_click', { source })}
			class="{layout === 'page' ? 'text-sm font-semibold' : 'text-xs'} text-link transition-colors hover:text-hover"
			title={$_('verification.helpImprove')}
		>
			{$_('verification.verifyLocation')}
		</a>
	{/if}
</div>
