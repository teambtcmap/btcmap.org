<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import type { DonationType } from "#lib/types.js";
import CopyButton from "$components/CopyButton.svelte";
import Icon from "$components/Icon.svelte";

type Props = {
	value: string;
	textKey: string;
	network: DonationType;
	showQrToggle?: (type: DonationType) => void;
};

let { value, textKey, network, showQrToggle }: Props = $props();
</script>

<div>
	<h3 class="hidden text-lg text-body uppercase md:block dark:text-white">
		{$_(textKey)}
		<img
			src={network === 'Lightning' ? '/icons/ln-highlight.svg' : '/icons/btc-highlight.svg'}
			alt={`${$_(textKey)} ${$_("supporters.donate.protocolAlt")}`}
			class="mb-1 inline dark:rounded-full dark:bg-white dark:p-0.5"
		/>
	</h3>
	<div
		class="mx-auto flex w-full items-center justify-between gap-4 rounded-xl bg-slate-100 px-4 py-4 text-body md:w-[475px] md:px-4 md:py-3 dark:bg-white/[0.15] dark:text-white"
	>
		<!-- value: shown whole, never cut. People check an address by its first
			and last characters; text-sm fits the on-chain one on one line, and
			break-all wraps a longer value instead of hiding its end. -->
		<span class="hidden min-w-0 flex-1 text-sm break-all lowercase md:block">{value}</span>
		<span class="block uppercase md:hidden"
			>{$_(textKey)}
			<img
				src={network === 'Lightning' ? '/icons/ln-highlight.svg' : '/icons/btc-highlight.svg'}
				alt={`${$_(textKey)} ${$_("supporters.donate.protocolAlt")}`}
				class="mb-1 inline dark:rounded-full dark:bg-white dark:p-0.5"
			/>
		</span>

		<div class="flex shrink-0 items-center space-x-4">
			<!-- qr button -->
			{#if showQrToggle}
				<button
					type="button"
					aria-label={$_("supporters.donate.scanOrClick")}
					class="text-link transition-colors hover:text-hover"
					onclick={() => showQrToggle(network)}
				>
					<Icon type="fa" icon="qrcode" w="24" h="24" />
				</button>
			{/if}

			<!-- copy button -->
			<CopyButton {value} />
		</div>
	</div>
</div>
