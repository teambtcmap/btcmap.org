<script lang="ts">
import { splitHost } from "#lib/websiteLink.js";

// A host on one line, cut in the middle when it doesn't fit: the front
// shrinks and ends in "…", the domain the link goes to stays whole
// (splitHost). Only a domain too long for the line on its own is cut at its
// end. The whole host stays in the DOM, so screen readers and copy get all of
// it, and in the title for a pointer. The parent has to be able to shrink
// (min-w-0 in a flex row, max-w-full in a wrapping one).
type Props = {
	host: string;
};

let { host }: Props = $props();

const parts = $derived(splitHost(host));
</script>

<!-- No whitespace between the spans: it would end up in the copied text -->
<span class="flex min-w-0" title={host}>{#if parts.prefix}<span class="min-w-0 truncate">{parts.prefix}</span>{/if}<span class="max-w-full shrink-0 truncate">{parts.domain}</span></span>
