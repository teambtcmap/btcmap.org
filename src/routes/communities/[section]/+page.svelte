<script lang="ts">
import Chart from "chart.js/auto";
import { onDestroy, onMount } from "svelte";
import { _ } from "svelte-i18n";

import {
	CONTINENT_SECTIONS,
	CONTINENTS,
	isContinentSection,
} from "#lib/continents.js";
import { getOrganizationDisplayName } from "#lib/organizationDisplayNames.js";
import { areaError, areas, syncStatus } from "#lib/store.js";
import { areasSync } from "#lib/sync/areas.js";
import { syncErrorToast } from "#lib/syncErrorToast.js";
import { theme } from "#lib/theme.js";
import type { Community } from "#lib/types.js";
import FormSelect from "$components/form/FormSelect.svelte";
import LoadingStatus from "$components/LoadingStatus.svelte";
import HeaderPlaceholder from "$components/layout/HeaderPlaceholder.svelte";
import PrimaryButton from "$components/PrimaryButton.svelte";
import Skeleton from "$components/Skeleton.svelte";

import type { PageProps } from "./$types";
import CommunitySection from "./components/CommunitySection.svelte";
import { goto } from "$app/navigation";
import { resolve } from "$app/paths";

let { data }: PageProps = $props();

// alert for area errors
$effect(() => {
	if ($areaError) syncErrorToast($areaError);
});

let initialRenderComplete = $state(false);

const communities = $derived(
	$areas?.length
		? $areas
				.filter(
					(area): area is Community =>
						area.tags?.type === "community" &&
						!!area.tags.geo_json &&
						!!area.tags.name &&
						!!area.tags["icon:square"] &&
						!!area.tags.continent,
				)
				.sort((a, b) => {
					const nameA = a.tags.name.toUpperCase(); // ignore upper and lowercase
					const nameB = b.tags.name.toUpperCase(); // ignore upper and lowercase
					if (nameA < nameB) {
						return -1;
					}
					if (nameA > nameB) {
						return 1;
					}
					// names must be equal
					return 0;
				})
		: undefined,
);

const organizationsOf = (community: Community): string[] =>
	community.tags.organization
		?.split(",")
		.map((org) => org.trim())
		// Some areas have an empty tag
		.filter(Boolean) ?? [];

const continentSections = $derived(
	CONTINENT_SECTIONS.map((section) => ({
		section,
		communities: communities?.filter(
			(community) => community.tags.continent === section,
		),
	})),
);

// One section per organization found in the community data
const organizationSections = $derived(
	[...new Set(communities?.flatMap(organizationsOf))].sort().map((section) => ({
		section,
		communities: communities?.filter((community) =>
			organizationsOf(community).includes(section),
		),
	})),
);

// Redirect from an unknown organization. An effect, so in the browser only:
// goto() throws on the server
$effect(() => {
	if (
		data.isOrganization &&
		organizationSections.length > 0 &&
		!organizationSections.some(({ section }) => section === data.section)
	) {
		goto("/communities/africa", { replace: true });
	}
});

const sectionName = (section: string): string => {
	if (isContinentSection(section)) return $_(CONTINENTS[section].i18nKey);
	return organizationSections.some((org) => org.section === section)
		? getOrganizationDisplayName(section)
		: section;
};

let continentChartCanvas: HTMLCanvasElement;
let continentChart: Chart<"doughnut", number[], string> | undefined;

const chartCounts = $derived(
	continentSections.map((item) => item.communities?.length ?? 0),
);
const chartTexts = $derived({
	labels: CONTINENT_SECTIONS.map((section) => $_(CONTINENTS[section].i18nKey)),
	dataset: $_("communities.byContinent"),
	title: $_("communities.chartTotal", {
		values: { count: communities?.length ?? 0 },
	}),
});

const createChart = (counts: number[], texts: typeof chartTexts) =>
	new Chart(continentChartCanvas, {
		type: "doughnut",
		data: {
			labels: texts.labels,
			datasets: [
				{
					label: texts.dataset,
					data: counts,
					backgroundColor: [
						"rgba(247, 147, 26, 1)",
						"rgba(11, 144, 114, 1)",
						"rgba(247, 147, 26, 0.7)",
						"rgba(11, 144, 114, 0.7)",
						"rgba(247, 147, 26, 0.35)",
						"rgba(11, 144, 114, 0.35)",
					],
					hoverOffset: 4,
				},
			],
		},
		options: {
			maintainAspectRatio: false,
			plugins: {
				legend: {
					labels: {
						font: {
							weight: 600,
						},
					},
				},
				title: {
					display: true,
					text: texts.title,
					font: { size: 18 },
				},
			},
		},
	});

// The chart keeps the data and texts it was built with, so set them again
// when they change, as on a sync or a language switch. It is built once every
// continent has a community and no sync is running.
$effect(() => {
	const counts = chartCounts;
	const texts = chartTexts;
	const syncing = $syncStatus;

	if (!continentChart) {
		if (!syncing && counts.every((count) => count > 0)) {
			continentChart = createChart(counts, texts);
		}
		return;
	}

	continentChart.data.labels = texts.labels;
	continentChart.data.datasets[0].label = texts.dataset;
	if (continentChart.options.plugins?.title) {
		continentChart.options.plugins.title.text = texts.title;
	}
	if (!syncing) continentChart.data.datasets[0].data = counts;
	continentChart.update();
});

const handleSectionChange = (event: Event) => {
	const { value } = event.currentTarget as HTMLSelectElement;
	if (value) goto(`/communities/${value}`, { replace: false });
};

onMount(() => {
	areasSync();
	initialRenderComplete = true;
});

onDestroy(() => continentChart?.destroy());
</script>

<svelte:head>
	<title>BTC Map - {$_('meta.communities')}</title>
	<meta property="og:image" content="https://btcmap.org/images/og/communities.png" />
	<meta property="og:title" content="BTC Map - {$_('meta.communities')}" />
	<meta name="twitter:title" content="BTC Map - {$_('meta.communities')}" />
	<meta name="twitter:image" content="https://btcmap.org/images/og/communities.png" />
</svelte:head>

<div class="my-10 space-y-10 text-center md:my-20">
	{#if typeof window !== 'undefined'}
		<h1
			class="{$theme === 'dark'
				? 'text-white'
				: 'gradient'} text-4xl !leading-tight font-semibold md:text-5xl"
		>
			{$_('communities.hero')}
		</h1>
	{:else}
		<HeaderPlaceholder />
	{/if}

	<h2 class="mx-auto w-full text-xl font-semibold text-primary lg:w-[800px] dark:text-white">
		{$_('communities.description')}
	</h2>

	<div>
		<PrimaryButton
			style="md:w-[200px] mx-auto py-3 rounded-xl mb-5"
			link="/communities/leaderboard"
		>
			{$_('communities.leaderboard')}
		</PrimaryButton>

		<div class="flex flex-col items-center justify-center gap-5 md:flex-row">
			<PrimaryButton style="md:w-[200px] py-3 rounded-xl w-full" link="/communities/add">
				{$_('communities.addCommunity')}
			</PrimaryButton>
			<PrimaryButton style="md:w-[200px] py-3 rounded-xl w-full" link="/communities/map">
				{$_('communities.viewMap')}
			</PrimaryButton>
		</div>
	</div>

	<div class="relative">
		{#if !initialRenderComplete || !communities}
			<div class="absolute top-0 left-0 flex h-full w-full flex-col justify-between">
				<LoadingStatus />
				<div class="flex flex-wrap justify-center">
					{#each Array(6) as _, i (i)}
						<Skeleton class="m-2 w-[94px] rounded-sm py-2" />
					{/each}
				</div>
				<Skeleton
					class="mx-auto h-[225px] w-[225px] rounded-full md:h-[300px] md:w-[300px]"
				/>
			</div>
		{/if}
		<canvas bind:this={continentChartCanvas} width="100%" height="350"></canvas>
	</div>

	<div>
		<div class="mb-5 justify-between md:flex">
			{#if data.section}
				<h2 class="mb-2 text-3xl font-semibold text-primary md:mb-0 md:text-left dark:text-white">
					<a href={resolve(`communities/${data.section}`)}>
						{sectionName(data.section)}
					</a>
				</h2>

				<FormSelect value={data.section} onchange={handleSectionChange} style="md:w-auto">
					<!-- The disabled options are group headings -->
					<option disabled value="--continents--">--{$_('communities.continents')}--</option>
					{#each continentSections as { section } (section)}
						<option value={section}>{sectionName(section)}</option>
					{/each}
					<option disabled value="--organizations--">--{$_('communities.organizations')}--</option>
					{#each organizationSections as { section } (section)}
						<option value={section}>{sectionName(section)}</option>
					{/each}
				</FormSelect>
			{/if}
		</div>

		{#each [...continentSections, ...organizationSections] as item (item.section)}
			{#if data.section === item.section}
				<CommunitySection communities={item.communities} />
			{/if}
		{/each}
	</div>
</div>
