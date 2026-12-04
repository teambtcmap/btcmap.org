<script lang="ts">
import { onMount } from "svelte";

import type { ActivityItem, ActivityType } from "#lib/activity.js";
import { ACTIVITY_TYPES, countByType } from "#lib/activity.js";
import {
	isValidLastSeen,
	MAX_PLACES,
	markActivitySeen,
	storageKeyFor,
} from "#lib/activityNotifier.js";
import { API_BASE } from "#lib/api-base.js";
import { authedClient } from "#lib/authedApi.js";
import api from "#lib/axios.js";
import { _, locale } from "#lib/i18n/index.js";
import type { SavedArea } from "#lib/savedItems.js";
import { fetchSavedLists, savedAreaNames } from "#lib/savedItems.js";
import { session } from "#lib/session.js";
import ActivityCard from "$components/activity/ActivityCard.svelte";
import ActivityTypeFilter from "$components/activity/ActivityTypeFilter.svelte";
import type { FormSelectOption } from "$components/form/FormSelect.svelte";
import FormSelect from "$components/form/FormSelect.svelte";
import Icon from "$components/Icon.svelte";

import { goto } from "$app/navigation";

type Filter =
	| { kind: "all" }
	| { kind: "place"; id: number }
	| { kind: "area"; id: number };

const DAYS = 30;
const PAGE_SIZE = 20;

// IDs come from the session (always available once logged in).
// Names are fetched from the API best-effort for the filter select —
// if that fetch fails the feed still works.
let savedPlaceIds = $state<number[]>([]);
let savedAreaIds = $state<number[]>([]);
let placeNames = $state<Map<number, string>>(new Map());
let savedAreas = $state.raw<SavedArea[]>([]);
let areaNames = $state<Map<number, string>>(new Map());

// A country in the app language. On a language switch the old names stay
// until the new ones are in.
$effect(() => {
	const list = savedAreas;
	const lang = $locale ?? "en";
	let current = true;
	savedAreaNames(list, lang).then((names) => {
		if (current) areaNames = names;
	});
	return () => {
		current = false;
	};
});
let hasSavedItems = $state(false);
// filterValue is the select's string value ("all" | "place:<id>" |
// "area:<id>"); `filter` is the parsed typed view used by buildFeedUrl.
let filterValue = $state("all");
let activeTypes = $state<Set<ActivityType>>(new Set(ACTIVITY_TYPES));
let feedItems = $state<ActivityItem[]>([]);
let page = $state(0);
let initialLoading = $state(true);
let feedLoading = $state(false);
let feedError = $state(false);
let fetchGeneration = 0;
// Captured once at mount before markActivitySeen() runs, so the
// "X new" pill is computed against the user's *previous* visit.
let priorLastSeen = $state<string | null>(null);
let pillDismissed = $state(false);

// Derived on read, so the select's change handler fetches the item just
// picked, not the one before it.
const filter = $derived(parseFilterValue(filterValue));
const newCount = $derived.by(() => {
	const since = priorLastSeen;
	return since ? feedItems.filter((i) => i.date > since).length : 0;
});
const showNewPill = $derived(!pillDismissed && newCount > 0);
// Counts are over the unfiltered window so chip counts don't collapse
// when the user toggles a type off.
const typeCounts = $derived(countByType(feedItems));
const visibleItems = $derived(feedItems.filter((i) => activeTypes.has(i.type)));
const pagedItems = $derived(
	visibleItems.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
);
const totalPages = $derived(
	Math.max(1, Math.ceil(visibleItems.length / PAGE_SIZE)),
);
// Suppress the "(0)" suffix on every chip during the very first load,
// where typeCounts is uniformly zero and a chipful of zeros looks like
// "there's nothing to filter". After the initial fetch resolves we
// always show counts, even if some are legitimately 0.
const showChipCounts = $derived(!(feedLoading && !feedItems.length));

// Rebuild options when saved-id lists, hydrated names, or locale change.
const filterOptions = $derived.by((): FormSelectOption[] => {
	const opts: FormSelectOption[] = [
		{ value: "all", label: $_("userActivity.filterAll") },
	];
	const placesLabel = $_("userActivity.filterPlaces");
	const areasLabel = $_("userActivity.filterAreas");
	for (const id of savedPlaceIds) {
		opts.push({
			value: `place:${id}`,
			label:
				placeNames.get(id) ||
				$_("userActivity.placeFallback", { values: { id } }),
			group: placesLabel,
		});
	}
	for (const id of savedAreaIds) {
		opts.push({
			value: `area:${id}`,
			label:
				areaNames.get(id) ||
				$_("userActivity.areaFallback", { values: { id } }),
			group: areasLabel,
		});
	}
	return opts;
});

function parseFilterValue(v: string): Filter {
	if (v.startsWith("place:")) {
		const id = Number(v.slice(6));
		return Number.isFinite(id) ? { kind: "place", id } : { kind: "all" };
	}
	if (v.startsWith("area:")) {
		const id = Number(v.slice(5));
		return Number.isFinite(id) ? { kind: "area", id } : { kind: "all" };
	}
	return { kind: "all" };
}

const buildFeedUrl = (f: Filter): string => {
	const params = new URLSearchParams({ days: String(DAYS) });
	if (f.kind === "all") {
		const places = savedPlaceIds.slice(0, MAX_PLACES);
		if (savedAreaIds.length) params.set("areas", savedAreaIds.join(","));
		if (places.length) params.set("places", places.join(","));
	} else if (f.kind === "place") {
		params.set("places", String(f.id));
	} else {
		params.set("areas", String(f.id));
	}
	return `${API_BASE}/v4/activity?${params}`;
};

const fetchFeed = async () => {
	feedLoading = true;
	feedError = false;
	const gen = ++fetchGeneration;
	try {
		const res = await api.get<ActivityItem[]>(buildFeedUrl(filter));
		if (gen !== fetchGeneration) return;
		feedItems = res.data;
		page = 0;
	} catch (e) {
		if (gen !== fetchGeneration) return;
		console.error("Failed to load activity", e);
		feedError = true;
	}
	feedLoading = false;
};

const goToPage = (next: number) => {
	page = Math.max(0, Math.min(totalPages - 1, next));
};

const handleFilterChange = () => {
	feedItems = [];
	page = 0;
	feedError = false;
	fetchFeed();
};

onMount(async () => {
	const current = session.init();
	if (!current) {
		goto("/login");
		return;
	}

	// Validate the same way the notifier does — junk in localStorage
	// would break the lexicographic date comparisons used for the pill
	// count and per-card "new" tinting.
	const rawLastSeen = localStorage.getItem(storageKeyFor(current.username));
	priorLastSeen = isValidLastSeen(rawLastSeen) ? rawLastSeen : null;
	savedPlaceIds = current.savedPlaces ?? [];
	savedAreaIds = current.savedAreas ?? [];
	hasSavedItems = savedPlaceIds.length > 0 || savedAreaIds.length > 0;
	initialLoading = false;

	if (!hasSavedItems) return;

	// The feed is read for the account signed in now; nothing it answers
	// may be applied once another account (or none) has taken over.
	const client = authedClient();
	const { username } = current;

	// Kick off the feed fetch immediately using the session IDs so the
	// user doesn't wait on the saved-lists round-trip.
	const feedPromise = fetchFeed();

	// Hydrate names for the filter select in parallel. Best-effort:
	// if either call fails, the select falls back to "Place <id>" /
	// "Area <id>" labels and the feed is unaffected. Don't await this
	// before markActivitySeen — a slow names call would leave the nav
	// dot showing while the user is already reading the feed.
	const namesPromise = fetchSavedLists(client);

	await feedPromise;

	// Mark the newest item as seen so the nav dot clears the moment the
	// user lands on this page.
	if (feedItems.length > 0 && client.stillCurrent()) {
		markActivitySeen(username, feedItems[0].date);
	}

	const [placesRes, areasRes] = await namesPromise;
	if (!client.stillCurrent()) return;
	if (placesRes.status === "fulfilled") {
		placeNames = new Map(placesRes.value.map((p) => [p.id, p.name]));
	}
	if (areasRes.status === "fulfilled") {
		savedAreas = areasRes.value;
	}
});
</script>

<svelte:head>
	<title>{$_("userActivity.title")} | BTC Map</title>
</svelte:head>

<div class="my-10 md:my-20">
	<h1 class="mb-8 text-center text-4xl font-semibold text-primary dark:text-white">
		{$_("userActivity.title")}
	</h1>

	{#if initialLoading}
		<div class="flex justify-center">
			<div class="h-8 w-8 animate-spin rounded-full border-4 border-link border-t-transparent"></div>
		</div>
	{:else if !hasSavedItems}
		<p class="text-center text-lg text-body dark:text-white/70">
			{$_("userActivity.empty")}
		</p>
	{:else}
		<div class="mb-2">
			<FormSelect
				ariaLabel={$_("userActivity.filterLabel")}
				bind:value={filterValue}
				disabled={feedLoading}
				options={filterOptions}
				onchange={handleFilterChange}
			/>
		</div>

		<p class="mb-4 text-center text-sm text-body/70 dark:text-white/50">
			{$_("userActivity.timeWindow", { values: { days: DAYS } })}
		</p>

		<div class="mb-6">
			<ActivityTypeFilter
				bind:activeTypes
				counts={typeCounts}
				showCounts={showChipCounts}
				on:change={() => (page = 0)}
			/>
		</div>

		{#if feedLoading && !feedItems.length}
			<div class="flex justify-center">
				<div class="h-8 w-8 animate-spin rounded-full border-4 border-link border-t-transparent"></div>
			</div>
		{:else if feedError && !feedItems.length}
			<p class="text-center text-body dark:text-white/70">
				{$_("areaActivity.loadError")}
				<button
					class="ml-2 text-link transition-colors hover:text-hover"
					onclick={fetchFeed}
				>
					{$_("areaActivity.retry")}
				</button>
			</p>
		{:else if !feedItems.length}
			<p class="text-center text-body dark:text-white/70">{$_("areaActivity.noActivity")}</p>
		{:else if !activeTypes.size}
			<p class="text-center text-body dark:text-white/70">
				{$_("userActivity.noTypesSelected")}
			</p>
		{:else if !visibleItems.length}
			<p class="text-center text-body dark:text-white/70">
				{$_("userActivity.noMatchingTypes")}
			</p>
		{:else}
			{#if totalPages > 1}
				<div class="mb-4 flex items-center justify-center gap-4">
					<button
						type="button"
						aria-label={$_("aria.previousPage")}
						class="rounded-full p-2 text-link transition-colors enabled:hover:bg-gray-100 disabled:opacity-40 dark:enabled:hover:bg-white/10"
						disabled={page === 0}
						onclick={() => goToPage(page - 1)}
					>
						<Icon type="material" icon="chevron_left" w="24" h="24" />
					</button>
					<span class="text-sm text-body dark:text-white/70">
						{page + 1} / {totalPages}
					</span>
					<button
						type="button"
						aria-label={$_("aria.nextPage")}
						class="rounded-full p-2 text-link transition-colors enabled:hover:bg-gray-100 disabled:opacity-40 dark:enabled:hover:bg-white/10"
						disabled={page >= totalPages - 1}
						onclick={() => goToPage(page + 1)}
					>
						<Icon type="material" icon="chevron_right" w="24" h="24" />
					</button>
				</div>
			{/if}

			{#if showNewPill}
				<button
					type="button"
					onclick={() => (pillDismissed = true)}
					class="mx-auto mb-3 block rounded-full bg-link px-4 py-1 text-sm font-medium text-white transition-colors hover:bg-hover"
				>
					{$_("userActivity.newSinceLastVisit", { values: { count: newCount } })}
				</button>
			{/if}

			<div class="rounded-3xl border border-gray-300 dark:border-white/95 dark:bg-white/10">
				<div class="space-y-2 p-2">
					{#each pagedItems as item, i (item.type + "-" + item.place_id + "-" + item.date + "-" + i)}
						{@const isNew = !!priorLastSeen && item.date > priorLastSeen}
						<div class={isNew ? "rounded-2xl bg-link/5 dark:bg-link/10" : ""}>
							<!-- ActivityCard.highlight drives an animate-ping on the
								status dot — keep it singular so a feed full of new
								items doesn't pulse at the user; the bg tint already
								marks each new card. -->
							<ActivityCard {item} highlight={isNew && i === 0} />
						</div>
					{/each}
				</div>
			</div>

			{#if totalPages > 1}
				<div class="mt-4 flex items-center justify-center gap-4">
					<button
						type="button"
						aria-label={$_("aria.previousPage")}
						class="rounded-full p-2 text-link transition-colors enabled:hover:bg-gray-100 disabled:opacity-40 dark:enabled:hover:bg-white/10"
						disabled={page === 0}
						onclick={() => goToPage(page - 1)}
					>
						<Icon type="material" icon="chevron_left" w="24" h="24" />
					</button>
					<span class="text-sm text-body dark:text-white/70">
						{page + 1} / {totalPages}
					</span>
					<button
						type="button"
						aria-label={$_("aria.nextPage")}
						class="rounded-full p-2 text-link transition-colors enabled:hover:bg-gray-100 disabled:opacity-40 dark:enabled:hover:bg-white/10"
						disabled={page >= totalPages - 1}
						onclick={() => goToPage(page + 1)}
					>
						<Icon type="material" icon="chevron_right" w="24" h="24" />
					</button>
				</div>
			{/if}
		{/if}
	{/if}
</div>
