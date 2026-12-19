<script lang="ts">
import {
	CATEGORY_COLOR_CLASSES,
	getIconColorWithFallback,
} from "#lib/categoryMapping.js";
import type { Place } from "#lib/types.js";
import Icon from "$components/Icon.svelte";

// A place's icon on its category's colour, as the map list, the drawer and
// the place page's nearby list show it. A span, so it fits inside a button
// or a link.
type Props = {
	icon: Place["icon"];
	size?: "md" | "lg";
};

let { icon, size = "md" }: Props = $props();

const SIZES = {
	md: { tile: "h-10 w-10 rounded-lg", glyph: "22" },
	lg: { tile: "h-12 w-12 rounded-xl", glyph: "26" },
};

const colors = $derived(
	CATEGORY_COLOR_CLASSES[getIconColorWithFallback(icon)] ||
		"bg-primary/10 text-primary dark:bg-white/10 dark:text-white",
);
</script>

<span class="flex shrink-0 items-center justify-center {SIZES[size].tile} {colors}">
	<Icon
		w={SIZES[size].glyph}
		h={SIZES[size].glyph}
		icon={icon || 'currency_bitcoin'}
		type="material"
	/>
</span>
