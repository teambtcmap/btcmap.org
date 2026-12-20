<script lang="ts">
import { onDestroy } from "svelte";

import { _ } from "#lib/i18n/index.js";
import type { PlaceFeature } from "#lib/placeKind.js";
import type { MerchantPageData } from "#lib/types.js";
import { shareMerchant } from "#lib/utils.js";
import Icon from "$components/Icon.svelte";
import SaveButton from "$components/SaveButton.svelte";

import MerchantFeatures from "./MerchantFeatures.svelte";

// The place's identity across the page (#1793): category icon, name,
// category, address and feature chips, with Save and Share on the right
// (stacked on the phone, so the name keeps its width). The name and address
// wrap instead of being cut off (#1777).
type Props = {
	id: MerchantPageData["id"];
	name: string;
	// Translated category name ("Café"), when the tags name a known one
	category?: string;
	address?: string;
	features?: PlaceFeature[];
	// Already-resolved Material icon name for the category marker.
	icon: string;
	boosted?: boolean;
	deleted?: boolean;
};

let {
	id,
	name,
	category,
	address,
	features = [],
	icon,
	boosted = false,
	deleted = false,
}: Props = $props();

// Share copies the page link; the icon confirms for two seconds
let shareConfirm = $state(false);
let shareTimeout: ReturnType<typeof setTimeout>;

const share = () => {
	shareMerchant(id);
	clearTimeout(shareTimeout);
	shareConfirm = true;
	shareTimeout = setTimeout(() => (shareConfirm = false), 2000);
};

onDestroy(() => clearTimeout(shareTimeout));
</script>

<header class="flex items-start gap-3 lg:gap-4">
	<div
		class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full lg:h-14 lg:w-14 {deleted
			? 'bg-gray-400 dark:bg-gray-600'
			: boosted
				? 'bg-bitcoin'
				: 'bg-link'}"
	>
		<Icon w="26" h="26" class="text-white" {icon} type="material" />
	</div>
	<div class="min-w-0 flex-1">
		<h1 class="text-2xl leading-tight font-semibold break-words text-primary lg:text-3xl dark:text-white">
			{name}
			{#if deleted}
				<span class="text-base text-red-600 dark:text-red-400">({$_('merchant.deletedLabel')})</span>
			{/if}
		</h1>
		{#if category}
			<p class="mt-0.5 text-sm font-medium text-body dark:text-white/80">{category}</p>
		{/if}
		{#if address}
			<p class="mt-1 text-sm break-words text-body dark:text-white/70">{address}</p>
		{/if}
		{#if features.length}
			<div class="mt-3">
				<MerchantFeatures {features} />
			</div>
		{/if}
	</div>
	<div class="flex shrink-0 flex-col items-stretch gap-2 sm:flex-row sm:items-start">
		{#if !deleted}
			<SaveButton id={Number(id)} type="place" class="!mx-0 !w-auto" />
		{/if}
		<button
			type="button"
			onclick={share}
			class="flex w-fit items-center justify-center gap-1 rounded-lg border border-link px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-link transition-colors hover:bg-link/10 max-sm:w-full dark:border-white/40 dark:text-white dark:hover:bg-white/10"
		>
			<Icon w="16" h="16" icon={shareConfirm ? 'check_circle' : 'share'} type="material" class="shrink-0" />
			{$_('merchant.share')}
		</button>
	</div>
</header>
