import { buildCustomerManageBookingUrl } from './customer.manage.booking.link';

describe('buildCustomerManageBookingUrl', () => {
  it('puts the slug in front of a bare root domain and keeps the port', () => {
    expect(
      buildCustomerManageBookingUrl('http://localhost:5173', 'joes', 'abc'),
    ).toBe('http://joes.localhost:5173/manage-booking?token=abc');
  });

  it('swaps the app subdomain for the slug', () => {
    expect(
      buildCustomerManageBookingUrl(
        'https://app.pikslots.com/',
        'joes',
        'a.b.c',
      ),
    ).toBe('https://joes.pikslots.com/manage-booking?token=a.b.c');
  });
});
