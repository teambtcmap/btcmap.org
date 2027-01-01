<script lang="ts">
import { fade } from "svelte/transition";

import LoadingSpinner from "$components/LoadingSpinner.svelte";

export let visible = false;
export let status = "";
export let progress: number | undefined = undefined;
// Bottom/left position classes — overridable so the map's tile indicator can
// clear the anchored search sheet on mobile.
export let positionClass = "bottom-6 left-2 md:bottom-8 md:left-4";
</script>

{#if visible}
	<div
		role="status"
		aria-live="polite"
		transition:fade={{ duration: 200 }}
		class="pointer-events-none fixed z-[1000] flex items-center gap-1.5 rounded-md bg-white px-2 py-1.5 shadow-lg md:gap-2 md:rounded-lg md:px-3 md:py-2 dark:border dark:border-white/20 dark:bg-dark {positionClass}"
	>
		<LoadingSpinner size="h-3 w-3 md:h-4 md:w-4" color="text-brand" />
		<span class="text-xs text-primary md:text-sm dark:text-white">
			{status}
			{#if progress !== undefined && progress > 0 && progress < 100}
				({Math.round(progress)}%)
			{/if}
		</span>
	</div>
{/if}
