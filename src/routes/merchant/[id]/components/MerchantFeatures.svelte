<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import type { PlaceFeature } from "#lib/placeKind.js";
import Icon from "$components/Icon.svelte";

// What the place offers, as chips: diet, step-free access, seating,
// takeaway, delivery, internet (#1778)
type Props = {
	features: PlaceFeature[];
};

let { features }: Props = $props();

const DIET: ReadonlySet<PlaceFeature> = new Set([
	"vegan",
	"vegetarian",
	"veganOptions",
	"vegetarianOptions",
]);
</script>

{#if features.length}
	<ul class="flex flex-wrap gap-1.5" aria-label={$_('placeKind.features')}>
		{#each features as feature (feature)}
			<li
				class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium {DIET.has(feature)
					? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
					: 'bg-gray-100 text-primary dark:bg-white/10 dark:text-white/90'}"
			>
				<!-- Literal icon names, so the offline icon bundle picks them up -->
				<Icon
					w="14"
					h="14"
					type="material"
					class="shrink-0"
					icon={DIET.has(feature)
						? 'eco'
						: feature === 'wheelchair' || feature === 'wheelchairLimited'
							? 'accessible'
							: feature === 'noWheelchair'
								? 'not_accessible'
								: feature === 'outdoorSeating'
									? 'deck'
									: feature === 'takeaway' || feature === 'takeawayOnly'
										? 'takeout_dining'
										: feature === 'delivery'
											? 'delivery_dining'
											: feature === 'wifi'
												? 'wifi'
												: 'lan'}
				/>
				{$_(`placeKind.feature.${feature}`)}
			</li>
		{/each}
	</ul>
{/if}
