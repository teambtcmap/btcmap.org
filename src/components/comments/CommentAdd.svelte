<script lang="ts">
import { createForm } from "@tanstack/svelte-form";
import axios from "axios";
import { tick, untrack } from "svelte";
import { fade, fly } from "svelte/transition";
import { OutClick } from "svelte-outclick";

import type { CommentSource } from "#lib/analytics.js";
import { trackEvent, trackFailure } from "#lib/analytics.js";
import { errorStatus } from "#lib/apiError.js";
import type { CommentInput } from "#lib/commentValidation.js";
import {
	COMMENT_FIELD_ORDER,
	validateComment,
} from "#lib/commentValidation.js";
import type { CurrentUser } from "#lib/currentUser.js";
import { fetchCurrentUser } from "#lib/currentUser.js";
import { trapTab } from "#lib/focusTrap.js";
import { _ } from "#lib/i18n/index.js";
import {
	commentArgs,
	fetchCommentQuote,
	postPlaceComment,
} from "#lib/placeComments.js";
import { portal } from "#lib/portal.js";
import { fieldError, inputProps, ruleValidation } from "#lib/ruleValidation.js";
import { session } from "#lib/session.js";
import { updateSinglePlace } from "#lib/sync/places.js";
import { errToast } from "#lib/utils.js";
import CloseButton from "$components/CloseButton.svelte";
import CommentFeeNote from "$components/comments/CommentFeeNote.svelte";
import TextArea from "$components/form/TextArea.svelte";
import Icon from "$components/Icon.svelte";
import InvoicePaymentStage from "$components/InvoicePaymentStage.svelte";
import PrimaryButton from "$components/PrimaryButton.svelte";

import type { PostPlaceCommentArgs } from "$types/btcmap-api/PostPlaceCommentArgs";

type Props = {
	open?: boolean;
	onOpenChange?: (value: boolean) => void;
	// Runs once the invoice is paid, which is when the comment goes live (the
	// API publishes it while answering the status poll), not when the modal is
	// closed: the host refreshes behind the thank-you, and a modal dismissed
	// some other way can't leave it stale.
	onSuccess?: () => void;
	// The API's `place_id`: a string, so callers holding a numeric id convert it (`String(id)`).
	elementId: PostPlaceCommentArgs["place_id"] | undefined;
	// Which surface opened the flow; reported with the `comment_add_success` event.
	source?: CommentSource;
	// The place page's comment box hands over what was typed there: the form
	// opens with it, and gives the text back on close (edits included, or
	// empty once it is posted), so the box and the form hold one draft.
	initialText?: string;
	onDraftChange?: (text: string) => void;
};
let {
	open = false,
	onOpenChange = () => {},
	onSuccess = () => {},
	elementId,
	source = "merchant_page",
	initialText = "",
	onDraftChange,
}: Props = $props();

let stage = $state(0);
let rootEl = $state<HTMLDivElement>();
let commentInput = $state<HTMLTextAreaElement>();
let invoice = $state("");
let invoiceId = $state("");
let loading = $state(false);
// What the comment will cost this caller (an admin or root pays the admin
// price), once the API has quoted it; the fee line stays empty until then.
// The invoice step doesn't show the amount, so a failed quote says so.
let fee = $state<number | null>(null);
let feeUnavailable = $state(false);
// "Post as <name>" (#1764): unticked, a signed-in comment stays anonymous
// (the API's default); the author can switch it later on My comments
let postAsMe = $state(false);
// The signed-in user as the API sees the session's token, asked on every
// open. "Post as" shows only once it answers: a token the API no longer
// takes counts as no user there, and a comment ordered public would be
// stored public with no author. Its public name labels the box.
let me = $state<CurrentUser | null>(null);
// What the ordered comment was, for comment_add_success once it's paid
let orderedPublic = false;
// The invoice request in flight: closing aborts it, so a late answer can't
// put an abandoned comment's invoice on the next open.
let invoiceRequest: AbortController | null = null;
const closeModal = () => {
	invoiceRequest?.abort();
	invoiceRequest = null;
	onOpenChange(false);
	onDraftChange?.(form.state.values.comment);
	// The draft stays for the next open; its error doesn't.
	form.reset(form.state.values);
	validation.reset();
	stage = 0;
	invoice = "";
	invoiceId = "";
	loading = false;
};

// Quoted afresh on every open; an answer for an earlier opening, landing
// after the form closed or reopened, is dropped
$effect(() => {
	if (!open) return;
	let current = true;
	fee = null;
	feeUnavailable = false;
	fetchCommentQuote()
		.then((quote) => {
			if (current) fee = quote;
		})
		.catch((error) => {
			console.error("comment quote failed", errorStatus(error));
			if (current) feeUnavailable = true;
		});
	return () => {
		current = false;
	};
});

// The comment box's text, on every open: the box is the draft's home
// untrack: setting the field reads the form's state, which would make this
// effect depend on what it writes
$effect(() => {
	if (!open || !initialText) return;
	const text = initialText;
	untrack(() => form.setFieldValue("comment", text));
});

$effect(() => {
	if (!open || !$session) return;
	let current = true;
	me = null;
	fetchCurrentUser().then((user) => {
		if (current) me = user;
	});
	return () => {
		current = false;
	};
});

// The comment on TanStack Form (#1406): an empty or blank one is marked on
// the field (#1410), not toasted, and typing clears it.
const validation = ruleValidation({
	order: COMMENT_FIELD_ORDER,
	validate: validateComment,
	controls: { comment: () => commentInput },
});

const form = createForm(() => ({
	defaultValues: { comment: "" } as CommentInput,
	...validation.options,
	onSubmit: ({ value }) => {
		if (!elementId) return;
		loading = true;
		const args = commentArgs({
			placeId: elementId,
			text: value.comment,
			me: $session ? me : null,
			postAsMe,
		});
		orderedPublic = args.anonymous === false;
		const controller = new AbortController();
		invoiceRequest = controller;
		postPlaceComment(args, { signal: controller.signal, timeout: 30000 })
			.then((ordered) => {
				invoice = ordered.invoice;
				invoiceId = ordered.invoice_id;
				stage = 1;
				loading = false;
			})
			.catch((error) => {
				if (axios.isCancel(error)) return;
				trackFailure("comment_add_failure", { source }, error);
				errToast($_("errors.invoiceGenerate"));
				console.error(error);
				loading = false;
			})
			.finally(() => {
				if (invoiceRequest === controller) invoiceRequest = null;
			});
	},
}));

// Capture phase + stopPropagation: the map drawers close themselves on a
// bubbling window Escape, which would take the drawer down with this modal.
// Escape closes the form and the thank-you, but not the invoice step: a paid
// invoice is not lost to a stray key (the Close button is still there).
// Like Close, it works while the invoice is being requested: closing aborts it.
const handleKeydown = (event: KeyboardEvent) => {
	if (!open) return;
	if (event.key === "Escape") {
		event.stopPropagation();
		event.preventDefault();
		if (stage !== 1) closeModal();
	} else if (event.key === "Tab" && rootEl) {
		trapTab(event, rootEl);
	}
};

// Move focus into the dialog when the form opens (aria-modal alone doesn't:
// it would stay on the trigger behind the backdrop). Desktop lands in the
// comment field; on a touch device that would pop the on-screen keyboard at
// once and cover the note about the fee and anonymity before it is read (same
// rule as AddLocationForm), so focus goes to the dialog itself there.
$effect(() => {
	if (open && stage === 0) {
		const fine = window.matchMedia("(pointer: fine)").matches;
		tick().then(() => (fine ? commentInput : rootEl)?.focus());
	}
});

const handleOutClick = () => {
	// Never close the modal on outside clicks to prevent accidental loss of progress
};
const generateInvoice = (event: SubmitEvent) => {
	event.preventDefault();
	validation.submit(form);
};

const handlePaymentSuccess = async () => {
	// The API publishes the comment while answering the status poll that
	// reported the payment, so it is live now
	stage = 2;
	trackEvent("comment_add_success", { source, public: orderedPublic });
	// Posted: the next open starts empty, and so does the box that opened it
	form.reset({ comment: "" });

	// Update the place in localforage and store immediately, then let the host
	// refresh its own view (after, so it reads the updated place)
	if (elementId) {
		await updateSinglePlace(elementId);
	}
	onSuccess();
};
</script>

{#if open}
	<div use:portal>
	<!-- Blocks the page behind: the host (e.g. the map drawer) must not switch
	     to another place while this form is bound to one. Like the modal
	     itself it never closes on an outside click. -->
	<div transition:fade={{ duration: 200 }} class="fixed inset-0 z-[1999] bg-black/40 dark:bg-black/60" aria-hidden="true"></div>
	<OutClick excludeQuerySelectorAll="#boost-button" onOutClick={handleOutClick}>
		<div
			bind:this={rootEl}
			tabindex="-1"
			role="dialog"
			aria-modal="true"
			aria-label={$_("commentAdd.title")}
			transition:fly={{ y: 200, duration: 300 }}
			class="fixed inset-x-4 outline-none bottom-[max(1rem,env(safe-area-inset-bottom))] z-[2000] max-h-[85dvh] overflow-auto rounded-xl border border-gray-300 bg-white p-6 text-left shadow-2xl md:inset-auto md:top-1/2 md:left-1/2 md:max-h-[90dvh] md:w-[430px] md:-translate-x-1/2 md:-translate-y-1/2 dark:border-white/95 dark:bg-dark"
		>
			<CloseButton
				position="flex justify-end"
				on:click={closeModal}
				colors="text-primary dark:text-white dark:hover:text-white/80 hover:text-link"
			/>

			{#if stage === 0}
				<!-- `novalidate` like the other forms (#1404): errors are shown
				     inline, never as browser bubbles. -->
				<form
					class="space-y-4 text-primary dark:text-white"
					onsubmit={generateInvoice}
					novalidate
				>
					<legend>
						<p class="mb-2 text-xl font-bold text-primary dark:text-white">{$_("commentAdd.title")}</p>

						<CommentFeeNote class="text-sm text-body dark:text-white" />
						<!-- One line reserved, so the form doesn't shift when the quote lands -->
						<p class="min-h-5 text-sm text-body dark:text-white">
							{#if fee !== null}
								{$_("commentAdd.currentFee", { values: { sats: fee } })}
							{:else if feeUnavailable}
								{$_("commentAdd.feeUnavailable")}
							{/if}
						</p>
					</legend>

					<form.Field name="comment">
						{#snippet children(field)}
							<TextArea
								id="comment"
								name="comment"
								label={$_("commentAdd.yourComment")}
								required
								maxRows={6}
								error={fieldError(field) && $_("commentAdd.pleaseEnterComment")}
								{...inputProps(field)}
								bind:element={commentInput}
							/>
						{/snippet}
					</form.Field>

					{#if $session && me}
						<div class="flex items-start gap-2">
							<input
								id="comment-post-as-me"
								type="checkbox"
								class="mt-0.5 h-4 w-4 shrink-0 accent-link"
								aria-describedby="comment-post-as-me-hint"
								bind:checked={postAsMe}
							/>
							<div>
								<!-- block: inline, the line would take the 24px body line height and sit below the box -->
								<label for="comment-post-as-me" class="block cursor-pointer text-sm font-semibold">
									{$_("commentAdd.postAs", { values: { name: me.publicName ?? $session.username } })}
								</label>
								<p id="comment-post-as-me-hint" class="text-sm text-body dark:text-white/70">
									{$_("commentAdd.postAsHint")}
								</p>
							</div>
						</div>
					{/if}

					<PrimaryButton style="w-full rounded-xl p-3" disabled={loading} type="submit" {loading}>
						{$_("commentAdd.submitButton")}
					</PrimaryButton>
				</form>
			{:else if stage === 1}
				<InvoicePaymentStage
					{invoice}
					{invoiceId}
					onSuccess={handlePaymentSuccess}
				>
					<p class="rounded-md border p-1 text-sm text-body dark:text-white">
						<Icon w="16" h="16" icon="info" class="inline-block" />
						{$_("commentAdd.publishNote")}
					</p>

					<PrimaryButton style="w-full rounded-xl p-3" onclick={closeModal}>{$_("commentAdd.close")}</PrimaryButton>
				</InvoicePaymentStage>
			{:else}
				<div class="space-y-4 text-center">
					<p class="text-xl font-bold text-primary dark:text-white">{$_("commentAdd.thankYou")}</p>

					<p class="text-body dark:text-white">{$_("commentAdd.published")}</p>

					<PrimaryButton style="w-full rounded-xl p-3" onclick={closeModal}>{$_("commentAdd.close")}</PrimaryButton>
				</div>
			{/if}
		</div>
	</OutClick>
	</div>
{/if}

<svelte:window onkeydowncapture={handleKeydown} />
