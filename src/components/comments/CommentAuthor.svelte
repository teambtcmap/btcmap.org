<script lang="ts">
import { authorName, getPublicUser, userAvatarUrl } from "#lib/publicUsers.js";
import Icon from "$components/Icon.svelte";

import type { PublicUser } from "$types/btcmap-api/PublicUser";

// The author of a public comment (#1764): avatar and name, then the middle
// dot before the date on the comment's line. Nothing renders until the
// name is known, nor for an author who's gone, so that line reads like an
// anonymous comment's.

type Props = {
	userId: PublicUser["id"];
	size?: number;
};

let { userId, size = 20 }: Props = $props();

let user = $state<PublicUser | null>(null);
let avatarLoaded = $state(false);
let avatarFailed = $state(false);

// Keyed on userId: a reused instance (the drawer switching places) starts
// over, and a late answer for the previous author is dropped
$effect(() => {
	const id = userId;
	let current = true;
	user = null;
	avatarLoaded = false;
	avatarFailed = false;
	getPublicUser(id).then((found) => {
		if (current) user = found;
	});
	return () => {
		current = false;
	};
});
</script>

{#if user}
	<!--
		Inline, not flex: the name keeps the date's baseline, and the avatar
		sits on the text's bottom edge without making the line taller. Most
		accounts have no avatar (the API answers 404), so the image stays
		hidden until its bytes load and the account icon stands in. Decorative:
		the name beside it says who it is. No loading="lazy": a hidden lazy
		image may never load. No whitespace between the pieces, so the icon
		and the picture sit the same distance from the name. The wrapper's
		nowrap only keeps the avatar with the name: the name itself wraps, a
		long word too (display names run to 100 characters).
	-->
	<span class="whitespace-nowrap"
		>{#if !avatarLoaded}<Icon
				type="material"
				icon="account_circle_filled"
				w={String(size)}
				h={String(size)}
				class="mr-1 inline-block align-text-bottom"
			/>{/if}{#if !avatarFailed}<img
				src={userAvatarUrl(user.id, size * 2)}
				alt=""
				width={size}
				height={size}
				decoding="async"
				onload={() => (avatarLoaded = true)}
				onerror={() => (avatarFailed = true)}
				class="mr-1 inline-block rounded-full object-cover align-text-bottom"
				class:hidden={!avatarLoaded}
			/>{/if}<span class="whitespace-normal break-words">{authorName(user)}</span></span
	>
	<span aria-hidden="true">·</span>
{/if}
