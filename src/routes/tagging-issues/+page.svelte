<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { _ } from "#lib/i18n/index.js";
import { ISSUES_MAP_URL } from "#lib/placeIssues.js";
import { theme } from "#lib/theme.js";
import IssuesTable from "$components/IssuesTable.svelte";
import HeaderPlaceholder from "$components/layout/HeaderPlaceholder.svelte";
import PrimaryButton from "$components/PrimaryButton.svelte";
import TextLink from "$components/TextLink.svelte";

import type { PageProps } from "./$types";
import type { PlaceIssueSummary } from "$types/btcmap-api/PlaceIssueSummary";

let { data }: PageProps = $props();
const issues: PlaceIssueSummary[] = $derived(
	data.result?.requested_issues ?? [],
);
</script>

<svelte:head>
	<title>BTC Map - {$_("taggingIssues.title")}</title>
	<meta property="og:image" content="https://btcmap.org/images/og/home.png" />
	<meta name="twitter:title" content="BTC Map - {$_("taggingIssues.title")}" />
	<meta name="twitter:image" content="https://btcmap.org/images/og/home.png" />
</svelte:head>

<div class="mt-10 mb-20 space-y-10">
	{#if typeof window !== 'undefined'}
		<h1
			class="{$theme === 'dark'
				? 'text-white'
				: 'gradient'} text-center text-4xl !leading-tight font-semibold md:text-5xl lg:text-left"
		>
			{$_("taggingIssues.title")}
		</h1>
	{:else}
		<HeaderPlaceholder />
	{/if}

	<h2
		class="w-full text-center text-xl font-semibold text-primary lg:w-[675px] lg:text-left dark:text-white"
	>
		{$_("taggingIssues.subheading")}
	</h2>

	<p class="text-center text-xl text-primary lg:text-left dark:text-white">
		{$_("taggingIssues.descriptionPart1")}<TextLink
			link="https://wiki.btcmap.org/Tagging-Merchants">{$_("taggingIssues.linkText")}</TextLink
		>{$_("taggingIssues.descriptionPart2")}
	</p>
	<!-- data-sveltekit-reload: see ISSUES_MAP_URL -->
	<PrimaryButton
		style="w-full rounded-xl px-6 py-3 md:mx-auto md:w-fit lg:mx-0"
		link={ISSUES_MAP_URL}
		data-sveltekit-reload
		onclick={() => trackEvent("issues_map_click", { source: "tagging_issues" })}
	>
		{$_("taggingIssues.viewMap")}
	</PrimaryButton>
	<IssuesTable title={$_("taggingIssues.tableTitle")} {issues} loading={false} initialPageSize={50} />
</div>
