<script lang="ts">
import type { Snippet } from "svelte";

import type { NavigateSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import type { DirectionsPlace } from "#lib/directions.js";
import { currentDirectionsPlatform, directionsLink } from "#lib/directions.js";

// A Navigate link: hands the place to the platform's own map app (#103).
// The spots that show one differ only in what's inside the link.
type Props = {
	place: DirectionsPlace;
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
	target={link.newTab ? '_blank' : undefined}
	rel={link.newTab ? 'noopener noreferrer' : undefined}
	class={className}
	onclick={() => trackEvent('navigate_click', { source, platform })}
>
	{@render children()}
</a>
