<script lang="ts">
// A link to one of the place's areas (#1793): a wide row with the country's
// flag or the community's logo beside its name. The bitcoin logo stands in
// for an image that doesn't load.
type Props = {
	href: string;
	name: string;
	image: string;
	shape: "flag" | "logo";
	onclick?: () => void;
};

let { href, name, image, shape, onclick }: Props = $props();

const imageClasses = {
	flag: "h-5 w-7 rounded-sm border border-gray-200 dark:border-white/10",
	logo: "h-7 w-7 rounded-full",
} satisfies Record<Props["shape"], string>;
</script>

<a
	{href}
	{onclick}
	class="flex items-center gap-3 rounded-xl border border-gray-300 px-2.5 py-2 text-sm font-semibold text-primary transition-colors hover:border-linkText hover:text-link dark:border-white/20 dark:text-white dark:hover:border-linkText dark:hover:text-link"
>
	<img
		src={image}
		alt=""
		loading="lazy"
		class="shrink-0 object-cover {imageClasses[shape]}"
		onerror={(event) => {
			const target = event.target;
			if (target instanceof HTMLImageElement) {
				target.src = '/images/bitcoin.svg';
			}
		}}
	/>
	<span class="min-w-0 break-words">{name}</span>
</a>
