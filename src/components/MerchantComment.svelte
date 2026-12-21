<script lang="ts">
import { createCommentAuthor } from "#lib/commentAuthor.svelte.js";
import { commentDomId } from "#lib/commentPermalink.js";
import { _ } from "#lib/i18n/index.js";
import type { PlaceLayout } from "#lib/placeLayout.js";
import { authorName } from "#lib/publicUsers.js";
import type { MerchantComment } from "#lib/types.js";
import CommentAvatar from "$components/comments/CommentAvatar.svelte";
import LocalTime from "$components/LocalTime.svelte";
import Skeleton from "$components/Skeleton.svelte";

// One comment card for the place page and the map drawer (#1793): the
// author's avatar on the left, their name and the relative date on one
// line, then the text. Comments without a known author read "Anonymous",
// so every card has the same shape.

type Props = {
	text: MerchantComment["text"];
	time: MerchantComment["created_at"];
	// Set on public comments only (#1764)
	authorId?: MerchantComment["user_id"];
	layout: PlaceLayout;
	// The place page only: the date links to #comment-<id>
	commentId?: MerchantComment["id"];
	// Driven by the page from the current #comment-<id> hash. CSS :target
	// can't do this: on a fresh load the comment renders after the i18n
	// gate, long after the browser gave up finding the fragment target.
	highlighted?: boolean;
};

let {
	text,
	time,
	authorId,
	layout,
	commentId,
	highlighted = false,
}: Props = $props();

// The place page has the room for a bigger avatar and type
const styles = {
	page: { card: "p-4", meta: "text-sm", text: "text-base", avatar: 36 },
	drawer: { card: "p-3", meta: "text-xs", text: "text-sm", avatar: 28 },
} satisfies Record<PlaceLayout, Record<string, string | number>>;
const style = $derived(styles[layout]);

const author = createCommentAuthor(() => authorId);
const domId = $derived(
	commentId === undefined ? undefined : commentDomId(commentId),
);
</script>

{#snippet date()}
	<LocalTime timestamp={time} relative live={60000} />
{/snippet}

<article
	id={domId}
	class="flex scroll-mt-24 items-start gap-3 rounded-xl transition-colors {style.card} {highlighted
		? 'bg-link/10 dark:bg-link/15'
		: 'bg-gray-50 dark:bg-white/5'}"
>
	<CommentAvatar
		userId={author.current.kind === 'user' ? author.current.user.id : null}
		size={style.avatar}
	/>

	<div class="min-w-0 flex-1">
		<p class="flex flex-wrap items-baseline gap-x-2 {style.meta}">
			{#if author.current.kind === 'user'}
				<span class="min-w-0 font-semibold break-words text-primary dark:text-white"
					>{authorName(author.current.user)}</span
				>
			{:else if author.current.kind === 'anonymous'}
				<span class="font-semibold text-body dark:text-white/70">{$_('comments.anonymous')}</span>
			{:else if author.current.kind === 'pending'}
				<Skeleton as="span" class="inline-block h-3 w-20 rounded" />
			{/if}
			<span class="text-body dark:text-white/70">
				{#if domId !== undefined}
					<a href="#{domId}" class="hover:underline">{@render date()}</a>
				{:else}
					{@render date()}
				{/if}
			</span>
		</p>
		<p class="mt-1 break-words whitespace-pre-line text-primary dark:text-white {style.text}">{text}</p>
	</div>
</article>
