<script lang="ts">
import { onMount } from "svelte";

import { _ } from "#lib/i18n/index.js";
import { session } from "#lib/session.js";

// What posting a comment means, under the comment box on the place page and
// in the comment form: anonymous unless signed in, and the spam fee in sats.

type Props = {
	class?: string;
};

let { class: className = "" }: Props = $props();

// Nobody is known to be signed out until the session is restored from
// localStorage: until then a signed-in user would see "Comments are
// anonymous" flash. init() here, as a child mounts before the root layout.
let restored = $state(false);
onMount(() => {
	session.init();
	restored = true;
});
</script>

<p class={className}>
	{#if restored && !$session}{$_('commentAdd.signedOutNote')}{/if}
	{$_('commentAdd.feeNote')}
</p>
