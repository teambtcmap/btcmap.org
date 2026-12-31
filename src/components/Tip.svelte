<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import { TipType } from "#lib/types.js";

type Props = {
	destination: string;
	type?: TipType;
	user?: string;
	class?: string;
};

let {
	destination,
	type = TipType.Address,
	user,
	class: className,
}: Props = $props();

// A web link or a bitcoin: URI is used as given and opens in a new tab; an
// address is wrapped in lightning: and opens in place, for the OS to hand to
// a wallet
const link = $derived(
	type === TipType.Url || type === TipType.Uri
		? { href: destination, target: "_blank", rel: "noopener noreferrer" }
		: { href: `lightning:${destination}` },
);
</script>

{#if user}
	<div class="!my-12">
		<a
			{...link}
			class="rounded-xl bg-action p-3 px-5 text-center font-semibold text-white transition-colors hover:bg-actionHover md:text-lg"
		>
			<!--  lightning icon -->
			<svg
				class="hidden h-7 w-7 md:inline"
				width="16"
				height="17"
				viewBox="0 0 16 17"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
			>
				<path
					d="M8.66674 1.83334L2.72904 8.95858C2.4965 9.23763 2.38023 9.37715 2.37846 9.49498C2.37691 9.59742 2.42256 9.69488 2.50224 9.75927C2.5939 9.83334 2.77552 9.83334 3.13876 9.83334H8.00007L7.3334 15.1667L13.2711 8.04144C13.5036 7.7624 13.6199 7.62287 13.6217 7.50504C13.6232 7.4026 13.5776 7.30514 13.4979 7.24075C13.4062 7.16668 13.2246 7.16668 12.8614 7.16668H8.00007L8.66674 1.83334Z"
					stroke="currentColor"
					stroke-width="1.41667"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
			{$_('tip.labelWithUser', { values: { user } })}
		</a>
	</div>
{:else}
	<a
		{...link}
		class="block w-fit min-w-20 whitespace-nowrap rounded-lg border border-linkText px-3 py-2 text-center text-sm font-semibold text-link hover:border-white hover:bg-action hover:text-white md:py-1 {className} transition-colors"
	>
		<!--  lightning icon -->
		<svg
			class="inline"
			width="16"
			height="17"
			viewBox="0 0 16 17"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
		>
			<path
				d="M8.66674 1.83334L2.72904 8.95858C2.4965 9.23763 2.38023 9.37715 2.37846 9.49498C2.37691 9.59742 2.42256 9.69488 2.50224 9.75927C2.5939 9.83334 2.77552 9.83334 3.13876 9.83334H8.00007L7.3334 15.1667L13.2711 8.04144C13.5036 7.7624 13.6199 7.62287 13.6217 7.50504C13.6232 7.4026 13.5776 7.30514 13.4979 7.24075C13.4062 7.16668 13.2246 7.16668 12.8614 7.16668H8.00007L8.66674 1.83334Z"
				stroke="currentColor"
				stroke-width="1.41667"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
		{$_('tip.label')}
	</a>
{/if}
