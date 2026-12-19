import { get, writable } from "svelte/store";

import { isInUnitedStates } from "#lib/utils.js";

import { browser } from "$app/env";

export type UserLocation = {
	lat: number;
	lon: number;
};

type UserLocationState = {
	location: UserLocation | null;
	lastUpdated: number | null;
	usesMetricSystem: boolean | null;
};

// Cache location for 5 minutes - balances freshness with battery life and
// avoiding repeated permission prompts. User location typically doesn't change
// rapidly unless traveling at high speed.
const DEFAULT_CACHE_AGE_MS = 5 * 60 * 1000;

const initialState: UserLocationState = {
	location: null,
	lastUpdated: null,
	usesMetricSystem: null,
};

function getCurrentPosition(): Promise<{
	latitude: number;
	longitude: number;
}> {
	return new Promise((resolve, reject) => {
		if (!browser || !navigator.geolocation) {
			reject(new Error("Geolocation not available"));
			return;
		}

		navigator.geolocation.getCurrentPosition(
			(position) => {
				resolve({
					latitude: position.coords.latitude,
					longitude: position.coords.longitude,
				});
			},
			(error) => {
				reject(error);
			},
			{
				enableHighAccuracy: true,
				timeout: 10000,
				maximumAge: 60000,
			},
		);
	});
}

function createUserLocationStore() {
	const store = writable<UserLocationState>(initialState);
	const { subscribe } = store;

	async function fetchAndUpdateStore(): Promise<UserLocation> {
		const position = await getCurrentPosition();
		const location: UserLocation = {
			lat: position.latitude,
			lon: position.longitude,
		};

		store.set({
			location,
			lastUpdated: Date.now(),
			usesMetricSystem: !isInUnitedStates(location.lat, location.lon),
		});

		return location;
	}

	async function getLocationWithCache(
		maxAgeMs: number = DEFAULT_CACHE_AGE_MS,
	): Promise<UserLocation | null> {
		if (!browser) return null;

		const currentState = get(store);

		if (currentState?.location && currentState?.lastUpdated) {
			const age = Date.now() - currentState.lastUpdated;
			if (age < maxAgeMs) {
				return currentState.location;
			}
		}

		return fetchAndUpdateStore();
	}

	function setLocation(lat: number, lon: number): void {
		store.set({
			location: { lat, lon },
			lastUpdated: Date.now(),
			usesMetricSystem: !isInUnitedStates(lat, lon),
		});
	}

	return {
		subscribe,
		getLocationWithCache,
		setLocation,
	};
}

export const userLocation = createUserLocationStore();
