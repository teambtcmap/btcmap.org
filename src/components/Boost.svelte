<script lang="ts">
import { onDestroy } from "svelte";
import { fly } from "svelte/transition";
import { OutClick } from "svelte-outclick";

import { boost, resetBoost } from "#lib/store.js";
import BoostContent from "$components/BoostContent.svelte";
import CloseButton from "$components/CloseButton.svelte";

import { refreshAll } from "$app/navigation";

let boostComplete = $state(false);

const closeModal = () => {
	if (boostComplete) {
		refreshAll();
	}
	$boost = undefined;
	$resetBoost = $resetBoost + 1;
	boostComplete = false;
};

// The boost flow lives in this modal. It has no backdrop, so a link on the
// page can be followed with it open: end the flow with the page, or the
// next page that mounts a boost modal reopens it for this place (#1750).
onDestroy(() => {
	$boost = undefined;
});

const handleOutClick = () => {
	// Never close the boost modal on outside clicks to prevent accidental loss of progress
};

const handleBoostComplete = () => {
	boostComplete = true;
};
</script>

{#if $boost}
	<OutClick onOutClick={handleOutClick}>
		<div
			transition:fly={{ y: 200, duration: 300 }}
			class="center-fixed z-[2000] max-h-[90dvh] w-[90vw] overflow-auto rounded-xl border border-gray-300 bg-white p-6 text-left shadow-2xl md:w-[430px] dark:border-white/95 dark:bg-dark"
		>
			<CloseButton on:click={closeModal} />

			<BoostContent
				merchantId={$boost.id}
				merchantName={$boost.name}
				onComplete={handleBoostComplete}
			/>
		</div>
	</OutClick>
{/if}
