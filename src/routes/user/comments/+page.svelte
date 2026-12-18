<script lang="ts">
import { onMount } from "svelte";
import { SvelteMap } from "svelte/reactivity";

import { trackEvent } from "#lib/analytics.js";
import { errorStatus } from "#lib/apiError.js";
import { commentDomId } from "#lib/commentPermalink.js";
import { _, getDisplayLang, locale } from "#lib/i18n/index.js";
import {
	askCommentDelete,
	cancelCommentDelete,
	confirmCommentDelete,
	switchCommentVisibility,
} from "#lib/myComments.js";
import { fetchMyComments } from "#lib/placeComments.js";
import { loadPlaceNames, placeLabel } from "#lib/placeLabel.js";
import { session } from "#lib/session.js";
import { placesById } from "#lib/store.js";
import type { Place } from "#lib/types.js";
import DeleteConfirm from "$components/DeleteConfirm.svelte";
import Icon from "$components/Icon.svelte";
import LoadingStatus from "$components/LoadingStatus.svelte";
import LocalTime from "$components/LocalTime.svelte";
import Skeleton from "$components/Skeleton.svelte";

import { goto } from "$app/navigation";
import { resolve } from "$app/paths";
import type { PlaceCommentListItem } from "$types/btcmap-api/PlaceCommentListItem";

// "My comments" (#1765): the comments the signed-in user posted while signed
// in, newest first. The place name opens the comment on its place page; each
// comment switches between public and anonymous, and has a delete.

const SKELETON_ROWS = 3;

// Places looked up for their names; $places rows carry none
const namedPlaces = new SvelteMap<Place["id"], Place>();
const placeName = (id: Place["id"]) =>
	placeLabel(
		namedPlaces.get(id) ?? $placesById.get(id),
		id,
		getDisplayLang($locale),
		$_,
	);

let comments = $state<PlaceCommentListItem[]>([]);
let loading = $state(true);
let loadError = $state(false);
// The comment whose delete is waiting for confirmation, the delete in
// flight, and the visibility switch in flight
let confirmingId = $state<PlaceCommentListItem["id"] | null>(null);
let deletingId = $state<PlaceCommentListItem["id"] | null>(null);
let switchingId = $state<PlaceCommentListItem["id"] | null>(null);

const commentPath = (comment: PlaceCommentListItem) =>
	`${resolve(`merchant/${comment.place_id}`)}#${commentDomId(comment.id)}`;

const drop = (id: PlaceCommentListItem["id"]) => {
	comments = comments.filter((c) => c.id !== id);
};

const switchVisibility = async (comment: PlaceCommentListItem) => {
	if (!$session || switchingId !== null) return;
	switchingId = comment.id;
	const result = await switchCommentVisibility({ comment, t: $_ });
	if (result.outcome === "switched") {
		comments = comments.map((c) => (c.id === comment.id ? result.comment : c));
	} else if (result.outcome === "gone") {
		drop(comment.id);
	}
	switchingId = null;
};

const askDelete = (id: PlaceCommentListItem["id"]) => {
	confirmingId = id;
	askCommentDelete();
};

const cancelDelete = () => {
	confirmingId = null;
	cancelCommentDelete();
};

const confirmDelete = async (comment: PlaceCommentListItem) => {
	if (!$session || deletingId !== null) return;
	deletingId = comment.id;
	const { outcome } = await confirmCommentDelete({ comment, t: $_ });
	if (outcome !== "failed") drop(comment.id);
	deletingId = null;
	confirmingId = null;
};

onMount(async () => {
	if (!session.init()) {
		goto("/login");
		return;
	}
	try {
		comments = await fetchMyComments();
		void loadPlaceNames(
			comments.map((item) => item.place_id),
			$placesById,
			(place) => namedPlaces.set(place.id, place),
		);
	} catch (error) {
		console.error("my comments: load failed", errorStatus(error));
		loadError = true;
	} finally {
		loading = false;
	}
});
</script>

<svelte:head>
	<title>{$_("myComments.title")} | BTC Map</title>
</svelte:head>

<div class="mx-auto my-10 max-w-2xl space-y-8 md:my-20">
	<div class="space-y-2 text-center">
		<h1 class="text-4xl font-semibold text-primary dark:text-white">
			{$_("myComments.title")}
		</h1>
		<p class="text-body dark:text-white/70">{$_("myComments.intro")}</p>
	</div>

	{#if loading}
		<!-- Skeleton rows shaped like the real ones, so the list doesn't jump -->
		<div>
			<LoadingStatus />
			<ul aria-hidden="true" class="space-y-3">
				{#each { length: SKELETON_ROWS } as _row, i (i)}
					<li class="space-y-3 rounded-2xl border border-gray-300 p-4 dark:border-white/20 dark:bg-white/5">
						<Skeleton class="h-4 w-3/4 rounded" />
						<Skeleton class="h-3 w-1/2 rounded" />
					</li>
				{/each}
			</ul>
		</div>
	{:else if loadError}
		<p class="text-center text-body dark:text-white/70">{$_("myComments.loadError")}</p>
	{:else if !comments.length}
		<p class="text-center text-lg text-body dark:text-white/70">{$_("myComments.empty")}</p>
	{:else}
		<ul role="list" class="space-y-3">
			{#each comments as comment (comment.id)}
				<li class="space-y-3 rounded-2xl border border-gray-300 p-4 dark:border-white/20 dark:bg-white/5">
					<p class="break-words whitespace-pre-wrap text-primary dark:text-white">{comment.text}</p>
					<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
						<p class="min-w-0 text-xs text-body dark:text-white/70">
							<a
								href={commentPath(comment)}
								onclick={() => trackEvent("my_comments_place_click")}
								class="font-semibold text-primary hover:text-link dark:text-white"
							>
								{placeName(comment.place_id)}
							</a>
							· <LocalTime timestamp={comment.created_at} />
							· {comment.anonymous ? $_("myComments.anonymous") : $_("myComments.public")}
						</p>
						{#if confirmingId === comment.id}
							<div class="flex flex-wrap items-center gap-2">
								<span class="text-xs text-primary dark:text-white">{$_("myComments.deleteConfirm")}</span>
								<DeleteConfirm
									size="xs"
									deleting={deletingId === comment.id}
									onCancel={cancelDelete}
									onConfirm={() => confirmDelete(comment)}
								/>
							</div>
						{:else}
							<div class="flex items-center gap-4">
								<button
									type="button"
									onclick={() => switchVisibility(comment)}
									disabled={switchingId === comment.id}
									class="w-fit whitespace-nowrap text-xs font-semibold text-link hover:underline disabled:opacity-60 dark:text-white"
								>
									{comment.anonymous ? $_("myComments.makePublic") : $_("myComments.makeAnonymous")}
								</button>
								<button
									type="button"
									onclick={() => askDelete(comment.id)}
									class="inline-flex w-fit items-center gap-1 whitespace-nowrap text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
								>
									<Icon w="16" h="16" icon="delete" type="material" />
									{$_("myComments.delete")}
								</button>
							</div>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>
