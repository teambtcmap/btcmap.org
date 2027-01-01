<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import IconSocials from "#lib/icons/IconSocials.svelte";
import type { SocialIconName } from "#lib/icons/types.js";

export let url: string;
export let social: SocialIconName;

const socialLabels: Record<string, string> = {
	matrix: "Matrix",
	github: "GitHub",
	amboss: "Amboss",
	nostr: "Nostr",
	x: "X (Twitter)",
};
</script>

<a
	href={url}
	target="_blank"
	rel="noreferrer"
	aria-label={$_('aria.visitUsOn', { values: { network: socialLabels[social] || social } })}
	class="inline-block rounded-full bg-link p-2 text-white transition-colors hover:bg-actionHover dark:bg-white/[0.15] dark:hover:bg-action"
>
	<IconSocials w="28" h="28" icon={social} />
</a>
