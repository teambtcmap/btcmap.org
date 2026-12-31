<script lang="ts">
import { trackEvent } from "#lib/analytics.js";
import { _ } from "#lib/i18n/index.js";
import { ISSUE_PIN_VARIANTS, PIN_FILLS } from "#lib/map/maplibreSprites.js";
import { derivePlaceIssues } from "#lib/placeIssues.js";
import type { Place } from "#lib/types.js";
import { verifyLocationHref } from "#lib/verifyLocation.js";
import Icon from "$components/Icon.svelte";

// Collapsed disclosure for a place's derived issues (?issues worklist,
// #921): one quiet line until tapped, then plain-language explanations —
// dots match the pin colors — and the two fix actions. Same pattern as the
// merchant page's TaggerTools so the drawer stays lean.
type Props = {
	merchant: Place;
	osmEditUrl: string;
	isLoading?: boolean;
};

let { merchant, osmEditUrl, isLoading = false }: Props = $props();

let open = $state(false);

const codes = $derived(derivePlaceIssues(merchant));
</script>

{#if !isLoading && codes.length}
	<!-- No own border: the parent's divide-y stack draws the separator, same
		as the sibling rows (an own border-t would double the rule). -->
	<div class="py-2.5">
		<button
			type="button"
			onclick={() => (open = !open)}
			aria-expanded={open}
			class="flex w-full items-center justify-between text-sm text-body dark:text-white"
		>
			<span class="flex items-center gap-2">
				<Icon
					w="16"
					h="16"
					icon="warning"
					type="material"
					class="shrink-0 text-amber-600 dark:text-amber-400"
				/>
				{$_('issuesMode.row.title')} ({codes.length})
			</span>
			<Icon
				w="16"
				h="16"
				icon="expand_more"
				type="material"
				class={open ? 'rotate-180' : ''}
			/>
		</button>

		{#if open}
			<ul class="mt-2 space-y-1.5">
				{#each codes as code (code)}
					<li class="flex items-center gap-2 text-sm text-body dark:text-white/80">
						<span
							class="h-2 w-2 shrink-0 rounded-full"
							style="background-color: {PIN_FILLS[ISSUE_PIN_VARIANTS[code]]}"
						></span>
						{$_(`issuesMode.issues.${code}`)}
					</li>
				{/each}
			</ul>

			<!-- Two equal 44px targets side by side (thumb-sized on phones):
				verify is the primary path, the OSM edit the tagger one. -->
			<div class="mt-3 flex gap-2">
				<a
					href={verifyLocationHref(String(merchant.id))}
					onclick={() => trackEvent('verify_location_click', { source: 'issues_row' })}
					class="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-action text-xs font-semibold text-white transition-colors hover:bg-actionHover"
				>
					<Icon w="16" h="16" icon="verified" type="material" />
					{$_('verification.verifyLocation')}
				</a>
				<a
					href={osmEditUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-primary transition-colors hover:border-linkText hover:text-link dark:border-white/20 dark:text-white dark:hover:border-linkText dark:hover:text-link"
				>
					<Icon w="16" h="16" icon="open_in_new" type="material" />
					{$_('issuesMode.row.editOsm')}
				</a>
			</div>
		{/if}
	</div>
{/if}
