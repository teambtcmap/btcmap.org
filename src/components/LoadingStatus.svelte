<script lang="ts">
import { _ } from "#lib/i18n/index.js";

// Tells screen readers that one loading area is still loading (#1487). The
// Skeletons and pulsing icons that draw the area stay aria-hidden; use one of
// these per area, not one per Skeleton.
// The text is content, not an aria-label: a screen reader reads a status by
// what it says, and many skip the label of an element that has no text.
// sr-only is position: absolute, so this takes no grid cell, flex slot or
// gap. Put it before the skeletons, never last: Tailwind's space-x/space-y
// and divide-* style every child but the last one.
type Props = {
	// A more specific text, e.g. "Loading leaderboard data"
	label?: string;
};

let { label }: Props = $props();
</script>

<span role="status" class="sr-only">{label ?? $_("aria.loading")}</span>
