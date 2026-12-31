import { err, ok } from '@pikslots/domain';
import type { EmailJob } from 'src/shared/queue/jobs';
import { EmailProcessor } from './email.processor';
import type { PikslotEmailService } from './pikslot.email.service';

const job = (attemptsMade = 0): EmailJob =>
  ({
    data: {
      to: 'jane@acme.com',
      subject: 'Your code',
      template: 'otp',
      context: { firstName: 'Jane', otp: '123456', otpExpiryInMins: 5 },
    },
    attemptsMade,
    opts: { attempts: 3 },
  }) as unknown as EmailJob;

describe('EmailProcessor', () => {
  let sendEmail: jest.Mock;
  let processor: EmailProcessor;

  beforeEach(() => {
    sendEmail = jest.fn().mockResolvedValue(ok(undefined));
    processor = new EmailProcessor({
      sendEmail,
    } as unknown as PikslotEmailService);
  });

  it('sends the queued email as it was queued', async () => {
    await processor.process(job());

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(job().data);
  });

  it('throws when the send fails, so the job is retried', async () => {
    sendEmail.mockResolvedValue(
      err({
        kind: 'email_sending_failed',
        to: 'jane@acme.com',
        template: 'otp',
        message: "Failed to send 'otp' email to jane@acme.com",
        timestamp: new Date(),
        cause: new Error('connection refused'),
      }),
    );

    await expect(processor.process(job(2))).rejects.toThrow(
      "Failed to send 'otp' email",
    );
  });
});
