<script lang="ts">
import type { Snippet } from "svelte";

import type { NavigateSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { currentDirectionsPlatform, directionsLink } from "#lib/directions.js";
import type { Place } from "#lib/types.js";

// A Navigate link: hands the place to the platform's own map app (#103).
// The three spots that show one differ only in what's inside the link.
type Props = {
	place: Pick<Place, "lat" | "lon" | "name">;
	source: NavigateSource;
	class?: string;
	children: Snippet;
};

let { place, source, class: className, children }: Props = $props();

// Read once: the device doesn't change while the page is open. On the server
// this is "other"; hydration swaps in the real link.
const platform = currentDirectionsPlatform();
const link = $derived(directionsLink(place, platform));
</script>

<a
	href={link.href}
	target={link.external ? '_blank' : undefined}
	rel={link.external ? 'noopener noreferrer' : undefined}
	class={className}
	onclick={() => trackEvent('navigate_click', { source, platform })}
>
	{@render children()}
</a>
