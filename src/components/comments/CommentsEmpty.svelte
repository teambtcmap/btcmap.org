<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import type { PlaceLayout } from "#lib/placeLayout.js";
import Icon from "$components/Icon.svelte";

// A place without comments (#1793): an icon, "No comments yet." and, where
// a comment can be added, "Been here? Be the first…" above the comment box.

type Props = {
	layout: PlaceLayout;
	// False on a deleted place: it takes no new comments, so no nudge
	invite: boolean;
};

let { layout, invite }: Props = $props();

const styles = {
	page: {
		box: "py-2",
		tile: "h-11 w-11",
		title: "text-lg",
		hint: "text-sm",
		iconSize: "22",
	},
	// No padding in the drawer: its comments column spaces the rows itself
	drawer: {
		box: "",
		tile: "h-9 w-9",
		title: "text-sm",
		hint: "text-xs",
		iconSize: "18",
	},
} satisfies Record<PlaceLayout, Record<string, string>>;
const style = $derived(styles[layout]);
</script>

<!-- The icon beside the text, like the empty photo row above it -->
<div class="flex items-center gap-3 text-left {style.box}">
	<span
		class="flex shrink-0 items-center justify-center rounded-xl bg-link/10 text-link dark:bg-white/10 dark:text-white {style.tile}"
	>
		<Icon type="material" icon="chat_bubble_outline" w={style.iconSize} h={style.iconSize} />
	</span>
	<div class="min-w-0">
		<p class="font-semibold text-primary dark:text-white {style.title}">{$_('comments.none')}</p>
		{#if invite}
			<p class="text-body dark:text-white/70 {style.hint}">{$_('comments.noneHint')}</p>
		{/if}
	</div>
</div>
