import type { Job } from 'bullmq';
import type {
  SendEmailOptions,
  SupportedEmailTemplates,
} from 'src/shared/email/pikslot.email.service';

export const EMAIL_JOBS = {
  SEND: 'email.send',
} as const;

/** One email, exactly as `PikslotEmailService.sendEmail` takes it. */
export type EmailSendJobData = {
  [T in SupportedEmailTemplates]: SendEmailOptions<T>;
}[SupportedEmailTemplates];

export type EmailJob = Job<EmailSendJobData, void, typeof EMAIL_JOBS.SEND>;
