<script lang="ts">
import { _ } from "#lib/i18n/index.js";

// Rendered in place of a MapLibre map container when the browser cannot
// supply a WebGL2 context (required since maplibre-gl v6). Fills its
// parent so it matches the map's slot in whatever layout hosts it.
</script>

<div
	class="absolute top-0 left-0 z-[25] flex h-full w-full flex-col items-center justify-center gap-3 bg-teal p-6 text-center dark:bg-dark"
	role="status"
	aria-live="polite"
>
	<h2 class="text-lg font-semibold text-primary dark:text-white">
		{$_('map.unsupportedTitle')}
	</h2>
	<p class="max-w-md text-sm text-primary dark:text-white">
		{$_('map.unsupportedMessage')}
	</p>
</div>
