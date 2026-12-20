<script lang="ts">
import type { Snippet } from "svelte";
import type { HTMLTextareaAttributes } from "svelte/elements";

import { fieldBorderClasses } from "#lib/fieldStyles.js";
import { _ } from "#lib/i18n/index.js";
import { fitTextarea, measureTextarea } from "#lib/textareaGrow.js";
import FieldError from "$components/form/FieldError.svelte";

// TextField's multi-line sibling (#1406), with the same contract: a label,
// `hint` between label and textarea, `children` below, and an `error`
// message under the label that turns the border red and becomes the
// textarea's accessible description. Rest props flow to the textarea.
type Props = {
	id: string;
	label: string;
	// Appends the "(optional)" tag to the label.
	optional?: boolean;
	// A different tag for the label, e.g. "(if applicable)"; wins over
	// `optional`.
	labelNote?: string;
	// For screen readers only, where the box around the field says what it
	// is for (the place page's comment box)
	hideLabel?: boolean;
	value?: string;
	element?: HTMLTextAreaElement;
	rows?: number;
	// Grows with the text up to this many rows, then scrolls inside
	maxRows?: number;
	error?: string;
	// Taken out of the rest props so a caller's values merge with the
	// error state instead of overriding it.
	"aria-describedby"?: string;
	"aria-invalid"?: HTMLTextareaAttributes["aria-invalid"];
	hint?: Snippet;
	children?: Snippet;
	[key: string]: unknown;
};
let {
	id,
	label,
	optional = false,
	labelNote,
	hideLabel = false,
	value = $bindable(""),
	element = $bindable(),
	rows = 3,
	maxRows,
	error,
	"aria-describedby": ariaDescribedby,
	"aria-invalid": ariaInvalid,
	hint,
	children,
	...rest
}: Props = $props();

const errorId = $derived(`${id}-error`);
// The error's message is read first, then any description the caller
// passed; an error always marks the textarea invalid.
const describedBy = $derived(
	[error ? errorId : undefined, ariaDescribedby].filter(Boolean).join(" ") ||
		undefined,
);
const invalid = $derived(error ? "true" : ariaInvalid);
// Red for its own error, and for one whose message lives elsewhere — a
// rule shared with another control, marked through aria-invalid.
const showInvalid = $derived(invalid === true || invalid === "true");
const note = $derived(labelNote ?? (optional ? $_("forms.optional") : ""));

// The height auto-grow last set. A drag on the resize handle (desktop)
// changes it, and from then on the user's height stands
let grownHeight: number | undefined;
let dragged = false;

const grow = () => {
	if (!element || maxRows === undefined || dragged) return;
	// Hidden (an ancestor with display: none): the observer below calls
	// again once it has a size
	if (element.offsetHeight === 0) return;
	if (grownHeight !== undefined && element.offsetHeight !== grownHeight) {
		dragged = true;
		// The browser's own overflow: a scrollbar whenever the text doesn't fit
		element.style.overflowY = "";
		return;
	}
	element.style.height = "auto";
	const fit = fitTextarea(
		measureTextarea(getComputedStyle(element), element.scrollHeight),
		rows,
		maxRows,
	);
	element.style.height = `${fit.height}px`;
	element.style.overflowY = fit.overflows ? "auto" : "hidden";
	grownHeight = element.offsetHeight;
};

// Every keystroke
$effect(() => {
	void value;
	grow();
});

// A new width re-wraps the text (rotating the phone, resizing the window),
// a drag changes the height, and a hidden field gets its first size
$effect(() => {
	const el = element;
	if (!el || maxRows === undefined) return;
	let width = el.offsetWidth;
	const observer = new ResizeObserver(() => {
		if (el.offsetWidth !== width || el.offsetHeight !== grownHeight) {
			width = el.offsetWidth;
			grow();
		}
	});
	observer.observe(el);
	return () => observer.disconnect();
});
</script>

<div>
	<label for={id} class={hideLabel ? 'sr-only' : 'mb-2 block font-semibold text-primary dark:text-white'}>
		{label}
		{#if note}
			<span class="font-normal">{note}</span>
		{/if}
	</label>
	{#if error}
		<FieldError id={errorId} message={error} />
	{/if}
	{#if hint}
		{@render hint()}
	{/if}
	<textarea
		{id}
		{rows}
		bind:this={element}
		bind:value
		aria-invalid={invalid}
		aria-describedby={describedBy}
		class="w-full resize-y rounded-2xl border-2 {fieldBorderClasses(
			showInvalid,
		)} p-3 text-primary transition-all disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500 dark:bg-white/[0.15] dark:text-white dark:disabled:bg-gray-700 dark:disabled:text-gray-400"
		{...rest}
	></textarea>
	{#if children}
		{@render children()}
	{/if}
</div>
