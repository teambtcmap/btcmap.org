<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { errorStatus } from "#lib/apiError.js";
import { authedClient } from "#lib/authedApi.js";
import { _ } from "#lib/i18n/index.js";
import type { SavedItemType } from "#lib/savedItems.js";
import {
	addSavedItem,
	getSavedList,
	removeSavedItem,
	setSavedList,
	toggleSavedLocal,
} from "#lib/savedItems.js";
import { session } from "#lib/session.js";
import { errToast } from "#lib/utils.js";
import SaveAuthPrompt from "$components/auth/SaveAuthPrompt.svelte";
import Icon from "$components/Icon.svelte";

type Props = {
	// The numeric ID of the item to save/unsave.
	id: number;
	// Whether this saves a place or an area.
	type?: SavedItemType;
	// "pill" — default labeled pill button.
	// "icon-stack" — vertical icon-circle + label, matches the merchant drawer action row (Navigate / Edit / Share / Comments).
	// "photo" — the pill on a photo: white over the picture, like the photo's
	// other buttons (the place page's lead photo on the phone).
	variant?: "pill" | "icon-stack" | "photo";
	// Optional className passthrough for layout-specific styling.
	class?: string;
};

let {
	id,
	type = "place",
	variant = "pill",
	class: className = undefined,
}: Props = $props();

let pending = $state(false);
let showPrompt = $state(false);

const savedList = $derived(getSavedList($session, type));
const saved = $derived(savedList.includes(id));

async function toggle() {
	if (pending) return;

	// No session — open the auth prompt instead of silently creating an account.
	// The modal handles signup/login and performs the save itself.
	if (!$session) {
		showPrompt = true;
		trackEvent("save_prompt_shown", { type });
		return;
	}

	pending = true;
	const wasSaved = saved;
	const previousSaved = [...savedList];
	// The answer belongs to the account that clicked
	const client = authedClient();
	try {
		const nextSaved = toggleSavedLocal(type, id);
		if (!nextSaved) throw new Error("toggle returned null (no session)");

		// Atomic single-item POST / DELETE — avoids the PUT-whole-array race
		// where two tabs' concurrent writes can overwrite each other.
		const serverList = wasSaved
			? await removeSavedItem(type, id, client)
			: await addSavedItem(type, id, client);
		setSavedList(type, serverList, client);
		trackEvent("save_item_toggle", {
			saved: serverList.includes(id),
			type,
			source: "save_button",
		});
	} catch (err) {
		setSavedList(type, previousSaved, client);
		errToast($_(`merchant.saveFailed`));
		console.error("SaveButton.toggle failed", errorStatus(err));
	} finally {
		pending = false;
	}
}
</script>

{#if variant === "icon-stack"}
	<button
		type="button"
		class="flex flex-col items-center gap-1 text-primary transition-opacity dark:text-white {pending
			? 'opacity-50'
			: ''} {className ?? ''}"
		onclick={toggle}
		aria-pressed={saved}
		aria-label={saved ? $_(`merchant.unsave`) : $_(`merchant.save`)}
	>
		<span
			class="flex h-9 w-9 items-center justify-center rounded-full transition-colors {saved
				? 'bg-primary text-white dark:bg-primary'
				: 'border border-gray-300 hover:bg-gray-50 dark:border-white/20 dark:hover:bg-white/10'}"
		>
			<Icon
				type="material"
				icon={saved ? 'bookmark_filled' : 'bookmark'}
				w="18"
				h="18"
			/>
		</span>
		<span class="text-[11px]">
			{saved ? $_(`merchant.unsave`) : $_(`merchant.save`)}
		</span>
	</button>
{:else}
	<button
		type="button"
		class="{variant === 'photo'
			? 'rounded-full bg-white/95 text-primary shadow-md hover:bg-white dark:bg-dark/90 dark:text-white dark:hover:bg-dark'
			: saved
				? 'rounded-lg border border-linkText text-link hover:bg-link/10 dark:border-linkText dark:text-link'
				: 'rounded-lg bg-action text-white hover:bg-actionHover'} mx-auto flex w-28 items-center justify-center px-3 py-1.5 text-center text-sm font-semibold transition-colors {pending ? 'opacity-50' : ''} {className ??
			''}"
		onclick={toggle}
		aria-pressed={saved}
		aria-label={saved ? $_(`merchant.unsave`) : $_(`merchant.save`)}
	>
		<Icon
			type="material"
			icon={saved ? 'bookmark_filled' : 'bookmark'}
			w="16"
			h="16"
			class="mr-1 shrink-0"
		/>
		<span class="grid">
			<span
				class="col-start-1 row-start-1 transition-opacity {saved
					? 'opacity-0'
					: 'opacity-100'}"
				aria-hidden={saved}>{$_(`merchant.save`)}</span
			>
			<span
				class="col-start-1 row-start-1 transition-opacity {saved
					? 'opacity-100'
					: 'opacity-0'}"
				aria-hidden={!saved}>{$_(`merchant.unsave`)}</span
			>
		</span>
	</button>
{/if}

<SaveAuthPrompt bind:open={showPrompt} {id} {type} />
