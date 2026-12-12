<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { isEmbedded } from "#lib/embed.js";
import { _ } from "#lib/i18n/index.js";
import { noteCard } from "#lib/noteCard.js";
import { placementEntryUrl } from "#lib/placementMode.js";
import { session } from "#lib/session.js";
import Modal from "$components/Modal.svelte";

// Page-navigation menu, modal twin of the tools panel. Two variants mirror
// the old NavButtonsControl: "main" (/map) and "communities" (/communities/map).
type Props = {
	open?: boolean;
	variant?: "main" | "communities";
	// When set (/map outside issues mode), the add row starts placement mode
	// on the map instead of linking to the standalone form.
	onAddPlace?: (() => void) | null;
};

let {
	open = $bindable(false),
	variant = "main",
	onAddPlace = null,
}: Props = $props();

const loggedIn = $derived(!!$session);
// Notes live where on-map placement does (/map outside issues mode), and
// never in an embed.
const canAddNote = $derived(!!onAddPlace && !isEmbedded());

const rowClass =
	"flex items-center gap-3 rounded-lg px-3 py-3 text-body hover:bg-gray-100 dark:text-white dark:hover:bg-white/5";
const iconClass = "h-5 w-5 flex-none dark:invert";
</script>

<Modal bind:open title={$_("mapControls.menu")} titleId="map-menu-title">
	<nav class="space-y-1">
		<a href="/" class={rowClass} onclick={() => trackEvent("home_button_click")}>
			<img src="/icons/home.svg" alt="" class={iconClass} />
			<span>{$_("mapControls.goToHome")}</span>
		</a>

		{#if variant === "main"}
			{#if onAddPlace}
				<button
					type="button"
					class="{rowClass} w-full text-left"
					onclick={() => {
						open = false;
						onAddPlace?.();
					}}
				>
					<img src="/icons/marker.svg" alt="" class={iconClass} />
					<span>{$_("mapControls.addLocation")}</span>
				</button>
			{:else}
				<!-- Placement lives on /map; from ?issues mode that is a same-route
					hop, so force a reload (same reason as the issues link below). -->
				<a
					href={placementEntryUrl("nav")}
					data-sveltekit-reload
					class={rowClass}
					onclick={() => trackEvent("add_location_click")}
				>
					<img src="/icons/marker.svg" alt="" class={iconClass} />
					<span>{$_("mapControls.addLocation")}</span>
				</a>
			{/if}
			{#if canAddNote}
				<button
					type="button"
					class="{rowClass} w-full text-left"
					onclick={() => {
						open = false;
						trackEvent("note_add_click", { method: "menu" });
						noteCard.requestCreate("menu");
					}}
				>
					<img src="/icons/note.svg" alt="" class={iconClass} />
					<span>{$_("notes.addNote")}</span>
				</button>
			{/if}
			<!-- Full reload on purpose (data-sveltekit-reload): ?issues mode is
				locked at page init, and a same-route client-side navigation
				would not remount /map. -->
			<a
				href="/map?issues"
				data-sveltekit-reload
				class={rowClass}
				onclick={() => trackEvent("issues_map_click", { source: "map_menu" })}
			>
				<img src="/icons/warning.svg" alt="" class={iconClass} />
				<span>{$_("mapControls.issuesMap")}</span>
			</a>
			<a
				href="/communities/map"
				class={rowClass}
				onclick={() => trackEvent("community_map_click")}
			>
				<img src="/icons/group.svg" alt="" class={iconClass} />
				<span>{$_("mapControls.communityMap")}</span>
			</a>
		{:else}
			<a href="/map" class={rowClass}>
				<img src="/icons/shopping.svg" alt="" class={iconClass} />
				<span>{$_("mapControls.merchantMap")}</span>
			</a>
		{/if}

		<a
			href={loggedIn ? "/user/activity" : "/login"}
			class={rowClass}
			onclick={() => trackEvent("account_button_click", { logged_in: loggedIn })}
		>
			<img src="/icons/account.svg" alt="" class={iconClass} />
			<span>{loggedIn ? $_("mapControls.account") : $_("mapControls.login")}</span>
		</a>
		{#if !loggedIn}
			<a
				href="/signup"
				class={rowClass}
				onclick={() => trackEvent("signup_button_click", { source: "map_menu" })}
			>
				<img src="/icons/account.svg" alt="" class={iconClass} />
				<span>{$_("mapControls.signup")}</span>
			</a>
		{/if}
	</nav>
</Modal>
