<script lang="ts">
import { onDestroy } from "svelte";

import Icon from "$components/Icon.svelte";

type Props = {
	value: string;
	// Icon edge length in px. The drawer needs a much smaller mark than the
	// invoice/donation call-outs this component was originally built for.
	size?: string;
	// Accessible name, also used as the hover tooltip. Icon-only buttons have
	// no text content, so without this the button is unnamed for screen readers.
	label?: string;
	// Announced/shown in place of `label` while the copy confirmation is up.
	copiedLabel?: string;
	// A word in place of the icon ("Copy" / "Copied"), where the button sits
	// in a text row (the place page's address)
	text?: string;
	copiedText?: string;
	class?: string;
};

let {
	value,
	size = "24",
	label = undefined,
	copiedLabel = undefined,
	text = undefined,
	copiedText = undefined,
	class: className = "text-link transition-colors hover:text-hover",
}: Props = $props();

let copied = $state(false);
const currentLabel = $derived(copied ? (copiedLabel ?? label) : label);
let resetTimeout: ReturnType<typeof setTimeout> | undefined;

const copy = async (field: string) => {
	let success = false;
	try {
		await navigator.clipboard.writeText(field);
		success = true;
	} catch {
		// fallback for browsers/contexts where clipboard API is unavailable
		const el = document.createElement("textarea");
		el.value = field;
		el.style.position = "fixed";
		el.style.opacity = "0";
		document.body.appendChild(el);
		el.focus();
		el.select();
		success = document.execCommand("copy");
		document.body.removeChild(el);
	}
	if (success) {
		copied = true;
		clearTimeout(resetTimeout);
		resetTimeout = setTimeout(() => (copied = false), 2100);
	}
};

onDestroy(() => clearTimeout(resetTimeout));
</script>

<!-- With a visible word, that word is the name (a voice user says what they
     see); the label stays as the tooltip -->
<button
	type="button"
	class={className}
	aria-label={text ? undefined : currentLabel}
	title={currentLabel}
	onclick={() => copy(value)}
>
	{#if text}
		{copied ? (copiedText ?? text) : text}
	{:else if copied}
		<Icon icon="check" w={size} h={size} />
	{:else}
		<Icon icon="content_copy" w={size} h={size} />
	{/if}
</button>
