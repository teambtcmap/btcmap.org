<script lang="ts">
import { tick } from "svelte";

import {
	MAP_PANEL_MARGIN,
	MERCHANT_LIST_WIDTH,
	PANEL_DRAWER_GAP,
} from "#lib/constants.js";
import { _ } from "#lib/i18n/index.js";
import {
	handleBoost as boostMerchant,
	clearBoostState,
	handleBoostComplete as completeBoost,
	ensureBoostData,
} from "#lib/merchantDrawerLogic.js";
import { merchantDrawer } from "#lib/merchantDrawerStore.js";
import { merchantList } from "#lib/merchantListStore.js";
import { boost, resetBoost } from "#lib/store.js";
import { isBoosted as checkBoosted } from "#lib/utils.js";
import { isUpToDate as checkUpToDate } from "#lib/verification.js";
import BoostContent from "$components/BoostContent.svelte";
import CloseButton from "$components/CloseButton.svelte";
import Icon from "$components/Icon.svelte";
import MerchantDetailsContent from "$components/MerchantDetailsContent.svelte";
import MerchantDetailsSkeleton from "$components/MerchantDetailsSkeleton.svelte";

import MapPanelShell from "./MapPanelShell.svelte";
import { refreshAll } from "$app/navigation";

// ?issues worklist (#921): show the merchant's derived-issue row.
type Props = { showIssues?: boolean };
let { showIssues = false }: Props = $props();

// Derive state from the centralized store
const isOpen = $derived($merchantDrawer.isOpen);
const merchantId = $derived($merchantDrawer.merchantId);
const drawerView = $derived($merchantDrawer.drawerView);
const merchant = $derived($merchantDrawer.merchant);
const fetchingMerchant = $derived($merchantDrawer.isLoading);
const listIsOpen = $derived($merchantList.isOpen);

// Calculate drawer position based on list panel state
const drawerLeft = $derived(
	listIsOpen
		? MAP_PANEL_MARGIN + MERCHANT_LIST_WIDTH + PANEL_DRAWER_GAP
		: MAP_PANEL_MARGIN,
);

// Focus management - move focus to drawer when it opens
let drawerElement = $state<HTMLElement>();
$effect(() => {
	if (isOpen && drawerElement) {
		const el = drawerElement;
		tick().then(() => {
			const closeBtn = el.querySelector("button");
			closeBtn?.focus();
		});
	}
});

const isUpToDate = $derived(checkUpToDate(merchant));
const isBoosted = $derived(checkBoosted(merchant));

let boostLoading = $state(false);
const setBoostLoading = (loading: boolean) => {
	boostLoading = loading;
};

const closeDrawer = () => {
	clearBoostState();
	boostLoading = false;
	merchantDrawer.close();
};

const goBack = () => {
	clearBoostState();
	boostLoading = false;
	merchantDrawer.setView("details");
};

$effect(() => {
	if (drawerView !== "boost" && $boost !== undefined) {
		clearBoostState();
		boostLoading = false;
	}
});

const handleBoost = () =>
	boostMerchant(merchant, merchantId, setBoostLoading, "map_drawer");
const handleBoostComplete = () =>
	completeBoost(merchantId, refreshAll, resetBoost);

function handleKeydown(event: KeyboardEvent) {
	if (!isOpen) return;

	if (event.key === "Escape") {
		event.preventDefault();
		if (drawerView !== "details") {
			goBack();
		} else {
			closeDrawer();
		}
	}
}

$effect(() => {
	if (drawerView === "boost" && merchant) {
		ensureBoostData(merchant, $boost, "map_drawer");
	}
});

export function openDrawer(id: number) {
	merchantDrawer.open(id, "details");
}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if isOpen}
	<!-- Floating drawer card - no backdrop, keep map interactive -->
	<!-- Position offset by MERCHANT_LIST_WIDTH when list panel is open;
	     this variant only mounts ≥md, so the shell's mobile face never
	     shows here. -->
	<MapPanelShell
		bind:element={drawerElement}
		label={$_("mapDrawer.merchantDetails")}
		role="dialog"
		left={drawerLeft}
		headerBorder={drawerView !== "details"}
	>
		{#snippet header()}
			{#if drawerView !== 'details'}
				<!-- Back button for nested views -->
				<button
					onclick={goBack}
					class="flex items-center space-x-2 text-primary transition-colors hover:text-link dark:text-white dark:hover:text-link"
				>
					<Icon w="20" h="20" icon="arrow_back" type="material" />
					<span class="text-sm font-semibold">{$_("mapDrawer.back")}</span>
				</button>
				<span class="text-sm font-semibold text-primary capitalize dark:text-white"
					>{drawerView === 'boost' ? $_("mapDrawer.viewBoost") : $_("mapDrawer.viewDetails")}</span
				>
			{:else}
				<!-- Spacer to keep close button aligned -->
				<div></div>
			{/if}
			<CloseButton on:click={closeDrawer} ariaLabel={$_("mapDrawer.closeMerchantDetails")} />
		{/snippet}

		{#if !merchant && fetchingMerchant}
			<MerchantDetailsSkeleton class="px-6 pt-3 pb-6" />
		{:else if merchant}
			<div class="px-6 pt-3 pb-6">
				{#if drawerView === 'boost'}
					<BoostContent merchantId={merchant.id} onComplete={handleBoostComplete} />
				{:else}
					<MerchantDetailsContent
						{merchant}
						{isUpToDate}
						{isBoosted}
						{boostLoading}
						{showIssues}
						onBoostClick={handleBoost}
						isLoading={fetchingMerchant}
						detailsFailed={$merchantDrawer.error !== null}
					/>
				{/if}
			</div>
		{/if}
	</MapPanelShell>
{/if}
