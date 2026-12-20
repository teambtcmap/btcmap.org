<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import type { PlaceFeature } from "#lib/placeKind.js";
import type { MerchantPageData } from "#lib/types.js";
import Icon from "$components/Icon.svelte";
import SaveButton from "$components/SaveButton.svelte";

import MerchantFeatures from "./MerchantFeatures.svelte";

// The place's identity across the page (#1793): category icon, name,
// category, address and feature chips, with Save on the right. The name and
// address wrap instead of being cut off (#1777).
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
	{#if !deleted}
		<div class="shrink-0">
			<SaveButton id={Number(id)} type="place" class="!mx-0 !w-auto" />
		</div>
	{/if}
</header>
