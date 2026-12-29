<script lang="ts">
import { _, getDisplayLang, locale } from "#lib/i18n/index.js";
import { nameInLanguage } from "#lib/placeName.js";
import type { Place } from "#lib/types.js";
import BoostBadge from "$components/BoostBadge.svelte";
import Icon from "$components/Icon.svelte";
import LoadingStatus from "$components/LoadingStatus.svelte";
import PaymentMethodPill from "$components/PaymentMethodPill.svelte";
import Skeleton from "$components/Skeleton.svelte";

export let merchant: Place;
export let isUpToDate: boolean;
export let isBoosted: boolean;
export let isLoading: boolean = false;

// In the app language, as in the expanded drawer and the tab title
$: displayName = nameInLanguage(
	merchant.name,
	merchant.localized_name,
	getDisplayLang($locale),
);
$: hasName = displayName !== undefined;
$: hasAcceptedPayment =
	merchant["osm:payment:lightning"] === "yes" ||
	merchant["osm:payment:onchain"] === "yes" ||
	merchant["osm:payment:lightning_contactless"] === "yes";
$: hasVerification = merchant.verified_at !== undefined;
</script>

<div class="space-y-3">
	{#if isLoading}
		<LoadingStatus />
	{/if}

	<!-- Name and status row -->
	<div class="flex items-start justify-between gap-3">
		<div class="min-w-0 flex-1">
			{#if hasName}
				<h3 class="truncate text-lg leading-tight font-bold text-primary dark:text-white">
					{displayName}
				</h3>
			{:else if isLoading}
				<Skeleton class="h-6 w-3/4 rounded" />
			{/if}
		</div>

		{#if isBoosted}
			<BoostBadge />
		{/if}
	</div>

	<!-- Payment methods and verification -->
	<div class="flex items-center justify-between gap-4">
		<!-- Payment methods -->
		<div class="flex flex-wrap items-center gap-1.5">
			{#if hasAcceptedPayment}
				{#if merchant['osm:payment:lightning'] === 'yes'}
					<PaymentMethodPill method="ln" label={$_('payment.lightning')} />
				{/if}
				{#if merchant['osm:payment:onchain'] === 'yes'}
					<PaymentMethodPill method="btc" label={$_('payment.onchain')} />
				{/if}
				{#if merchant['osm:payment:lightning_contactless'] === 'yes'}
					<PaymentMethodPill method="nfc" label={$_('payment.contactless')} />
				{/if}
			{:else if isLoading}
				<div class="flex gap-1.5">
					<Skeleton class="h-6 w-16 rounded-full" />
					<Skeleton class="h-6 w-16 rounded-full" />
				</div>
			{/if}
		</div>

		<!-- Verification status -->
		<div class="flex items-center gap-2 text-xs">
			{#if hasVerification}
				{#if isUpToDate}
					<div class="flex items-center gap-1 text-green-600 dark:text-green-400">
						<Icon w="14" h="14" icon="verified" type="material" />
						<span>{$_('verification.verified')}</span>
					</div>
				{:else}
					<div class="flex items-center gap-1 text-orange-600 dark:text-orange-400">
						<Icon w="14" h="14" icon="warning" type="material" />
						<span>{$_('verification.outdated')}</span>
					</div>
				{/if}
			{:else if isLoading}
				<Skeleton class="h-4 w-16 rounded" />
			{/if}
		</div>
	</div>
</div>
