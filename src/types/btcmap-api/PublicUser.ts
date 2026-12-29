export type PublicUser = {
	id: number;
	name: string;
	// Optional display name shown publicly; `null` falls back to `name`.
	display_name: string | null;
};
