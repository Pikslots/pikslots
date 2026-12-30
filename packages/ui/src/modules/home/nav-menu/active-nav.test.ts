import { describe, expect, it } from 'bun:test';
import { activeNavUrl } from './active-nav';

const urls = ['/home', '/home/bookings', '/home/services', '/home/customers'];

describe('activeNavUrl', () => {
	it('highlights Home on the home page', () => {
		expect(activeNavUrl('/home', urls)).toBe('/home');
	});

	it('highlights the item whose page is open', () => {
		expect(activeNavUrl('/home/bookings', urls)).toBe('/home/bookings');
	});

	it('highlights an item on the pages below it', () => {
		expect(activeNavUrl('/home/services/classes', urls)).toBe('/home/services');
	});

	it('highlights nothing on pages that have no item, such as Settings and Notifications', () => {
		expect(activeNavUrl('/home/settings/team', urls)).toBeUndefined();
		expect(activeNavUrl('/home/notifications', urls)).toBeUndefined();
	});

	it('does not treat a longer name as a page below an item', () => {
		expect(activeNavUrl('/home/services-archive', urls)).toBeUndefined();
	});
});
