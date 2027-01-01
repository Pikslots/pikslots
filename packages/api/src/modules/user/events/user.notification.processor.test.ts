import { err, ok } from '@pikslots/domain';
import type { BusinessRepository } from '@pikslots/domain';
import type { PikslotEmailService } from '../../../shared/email/pikslot.email.service';
import type { UserNotificationJob } from '../../../shared/queue/jobs';
import { UserNotificationProcessor } from './user.notification.processor';

const JOB = {
  data: {
    email: 'jane@acme.com',
    firstName: 'Jane',
    businessId: 'business-1',
    changedAt: '2026-12-31T11:30:00.000Z',
  },
} as UserNotificationJob;

describe('UserNotificationProcessor', () => {
  const sendEmail = jest.fn();
  const findBusiness = jest.fn();
  const processor = new UserNotificationProcessor(
    { findById: findBusiness } as unknown as BusinessRepository,
    { sendEmail } as unknown as PikslotEmailService,
  );

  const businessIn = (timeZone: string) =>
    ok({ locationDetails: { timeZone } });

  const shownTime = () => {
    const [sent] = sendEmail.mock.calls[0] as [
      { context: { changedAt: string } },
    ];
    return sent.context.changedAt;
  };

  beforeEach(() => {
    sendEmail.mockReset().mockResolvedValue(ok(undefined));
    findBusiness.mockReset().mockResolvedValue(businessIn('America/New_York'));
  });

  it('emails the user when the password changed, in the time zone of the business', async () => {
    await processor.process(JOB);

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith({
      to: 'jane@acme.com',
      subject: 'Your Pikslots password was changed',
      template: 'password-changed',
      context: {
        firstName: 'Jane',
        email: 'jane@acme.com',
        changedAt: 'December 31, 2026 at 6:30 AM EST',
      },
    });
  });

  it('shows the date where the business is, when that is already the next day', async () => {
    findBusiness.mockResolvedValue(businessIn('Pacific/Auckland'));

    await processor.process(JOB);

    expect(shownTime()).toBe('January 1, 2027 at 12:30 AM GMT+13');
  });

  it('shows UTC to a user with no business', async () => {
    await processor.process({
      data: { ...JOB.data, businessId: null },
    } as UserNotificationJob);

    expect(findBusiness).not.toHaveBeenCalled();
    expect(shownTime()).toBe('December 31, 2026 at 11:30 AM UTC');
  });

  it('still sends the email, in UTC, when the business cannot be loaded', async () => {
    findBusiness.mockResolvedValue(
      err({
        kind: 'infrastructure',
        message: 'database down',
        timestamp: new Date(),
        cause: null,
      }),
    );

    await processor.process(JOB);

    expect(shownTime()).toBe('December 31, 2026 at 11:30 AM UTC');
  });

  it('throws when the email cannot be sent, so the job is retried', async () => {
    sendEmail.mockResolvedValue(
      err({
        kind: 'email_sending_failed',
        to: 'jane@acme.com',
        template: 'password-changed',
        message: 'smtp down',
        timestamp: new Date(),
      }),
    );

    await expect(processor.process(JOB)).rejects.toThrow('smtp down');
  });
});
