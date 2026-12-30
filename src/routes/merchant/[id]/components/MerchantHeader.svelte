<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import type { PlaceFeature } from "#lib/placeKind.js";
import { createShareConfirm } from "#lib/shareConfirm.svelte.js";
import type { MerchantPageData } from "#lib/types.js";
import BoostPill from "$components/BoostPill.svelte";
import Icon from "$components/Icon.svelte";
import SaveButton from "$components/SaveButton.svelte";

import MerchantFeatures from "./MerchantFeatures.svelte";

// The place's identity across the page (#1793): category icon, name,
// category, address and feature chips, with Save and Share on the right.
// At lg+ the category and address share a line. The phone has Share in the
// action row, and Save on the lead photo when photos lead, so the name keeps
// its width. The name and address wrap instead of being cut off (#1777).
// A place that isn't boosted gets a Boost pill (#1812 review): beside Save
// and Share at lg+, under the address and features on the phone, so a long
// name keeps the row's width there too.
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
	// Phone only: the lead photo carries Save
	saveOnPhoto?: boolean;
	// Opens the boost flow
	onBoost: () => void;
	boostLoading?: boolean;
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
	saveOnPhoto = false,
	onBoost,
	boostLoading = false,
}: Props = $props();

const shareLink = createShareConfirm(() => "header");
const showBoost = $derived(!deleted && !boosted);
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
		{#if category || address}
			<p class="mt-0.5 text-sm text-body lg:mt-1 dark:text-white/70">
				{#if category}
					<span class="font-medium max-lg:block dark:text-white/80">{category}</span>
				{/if}
				{#if category && address}
					<span class="max-lg:hidden" aria-hidden="true">·</span>
				{/if}
				{#if address}
					<span class="break-words max-lg:mt-1 max-lg:block">{address}</span>
				{/if}
			</p>
		{/if}
		{#if features.length}
			<div class="mt-3">
				<MerchantFeatures {features} />
			</div>
		{/if}
		{#if showBoost}
			<BoostPill loading={boostLoading} onClick={onBoost} class="mt-3 lg:hidden" />
		{/if}
	</div>
	<div class="flex shrink-0 flex-col items-stretch gap-2 sm:flex-row sm:items-start">
		{#if !deleted}
			<SaveButton id={Number(id)} type="place" class="!mx-0 !w-auto {saveOnPhoto ? 'max-lg:hidden' : ''}" />
		{/if}
		{#if showBoost}
			<BoostPill loading={boostLoading} onClick={onBoost} class="max-lg:hidden" />
		{/if}
		<button
			type="button"
			onclick={() => shareLink.share(id)}
			class="flex w-fit items-center justify-center gap-1 rounded-lg border border-linkText px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-link transition-colors hover:bg-link/10 max-lg:hidden dark:border-white/40 dark:text-white dark:hover:bg-white/10"
		>
			<Icon w="16" h="16" icon={shareLink.confirmed ? 'check_circle' : 'share'} type="material" class="shrink-0" />
			{$_('merchant.share')}
		</button>
	</div>
</header>
