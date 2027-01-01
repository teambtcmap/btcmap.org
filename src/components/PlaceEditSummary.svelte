<script lang="ts">
import type { EditSummary } from "#lib/editSummary.js";
import { _ } from "#lib/i18n/index.js";
import Icon from "$components/Icon.svelte";

// "Last edit by Comino · 22 edits by 12 people" under the place page's
// verification line, so a visitor sees who keeps the place up to date
type Props = {
	summary: EditSummary;
};

let { summary }: Props = $props();
</script>

<p class="flex items-start gap-2 text-xs text-body dark:text-white/70">
	<Icon w="16" h="16" class="shrink-0 text-body dark:text-white/70" icon="history" type="material" />
	<span>
		{#if summary.lastEditor}
			{$_('merchant.lastEditBy', { values: { name: summary.lastEditor.name } })}
			<span class="text-body dark:text-white/50">·</span>
		{/if}
		{$_('merchant.editCounts', { values: { edits: summary.edits, people: summary.people } })}
	</span>
</p>
