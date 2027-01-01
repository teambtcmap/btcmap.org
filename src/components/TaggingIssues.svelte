<script lang="ts">
import { fly } from "svelte/transition";
import { _ } from "svelte-i18n";
import { OutClick } from "svelte-outclick";

import { issueInfo, issueText } from "#lib/issueInfo.js";
import { taggingIssues } from "#lib/store.js";
import CloseButton from "$components/CloseButton.svelte";
import Icon from "$components/Icon.svelte";
import IssueIcon from "$components/IssueIcon.svelte";
import TextLink from "$components/TextLink.svelte";

const issues = $derived($taggingIssues);

const closeModal = () => ($taggingIssues = undefined);
</script>

{#if issues}
	<OutClick excludeQuerySelectorAll="#tagging-issues" onOutClick={closeModal}>
		<div
			transition:fly={{ y: 200, duration: 300 }}
			class="center-fixed z-[2000] max-h-[90dvh] w-[90vw] overflow-auto rounded-xl border border-gray-300 bg-white p-6 text-left shadow-2xl md:h-[400px] md:w-[430px] dark:border-white/95 dark:bg-dark"
		>
			<CloseButton on:click={closeModal} />

			<div class="space-y-2 text-primary dark:text-white">
				{#if issues.length}
					{#each issues as issue (issue.id)}
						{@const { icon, helpLink } = issueInfo(issue.code)}
						<div class="flex items-center space-x-2">
							<IssueIcon {icon} />
							<p>{issueText(issue.code, $_)}</p>
							{#if helpLink}
								<TextLink link={helpLink} external>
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
