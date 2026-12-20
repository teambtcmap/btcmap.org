<script lang="ts">
import type { MissingField, MissingFieldSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { _ } from "#lib/i18n/index.js";

// "Add opening hours" / "Add a phone number" in place of a missing detail
// (#1793), opening the OSM editor in a new tab. Whether to show it at all is
// shouldAskMissingField's call (src/lib/missingField.ts).

type Props = {
	field: MissingField;
	editUrl: string;
	source: MissingFieldSource;
	class?: string;
};

let { field, editUrl, source, class: className = "" }: Props = $props();

const labels = {
	hours: "merchant.addHours",
	phone: "merchant.addPhone",
} satisfies Record<MissingField, string>;
</script>

<a
	href={editUrl}
	target="_blank"
	rel="noopener noreferrer"
	onclick={() => trackEvent('place_missing_field_click', { field, source })}
	class="text-link transition-colors hover:text-hover {className}">{$_(labels[field])}</a
>
