<script lang="ts">
import { fly } from "svelte/transition";
import { _ } from "svelte-i18n";
import { OutClick } from "svelte-outclick";

import { issueDescription } from "#lib/issueDescription.js";
import { taggingIssues } from "#lib/store.js";
import { getIssueHelpLink, getIssueIcon } from "#lib/utils.js";
import CloseButton from "$components/CloseButton.svelte";
import Icon from "$components/Icon.svelte";
import IssueIcon from "$components/IssueIcon.svelte";
import TextLink from "$components/TextLink.svelte";

const closeModal = () => ($taggingIssues = undefined);
</script>

{#if $taggingIssues}
	<OutClick excludeQuerySelectorAll="#tagging-issues" onOutClick={closeModal}>
		<div
			transition:fly={{ y: 200, duration: 300 }}
			class="center-fixed z-[2000] max-h-[90dvh] w-[90vw] overflow-auto rounded-xl border border-gray-300 bg-white p-6 text-left shadow-2xl md:h-[400px] md:w-[430px] dark:border-white/95 dark:bg-dark"
		>
			<CloseButton on:click={closeModal} />

			<div class="space-y-2 text-primary dark:text-white">
				{#if $taggingIssues.length}
					{#each $taggingIssues as issue, index (index)}
						{@const description = issueDescription(issue.code)}
						<div class="flex items-center space-x-2">
							<IssueIcon icon={getIssueIcon(issue.code)} />
							<p>
								{#if description}
									{$_(description.key, { values: description.values })}
								{:else}
									{issue.code}
								{/if}
							</p>
							{#if getIssueHelpLink(issue.code)}
								<TextLink link={getIssueHelpLink(issue.code)} external>
									{$_(`maintain.help`)}
								</TextLink>
							{/if}
						</div>
					{/each}
				{:else}
					<div class="flex items-center space-x-2">
						<Icon type="fa" icon="thumbs-up" w="12" h="12" />
						<p>{$_(`maintain.noTaggingIssuesModal`)}</p>
					</div>
				{/if}
			</div>
		</div>
	</OutClick>
{/if}
