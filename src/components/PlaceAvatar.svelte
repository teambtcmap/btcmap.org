<script lang="ts">
import { placePhotoUrl } from "#lib/placePhotos.js";
import type { Place } from "#lib/types.js";
import CategoryIconTile from "$components/CategoryIconTile.svelte";

// A place's first community photo in the tile its category icon fills
// otherwise. Most places have no photo, and a photo that fails to load falls
// back to the icon, so a list stays aligned either way. Decorative: the row
// around it carries the place's name.
type Props = {
	placeId: Place["id"];
	icon: Place["icon"];
	photoId?: Place["photo_id"];
};

let { placeId, icon, photoId }: Props = $props();

// The 40 px tile at up to 2x density; the API fits the photo inside these
// bounds, so asking for twice that keeps the short side of a landscape or
// portrait photo above the tile's at 2x
const PHOTO_BOUND = 160;

let failedId = $state<number | undefined>();

const src = $derived(
	photoId != null && photoId !== failedId
		? placePhotoUrl(placeId, photoId, { w: PHOTO_BOUND, h: PHOTO_BOUND })
		: undefined,
);
</script>

{#if src}
	<img
		{src}
		alt=""
		loading="lazy"
		decoding="async"
		onerror={() => (failedId = photoId)}
		class="h-10 w-10 shrink-0 rounded-lg bg-gray-100 object-cover dark:bg-white/10"
	/>
{:else}
	<CategoryIconTile {icon} />
{/if}
