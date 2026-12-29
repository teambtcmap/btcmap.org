<script lang="ts">
export let style: undefined | string = undefined;

import { _ } from "#lib/i18n/index.js";
import LoadingSpinner from "$components/LoadingSpinner.svelte";
</script>

<div
	class="w-full {style} absolute top-0 left-0 z-[25] flex items-center justify-center bg-teal dark:bg-dark"
>
	<div class="space-y-6">
		<LoadingSpinner color="text-brand" />
		<p class="text-center font-semibold text-primary dark:text-white">{$_("status.loadingMap")}</p>
	</div>
</div>
