<script lang="ts">
import { tick } from "svelte";

import type { CommentSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { _ } from "#lib/i18n/index.js";
import type { PlaceLayout } from "#lib/placeLayout.js";
import CommentAdd from "$components/comments/CommentAdd.svelte";
import CommentAvatar from "$components/comments/CommentAvatar.svelte";
import CommentFeeNote from "$components/comments/CommentFeeNote.svelte";

import { browser } from "$app/env";
import type { PostPlaceCommentArgs } from "$types/btcmap-api/PostPlaceCommentArgs";

// The way into a new comment (#1793): a full-width button drawn like the
// comment field it opens, above the comments on the place page and in the
// map drawer. Posting needs the invoice step, which lives in CommentAdd, so
// this stays a trigger for that modal.

type Props = {
	elementId: PostPlaceCommentArgs["place_id"] | undefined;
	// Forwarded to `CommentAdd`: runs once a comment is paid and live.
	onSuccess?: () => void;
	// Which surface hosts the button; reported with the comment funnel events.
	source?: CommentSource;
	// The place page has the room for a bigger box and a hint line under it
	layout: PlaceLayout;
};
let {
	elementId,
	onSuccess,
	source = "merchant_page",
	layout,
}: Props = $props();
let open = $state(false);
let trigger: HTMLElement | null = null;

const styles = {
	page: {
		box: "p-3",
		placeholder: "text-base",
		pill: "px-4 py-2 text-sm",
		avatar: 36,
	},
	drawer: {
		box: "p-2",
		placeholder: "text-sm",
		pill: "px-3 py-1.5 text-xs",
		avatar: 28,
	},
} satisfies Record<PlaceLayout, Record<string, string | number>>;
const style = $derived(styles[layout]);

// The event is optional: a wrapper component may call the handler without it,
// in which case the focused element (the button that was just activated) is
// the trigger
const openModal = (event?: MouseEvent) => {
	trigger =
		(event?.currentTarget as HTMLElement | null | undefined) ??
		(document.activeElement instanceof HTMLElement
			? document.activeElement
			: null);
	trackEvent("comment_add_click", { source });
	open = true;
};

// Back to the button that opened the modal, once it is enabled again
const handleOpenChange = (value: boolean) => {
	open = value;
	if (!value) tick().then(() => trigger?.focus());
};
</script>

<button
	type="button"
	onclick={openModal}
	disabled={open}
	class="flex w-full items-center gap-3 rounded-2xl border border-gray-300 bg-white text-left transition-colors hover:border-link disabled:opacity-60 dark:border-white/20 dark:bg-white/5 dark:hover:border-white/40 {style.box}"
>
	<CommentAvatar userId={null} size={style.avatar} />
	<span class="min-w-0 flex-1 text-body dark:text-white/70 {style.placeholder}"
		>{$_('comments.boxPlaceholder')}</span
	>
	<span class="shrink-0 rounded-xl bg-link font-semibold whitespace-nowrap text-white {style.pill}">
		{open ? $_('comments.adding') : $_('comments.boxAction')}
	</span>
</button>

{#if layout === 'page'}
	<CommentFeeNote class="mt-2 text-xs text-body dark:text-white/70" />
{/if}

{#if browser}
	<CommentAdd {open} onOpenChange={handleOpenChange} {elementId} {onSuccess} {source} />
{/if}
