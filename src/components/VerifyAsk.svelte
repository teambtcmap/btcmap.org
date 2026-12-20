<script lang="ts">
import { untrack } from "svelte";

import type { VerifyPromptSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { _ } from "#lib/i18n/index.js";
import type { Place } from "#lib/types.js";
import { markVerifyAskShown } from "#lib/verifyAsk.js";
import type { VerifyAnswer } from "#lib/verifyLocation.js";
import { verifyLocationHref } from "#lib/verifyLocation.js";

// "Been here recently? Does it still accept bitcoin?" (#1620), in the map
// drawers and on the place page. Whether to ask is shouldAskVerify's call
// (src/lib/verifyAsk.ts); the parent shows this in place of the small
// verify link.

type Props = {
	placeId: Place["id"];
	source: VerifyPromptSource;
};

let { placeId, source }: Props = $props();

// Counted once per place and surface per visit, however often this remounts
$effect(() => {
	const id = placeId;
	untrack(() => {
		if (markVerifyAskShown(id, source))
			trackEvent("verify_prompt_shown", { source });
	});
});

// An answer is a click on the verify link too, so the #1619 funnel keeps
// counting every way into /verify-location
const answerVerify = (answer: VerifyAnswer) => {
	trackEvent("verify_prompt_answer", { answer, source });
	trackEvent("verify_location_click", { source });
};
</script>

{#snippet answerLink(answer: VerifyAnswer, label: string)}
	<a
		href={verifyLocationHref(String(placeId), answer)}
		onclick={() => answerVerify(answer)}
		class="w-fit rounded-full border border-link px-4 py-1.5 whitespace-nowrap text-center text-sm font-semibold text-link transition-colors hover:bg-link hover:text-white dark:border-white/40 dark:text-white dark:hover:bg-white/10"
	>
		{label}
	</a>
{/snippet}

<div class="rounded-2xl border border-dashed border-gray-300 px-3.5 py-3 dark:border-white/20">
	<p class="text-[15px] leading-5 font-semibold text-primary dark:text-white">{$_('verification.askTitle')}</p>
	<p class="text-[13px] leading-[18px] text-body dark:text-white/70">{$_('verification.askQuestion')}</p>
	<div class="mt-3 flex gap-2">
		{@render answerLink('yes', $_('verification.askYes'))}
		{@render answerLink('no', $_('verification.askNo'))}
	</div>
</div>
