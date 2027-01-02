<script lang="ts">
import { placePhotoUrl } from "#lib/placePhotos.js";
import {
	confirmPrimaryPhotoMissing,
	primaryPhotoMissing,
} from "#lib/primaryPhotoMisses.svelte.js";
import type { Place } from "#lib/types.js";
import CategoryIconTile from "$components/CategoryIconTile.svelte";

// A place's primary community photo over the tile its category icon fills.
// Most places have none: the primary photo answers 404 for them, so the icon
// stays in view until a photo has loaded and stays after a failed load, which
// keeps a list aligned either way. The photo loads lazily, for rows in or near
// view. Decorative: the row around it carries the place's name.
type Props = {
	placeId: Place["id"];
	icon: Place["icon"];
};

let { placeId, icon }: Props = $props();

// The 40 px tile at 2x density, twice over: the API fits the photo inside
// these bounds, so a landscape or portrait photo's short side still covers
// the tile
const PHOTO_BOUND = 160;

const url = $derived(
	placePhotoUrl(placeId, "primary", { w: PHOTO_BOUND, h: PHOTO_BOUND }),
);

// Keyed by URL, not by a flag: an event that lands after placeId changed
// carries the old URL and matches nothing
let loadedUrl = $state<string | undefined>();
let failedUrl = $state<string | undefined>();

const src = $derived(
	failedUrl === url || primaryPhotoMissing(placeId) ? undefined : url,
);

// The attribute as written, not the resolved `src` property, so a relative
// API_BASE (the dev proxy) still compares equal
const requestedUrl = (event: Event) =>
	(event.currentTarget as HTMLImageElement).getAttribute("src") ?? undefined;

const handleLoad = (event: Event) => {
	loadedUrl = requestedUrl(event);
};

// Hides the photo for this mount whatever went wrong; only a confirmed 404
// hides it for the rest of the session
const handleError = (event: Event) => {
	const failed = requestedUrl(event);
	if (failed !== url) return;
	failedUrl = failed;
	void confirmPrimaryPhotoMissing(placeId, failed);
};
</script>

<span class="relative flex shrink-0">
	<CategoryIconTile {icon} />
	{#if src}
		<img
			{src}
			alt=""
			loading="lazy"
			decoding="async"
			onload={handleLoad}
			onerror={handleError}
			class="absolute inset-0 h-10 w-10 rounded-lg object-cover transition-opacity {loadedUrl === src
				? 'opacity-100'
				: 'opacity-0'}"
		/>
	{/if}
</span>
