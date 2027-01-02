<script lang="ts">
import { boostButtonClasses } from "#lib/boostStyles.js";
import { _ } from "#lib/i18n/index.js";
import Icon from "$components/Icon.svelte";

// A compact Boost by a place's name (#1812 review): the place page's header
// and the drawers put the boost in reach without a scroll. Only for a place
// that isn't boosted yet: the Boost card keeps the pitch and the extend.
type Props = {
	loading?: boolean;
	onClick: () => void;
	class?: string;
};

let { loading = false, onClick, class: className = "" }: Props = $props();
</script>

<button
	type="button"
	onclick={onClick}
	disabled={loading}
	class="flex w-fit items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50 {boostButtonClasses(false)} {className}"
>
	<Icon w="16" h="16" icon="rocket_launch" type="material" class="shrink-0" />
	{loading ? $_('boost.boosting') : $_('boost.boostAction')}
</button>
