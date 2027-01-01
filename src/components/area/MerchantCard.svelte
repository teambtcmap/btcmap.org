<script lang="ts">
import { onDestroy, onMount } from "svelte";
import tippy, { type Instance } from "tippy.js";

import { _, locale } from "#lib/i18n/index.js";
import { DETAIL_FIELDS, hasDetailFields } from "#lib/placeDetails.js";
import type { Place } from "#lib/types.js";
import {
	fetchEnhancedPlace,
	formatVerifiedHuman,
	isBoosted,
} from "#lib/utils.js";
import { isRecentlyVerified } from "#lib/verification.js";
import BoostButton from "$components/BoostButton.svelte";
import Icon from "$components/Icon.svelte";
import LocalTime from "$components/LocalTime.svelte";
import NavigateLink from "$components/NavigateLink.svelte";
import OpeningHoursWeek from "$components/OpeningHoursWeek.svelte";

import { resolve } from "$app/paths";

export let merchant: Place;

// Enhanced merchant data (fetched on-demand if basic data is missing)
let enhancedMerchant: Place | null = null;
let isEnhancing = false;

// Check if we need to fetch enhanced data (only essential fields)
$: needsEnhancement = !hasDetailFields(merchant, DETAIL_FIELDS.card);

// Fetch enhanced data when needed
async function enhanceMerchantData() {
	if (!needsEnhancement || isEnhancing) return;

	isEnhancing = true;
	try {
		const enhanced = await fetchEnhancedPlace(merchant.id.toString());
		if (enhanced) {
			enhancedMerchant = enhanced;
		}
	} catch (error) {
		console.error("Failed to enhance merchant data:", error);
	} finally {
		isEnhancing = false;
	}
}

// Auto-enhance on mount if needed
onMount(() => {
	if (needsEnhancement) {
		enhanceMerchantData();
	}
});

// Use enhanced data if available, otherwise fall back to original
$: displayMerchant = enhancedMerchant || merchant;

// isBoosted takes an undefined displayMerchant too
$: boosted = isBoosted(displayMerchant);

// Use internal Place ID for merchant link, fallback to OSM ID
$: merchantLinkId = merchant.id || displayMerchant?.osm_id;

// Make all displayMerchant property accesses reactive with safe defaults
$: icon = displayMerchant?.icon || "question_mark";
$: address = displayMerchant?.address;
$: website = displayMerchant?.website;
$: openingHours = displayMerchant?.opening_hours;
$: phone = displayMerchant?.phone;
$: email = displayMerchant?.email;
$: twitter = displayMerchant?.twitter;
$: instagram = displayMerchant?.instagram;
$: facebook = displayMerchant?.facebook;
$: verifiedAt = displayMerchant?.verified_at;

let outdatedTooltip: HTMLDivElement;
let outdatedTooltipInstance: Instance | null = null;

$: if (outdatedTooltip) {
	if (
		outdatedTooltipInstance &&
		outdatedTooltipInstance.reference !== outdatedTooltip
	) {
		outdatedTooltipInstance.destroy();
		outdatedTooltipInstance = null;
	}
	if (!outdatedTooltipInstance) {
		outdatedTooltipInstance = tippy(outdatedTooltip, {
			content: $_("verification.outdatedTooltip"),
		});
	} else {
		outdatedTooltipInstance.setContent($_("verification.outdatedTooltip"));
	}
}
$: if (!outdatedTooltip && outdatedTooltipInstance) {
	outdatedTooltipInstance.destroy();
	outdatedTooltipInstance = null;
}

onDestroy(() => {
	outdatedTooltipInstance?.destroy();
	outdatedTooltipInstance = null;
});
</script>

<div
	class="flex flex-col justify-between rounded-2xl border bg-white/50 p-4 text-left transition-shadow hover:shadow-lg sm:p-6 dark:bg-white/5 {boosted
		? 'border-bitcoin'
		: 'border-gray-300 dark:border-white/95'}"
>
	<div>
		<div class="mb-3 flex w-full flex-col items-center justify-between gap-2 sm:flex-row">
			<a
				href={resolve(`merchant/${merchantLinkId}`)}
				class="inline-flex w-full flex-col items-center gap-2 font-bold transition-colors sm:w-auto sm:flex-row {boosted
					? 'text-bitcoin hover:text-bitcoinHover'
					: 'text-link hover:text-hover'}"
			>
				<Icon
					w="24"
					h="24"
					icon={icon !== 'question_mark' ? icon : 'currency_bitcoin'}
					type="material"
					class="shrink-0"
				/>
				<p class="text-lg break-all">
					{displayMerchant.name ||
						$_('merchant.fallbackName', { values: { id: merchant.id } })}
				</p>
			</a>
		</div>

		<div class="mb-3 w-full space-y-2 break-all text-primary dark:text-white">
			{#if address}
				<div class="flex items-center space-x-2 font-medium">
					<Icon w="16" h="16" icon="location_on" type="material" class="shrink-0" />
					<NavigateLink
						place={displayMerchant}
						source="area_card"
						class="text-sm underline decoration-primary decoration-1 underline-offset-4 dark:decoration-white"
					>
						{address}
					</NavigateLink>
				</div>
			{/if}

			{#if website}
				<div class="flex items-center space-x-2">
					<Icon w="16" h="16" icon="language" type="material" class="shrink-0" />
					<a
						href={website.startsWith('http') ? website : `https://${website}`}
						target="_blank"
						rel="noreferrer"
						class="text-sm underline decoration-primary decoration-1 underline-offset-4 dark:decoration-white"
					>
						{website}
					</a>
				</div>
			{/if}

			{#if openingHours}
				<div class="flex items-start space-x-2">
					<Icon w="16" h="16" icon="schedule" type="material" class="mt-0.5 shrink-0" />
					<div class="text-sm">
						<OpeningHoursWeek
							hours={openingHours}
							lat={displayMerchant.lat}
							lon={displayMerchant.lon}
							source="area_card"
						/>
					</div>
				</div>
			{/if}

			{#if phone}
				<div class="flex items-center space-x-2">
					<Icon w="16" h="16" icon="phone" type="material" class="shrink-0" />
					<a
						href="tel:{phone}"
						class="text-sm underline decoration-primary decoration-1 underline-offset-4 dark:decoration-white"
					>
						{phone}
					</a>
				</div>
			{/if}

			{#if email}
				<div class="flex items-center space-x-2">
					<Icon w="16" h="16" icon="email" type="material" class="shrink-0" />
					<a
						href="mailto:{email}"
						class="text-sm underline decoration-primary decoration-1 underline-offset-4 dark:decoration-white"
					>
						{email}
					</a>
				</div>
			{/if}

			<div class="flex items-center space-x-2">
				{#if twitter}
					<a
						href={twitter.startsWith('http') ? twitter : `https://twitter.com/${twitter}`}
						target="_blank"
						rel="noreferrer"
					>

						<Icon w="16" h="16" icon="x-twitter" type="fa" />
					</a>
				{/if}

				{#if instagram}
					<a
						href={instagram.startsWith('http') ? instagram : `https://instagram.com/${instagram}`}
						target="_blank"
						rel="noreferrer"
					>

						<Icon w="16" h="16" icon="instagram" type="fa" />
					</a>
				{/if}

				{#if facebook}
					<a
						href={facebook.startsWith('http') ? facebook : `https://facebook.com/${facebook}`}
						target="_blank"
						rel="noreferrer"
					>

						<Icon w="16" h="16" icon="facebook" type="fa" />
					</a>
				{/if}
			</div>
		</div>
	</div>

	<div class="w-full space-y-2 border-t border-gray-300 pt-3 dark:border-gray-300/25">
		{#if verifiedAt}
			<div class="flex items-center space-x-1">
				<p class="text-sm font-semibold text-gray-500 dark:text-gray-400">
					{$_('area.lastSurveyed')}: <span class="text-primary dark:text-white"
						>{formatVerifiedHuman(verifiedAt, $locale)}</span
					>
				</p>

				{#if !isRecentlyVerified(verifiedAt)}
					<div bind:this={outdatedTooltip} class="text-primary dark:text-white">
						<Icon w="16" h="16" icon="error_outline" type="material" class="shrink-0" />
					</div>
				{/if}
			</div>
		{:else}
			<div class="flex items-center space-x-1 text-gray-500 dark:text-gray-400">
				<Icon w="16" h="16" icon="sentiment_dissatisfied" type="material" class="shrink-0" />
				<p class="text-sm font-semibold">{$_("area.notRecentlyVerified")}</p>
			</div>
		{/if}

		{#if boosted}
			<div class="flex items-center space-x-1">
				<p class="text-sm font-semibold text-gray-500 dark:text-gray-400">
					{$_('boost.expires')}: <span class="text-primary dark:text-white"
						><LocalTime live={3000} relative={true} timestamp={merchant.boosted_until} /></span
					>
				</p>
			</div>
		{/if}

		<div class="flex justify-between space-x-2 sm:justify-start">
			<a
				href={resolve(`merchant/${merchantLinkId}`)}
				class="inline-flex items-center space-x-1 font-semibold text-link transition-colors hover:text-hover"
				title={$_("verification.helpImprove")}
			>
				<Icon w="16" h="16" icon="verified" type="material" class="shrink-0" />
				<p class="text-sm">{$_("verification.verifyLocation")}</p>
			</a>

			<BoostButton
				{merchant}
				boosted={boosted ? merchant.boosted_until : undefined}
				style="link"
				source="area_card"
			/>
		</div>
	</div>
</div>
