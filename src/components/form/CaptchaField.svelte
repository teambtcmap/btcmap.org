<script lang="ts">
import DOMPurify from "dompurify";
import type { HTMLInputAttributes } from "svelte/elements";

import { fieldBorderClasses } from "#lib/fieldStyles.js";
import { _ } from "#lib/i18n/index.js";
import FieldError from "$components/form/FieldError.svelte";
import Icon from "$components/Icon.svelte";
import LoadingStatus from "$components/LoadingStatus.svelte";
import Skeleton from "$components/Skeleton.svelte";

// The captcha block the public forms share (#1406): label, refresh, the
// image and the answer input, with the inline error of #1404 for a
// missing answer. Presentational — the form owns the fetch, the secret
// and when to refresh (add-location fetches lazily on its review step,
// the others on mount). A wrong answer is the server's call and stays a
// toast in the form.
type Props = {
	// The server's SVG. Rendered with {@html}, so it's sanitized here, at
	// the sink, whatever the caller did.
	content: string;
	loading: boolean;
	onrefresh: () => void;
	disabled?: boolean;
	// Submitted without an answer.
	invalid?: boolean;
	value?: string;
	element?: HTMLInputElement;
	oninput?: HTMLInputAttributes["oninput"];
	id?: string;
};
let {
	content,
	loading,
	onrefresh,
	disabled = false,
	invalid = false,
	value = $bindable(""),
	element = $bindable(),
	oninput,
	id = "captcha",
}: Props = $props();

const errorId = $derived(`${id}-error`);
</script>

<div>
	<div class="mb-2 flex items-center space-x-2">
		<label for={id} class="font-semibold text-primary dark:text-white">{$_('forms.captcha')}</label>
		<!-- Always there — a failed first fetch must leave a retry, or the
		     user is stranded with a disabled submit. Busy while loading, not
		     removed: a pressed button that vanishes drops its focus to
		     <body> (#1548). -->
		<button
			type="button"
			onclick={() => {
				if (!loading) onrefresh();
			}}
			aria-label={$_('forms.captchaRefresh')}
			aria-disabled={loading ? 'true' : undefined}
			class="aria-disabled:opacity-50"
		>
			<Icon type="fa" icon="arrows-rotate" w="16" h="16" />
		</button>
	</div>
	{#if invalid}
		<FieldError id={errorId} message={$_('forms.captchaRequired')} />
	{/if}
	<div class="space-y-2">
		<div class="flex items-center justify-center rounded-2xl border-2 border-input py-1">
			{#if loading}
				<LoadingStatus />
				<Skeleton class="h-[100px] w-[275px]" />
			{:else}
				{@html DOMPurify.sanitize(content)}
			{/if}
		</div>
		<input
			{disabled}
			required
			type="text"
			name="captcha"
			{id}
			placeholder={$_('forms.captchaPlaceholder')}
			aria-invalid={invalid ? 'true' : undefined}
			aria-describedby={invalid ? errorId : undefined}
			{oninput}
			class="w-full rounded-2xl border-2 {fieldBorderClasses(
				invalid,
			)} p-3 text-primary transition-all disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500 dark:bg-white/[0.15] dark:text-white dark:disabled:bg-gray-700 dark:disabled:text-gray-400"
			bind:this={element}
			bind:value
		/>
	</div>
</div>
