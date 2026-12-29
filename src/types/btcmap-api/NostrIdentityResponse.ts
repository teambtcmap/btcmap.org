export type NostrIdentityResponse = {
	// Bech32 npub (`npub1...`) currently linked to the account, or `null`.
	npub: string | null;
};
