<script lang="ts">
import type { CommentSource } from "#lib/analytics.js";
import type { PlaceLayout } from "#lib/placeLayout.js";
import CommentAddButton from "$components/comments/CommentAddButton.svelte";
import CommentComposer from "$components/comments/CommentComposer.svelte";
import CommentsEmpty from "$components/comments/CommentsEmpty.svelte";

import type { PostPlaceCommentArgs } from "$types/btcmap-api/PostPlaceCommentArgs";

// The top of a place's comments (#1793), on the page and in the drawer: the
// empty state when there are none, above the comment box that invites the
// first one: typed in on the page, a button that opens the form in the
// drawer. A deleted place takes no new comments, so it gets neither the box
// nor the invite.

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
	{#if layout === 'page'}
		<div class="mb-4">
			<CommentComposer {elementId} {source} {onSuccess} />
		</div>
	{:else}
		<!-- The drawer's comments column spaces its rows itself -->
		<CommentAddButton {elementId} {source} {onSuccess} />
	{/if}
{/if}
