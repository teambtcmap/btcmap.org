<script lang="ts">
import { OutClick } from "svelte-outclick";

import { hasNewActivity } from "#lib/activityNotifier.js";
import { trackEvent } from "#lib/analytics.js";
import { _ } from "#lib/i18n/index.js";
import { fetchProfile } from "#lib/nostrProfile.js";
import { session } from "#lib/session.js";
import Icon from "$components/Icon.svelte";
import NostrAvatar from "$components/NostrAvatar.svelte";

import { afterNavigate, goto } from "$app/navigation";

type Props = {
	id?: string;
};

let { id = "user-menu" }: Props = $props();

let open = $state(false);

// For Nostr accounts, prefer the profile's display name over the
// auto-generated API username in the menu label/tooltip. fetchProfile caches,
// and the guard keeps this to a single fetch per npub.
let nostrName = $state<string | null>(null);
let loadedNpub: string | null = null;

function syncNostrName(npub: string | null) {
	if (npub === loadedNpub) return;
	loadedNpub = npub;
	nostrName = null;
	if (npub) {
		fetchProfile(npub).then((profile) => {
			// Ignore a stale result if npub changed while fetching.
			if (loadedNpub === npub) {
				nostrName = profile?.displayName || profile?.name || null;
			}
		});
	}
}

const triggerId = $derived(`${id}-trigger`);
$effect(() => {
	syncNostrName($session?.npub ?? null);
});
const accountLabel = $derived(
	nostrName ?? $session?.username ?? $_("nav.account"),
);
// Fold the new-activity state into the button's accessible name —
// otherwise the inner dot's aria-label is shadowed by the button's
// own aria-label and never reaches assistive tech.
const triggerLabel = $derived(
	$hasNewActivity ? `${accountLabel}. ${$_("aria.newActivity")}` : accountLabel,
);

afterNavigate(() => {
	open = false;
});
</script>

<div class="relative">
	<button
		type="button"
		id={triggerId}
		onclick={() => (open = !open)}
		class="relative flex h-10 w-10 items-center justify-center text-link transition-colors hover:text-hover dark:text-white dark:hover:text-link"
		aria-label={triggerLabel}
		title={triggerLabel}
		aria-haspopup="true"
		aria-expanded={open}
	>
		{#if $session?.npub}
			<NostrAvatar npub={$session.npub} size={24} class="h-6 w-6" />
		{:else}
			<Icon
				type="material"
				icon={$session ? 'account_circle_filled' : 'account_circle'}
				w="24"
				h="24"
			/>
		{/if}
		{#if $session && $hasNewActivity}
			<span
				class="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-dark"
				aria-hidden="true"
			></span>
		{/if}
	</button>

	{#if open}
		<OutClick
			excludeQuerySelectorAll={`#${triggerId}`}
			onOutClick={() => (open = false)}
		>
			<div
				class="absolute right-0 top-full z-50 mt-2 w-48 rounded-lg border border-gray-300 bg-white py-1 shadow-lg dark:border-white/20 dark:bg-dark"
			>
				{#if $session}
					<a
						href="/user/saved"
						class="flex items-center gap-2 px-4 py-2 text-sm text-primary transition-colors hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
					>
						<Icon type="material" icon="bookmark" w="16" h="16" />
						{$_("nav.mySaved")}
					</a>

					<a
						href="/user/photos"
						onclick={() => trackEvent("my_photos_click")}
						class="flex items-center gap-2 px-4 py-2 text-sm text-primary transition-colors hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
					>
						<Icon type="material" icon="photo_library" w="16" h="16" />
						{$_("nav.myPhotos")}
					</a>

					<a
						href="/user/comments"
						onclick={() => trackEvent("my_comments_click")}
						class="flex items-center gap-2 px-4 py-2 text-sm text-primary transition-colors hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
					>
						<Icon type="material" icon="comment" w="16" h="16" />
						{$_("nav.myComments")}
					</a>

					<a
						href="/user/notes"
						onclick={() => trackEvent("my_notes_click")}
						class="flex items-center gap-2 px-4 py-2 text-sm text-primary transition-colors hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
					>
						<Icon type="material" icon="sticky_note_2" w="16" h="16" />
						{$_("nav.myNotes")}
					</a>

					<a
						href="/user/activity"
						class="flex items-center gap-2 px-4 py-2 text-sm text-primary transition-colors hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
					>
						<Icon type="material" icon="history" w="16" h="16" />
						{$_("nav.myActivity")}
						{#if $hasNewActivity}
							<span
								class="ml-auto h-2 w-2 rounded-full bg-red-500 ring-2 ring-white dark:ring-dark"
								aria-hidden="true"
							></span>
						{/if}
					</a>

					<a
						href="/user/account"
						onclick={() => trackEvent("my_account_click")}
						class="flex items-center gap-2 px-4 py-2 text-sm text-primary transition-colors hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
					>
						<Icon type="material" icon="manage_accounts" w="16" h="16" />
						{$_("nav.account")}
					</a>

					<hr class="my-1 border-gray-200 dark:border-white/10" />

					<button
						type="button"
						onclick={() => {
							session.logout();
							open = false;
							// Authenticated pages (e.g. /user/saved, /user/activity)
							// only check for a session in onMount, so without an
							// explicit nav they keep showing the post-login UI in
							// a broken state after the token is wiped.
							goto("/login");
						}}
						class="flex w-full items-center gap-2 px-4 py-2 text-sm text-primary transition-colors hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
					>
						<Icon type="material" icon="logout" w="16" h="16" />
						{$_("nav.logout")}
					</button>
				{:else}
					<a
						href="/login"
						class="flex items-center gap-2 px-4 py-2 text-sm text-primary transition-colors hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
					>
						<Icon type="material" icon="login" w="16" h="16" />
						{$_("nav.login")}
					</a>
					<a
						href="/signup"
						onclick={() => trackEvent("signup_button_click", { source: "user_menu" })}
						class="flex items-center gap-2 px-4 py-2 text-sm text-primary transition-colors hover:bg-gray-100 dark:text-white dark:hover:bg-white/10"
					>
						<Icon type="material" icon="person_add" w="16" h="16" />
						{$_("nav.signup")}
					</a>
				{/if}
			</div>
		</OutClick>
	{/if}
</div>
