<script lang="ts">
import { onMount } from "svelte";

import { trackEvent } from "#lib/analytics.js";
import { drawerGesture } from "#lib/drawerGestureController.js";
import { _ } from "#lib/i18n/index.js";
import {
	handleBoost as boostMerchant,
	clearBoostState,
	handleBoostComplete as completeBoost,
	ensureBoostData,
} from "#lib/merchantDrawerLogic.js";
import { merchantDrawer } from "#lib/merchantDrawerStore.js";
import { photoIdFromSearch } from "#lib/placePhotos.js";
import { boost, resetBoost } from "#lib/store.js";
import { isBoosted as checkBoosted } from "#lib/utils.js";
import { isUpToDate as checkUpToDate } from "#lib/verification.js";
import BoostContent from "$components/BoostContent.svelte";
import CollapseButton from "$components/CollapseButton.svelte";
import Icon from "$components/Icon.svelte";
import MerchantDetailsContent from "$components/MerchantDetailsContent.svelte";
import MerchantDetailsSkeleton from "$components/MerchantDetailsSkeleton.svelte";

import MerchantPeekContentMobile from "./MerchantPeekContentMobile.svelte";
import { browser } from "$app/env";
import { refreshAll } from "$app/navigation";

// ?issues worklist (#921): show the merchant's derived-issue row.
export let showIssues = false;

// Derive state from centralized store
$: isOpen = $merchantDrawer.isOpen;
$: merchantId = $merchantDrawer.merchantId;
$: drawerView = $merchantDrawer.drawerView;
$: merchant = $merchantDrawer.merchant;
$: fetchingMerchant = $merchantDrawer.isLoading;

// Get gesture state from controller
const { expanded, drawerHeight } = drawerGesture;

// DOM references
let drawerElement: HTMLDivElement;
let handleElement: HTMLDivElement;
let capturedElement: HTMLElement | null = null;
let contentScrollElement: HTMLDivElement | null = null;

// Focus management for accessibility
let previouslyFocusedElement: HTMLElement | null = null;

// Track previous state to reset drawer when merchant changes
let previousMerchantId: number | null = null;
$: if (isOpen && merchantId !== previousMerchantId) {
	// Track previous merchant to prevent re-triggering

	previousMerchantId = merchantId;
	// A ?photo= deep link opens the sheet expanded: the photo strip (which
	// opens the viewer) only mounts in the expanded sheet
	if (browser && photoIdFromSearch(window.location.search) !== null) {
		drawerGesture.expand();
	} else {
		drawerGesture.resetToPeek();
	}
}

// Focus management: save/restore focus when expanding/collapsing
let wasExpanded = false;
$: if ($expanded && !wasExpanded) {
	// Track expanded state to prevent re-triggering

	wasExpanded = true;

	previouslyFocusedElement = document.activeElement as HTMLElement;
	setTimeout(() => handleElement?.focus(), 0);
} else if (!$expanded && wasExpanded) {
	// Track collapsed state to prevent re-triggering

	wasExpanded = false;
	if (
		previouslyFocusedElement &&
		typeof previouslyFocusedElement.focus === "function"
	) {
		previouslyFocusedElement.focus();

		previouslyFocusedElement = null;
	} else {
		previouslyFocusedElement = null;
	}
}

// Focus trap: keep focus inside drawer when expanded
function handleFocusOut(event: FocusEvent) {
	const next = event.relatedTarget;
	if (!$expanded || !drawerElement || !(next instanceof Element)) return;
	if (drawerElement.contains(next)) return;
	// A modal portaled over the sheet (comment form, photo viewer) owns focus
	// now: pulling it back would keep the on-screen keyboard from opening
	if (next.closest('[role="dialog"][aria-modal="true"]')) return;
	handleElement?.focus();
}

$: isUpToDate = checkUpToDate(merchant);
$: isBoosted = checkBoosted(merchant);

let boostLoading = false;
const setBoostLoading = (loading: boolean) => {
	boostLoading = loading;
};

const closeDrawer = () => {
	clearBoostState();
	boostLoading = false;
	drawerGesture.collapse();
	merchantDrawer.close();
};

const goBack = () => {
	clearBoostState();
	boostLoading = false;
	merchantDrawer.setView("details");
};

$: if (drawerView !== "boost" && $boost !== undefined) {
	clearBoostState();
	boostLoading = false;
}

const handleBoost = () =>
	boostMerchant(merchant, merchantId, setBoostLoading, "map_drawer");
const handleBoostComplete = () =>
	completeBoost(merchantId, refreshAll, resetBoost);

function handleKeydown(event: KeyboardEvent) {
	if (!isOpen) return;

	switch (event.key) {
		case "Escape":
			event.preventDefault();
			if (drawerView !== "details") {
				goBack();
			} else if ($expanded) {
				drawerGesture.collapse();
			} else {
				closeDrawer();
			}
			break;
		case "ArrowUp":
			event.preventDefault();
			if (!$expanded) {
				drawerGesture.expand();
			}
			break;
		case "ArrowDown":
			event.preventDefault();
			if ($expanded) {
				drawerGesture.collapse();
			}
			break;
		case "Enter":
		case " ":
			if (document.activeElement === handleElement) {
				event.preventDefault();
				drawerGesture.toggle();
			}
			break;
	}
}

// Wire up pointer event handlers with capture target
function onPointerDown(event: PointerEvent) {
	const target = event.currentTarget as HTMLElement;
	capturedElement = target;
	drawerGesture.handlePointerDown(event, target);
}

function onPointerUp(event: PointerEvent) {
	drawerGesture.handlePointerUp(event, capturedElement);
	capturedElement = null;
}

// Wire up touch handler with scroll position
function onContentTouchMove(event: TouchEvent) {
	const scrollTop = contentScrollElement?.scrollTop ?? 0;
	drawerGesture.handleContentTouchMove(event, scrollTop);
}

onMount(() => {
	// Set dismiss callback
	drawerGesture.setDismissCallback(closeDrawer);

	// Keyboard listener
	window.addEventListener("keydown", handleKeydown);

	// Window resize handler
	let updateHeight: (() => void) | null = null;
	if (browser) {
		updateHeight = () => {
			drawerGesture.setExpandedHeight(window.innerHeight);
		};
		updateHeight();
		window.addEventListener("resize", updateHeight);
	}

	return () => {
		drawerGesture.setDismissCallback(null);
		window.removeEventListener("keydown", handleKeydown);
		if (updateHeight) {
			window.removeEventListener("resize", updateHeight);
		}
	};
});

$: if (drawerView === "boost" && merchant) {
	ensureBoostData(merchant, $boost, "map_drawer");
}

export function openDrawer(id: number) {
	merchantDrawer.open(id, "details");
}
</script>

{#if isOpen}
	<!-- Bottom sheet drawer -->
	<!-- svelte-ignore a11y-no-noninteractive-element-interactions - Click handler only prevents event bubbling, not for interaction -->
	<!-- svelte-ignore a11y-click-events-have-key-events - Dialog interaction handled by focusable handle element below -->
	<!-- svelte-ignore a11y_interactive_supports_focus - Keyboard focus lives on the drag handle below; a tabindex here would make the dialog itself a focusout target and change handleFocusOut behavior -->
	<div
		bind:this={drawerElement}
		class="fixed right-0 bottom-0 left-0 z-[1002] flex flex-col bg-white shadow-2xl transition-shadow dark:bg-dark"
		class:rounded-t-[10px]={!$expanded}
		style="height: {$drawerHeight}px; will-change: height;"
		on:click={(e) => e.stopPropagation()}
		on:focusout={handleFocusOut}
		role="dialog"
		aria-modal="true"
		aria-label={$_("mapDrawer.merchantDetails")}
	>
		<!-- Drag handle and header area -->
		<div
			class="flex-shrink-0 touch-none"
			bind:this={handleElement}
			on:pointerdown={onPointerDown}
			on:pointermove={drawerGesture.handlePointerMove}
			on:pointerup={onPointerUp}
			on:pointercancel={drawerGesture.handlePointerCancel}
			tabindex="0"
			role="button"
			aria-label={$expanded ? $_("mapDrawer.collapseDrawer") : $_("mapDrawer.expandDrawer")}
			aria-expanded={$expanded}
			aria-controls="drawer-content"
		>
			<!-- Drag handle -->
			<div class="mx-auto mt-2 h-1.5 w-12 rounded-full bg-gray-300 dark:bg-white/30"></div>

			<!-- Header -->
			<div
				class="flex items-center bg-white px-4 dark:bg-dark {drawerView === 'details'
					? 'justify-end py-1'
					: 'justify-between border-b border-gray-300 py-3 dark:border-white/95'}"
			>
				{#if drawerView !== 'details'}
					<button
						on:pointerdown|stopPropagation
						on:click={goBack}
						class="flex touch-auto items-center space-x-2 text-primary transition-colors hover:text-link dark:text-white dark:hover:text-link"
					>
						<Icon w="20" h="20" icon="arrow_back" type="material" />
						<span class="text-sm font-semibold">{$_("mapDrawer.back")}</span>
					</button>
					<span class="text-sm font-semibold text-primary capitalize dark:text-white"
						>{drawerView === 'boost' ? $_("mapDrawer.viewBoost") : $_("mapDrawer.viewDetails")}</span
					>
				{/if}

				{#if $expanded && drawerView === 'details'}
					<CollapseButton
						onClick={() => {
							trackEvent('drawer_collapse_button_click');
							drawerGesture.collapse();
						}}
						ariaLabel={$_('mapDrawer.collapseDrawer')}
					/>
				{:else if drawerView === 'details'}
					<div class="w-9"></div>
				{/if}
			</div>
		</div>

		<!-- Scrollable content area -->
		<!-- svelte-ignore a11y_no_static_element_interactions - Touch handlers implement the collapse-from-scroll-top gesture on a scroll container, not an interactive control -->
		<div
			id="drawer-content"
			bind:this={contentScrollElement}
			class="min-h-0 flex-1 overflow-y-auto"
			style="overscroll-behavior-y: contain; touch-action: pan-y;"
			on:touchstart={drawerGesture.handleContentTouchStart}
			on:touchmove={onContentTouchMove}
			on:touchend={drawerGesture.handleContentTouchEnd}
			on:touchcancel={drawerGesture.handleContentTouchEnd}
		>
			{#if !merchant && fetchingMerchant}
				<MerchantDetailsSkeleton class="px-4 pt-2 pb-4" />
			{:else if merchant}
				{#if !$expanded}
					<!-- Peek content wrapper with swipe handlers - allows swiping from anywhere when collapsed -->
					<!-- svelte-ignore a11y_no_static_element_interactions - Pointer handlers make the peek area a drag surface; the drag handle above is the accessible control -->
					<div
						class="touch-none px-4 pt-2 pb-4"
						on:pointerdown={onPointerDown}
						on:pointermove={drawerGesture.handlePointerMove}
						on:pointerup={onPointerUp}
						on:pointercancel={drawerGesture.handlePointerCancel}
					>
						<MerchantPeekContentMobile
							{merchant}
							{isUpToDate}
							{isBoosted}
							isLoading={fetchingMerchant}
						/>
					</div>
				{:else}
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
			{/if}
		</div>
	</div>
{/if}
