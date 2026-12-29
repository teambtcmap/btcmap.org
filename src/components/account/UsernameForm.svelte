<script lang="ts">
import { createForm } from "@tanstack/svelte-form";

import type { UsernameChange } from "#lib/account.js";
import { changeUsername } from "#lib/account.js";
import { createAccountAction } from "#lib/accountAction.svelte.js";
import type { UsernameInput } from "#lib/accountValidation.js";
import {
	USERNAME_FIELD_ORDER,
	usernameChanged,
	validateUsername,
} from "#lib/accountValidation.js";
import { trackEvent } from "#lib/analytics.js";
import { authedClient } from "#lib/authedApi.js";
import { focusInvalid } from "#lib/formValidation.js";
import { _ } from "#lib/i18n/index.js";
import { fieldError, inputProps, ruleValidation } from "#lib/ruleValidation.js";
import { session } from "#lib/session.js";
import { USERNAME_MAX_LENGTH } from "#lib/usernamePolicy.js";
import { successToast } from "#lib/utils.js";
import TextField from "$components/form/TextField.svelte";
import PrimaryButton from "$components/PrimaryButton.svelte";

// Rename the account (#1541): the name shows on comments, photos and the
// leaderboard, and password logins use it.

let usernameInput = $state<HTMLInputElement>();
const save = createAccountAction("Username change");
// The API's refusal of the last name: taken, or for its characters
// (#1799); cleared on edit
let refusal = $state<Exclude<UsernameChange["status"], "changed">>();

const validation = ruleValidation({
	order: USERNAME_FIELD_ORDER,
	validate: validateUsername,
	controls: { username: () => usernameInput },
});

const form = createForm(() => ({
	defaultValues: { username: $session?.username ?? "" } as UsernameInput,
	...validation.options,
	onSubmit: async ({ value }) => {
		if (!$session) return;
		const client = authedClient();
		// Only this submit's answer counts
		refusal = undefined;
		const username = value.username.trim();
		await save.run(
			$_("account.username.error"),
			async () => {
				const result = await changeUsername(username, client);
				if (result.status === "taken" || result.status === "invalid") {
					trackEvent("account_username_save_failure", {
						status: result.status,
					});
					// Only for the name still in the field: an edit while the
					// request ran already answered it
					if (form.state.values.username.trim() === username) {
						refusal = result.status;
						focusInvalid(usernameInput);
					}
					return;
				}
				session.setUsername(client, result.username);
				form.setFieldValue("username", result.username);
				trackEvent("account_username_save_success");
				successToast($_("account.username.success"));
			},
			(status) => trackEvent("account_username_save_failure", { status }),
		);
	},
}));
const values = form.useSelector((state) => state.values);

// Nothing to save until the name differs from the account's: that is the
// `disabled` case. A request in flight is `busy`, so the button keeps focus
// and the failure toast has somewhere to land (#1548).
const unchanged = $derived(
	!usernameChanged(values.current.username, $session?.username ?? ""),
);

function handleSubmit(event: SubmitEvent) {
	event.preventDefault();
	if (save.pending || unchanged) return;
	trackEvent("account_username_save_click");
	validation.submit(form);
}
</script>

<form onsubmit={handleSubmit} novalidate class="space-y-4">
	<form.Field name="username">
		{#snippet children(field)}
			{@const rule = fieldError(field)}
			<TextField
				id="account-username"
				label={$_("account.username.label")}
				autocomplete="username"
				autocapitalize="none"
				spellcheck="false"
				maxlength={USERNAME_MAX_LENGTH}
				error={rule
					? $_("account.username.required")
					: refusal === "taken"
						? $_("account.username.taken")
						: undefined}
				aria-describedby="account-username-rule"
				aria-invalid={refusal === "invalid" ? "true" : undefined}
				{...inputProps(field, {
					onEdit: () => {
						refusal = undefined;
					},
				})}
				bind:element={usernameInput}
			>
				<!-- The API's rule for new names (#1799); its refusal turns this
				     line into the error, as on signup -->
				{#snippet hint()}
					<p
						id="account-username-rule"
						class="-mt-1 mb-2 text-sm {refusal === 'invalid'
							? 'font-semibold text-error'
							: 'text-body dark:text-white/50'}"
					>
						{refusal === "invalid"
							? $_("account.username.invalid")
							: $_("account.username.hint")}
					</p>
				{/snippet}
			</TextField>
		{/snippet}
	</form.Field>

	<PrimaryButton
		type="submit"
		disabled={unchanged}
		busy={save.pending}
		style="rounded-lg px-4 py-2 disabled:opacity-50 aria-disabled:opacity-50"
	>
		{save.pending ? $_("account.saving") : $_("account.username.save")}
	</PrimaryButton>
</form>
