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

// The way into a new comment (#1793), drawn like the comment field it opens.
// Posting needs the fee quote and the invoice, which live in CommentAdd, so
// this stays a trigger for that modal, as review sites put "Write a review"
// behind a button. The drawer gets one compact button; the place page gets a
// card with the field on top and, under a divider, what posting means and
// the Comment pill, both of which open the form.

type Props = {
	elementId: PostPlaceCommentArgs["place_id"] | undefined;
	// Forwarded to `CommentAdd`: runs once a comment is paid and live.
	onSuccess?: () => void;
	// Which surface hosts the button; reported with the comment funnel events.
	source?: CommentSource;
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

{#if layout === 'page'}
	<div
		class="overflow-hidden rounded-2xl border border-gray-300 bg-white transition-colors focus-within:border-link hover:border-link dark:border-white/20 dark:bg-white/5 dark:focus-within:border-white/40 dark:hover:border-white/40"
	>
		<button
			type="button"
			onclick={openModal}
			disabled={open}
			class="flex w-full items-center gap-3 px-4 py-3.5 text-left disabled:opacity-60"
		>
			<CommentAvatar userId={null} size={36} />
			<span class="min-w-0 flex-1 text-base text-body dark:text-white/70"
				>{$_('comments.boxPlaceholder')}</span
			>
		</button>
		<div
			class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-gray-200 px-4 py-3 dark:border-white/10"
		>
			<CommentFeeNote class="min-w-0 flex-1 basis-56 text-xs text-body dark:text-white/70" />
			<button
				type="button"
				onclick={openModal}
				disabled={open}
				class="w-fit shrink-0 rounded-xl bg-action px-4 py-2 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:bg-actionHover disabled:opacity-60"
			>
				{open ? $_('comments.adding') : $_('comments.boxAction')}
			</button>
		</div>
	</div>
{:else}
	<button
		type="button"
		onclick={openModal}
		disabled={open}
		class="flex w-full items-center gap-3 rounded-2xl border border-gray-300 bg-white p-2 text-left transition-colors hover:border-link disabled:opacity-60 dark:border-white/20 dark:bg-white/5 dark:hover:border-white/40"
	>
		<CommentAvatar userId={null} size={28} />
		<span class="min-w-0 flex-1 text-sm text-body dark:text-white/70"
			>{$_('comments.boxPlaceholder')}</span
		>
		<span class="shrink-0 rounded-xl bg-action px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white">
			{open ? $_('comments.adding') : $_('comments.boxAction')}
		</span>
	</button>
{/if}

{#if browser}
	<CommentAdd {open} onOpenChange={handleOpenChange} {elementId} {onSuccess} {source} />
{/if}
