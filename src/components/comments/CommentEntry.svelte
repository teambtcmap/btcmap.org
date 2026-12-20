<script lang="ts">
import type { CommentSource } from "#lib/analytics.js";
import type { PlaceLayout } from "#lib/placeLayout.js";
import CommentAddButton from "$components/comments/CommentAddButton.svelte";
import CommentsEmpty from "$components/comments/CommentsEmpty.svelte";

import type { PostPlaceCommentArgs } from "$types/btcmap-api/PostPlaceCommentArgs";

// The top of a place's comments (#1793), on the page and in the drawer: the
// empty state when there are none, above the comment box that invites the
// first one. A deleted place takes no new comments, so it gets neither the
// box nor the invite.

type Props = {
	layout: PlaceLayout;
	// No comments to list (and none loading)
	empty: boolean;
	deleted: boolean;
	elementId: PostPlaceCommentArgs["place_id"];
	source: CommentSource;
	onSuccess?: () => void;
};

let { layout, empty, deleted, elementId, source, onSuccess }: Props = $props();
</script>

{#if empty}
	<CommentsEmpty {layout} invite={!deleted} />
{/if}
{#if !deleted}
	<!-- The drawer's comments column spaces its rows itself -->
	<div class={layout === 'page' ? 'mb-4' : ''}>
		<CommentAddButton {layout} {elementId} {source} {onSuccess} />
	</div>
{/if}
