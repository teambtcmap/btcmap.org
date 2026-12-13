<script lang="ts">
import { splitHost } from "#lib/websiteLink.js";

// A host on one line, cut in the middle when it doesn't fit: the front
// shrinks and ends in "…", the domain the link goes to stays whole
// (splitHost). Only a domain too long for the line on its own is cut at its
// end. The parent has to be able to shrink (min-w-0 in a flex row,
// max-w-full in a wrapping one).
//
// The two visible parts are flex items, which browsers copy with a line
// break between them and read out as two words. So they are hidden from
// screen readers and selection, and a visually hidden copy of the whole host
// gives both the exact text. A pointer gets it from the title.
type Props = {
	host: string;
};

let { host }: Props = $props();

const parts = $derived(splitHost(host));
</script>

<span class="flex min-w-0" title={host}><span class="sr-only">{host}</span>{#if parts.prefix}<span aria-hidden="true" class="min-w-0 truncate select-none">{parts.prefix}</span>{/if}<span aria-hidden="true" class="max-w-full shrink-0 truncate select-none">{parts.domain}</span></span>
