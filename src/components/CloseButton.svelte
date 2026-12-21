<script lang="ts">
export let position: string = "flex justify-end";
export let colors: string =
	"text-primary dark:text-white dark:hover:text-white/80 hover:text-link";
// "Close" in the app language unless the caller has better words
export let ariaLabel: string | undefined = undefined;

import { _ } from "#lib/i18n/index.js";
import Icon from "$components/Icon.svelte";
</script>

<div class={position}>
	<button on:click type="button" aria-label={ariaLabel ?? $_('aria.close')}>
		<Icon w="20" h="20" class="{colors} transition-colors" icon="close_round" />
	</button>
</div>
