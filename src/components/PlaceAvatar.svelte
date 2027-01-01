<script lang="ts">
import {
	markPrimaryPhotoMissing,
	placePhotoUrl,
	primaryPhotoMissing,
} from "#lib/placePhotos.js";
import type { Place } from "#lib/types.js";
import CategoryIconTile from "$components/CategoryIconTile.svelte";

// A place's primary community photo over the tile its category icon fills.
// Most places have none: the primary photo answers 404 for them, so the icon
// stays in view until a photo has loaded and stays for good after a miss,
// which keeps a list aligned either way. The photo loads lazily, only for
// rows in view. Decorative: the row around it carries the place's name.
type Props = {
	placeId: Place["id"];
	icon: Place["icon"];
};

let { placeId, icon }: Props = $props();

// The 40 px tile at 2x density, twice over: the API fits the photo inside
// these bounds, so a landscape or portrait photo's short side still covers
// the tile
const PHOTO_BOUND = 160;

let loadedId = $state<Place["id"] | undefined>();
let missedId = $state<Place["id"] | undefined>();

const src = $derived(
	missedId === placeId || primaryPhotoMissing(placeId)
		? undefined
		: placePhotoUrl(placeId, "primary", { w: PHOTO_BOUND, h: PHOTO_BOUND }),
);

const missed = (id: Place["id"]) => {
	markPrimaryPhotoMissing(id);
	missedId = id;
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
			onload={() => (loadedId = placeId)}
			onerror={() => missed(placeId)}
			class="absolute inset-0 h-10 w-10 rounded-lg object-cover transition-opacity {loadedId === placeId
				? 'opacity-100'
				: 'opacity-0'}"
		/>
	{/if}
</span>
