export type PostNoteArgs = {
	lat: number;
	lon: number;
	text: string;
	// Icon discriminator, e.g. `notes`. Defaults to `notes` when omitted.
	icon?: string;
	public: boolean;
};
