<script lang="ts">
import type { OpeningHoursSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { _, locale } from "#lib/i18n/index.js";
import type { DayHours } from "#lib/openingHoursWeek.js";
import {
	formatDayHours,
	formatDayRanges,
	msUntilNextDay,
	openingHoursParts,
	upcomingOpeningHours,
	weekdayName,
} from "#lib/openingHoursWeek.js";
import Icon from "$components/Icon.svelte";

// A place's opening hours: today's on a line that opens the six days after
// it, with day names and times in the app language (#1783). A value the week
// can't show stays as its raw rules, one per line.
type Props = {
	hours: string;
	lat: number;
	lon: number;
	source: OpeningHoursSource;
	// The place page's Details sets its values on the right
	align?: "start" | "end";
	// The place page's lg+ sidebar shows the week open, without the toggle
	// (and so without opening_hours_toggle events for an open it didn't ask)
	openAtLg?: boolean;
};

let {
	hours,
	lat,
	lon,
	source,
	align = "start",
	openAtLg = false,
}: Props = $props();

// Today is the visitor's, which the server can't know: the raw rules stand in
// until the browser takes over. The week moves on at local midnight, and when
// a tab that was hidden, maybe asleep past midnight, is shown again
let now = $state<Date>();
$effect(() => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	// Writes `now` without reading it, so the effect runs only once
	const refresh = () => {
		const date = new Date();
		now = date;
		clearTimeout(timer);
		timer = setTimeout(refresh, msUntilNextDay(date));
	};
	const onVisibilityChange = () => {
		if (document.visibilityState === "visible") refresh();
	};
	refresh();
	document.addEventListener("visibilitychange", onVisibilityChange);
	return () => {
		clearTimeout(timer);
		document.removeEventListener("visibilitychange", onVisibilityChange);
	};
});

const days = $derived(
	now ? upcomingOpeningHours(hours, now, { lat, lon }) : null,
);
const language = $derived($locale ?? "en");
const labels = $derived({
	closed: $_("openingHours.closed"),
	allDay: $_("openingHours.allDay"),
});
</script>

{#if days}
	<details
		class="group break-normal {align === 'end' ? 'text-right' : 'text-left'} {openAtLg ? 'lg:hidden' : ''}"
		ontoggle={(event) =>
			trackEvent('opening_hours_toggle', { open: event.currentTarget.open, source })}
	>
		<summary
			class="inline-flex cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden"
		>
			{@render today(days)}
			<Icon
				w="16"
				h="16"
				icon="expand_more"
				type="material"
				class="shrink-0 transition-transform group-open:rotate-180"
			/>
		</summary>
		{@render weekList(days, align)}
	</details>
	{#if openAtLg}
		<!-- The sidebar sets its labels above the values, so the open week
		     starts at the left whatever `align` says -->
		<div class="hidden break-normal text-left lg:block">
			<p class="inline-flex items-center gap-1">{@render today(days)}</p>
			{@render weekList(days, 'start')}
		</div>
	{/if}
{:else}
	<div class="flex flex-col {align === 'end' ? 'items-end text-right' : 'items-start'}">
		{#each openingHoursParts(hours) as part, i (i)}
			<span>{part}</span>
		{/each}
	</div>
{/if}

{#snippet today(week: DayHours[])}
	<span class="font-semibold">{$_('openingHours.today')}</span>
	<span>{formatDayHours(week[0], language, labels)}</span>
{/snippet}

{#snippet weekList(week: DayHours[], listAlign: typeof align)}
	<ul class="mt-2 w-fit space-y-1 {listAlign === 'end' ? 'ml-auto' : ''}">
		{#each week as day, i (day.date.getTime())}
			<li class="flex justify-between gap-6 {i === 0 ? 'font-semibold' : ''}">
				<span class="text-left whitespace-nowrap">{weekdayName(day.date, language)}</span>
				<span class="flex flex-col items-end text-right whitespace-nowrap">
					{#each formatDayRanges(day, language, labels) as range, r (r)}
						<span>{range}</span>
					{/each}
				</span>
			</li>
		{/each}
	</ul>
{/snippet}
