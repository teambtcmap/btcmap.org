# Place page and map drawer redesign: implementation plan

Issues #1779 (lead with a photo) and #1793 (use the desktop width), plus the follow-ups below. Based on the Claude Design canvas "Place page: photo lead and desktop layout" (pages Place page, Map drawer, Premium merchant). Checked against `main` at de824f5 on 2026-12-19.

## Goals

- One look for comments on the place page and in the map drawer: soft cards with the author's avatar, and an inline-looking comment entry instead of the "Add Comment" button in the tab bar.
- Empty listings invite help instead of looking broken: a "Been here?" nudge for photos and comments, missing hours and phone shown as Add links, and the #1620 "Been here recently?" ask on the page too.
- Desktop (`lg+`) uses the width: header across the page, photos right under it, a wide column for what people do and write, a sticky sidebar for the facts.
- Every step ships in light and dark mode.
- Premium merchants (owner customisation, slugs) are a separate track that needs the API first; this plan only scopes it.

## Decisions

- Small, independent PRs, one per step, in the order below. Steps 1 to 3 change shared components, so the drawer and today's page layout improve before the big layout move in steps 4 and 5. The layout PRs then only move components that are already done.
- No comment data we don't have. Comments carry `text`, `created_at` and an optional `user_id` (#1764) and nothing about how someone paid. No "paid with Lightning" labels.
- The comment entry stays a trigger for the existing `CommentAdd` modal. Posting needs the invoice step (spam fee), which already lives in the modal. A real inline textarea that carries its text into the modal is a possible follow-up, not part of this plan.
- Missing-field links (hours, phone) go to `osmEditUrl`, the same target as the Edit action. There is no in-app editor for single fields.
- `merchant/[id]/+page.svelte` is a #1208 hotspot. Logic goes into components; the page only gets layout markup and prop passes.
- Dark mode uses what's already in the config: `bg-dark` (#06171C), `text-white`, `text-white/70` for body text, `border-white/10` to `/20`, `bg-white/5` for surfaces. The bitcoin chip needs a dark variant (orange at about 15 % on dark, light orange text).
- Each PR follows CLAUDE.md: Conventional Commits with the issue number, keys in all 9 locales, sibling `*.test.ts` cases written first, before/after screenshots in light and dark, desktop and mobile where affected.

## Steps

### 1. One comment card for page and drawer (`MerchantComment.svelte`, `CommentAuthor.svelte`)

- Replace the two variants (the centred `text-xl` row on the page, the compact grey box in the drawer) with one card: avatar on the left (36 px on the page, 28 px in the drawer), then a line with the author's name and the relative date, then the text.
- `CommentAuthor` gets a block layout next to today's inline one: the avatar, or the `account_circle_filled` fallback when the API answers 404, in a fixed-size circle. Anonymous comments show the fallback icon and a muted "Anonymous" (new key `comments.anonymous`), so every card lines up.
- Cards: `rounded-xl bg-gray-50 dark:bg-white/5`, 8 px apart, no dividers.
- Date: `LocalTime relative` in both places; the full date as `title`.
- Tests: extend the `CommentAuthor` cases (name, fallback, a gone author renders like an anonymous comment).

### 2. Comment entry box (`CommentAddButton.svelte`)

- New `variant="box"`: a full-width button styled as a field (avatar placeholder, "Share how paying went…", a "Comment" pill). It opens `CommentAdd` exactly like today, with the same `comment_add_click` event and `source`.
- On the page: the button moves out of the tab bar to the top of the Comments tab, with one hint line below it: anonymous unless signed in, plus the sats fee (reuse `commentAdd.signedOutNote` / `feeNote`; signed in: "Post as <name>" stays in the modal).
- In the drawer: the same box replaces the "Add Comment" text button next to the "Comments" label.
- New keys: `comments.boxPlaceholder`. Remove `variant="text"` once nothing uses it (knip).

### 3. Empty states and missing info (page and drawer)

- No comments: an icon, "No comments yet" and "Been here? Be the first to share how paying went." above the comment box (new key `comments.noneHint`; `comments.none` stays). The photo empty state already reads "Be the first to add a photo"; only its title gains the same "Been here?" lead-in if the copy review agrees.
- Missing opening hours or phone: the rows stay and read "Add opening hours" / "Add a phone number", linking to `osmEditUrl` in a new tab. Hidden on deleted places and when there is no `osmEditUrl`. New event `place_missing_field_click { field, source }`.
- The #1620 ask on the page: move the "Been here recently? Does it still accept bitcoin?" block from `MerchantDetailsContent` into its own component (`VerifyAsk.svelte`) and use it in `MerchantVerifyRow` too. Same `shouldAskVerify` rule and `verify_prompt_*` events; add `merchant_page` to `VerifyPromptSource`.
- Tests: `verifyAsk.test.ts` stays green; add cases for the page source.

### 4. Desktop layout (#1793, `+page.svelte`, `MerchantHero`, `MerchantDetailsPanel`)

- Container lined up with the nav (`max-w-[1280px]`, same padding).
- Header across the page: icon, name, category line and address, feature chips, Save and Share on the right.
- Below the header and photos: a wrapping row. Wide column (`flex-[999_1_560px]`): accepts and open state, action chips, Comments / Activity tabs, Nearby. Sidebar (`flex-[1_1_360px]`, `lg:sticky`): map with Open map, address with Copy, a facts card (hours with the week open, contact, links, country, communities), verified row, boost card, tagger tools.
- Labels sit above values in the sidebar (the "Accepts" label style).
- Below `lg` nothing changes in this step.
- Screenshots: Friedel Richter (/merchant/11274) and Alua (/merchant/5078), light and dark.

### 5. Photo lead (#1779, `PlacePhotos.svelte`)

- `lg+`, three or more photos: a grid right under the header, the first photo large (2fr, two rows of 200 px), two beside it, with "Add photo" and "All photos (N)" on the last tile. One or two photos: the large tile alone or with one beside it.
- Phone: the first photo leads, full width with a counter; the map shrinks to a strip with the address below the actions. No photos: today's page (map on top, #1790).
- The viewer stays PhotoSwipe (docs/plans/place-photos-viewer.md); the grid opens it at the clicked index.

### 6. Map drawer check (`MerchantDetailsContent.svelte`)

- Steps 1 to 3 already bring the card, the comment box, the empty state and the missing-field links to the drawer. This PR only tidies what's left: spacing between the comments label and the box, and screenshots of a full place (Friedel Richter) and an empty one (Elbinsel Apartments, /merchant/23976) on mobile and desktop, in light and dark.

### 7. Dark mode QA

- Every step ships its own `dark:` classes. Before closing #1793, check the whole page and drawer in dark mode: no white surfaces left, text contrast at least 4.5:1 (the 11 to 13 px grey labels included), the map placeholder and photo tiles readable.

## Later: premium merchants (separate issue, needs btcmap-api first)

The Premium merchant page in the design is a concept for discussion, not part of the steps above. What it shows:

- A slug, `btcmap.org/friedel-richter`, with Copy; `/merchant/11274` keeps working and points to it.
- A "Verified owner" badge; the owner manages the cover, logo, one brand colour, a tagline, "How to pay with bitcoin here", a short About, up to three highlights and a menu link, and replies to comments.
- One owner button with a label from a short list (Reserve a table, Order online, Book a stay, Visit our shop, Get in touch) linking to the system the owner already uses; BTC Map only stores the link.
- Hours, address and payment methods still come from OpenStreetMap; comments, verify and activity stay community-run.

Open questions to settle in the issue before any frontend work: how owners are verified, pricing (sats like Boost, or bundled with it), slug rules (first come, reserved words, renames and redirects), moderation of owner content, and whether the map drawer shows the brand colour or logo. API work needed: owner accounts per place, owner content fields, slug lookup, owner replies.
