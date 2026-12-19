<script lang="ts">
import { commentDomId } from "#lib/commentPermalink.js";
import { _ } from "#lib/i18n/index.js";
import { authorName, commentAuthor, getPublicUser } from "#lib/publicUsers.js";
import type { MerchantComment } from "#lib/types.js";
import CommentAvatar from "$components/comments/CommentAvatar.svelte";
import LocalTime from "$components/LocalTime.svelte";
import Skeleton from "$components/Skeleton.svelte";

import type { PublicUser } from "$types/btcmap-api/PublicUser";

// One comment card for the place page and the map drawer (#1793): the
// author's avatar on the left, their name and the relative date on one
// line, then the text. Comments without a known author read "Anonymous",
// so every card has the same shape.

type Props = {
	text: MerchantComment["text"];
	time: MerchantComment["created_at"];
	// Set on public comments only (#1764)
	authorId?: MerchantComment["user_id"];
	// The place page has the room for a bigger avatar and type
	size: "page" | "drawer";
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
	size,
	commentId,
	highlighted = false,
}: Props = $props();

// getPublicUser's answer for authorId; undefined until it arrives
let lookup = $state<PublicUser | null | undefined>(undefined);

// Keyed on authorId: a reused card (the drawer switching places) starts
// over, and a late answer for the previous author is dropped
$effect(() => {
	const id = authorId;
	let current = true;
	lookup = undefined;
	if (id !== undefined) {
		getPublicUser(id).then((found) => {
			if (current) lookup = found;
		});
	}
	return () => {
		current = false;
	};
});

const author = $derived(commentAuthor(authorId, lookup));
const page = $derived(size === "page");
</script>

<article
	id={commentId === undefined ? undefined : commentDomId(commentId)}
	class="flex scroll-mt-24 items-start gap-3 rounded-xl transition-colors {page
		? 'p-4'
		: 'p-3'} {highlighted ? 'bg-link/10 dark:bg-link/15' : 'bg-gray-50 dark:bg-white/5'}"
>
	<CommentAvatar userId={author.kind === 'user' ? author.user.id : null} size={page ? 36 : 28} />

	<div class="min-w-0 flex-1">
		<p class="flex flex-wrap items-baseline gap-x-2 {page ? 'text-sm' : 'text-xs'}">
			{#if author.kind === 'user'}
				<span class="font-semibold break-words text-primary dark:text-white">{authorName(author.user)}</span>
			{:else if author.kind === 'anonymous'}
				<span class="font-semibold text-body dark:text-white/70">{$_('comments.anonymous')}</span>
			{:else}
				<Skeleton as="span" class="inline-block h-3 w-20 rounded" />
			{/if}
			<span class="text-body dark:text-white/70">
				{#if commentId !== undefined}
					<a href="#{commentDomId(commentId)}" class="hover:underline"
						><LocalTime timestamp={time} relative live={60000} /></a
					>
				{:else}
					<LocalTime timestamp={time} relative live={60000} />
				{/if}
			</span>
		</p>
		<p class="mt-1 break-words whitespace-pre-line text-primary dark:text-white {page ? 'text-base' : 'text-sm'}">{text}</p>
	</div>
</article>
