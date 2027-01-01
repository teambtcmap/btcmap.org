<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import Icon from "$components/Icon.svelte";

// The back/forward button over a scrolling photo strip, for pointer devices
// (touch users swipe). Placed in a relative wrapper around the strip; the
// caller decides when each direction shows (stripScrollState).
type Props = {
	direction: "back" | "forward";
	onclick: () => void;
};

let { direction, onclick }: Props = $props();
</script>

<button
	type="button"
	{onclick}
	class="absolute top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-gray-300 bg-white text-primary shadow-md pointer-fine:flex dark:border-white/20 dark:bg-dark dark:text-white {direction === 'back' ? 'left-1' : 'right-1'}"
	aria-label={$_(direction === 'back' ? 'placePhotos.previousPhotos' : 'placePhotos.morePhotos')}
>
	<Icon w="20" h="20" icon={direction === 'back' ? 'chevron_left' : 'chevron_right'} type="material" />
</button>
