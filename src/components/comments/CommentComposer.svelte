<script lang="ts">
import { createForm } from "@tanstack/svelte-form";
import { tick } from "svelte";

import type { CommentSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import type { CommentInput } from "#lib/commentValidation.js";
import {
	COMMENT_FIELD_ORDER,
	validateComment,
} from "#lib/commentValidation.js";
import { _ } from "#lib/i18n/index.js";
import { fieldError, inputProps, ruleValidation } from "#lib/ruleValidation.js";
import CommentAdd from "$components/comments/CommentAdd.svelte";
import CommentAvatar from "$components/comments/CommentAvatar.svelte";
import CommentFeeNote from "$components/comments/CommentFeeNote.svelte";
import TextArea from "$components/form/TextArea.svelte";

import { browser } from "$app/env";
import type { PostPlaceCommentArgs } from "$types/btcmap-api/PostPlaceCommentArgs";

// The place page's comment box (#1793): the comment is typed right on the
// page, with what posting means below it. Posting still takes the fee quote,
// "Post as" and the invoice, so Comment opens the comment form with the text
// in it; the box and the form share the draft. The map drawer keeps the
// button that opens the form (CommentAddButton).

type Props = {
	elementId: PostPlaceCommentArgs["place_id"];
	// Runs once a comment is paid and live, like CommentAdd's
	onSuccess?: () => void;
	source: CommentSource;
};

let { elementId, onSuccess, source }: Props = $props();

let open = $state(false);
let draft = $state("");
let commentInput = $state<HTMLTextAreaElement>();

const validation = ruleValidation({
	order: COMMENT_FIELD_ORDER,
	validate: validateComment,
	controls: { comment: () => commentInput },
});

const form = createForm(() => ({
	defaultValues: { comment: "" } as CommentInput,
	...validation.options,
	onSubmit: ({ value }) => {
		draft = value.comment;
		trackEvent("comment_add_click", { source });
		open = true;
	},
}));

const submit = (event: SubmitEvent) => {
	event.preventDefault();
	validation.submit(form);
};

// The form gives the draft back as it was left: edited, or empty once posted
const handleDraftChange = (text: string) => {
	form.setFieldValue("comment", text);
	validation.reset();
};

// Back to the comment field once the form is closed
const handleOpenChange = (value: boolean) => {
	open = value;
	if (!value) tick().then(() => commentInput?.focus());
};
</script>

<form class="flex items-start gap-3" onsubmit={submit} novalidate>
	<div class="pt-1.5">
		<CommentAvatar userId={null} size={36} />
	</div>
	<div class="min-w-0 flex-1 space-y-2">
		<form.Field name="comment">
			{#snippet children(field)}
				<TextArea
					id="comment-box"
					name="comment"
					label={$_('commentAdd.yourComment')}
					hideLabel
					rows={2}
					maxRows={6}
					placeholder={$_('comments.boxPlaceholder')}
					error={fieldError(field) && $_('commentAdd.pleaseEnterComment')}
					{...inputProps(field)}
					bind:element={commentInput}
				/>
			{/snippet}
		</form.Field>
		<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
			<CommentFeeNote class="min-w-0 flex-1 basis-64 text-xs text-body dark:text-white/70" />
			<button
				type="submit"
				disabled={open}
				class="w-fit shrink-0 rounded-xl bg-link px-5 py-2.5 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:bg-hover disabled:opacity-60"
			>
				{open ? $_('comments.adding') : $_('comments.boxAction')}
			</button>
		</div>
	</div>
</form>

{#if browser}
	<CommentAdd
		{open}
		onOpenChange={handleOpenChange}
		{elementId}
		{onSuccess}
		{source}
		initialText={draft}
		onDraftChange={handleDraftChange}
	/>
{/if}
