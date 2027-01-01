<script lang="ts">
import type { Snippet } from "svelte";
import { onDestroy, tick } from "svelte";
import { fade, fly } from "svelte/transition";

import { trackEvent } from "#lib/analytics.js";
import { lockBodyScroll, unlockBodyScroll } from "#lib/bodyScrollLock.js";
import { trapTab } from "#lib/focusTrap.js";
import { portal } from "#lib/portal.js";
import { hasMoreBelow } from "#lib/scrollHint.js";
import CloseButton from "$components/CloseButton.svelte";
import Icon from "$components/Icon.svelte";

type Props = {
	open?: boolean;
	title: string;
	titleId?: string;
	// 440px instead of 320px on wider screens, for content with its own
	// controls (the login tabs)
	wide?: boolean;
	children?: Snippet;
};

let {
	open = $bindable(false),
	title,
	titleId = "modal-title",
	wide = false,
	children,
}: Props = $props();

let triggerEl: HTMLElement | null = null;
let modalEl = $state<HTMLDivElement>();
let scrollEl = $state<HTMLDivElement>();
let contentEl = $state<HTMLDivElement>();
let moreBelow = $state(false);
let hasBeenOpened = false;
let scrollLocked = false;

// .pre, like the legacy $: it replaces: the trigger has to be read off
// document.activeElement before the dialog renders and takes focus.
$effect.pre(() => {
	if (open) {
		hasBeenOpened = true;
		if (!triggerEl && typeof document !== "undefined") {
			triggerEl = document.activeElement as HTMLElement | null;
		}
		if (!scrollLocked) {
			lockBodyScroll();
			scrollLocked = true;
		}
		tick().then(() => {
			modalEl?.querySelector<HTMLElement>("button, a, [tabindex]")?.focus();
		});
	} else if (hasBeenOpened) {
		tick().then(() => {
			triggerEl?.focus();
			triggerEl = null;
		});
		if (scrollLocked) {
			unlockBodyScroll();
			scrollLocked = false;
		}
	}
});

function updateMoreBelow() {
	if (!scrollEl) return;
	const { paddingBottom } = getComputedStyle(scrollEl);
	moreBelow = hasMoreBelow(scrollEl, Number.parseFloat(paddingBottom));
}

// The content's height changes too (login tabs, late translations), not just
// the viewport's
$effect(() => {
	if (!scrollEl || !contentEl) return;
	const observer = new ResizeObserver(updateMoreBelow);
	observer.observe(scrollEl);
	observer.observe(contentEl);
	return () => {
		observer.disconnect();
		// The next opening may have shorter content
		moreBelow = false;
	};
});

function scrollDown() {
	trackEvent("modal_scroll_hint_click");
	scrollEl?.scrollBy({
		top: scrollEl.clientHeight * 0.8,
		behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
			? "auto"
			: "smooth",
	});
}

onDestroy(() => {
	if (scrollLocked) unlockBodyScroll();
});

// Capture phase + stopPropagation: the map drawers close themselves on a
// bubbling window Escape, which would take the drawer down with the modal.
function handleKeydown(e: KeyboardEvent) {
	if (!open) return;
	if (e.key === "Escape") {
		e.stopPropagation();
		open = false;
	}
	// aria-modal: Tab must not walk out to the page behind the backdrop
	else if (modalEl) trapTab(e, modalEl);
}

export function setTrigger(el: HTMLElement) {
	triggerEl = el;
}
</script>

<svelte:window onkeydowncapture={handleKeydown} />

{#if open}
	<!-- Portalled to <body>: a caller inside a stacking context (the merchant
	     hero's Save button) would otherwise trap the overlay under its
	     siblings. -->
	<div use:portal>
	<div
		transition:fade={{ duration: 200 }}
		class="fixed inset-0 z-[1000] bg-black/40 dark:bg-black/60"
		onclick={() => (open = false)}
		aria-hidden="true"
	></div>

	<div
		bind:this={modalEl}
		transition:fly={{ y: 200, duration: 300 }}
		role="dialog"
		aria-modal="true"
		aria-labelledby={titleId}
		class="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[2000] flex max-h-[85dvh] flex-col overflow-hidden rounded-2xl border border-gray-300 bg-white px-5 py-5 shadow-2xl dark:border-white/95 dark:bg-dark sm:inset-auto sm:top-1/2 sm:left-1/2 sm:h-auto {wide
			? 'sm:w-[27.5rem]'
			: 'sm:w-80'} sm:max-h-[90dvh] sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-xl sm:px-6 sm:py-6"
	>
		<div class="mb-4 flex items-center justify-between">
			<h2 id={titleId} class="text-lg font-semibold text-primary dark:text-white">
				{title}
			</h2>
			<CloseButton on:click={() => (open = false)} />
		</div>

		<!-- Runs to the modal's bottom edge, so cut-off content looks cut off.
		     scroll-pb: as high as the hint, so a control reached by Tab stops
		     above it -->
		<div
			bind:this={scrollEl}
			onscroll={updateMoreBelow}
			class="min-h-0 flex-1 scroll-pb-12 overflow-y-auto -mx-5 -mb-5 px-5 pb-5 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6"
		>
			<div bind:this={contentEl}>
				{@render children?.()}
			</div>
		</div>

		{#if moreBelow}
			<!-- Pointer-only: keyboard and screen reader users reach the content
			     below without it. mousedown: a click must not take the focus, which
			     would be lost when the hint goes -->
			<div
				transition:fade={{ duration: 150 }}
				aria-hidden="true"
				class="pointer-events-none absolute inset-x-0 bottom-0 flex h-12 items-end justify-center bg-gradient-to-t from-white via-white/80 to-transparent pb-1.5 dark:from-dark dark:via-dark/80"
			>
				<button
					type="button"
					tabindex="-1"
					onmousedown={(e) => e.preventDefault()}
					onclick={scrollDown}
					class="pointer-events-auto rounded-full border border-gray-300 bg-white p-0.5 text-primary shadow-md dark:border-white/30 dark:bg-dark dark:text-white"
				>
					<Icon icon="expand_more" w="22" h="22" />
				</button>
			</div>
		{/if}
	</div>
	</div>
{/if}
