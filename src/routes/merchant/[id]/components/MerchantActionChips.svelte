<script lang="ts">
import type { DirectionsPlace } from "#lib/directions.js";
import { _ } from "#lib/i18n/index.js";
import Icon from "$components/Icon.svelte";
import NavigateLink from "$components/NavigateLink.svelte";

// Primary traveller actions, rendered as an equal-width chip row. Share sits
// in the header beside Save (#1793); socials, pay and tagger tools live in
// the sidebar.
type Props = {
	// Where Navigate leads; its name labels the pin in the Android map app
	place: DirectionsPlace;
	phone?: string;
	osmEditUrl?: string;
};

let { place, phone, osmEditUrl }: Props = $props();

const chip =
	"flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-link/60 px-2 py-2.5 text-link transition-colors hover:bg-link/10 dark:border-white/40 dark:text-white dark:hover:bg-white/10";
</script>

<div class="flex gap-2">
	<NavigateLink {place} source="merchant_page" class={chip}>
		<Icon w="22" h="22" icon="explore" type="material" />
		<span class="text-xs font-semibold">{$_('merchant.navigate')}</span>
	</NavigateLink>

	{#if phone}
		<a href={`tel:${phone}`} class={chip}>
			<Icon w="22" h="22" icon="phone" type="material" />
			<span class="text-xs font-semibold">{$_('merchant.call')}</span>
		</a>
	{/if}

	{#if osmEditUrl}
		<a href={osmEditUrl} target="_blank" rel="noopener noreferrer" class={chip}>
			<Icon w="22" h="22" icon="edit" type="material" />
			<span class="text-xs font-semibold">{$_('merchant.edit')}</span>
		</a>
	{/if}
</div>
