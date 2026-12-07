<script lang="ts">
import {
	CATEGORY_COLOR_CLASSES,
	getIconColorWithFallback,
} from "#lib/categoryMapping.js";
import { _ } from "#lib/i18n/index.js";
import { isBoosted as checkBoosted } from "#lib/merchantDrawerLogic.js";
import type { Place } from "#lib/types.js";
import { userLocation } from "#lib/userLocationStore.js";
import { calculateDistance, formatDistance } from "#lib/utils.js";
import { isUpToDate as checkUpToDate } from "#lib/verification.js";
import BoostBadge from "$components/BoostBadge.svelte";
import Icon from "$components/Icon.svelte";
import Skeleton from "$components/Skeleton.svelte";

export let merchant: Place;
export let enrichedData: Place | null = null;
export let isSelected: boolean = false;
export let onclick: (merchant: Place) => void = () => {};
export let onmouseenter: (merchant: Place) => void = () => {};
export let onmouseleave: (merchant: Place) => void = () => {};

$: showSkeleton = !enrichedData;
$: displayData = enrichedData || merchant;

$: isVerified = checkUpToDate(displayData);
$: isBoosted = checkBoosted(merchant);

$: userLoc = $userLocation.location;
$: usesMetric = $userLocation.usesMetricSystem;
$: distanceKm =
	userLoc &&
	Number.isFinite(displayData?.lat) &&
	Number.isFinite(displayData?.lon)
		? calculateDistance(
				userLoc.lat,
				userLoc.lon,
				displayData.lat,
				displayData.lon,
			)
		: null;
$: distanceDisplay =
	distanceKm !== null && usesMetric !== null
		? formatDistance(distanceKm, usesMetric)
		: null;

$: hasBorder = !!enrichedData && isVerified;
$: borderColor = hasBorder
	? "border-l-[3px] border-l-green-600 dark:border-l-green-500"
	: "";
$: verificationClass = isVerified
	? "text-green-600 dark:text-green-500"
	: "text-gray-500 dark:text-white/60";

function handleClick() {
	onclick(merchant);
}
</script>

<li class="list-none">
	<button
		on:click={handleClick}
		on:mouseenter={() => onmouseenter(merchant)}
		on:mouseleave={() => onmouseleave(merchant)}
		class="w-full bg-white px-3 py-3 text-left transition-colors hover:bg-gray-50 dark:bg-dark dark:hover:bg-white/5 {hasBorder
			? 'rounded-lg rounded-l-none'
			: 'rounded-lg'} {borderColor} {isSelected
			? 'bg-link/5 dark:bg-link/10'
			: ''}"
		aria-current={isSelected ? 'true' : undefined}
		aria-describedby={distanceDisplay ? `distance-${merchant.id}` : undefined}
	>
		<div class="flex items-start gap-3">
			<!-- Icon -->
			<div
				class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg {CATEGORY_COLOR_CLASSES[
					getIconColorWithFallback(merchant.icon)
				] || 'bg-primary/10 text-primary dark:bg-white/10 dark:text-white'}"
			>
				<Icon w="22" h="22" icon={merchant.icon || 'currency_bitcoin'} type="material" />
			</div>

			<div class="min-w-0 flex-1">
				<!-- Name: show skeleton while loading, resolved name once enriched, or "unknown" -->
				<div class="flex items-center justify-between gap-1">
					<div class="flex items-center gap-1 min-w-0">
						{#if showSkeleton}
							<!-- No LoadingStatus: inside the row's button, text becomes the button's
							     name, and a status per row would make a live region per row -->
							<span class="sr-only">{$_('aria.loading')}</span>
							<Skeleton as="span" class="block h-4 w-32 rounded" />
						{:else if displayData.name}
							<span
								class="truncate text-sm font-medium {isBoosted
									? 'text-bitcoin'
									: 'text-primary dark:text-white'}"
							>
								{displayData.name}
							</span>
						{:else}
							<span class="truncate text-sm font-medium text-primary dark:text-white"
								>{$_('merchant.unknown')}</span
							>
						{/if}
					</div>
					{#if distanceDisplay}
						<span
							class="shrink-0 text-xs text-gray-400 dark:text-white/40"
							aria-hidden="true"
						>
							{distanceDisplay}
						</span>
						<span id="distance-{merchant.id}" class="sr-only">
							{$_('merchant.distanceAway', { values: { distance: distanceDisplay } })}
						</span>
					{/if}
				</div>

				<!-- Address -->
				{#if enrichedData?.address}
					<p class="mt-0.5 truncate text-xs text-body dark:text-white/70">
						{enrichedData.address}
					</p>
				{:else if showSkeleton}
					<Skeleton as="span" class="mt-0.5 block h-3 w-24 rounded" />
				{/if}

				<!-- Status badges -->
				{#if enrichedData}
					<div class="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
						{#if isBoosted}
							<BoostBadge />
						{/if}
						<span class="flex items-center gap-1 {verificationClass}">
							<Icon w="12" h="12" icon={isVerified ? 'verified' : 'warning'} type="material" />
							{isVerified ? $_('verification.verified') : $_('verification.outdated')}
						</span>
					</div>
				{:else if showSkeleton}
					<Skeleton as="span" class="mt-1.5 block h-4 w-20 rounded" />
				{/if}
			</div>

			<!-- Chevron -->
			<Icon
				w="16"
				h="16"
				icon="chevron_right"
				type="material"
				class="mt-0.5 shrink-0 text-gray-400 dark:text-white/40"
			/>
		</div>
	</button>
</li>
