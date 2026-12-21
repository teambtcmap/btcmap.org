<script lang="ts">
import Chart from "chart.js/auto";
import { onDestroy, onMount } from "svelte";
import { _ } from "svelte-i18n";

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

import type { PageData } from "./$types";
import CommunitySection from "./components/CommunitySection.svelte";
import { browser } from "$app/env";
import { goto } from "$app/navigation";
import { resolve } from "$app/paths";

export let data: PageData;

// alert for area errors
$: $areaError && syncErrorToast($areaError);

let chartRendered = false;
let initialRenderComplete = false;

$: communities = $areas?.length
	? ($areas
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
			}) as Community[])
	: undefined;

const hasOrganization = (community: Community, orgName: string) => {
	if (!community.tags.organization) return false;
	const orgs = community.tags.organization
		.split(",")
		.map((o: string) => o.trim());
	return orgs.includes(orgName);
};

$: africa = communities?.filter(
	(community) => community.tags.continent === "africa",
);
$: asia = communities?.filter(
	(community) => community.tags.continent === "asia",
);
$: europe = communities?.filter(
	(community) => community.tags.continent === "europe",
);
$: northAmerica = communities?.filter(
	(community) => community.tags.continent === "north-america",
);
$: oceania = communities?.filter(
	(community) => community.tags.continent === "oceania",
);
$: southAmerica = communities?.filter(
	(community) => community.tags.continent === "south-america",
);

// Get unique organizations from community data
$: uniqueOrganizations = communities
	? Array.from(
			new Set(
				communities
					.filter((community) => community.tags.organization)
					.flatMap((community) =>
						community.tags.organization!.split(",").map((org) => org.trim()),
					),
			),
		).sort()
	: [];

// Generate organization sections dynamically
$: organizationSections = uniqueOrganizations.map((orgId) => ({
	id: orgId,
	displayName: getOrganizationDisplayName(orgId),
	communities:
		communities?.filter((community) => hasOrganization(community, orgId)) || [],
}));

// Validate organization sections and redirect if invalid. In the browser
// only: goto() throws on the server, which can hold $areas too (the
// verify-location route syncs them into the module store there)
$: if (browser && data.isOrganization && organizationSections.length > 0) {
	const isValidOrganization = organizationSections.some(
		(org) => org.id === data.section,
	);
	if (!isValidOrganization) {
		goto("/communities/africa", { replace: true });
	}
}

// Continent tag values and their names, in the chart's order
let continentNames: Record<string, string>;
$: continentNames = {
	africa: $_("countries.africa"),
	asia: $_("countries.asia"),
	europe: $_("countries.europe"),
	"north-america": $_("countries.northAmerica"),
	oceania: $_("countries.oceania"),
	"south-america": $_("countries.southAmerica"),
};

$: chartTexts = {
	labels: Object.values(continentNames),
	dataset: $_("communities.byContinent"),
	title: $_("communities.chartTotal", {
		values: { count: communities?.length || 0 },
	}),
};

let continentChartCanvas: HTMLCanvasElement;
let continentChart: Chart<"doughnut", number[], string>;

const populateChart = () => {
	if (
		africa?.length &&
		asia?.length &&
		europe?.length &&
		northAmerica?.length &&
		oceania?.length &&
		southAmerica?.length
	) {
		// Use Chart.getChart to find and destroy existing chart instance
		const existingChart = Chart.getChart(continentChartCanvas);
		if (existingChart) {
			existingChart.destroy();
		}

		continentChart = new Chart(continentChartCanvas, {
			type: "doughnut",
			data: {
				labels: chartTexts.labels,
				datasets: [
					{
						label: chartTexts.dataset,
						data: [
							africa.length,
							asia.length,
							europe.length,
							northAmerica.length,
							oceania.length,
							southAmerica.length,
						],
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
						text: chartTexts.title,
						font: { size: 18 },
					},
				},
			},
		});

		chartRendered = true;
	}
};

const chartSync = (status: boolean) => {
	if (!status) {
		if (chartRendered) {
			continentChart.data.datasets[0].data = [
				africa?.length || 0,
				asia?.length || 0,
				europe?.length || 0,
				northAmerica?.length || 0,
				oceania?.length || 0,
				southAmerica?.length || 0,
			];
			continentChart.update();
		} else {
			populateChart();
		}
	}
};

// The chart keeps the texts it was built with, so set them again when they
// change, as on a language switch
const updateChartTexts = (texts: typeof chartTexts) => {
	continentChart.data.labels = texts.labels;
	continentChart.data.datasets[0].label = texts.dataset;
	if (continentChart.options.plugins?.title) {
		continentChart.options.plugins.title.text = texts.title;
	}
	continentChart.update();
};
$: if (chartRendered) updateChartTexts(chartTexts);

$: $areas?.length &&
	communities?.length &&
	initialRenderComplete &&
	chartSync($syncStatus);

// The disabled group headings among the options
const CONTINENTS_GROUP = "--Continents--";
const ORGANIZATIONS_GROUP = "--Organizations--";
const GROUP_KEYS: Record<string, string> = {
	[CONTINENTS_GROUP]: "communities.continents",
	[ORGANIZATIONS_GROUP]: "communities.organizations",
};

// Generate sections dynamically
$: sections = [
	CONTINENTS_GROUP,
	"africa",
	"asia",
	"europe",
	"north-america",
	"oceania",
	"south-america",
	ORGANIZATIONS_GROUP,
	...organizationSections.map((org) => org.id),
];

$: communitySections = [
	{
		section: "africa",
		communities: africa,
	},
	{
		section: "asia",
		communities: asia,
	},
	{
		section: "europe",
		communities: europe,
	},
	{
		section: "north-america",
		communities: northAmerica,
	},
	{
		section: "oceania",
		communities: oceania,
	},
	{
		section: "south-america",
		communities: southAmerica,
	},
	...organizationSections.map((org) => ({
		section: org.id,
		communities: org.communities,
	})),
];

// Handle section changes via dropdown
const handleSectionChange = (newSection: string) => {
	goto(`/communities/${newSection}`, { replace: false });
};

onMount(() => {
	areasSync();

	if (browser) {
		initialRenderComplete = true;
	}
});

onDestroy(() => {
	if (continentChart) {
		continentChart.destroy();
	}
});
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
						{organizationSections.find((org) => org.id === data.section)?.displayName ||
							continentNames[data.section] ||
							data.section}
					</a>
				</h2>

				<FormSelect
					bind:value={data.section}
					onchange={(e) => {
						const newSection = e.currentTarget.value;
						if (newSection) {
							handleSectionChange(newSection);
						}
					}}
					style="md:w-auto"
				>
					{#each sections as option (option)}
						<option disabled={option.startsWith('--')} value={option}>
							{option.startsWith('--')
								? `--${$_(GROUP_KEYS[option])}--`
								: organizationSections.find((org) => org.id === option)?.displayName ||
									continentNames[option] ||
									option}
						</option>
					{/each}
				</FormSelect>
			{/if}
		</div>

		{#each communitySections as item (item.section)}
			{#if data.section === item.section}
				<CommunitySection communities={item.communities} />
			{/if}
		{/each}
	</div>
</div>
