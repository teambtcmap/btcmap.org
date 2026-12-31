<script lang="ts">
import Icon from "$components/Icon.svelte";

type Routes = { name: string; url: string }[];
export let routes: Routes;
</script>

<div class="flex w-full flex-wrap items-center gap-3 py-5">
	{#each routes as route, index (index)}
		<a
			href={route.url}
			class="text-sm text-link transition-colors hover:text-hover {index === routes.length - 1
				? 'font-bold'
				: 'font-normal'}"
		>
			{route.name}
		</a>
		{#if index !== routes.length - 1}
			<Icon type="fa" icon="chevron-right" w="8" h="8" class="text-brand" />
		{/if}
	{/each}
</div>
