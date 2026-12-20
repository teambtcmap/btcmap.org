<script lang="ts">
import { _, locale } from "#lib/i18n/index.js";
import { getOpenStatus } from "#lib/openingHoursStatus.js";

// Shared live open/closed state, used by the merchant detail page and the map
// drawer (MerchantDetailsContent). Reuses the timezone-aware getOpenStatus
// helper and refreshes every 60s so the badge stays accurate.
type Props = {
	hours?: string;
	lat: number;
	long: number;
	// "text": the state word coloured, the next change after it, no pill
	// (the place page's Accepts card, #1793)
	variant?: "pill" | "text";
};

let { hours = undefined, lat, long, variant = "pill" }: Props = $props();

// Bumped every minute, so the state is worked out again
let now = $state(Date.now());
$effect(() => {
	const timer = setInterval(() => {
		now = Date.now();
	}, 60_000);
	return () => clearInterval(timer);
});

const openStatus = $derived.by(() => {
	void now;
	return getOpenStatus(hours, { lat, lon: long });
});

const fmtTime = (d: Date) =>
	d.toLocaleTimeString($locale || undefined, {
		hour: "numeric",
		minute: "2-digit",
	});
</script>

{#snippet nextChange(isOpen: boolean, at: Date)}
	· {isOpen
		? $_('merchant.closesAt', { values: { time: fmtTime(at) } })
		: $_('merchant.opensAt', { values: { time: fmtTime(at) } })}
{/snippet}

{#if openStatus && variant === 'text'}
	<span class="text-sm text-body dark:text-white/80">
		<span
			class="font-semibold {openStatus.isOpen
				? 'text-green-700 dark:text-green-300'
				: 'text-red-700 dark:text-red-300'}"
			>{openStatus.isOpen ? $_('merchant.openNow') : $_('merchant.closed')}</span
		>
		{#if openStatus.nextChange}
			{@render nextChange(openStatus.isOpen, openStatus.nextChange)}
		{/if}
	</span>
{:else if openStatus}
	<span
		class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium {openStatus.isOpen
			? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'
			: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'}"
	>
		{openStatus.isOpen ? $_('merchant.openNow') : $_('merchant.closed')}
		{#if openStatus.nextChange}
			<span class="ml-1">{@render nextChange(openStatus.isOpen, openStatus.nextChange)}</span>
		{/if}
	</span>
{/if}
