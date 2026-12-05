import type { ICity, ICountry, IState } from 'country-state-city';

// Each dataset is imported lazily so it is split into its own chunk.
// city.json alone is ~8MB (~2MB gzipped), so it only loads once a state is picked.

export async function loadCountries(): Promise<ICountry[]> {
	const { default: Country } = await import('country-state-city/lib/country');
	return Country.getAllCountries();
}

export async function loadStates(countryCode: string): Promise<IState[]> {
	const { default: State } = await import('country-state-city/lib/state');
	return State.getStatesOfCountry(countryCode);
}

export async function loadCities(countryCode: string, stateCode: string): Promise<ICity[]> {
	const { default: City } = await import('country-state-city/lib/city');
	return City.getCitiesOfState(countryCode, stateCode);
}
