<script lang="ts">
import { _ } from "#lib/i18n/index.js";
import type { AreaType } from "#lib/types.js";
import { areaIconSrc } from "#lib/utils.js";
import LoadingStatus from "$components/LoadingStatus.svelte";
import LeaderboardCountryName from "$components/leaderboard/LeaderboardCountryName.svelte";
import Skeleton from "$components/Skeleton.svelte";

type Props = {
	type: AreaType;
	avatar: string;
	name: string;
	id: string;
	countryCode?: string;
};

let { type, avatar, name, id, countryCode }: Props = $props();

const avatarSrc = $derived(
	type === "community" ? areaIconSrc(id, avatar) : avatar,
);

const displayName = $derived(name || "Unknown");
const hasLongName = $derived(displayName?.match(/[^ ]{21}/));

function handleImageError(event: Event) {
	const img = event.target as HTMLImageElement;
	img.src = "/images/bitcoin.svg";
}
</script>

{#if name}
	{#if type === "country" && countryCode}
		<LeaderboardCountryName {countryCode} {name}>
			{#snippet children(localizedName)}
				<div class="flex items-center gap-3">
					<img
						src={avatarSrc}
						alt={$_('areaLeaderboard.avatarAlt', { values: { name: localizedName } })}
						class="h-10 w-10 shrink-0 rounded-full object-cover"
						onerror={handleImageError}
						loading="lazy"
					/>
					<a
						href={`/${type}/${encodeURIComponent(id)}`}
						class="font-medium text-link transition-colors hover:text-hover {localizedName?.match(
							/[^ ]{21}/
						)
							? 'break-all'
							: ''}"
						aria-label={$_('areaLeaderboard.viewDetails', { values: { name: localizedName } })}
					>
						{localizedName}
					</a>
				</div>
			{/snippet}
		</LeaderboardCountryName>
	{:else}
		<div class="flex items-center gap-3">
			<img
				src={avatarSrc}
				alt={$_('areaLeaderboard.avatarAlt', { values: { name: displayName } })}
				class="h-10 w-10 shrink-0 rounded-full object-cover"
				onerror={handleImageError}
				loading="lazy"
			/>
			<a
				href={`/${type}/${encodeURIComponent(id)}`}
				class="font-medium text-link transition-colors hover:text-hover {hasLongName ? 'break-all' : ''}"
				aria-label={$_('areaLeaderboard.viewDetails', { values: { name: displayName } })}
			>
				{displayName}
			</a>
		</div>
	{/if}
{:else}
	<!-- Skeleton loading state -->
	<div class="flex items-center gap-3">
		<LoadingStatus label={$_('areaLeaderboard.loadingAreaInfo')} />
		<Skeleton class="h-10 w-10 shrink-0 rounded-full" />
		<Skeleton class="h-5 w-24 rounded" />
	</div>
{/if}
