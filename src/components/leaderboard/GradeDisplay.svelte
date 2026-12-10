<script lang="ts">
import tippy from "tippy.js";

import { _ } from "#lib/i18n/index.js";
import { gradeStars } from "#lib/utils.js";

type Props = {
	grade?: number;
	percentage?: number;
	size?: "small" | "medium" | "large";
	showTooltip?: boolean;
};

let {
	grade = 0,
	percentage,
	size = "medium",
	showTooltip = true,
}: Props = $props();

const sizeClasses = {
	small: "text-sm",
	medium: "text-base",
	large: "text-lg",
};

let stars = $state<HTMLDivElement>();

// The label and the tooltip show the same number
const percent = $derived(percentage?.toFixed(1));

// $_ in here makes a new tooltip when the language changes
$effect(() => {
	if (!stars || !showTooltip || percent === undefined) return;

	const tooltip = tippy(stars, {
		content: $_("gradeDisplay.upToDate", { values: { percentage: percent } }),
	});

	return () => tooltip.destroy();
});
</script>

{#if grade > 0}
	<div
		bind:this={stars}
		class="cursor-help font-semibold text-primary dark:text-white {sizeClasses[size]}"
		class:flex={size === 'large'}
		class:justify-center={size === 'large'}
		role="img"
		aria-label={percent !== undefined
			? $_("gradeDisplay.ariaLabelWithPercentage", { values: { grade, percentage: percent } })
			: $_("gradeDisplay.ariaLabel", { values: { grade } })}
	>
		{gradeStars(grade)}
	</div>
{:else}
	<span class="text-primary dark:text-white {sizeClasses[size]}">N/A</span>
{/if}
