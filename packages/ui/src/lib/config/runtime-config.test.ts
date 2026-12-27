/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { resolveRuntimeConfig } from './runtime-config';

describe('resolveRuntimeConfig', () => {
	test('uses the runtime config over the build-time env', () => {
		const config = resolveRuntimeConfig(
			{
				apiUrl: 'https://api.example.com',
				rootDomain: 'example.com',
				httpsEnabled: true,
				facebookAppId: '123'
			},
			{
				VITE_API_URL: 'http://localhost:3000',
				VITE_APP_ROOT_DOMAIN: 'localhost',
				VITE_APP_HTTPS_ENABLED: 'false',
				VITE_FACEBOOK_APP_ID: '456'
			}
		);

		expect(config).toEqual({
			apiUrl: 'https://api.example.com',
			rootDomain: 'example.com',
			httpsEnabled: true,
			facebookAppId: '123'
		});
	});

	test('falls back to the build-time env when there is no runtime config', () => {
		const config = resolveRuntimeConfig(undefined, {
			VITE_API_URL: 'http://localhost:3000',
			VITE_APP_ROOT_DOMAIN: 'pikslots.test',
			VITE_APP_HTTPS_ENABLED: 'true',
			VITE_FACEBOOK_APP_ID: '456'
		});

		expect(config).toEqual({
			apiUrl: 'http://localhost:3000',
			rootDomain: 'pikslots.test',
			httpsEnabled: true,
			facebookAppId: '456'
		});
	});

	test('treats empty runtime values as unset, so the empty dev config.js changes nothing', () => {
		const config = resolveRuntimeConfig(
			{ apiUrl: '', rootDomain: '  ', facebookAppId: '' },
			{ VITE_API_URL: 'http://localhost:3000', VITE_APP_ROOT_DOMAIN: 'pikslots.test' }
		);

		expect(config.apiUrl).toBe('http://localhost:3000');
		expect(config.rootDomain).toBe('pikslots.test');
	});

	test('uses the defaults when neither source sets a value', () => {
		expect(resolveRuntimeConfig({}, {})).toEqual({
			apiUrl: '',
			rootDomain: 'localhost',
			httpsEnabled: false,
			facebookAppId: ''
		});
	});

	test('reads httpsEnabled from a boolean or a "true"/"false" string, and ignores anything else', () => {
		expect(resolveRuntimeConfig({ httpsEnabled: 'true' }, {}).httpsEnabled).toBe(true);
		expect(
			resolveRuntimeConfig({ httpsEnabled: false }, { VITE_APP_HTTPS_ENABLED: 'true' }).httpsEnabled
		).toBe(false);
		expect(
			resolveRuntimeConfig({ httpsEnabled: 'yes' }, { VITE_APP_HTTPS_ENABLED: 'true' }).httpsEnabled
		).toBe(true);
	});

	test('trims whitespace around values', () => {
		const config = resolveRuntimeConfig(
			{ apiUrl: ' https://api.example.com ', rootDomain: ' example.com ' },
			{}
		);

		expect(config.apiUrl).toBe('https://api.example.com');
		expect(config.rootDomain).toBe('example.com');
	});
});
