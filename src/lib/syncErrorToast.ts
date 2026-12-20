import { get } from "svelte/store";

import { _ } from "#lib/i18n/index.js";
import type { SyncErrorKey } from "#lib/store.js";
import { errToast } from "#lib/utils.js";

// Toasts a sync error in the app language. The sync stores hold the i18n
// key: a sync can run before the first locale has loaded, and a page only
// renders once it has. get(_), not $_, so a switch to a language that has
// loaded does not toast the same error again in a legacy $:. A language that
// takes over 200 ms to load hides the app, and the page that mounts again
// toasts the error again, as before.
export const syncErrorToast = (key: SyncErrorKey) => errToast(get(_)(key));
