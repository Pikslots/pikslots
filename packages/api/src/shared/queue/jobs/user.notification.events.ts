import { UserPasswordChangedJobData } from '@pikslots/domain';
import type { Job } from 'bullmq';

export const USER_NOTIFICATION_JOBS = {
  PASSWORD_CHANGED: 'user.notification.password.changed',
} as const;

export type UserNotificationJobName =
  (typeof USER_NOTIFICATION_JOBS)[keyof typeof USER_NOTIFICATION_JOBS];

export type UserNotificationJob = Job<
  UserPasswordChangedJobData,
  void,
  UserNotificationJobName
>;
