import { MailerModule, MailerService } from '@nestjs-modules/mailer';
import { Test } from '@nestjs/testing';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { EMAIL_RENDERING } from './email.config';
import type {
  EmailTemplateContextMap,
  SupportedEmailTemplates,
} from './pikslot.email.service';

// Renders the real templates the way the API does, without sending anything.

describe('email templates', () => {
  let mailer: MailerService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        MailerModule.forRoot({
          transport: { jsonTransport: true },
          defaults: { from: 'pikslots <no-reply@example.com>' },
          ...EMAIL_RENDERING,
        }),
      ],
    }).compile();
    mailer = moduleRef.get(MailerService);
  });

  async function render<T extends SupportedEmailTemplates>(
    template: T,
    context: EmailTemplateContextMap[T],
  ): Promise<{ html: string; text: string }> {
    const sent = (await mailer.sendMail({
      to: 'someone@example.com',
      subject: 'Test',
      template,
      context,
    })) as { message: string };
    return JSON.parse(sent.message) as { html: string; text: string };
  }

  const TEAM_NOTIFICATION: EmailTemplateContextMap['booking-team-notification'] =
    {
      firstName: 'Eve',
      heading: 'Booking rescheduled',
      intro: "Sam Lee moved Jane Doe's Haircut booking.",
      bookingRef: 'BK0000001',
      serviceName: 'Haircut',
      timeRange: 'June 16, 2026, 12:00 PM – 12:30 PM (EDT)',
      previousTimeRange: 'June 16, 2026, 10:00 AM – 10:30 AM (EDT)',
      teamMemberName: 'Eve Davis',
      customerName: 'Jane Doe',
      businessName: 'Acme Salon',
      bookingUrl: 'https://app.example.com/home/bookings?bookingId=booking-1',
      signature: '',
    };

  const CONFIRMATION: EmailTemplateContextMap['booking-confirmation'] = {
    firstName: 'Alice',
    isTeamMember: false,
    isClass: false,
    guestFullName: 'Alice Walker',
    businessName: 'Acme Salon',
    serviceName: 'Haircut',
    bookingRef: 'BK0000001',
    bookingDate: 'June 16, 2026',
    time: '10:00 AM – 10:30 AM (EDT)',
    teamMemberName: 'Eve Davis',
    price: '$30.00',
    paid: '',
    customerManageBookingUrl: '',
    customerManageBookingNote: '',
    signature: '',
  };

  describe('copyright year', () => {
    afterEach(() => jest.restoreAllMocks());

    it('is the year the email is built in', async () => {
      const year = jest.spyOn(Date.prototype, 'getFullYear');

      year.mockReturnValue(2031);
      const first = await render('booking-confirmation', CONFIRMATION);
      expect(first.html).toContain('© 2031 Pikslots.');
      expect(first.text).toContain('© 2031 Pikslots.');

      year.mockReturnValue(2032); // the template is compiled once, the year isn't
      const second = await render('booking-confirmation', CONFIRMATION);
      expect(second.html).toContain('© 2032 Pikslots.');
    });

    const dir = join(__dirname, 'templates');
    const templates = readdirSync(dir).filter((file) => file.endsWith('.hbs'));

    it.each(templates)('is not written into %s', (file) => {
      const source = readFileSync(join(dir, file), 'utf8');

      expect(source).toContain('© {{currentYear}} Pikslots.');
      expect(source).not.toMatch(/©\s*\d/);
    });
  });

  describe('plain-text version', () => {
    it('writes the logo as one word', async () => {
      const { text } = await render('booking-confirmation', CONFIRMATION);

      expect(text.split('\n')[0].trim()).toBe('pikslots');
      expect(text).not.toContain('ı'); // the dotless i the logo is drawn with
    });

    it('keeps each detail on a line with its heading', async () => {
      const { text } = await render('booking-confirmation', CONFIRMATION);

      expect(text).toMatch(/Date\s+June 16, 2026/);
      expect(text).toMatch(/Time\s+10:00 AM – 10:30 AM \(EDT\)/);
      expect(text).toMatch(/Price\s+\$30\.00/);
    });

    it('marks a replaced value, which the HTML strikes through', async () => {
      const { text } = await render(
        'booking-team-notification',
        TEAM_NOTIFICATION,
      );

      expect(text).toMatch(
        /When\s+Was: June 16, 2026, 10:00 AM – 10:30 AM \(EDT\)\n\s+June 16, 2026, 12:00 PM – 12:30 PM \(EDT\)/,
      );
    });

    it('writes out where a button leads', async () => {
      const { text } = await render(
        'booking-team-notification',
        TEAM_NOTIFICATION,
      );

      expect(text).toContain(
        'View booking [https://app.example.com/home/bookings?bookingId=booking-1]',
      );
    });
  });

  describe('booking-team-notification', () => {
    it('gives the date once and links to the booking', async () => {
      const { html } = await render(
        'booking-team-notification',
        TEAM_NOTIFICATION,
      );

      expect(html.match(/June 16, 2026, 12:00 PM/g)).toHaveLength(1);
      expect(html).not.toContain('>Date<');
      expect(html).toContain(
        'href="https://app.example.com/home/bookings?bookingId=booking-1"',
      );
    });
  });

  describe('booking-team-notification for a deleted booking', () => {
    it('has no button when there is no link', async () => {
      const { html } = await render('booking-team-notification', {
        ...TEAM_NOTIFICATION,
        bookingUrl: '',
      });

      expect(html).not.toContain('View booking');
    });
  });

  describe('invites', () => {
    it('tells a new business owner how long the link really works', async () => {
      const { text } = await render('welcome', {
        firstName: 'Alice',
        email: 'alice@example.com',
        role: 'Business Owner',
        acceptUrl: 'https://app.example.com/user-invite?jid=token',
        expiresIn: '7 days',
      });

      expect(text).toContain('This invitation link expires in 7 days.');
      expect(text).not.toContain('48 hours');
    });

    it('tells an invited team member too', async () => {
      const { text } = await render('user-invite', {
        firstName: 'Alice',
        businessName: 'Acme Salon',
        acceptUrl: 'https://app.example.com/user-invite?jid=token',
        expiresIn: '36 hours',
      });

      expect(text).toContain('This invitation link expires in 36 hours.');
    });
  });

  describe('payment-failed', () => {
    it('writes the amount as money, without the currency code after it', async () => {
      const { text } = await render('payment-failed', {
        firstName: 'Alice',
        businessName: 'Acme Salon',
        serviceName: 'Haircut',
        bookingRef: 'BK0000001',
        amount: '$30.00',
        released: false,
        bookingPageUrl: 'https://app.example.com/acme',
        signature: '',
      });

      expect(text).toContain('Your payment of $30.00 for Haircut');
    });
  });
});
