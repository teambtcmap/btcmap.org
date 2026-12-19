import type { CommentAuthor, PublicUserLookup } from "#lib/publicUsers.js";
import { commentAuthor, getPublicUser } from "#lib/publicUsers.js";

import type { PublicUser } from "$types/btcmap-api/PublicUser";

// Who a comment card names (#1793), looked up again when its author changes:
// a reused card (the drawer switching places) starts over as pending, and a
// late answer about the previous author is dropped.
// Call it while the component is set up: the lookup runs in an $effect.
export const createCommentAuthor = (
	authorId: () => PublicUser["id"] | undefined,
) => {
	let lookup = $state<PublicUserLookup>(undefined);
	$effect(() => {
		const id = authorId();
		let current = true;
		lookup = undefined;
		if (id !== undefined) {
			getPublicUser(id).then(
				(found) => {
					if (current) lookup = found;
				},
				() => {
					if (current) lookup = "failed";
				},
			);
		}
		return () => {
			current = false;
		};
	});
	const author = $derived<CommentAuthor>(commentAuthor(authorId(), lookup));
	return {
		get current() {
			return author;
		},
	};
};
