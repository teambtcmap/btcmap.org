<script lang="ts">
import { userAvatarUrl } from "#lib/publicUsers.js";
import Icon from "$components/Icon.svelte";

import type { PublicUser } from "$types/btcmap-api/PublicUser";

// The round avatar on a comment card (#1793). Always the same size, so every
// card lines up: the account icon for an anonymous comment, while the
// author is looked up, and for the many accounts without a picture (the API
// answers 404); the picture once its bytes have loaded. Decorative: the name
// beside it says who it is. No loading="lazy": a hidden lazy image may never
// load.

type Props = {
	// null: no picture to ask for
	userId: PublicUser["id"] | null;
	size: number;
};

let { userId, size }: Props = $props();

// The icon's circle is 20 of its 24 units: drawn a fifth larger, it fills
// the same circle a picture does
const iconSize = $derived(String(Math.round(size * 1.2)));

let avatarLoaded = $state(false);
let avatarFailed = $state(false);

// A reused card (the drawer switching places) starts over
$effect(() => {
	void userId;
	avatarLoaded = false;
	avatarFailed = false;
});
</script>

<span
	class="flex shrink-0 items-center justify-center overflow-hidden rounded-full text-gray-400 dark:text-white/50"
	style="width: {size}px; height: {size}px"
	aria-hidden="true"
>
	{#if !avatarLoaded}
		<Icon type="material" icon="account_circle_filled" w={iconSize} h={iconSize} class="shrink-0" />
	{/if}
	{#if userId !== null && !avatarFailed}
		<img
			src={userAvatarUrl(userId, size * 2)}
			alt=""
			width={size}
			height={size}
			decoding="async"
			onload={() => (avatarLoaded = true)}
			onerror={() => (avatarFailed = true)}
			class="h-full w-full object-cover"
			class:hidden={!avatarLoaded}
		/>
	{/if}
</span>
