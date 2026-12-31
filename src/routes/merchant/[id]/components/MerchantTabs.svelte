<script lang="ts">
import type { Snippet } from "svelte";
import { tick, untrack } from "svelte";

import { opensComments } from "#lib/commentPermalink.js";
import { _ } from "#lib/i18n/index.js";

import { page } from "$app/state";

// Comments / Activity behind a tab bar at every size, Comments open first
// (#1793): stacked, the activity log pushed Nearby far down the wide column.
type TabKey = "comments" | "activity";

type Props = {
	commentsCount?: number;
	activityCount?: number;
	commentsPanel: Snippet;
	activityPanel: Snippet;
};

let {
	commentsCount = 0,
	activityCount = 0,
	commentsPanel,
	activityPanel,
}: Props = $props();

let tab = $state<TabKey>("comments");

// A #comments or #comment-<id> link followed on this page (history, the
// drawer, a permalink) can arrive with Activity open: show Comments, then
// land on the target, which the browser couldn't scroll to while hidden.
$effect(() => {
	const hash = page.url.hash;
	if (!opensComments(hash) || untrack(() => tab) === "comments") return;
	tab = "comments";
	tick().then(() => document.getElementById(hash.slice(1))?.scrollIntoView());
});

const tabs = $derived([
	{
		key: "comments" as TabKey,
		label: $_("merchant.comments"),
		count: commentsCount,
		// Keep the comments panel's id as `comments` so the existing
		// `/merchant/{id}#comments` deep-link (from the map drawer) still
		// resolves; the activity panel gets a dedicated id.
		panelId: "comments",
	},
	{
		key: "activity" as TabKey,
		label: $_("merchant.activityShort"),
		count: activityCount,
		panelId: "panel-activity",
	},
]);

// Roving-tabindex keyboard nav for the ARIA tablist: arrow keys move
// between tabs (wrapping), Home/End jump to the ends. Only the selected
// tab is in the tab order; the rest are reachable via the arrows.
const tabButtons: HTMLButtonElement[] = $state([]);
const onKeydown = (event: KeyboardEvent, index: number) => {
	const last = tabs.length - 1;
	let next = index;
	if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
	else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
	else if (event.key === "Home") next = 0;
	else if (event.key === "End") next = last;
	else return;
	event.preventDefault();
	tab = tabs[next].key;
	tabButtons[next]?.focus();
};
</script>

<div>
	<div role="tablist" class="flex border-b border-gray-300 dark:border-white/20">
		{#each tabs as t, i (t.key)}
			<button
				bind:this={tabButtons[i]}
				type="button"
				role="tab"
				id="tab-{t.key}"
				aria-controls={t.panelId}
				aria-selected={tab === t.key}
				tabindex={tab === t.key ? 0 : -1}
				onclick={() => (tab = t.key)}
				onkeydown={(e) => onKeydown(e, i)}
				class="flex flex-1 items-center justify-center gap-1.5 border-b-2 py-3 text-sm lg:flex-none lg:px-6 font-semibold transition-colors {tab ===
				t.key
					? 'border-link text-primary dark:text-white'
					: 'border-transparent text-body dark:text-white/60'}"
			>
				{t.label}
				{#if t.count}
					<span
						class="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold {tab === t.key
							? 'bg-action text-white'
							: 'bg-gray-200 text-body dark:bg-white/10 dark:text-white/60'}"
					>
						{t.count}
					</span>
				{/if}
			</button>
		{/each}
	</div>

	<!-- Panels keep no tabindex of their own: each holds focusable content
	     (add-comment button, links, tip buttons), so per the ARIA tabs
	     pattern they should not add an extra tab stop. -->
	<div
		id="comments"
		role="tabpanel"
		aria-labelledby="tab-comments"
		class="pt-5"
		class:hidden={tab !== 'comments'}
	>
		{@render commentsPanel()}
	</div>

	<div
		id="panel-activity"
		role="tabpanel"
		aria-labelledby="tab-activity"
		class="pt-5"
		class:hidden={tab !== 'activity'}
	>
		{@render activityPanel()}
	</div>
</div>
