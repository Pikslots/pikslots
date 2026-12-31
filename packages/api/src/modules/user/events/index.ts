import { Provider } from '@nestjs/common';
import { UserAssignedToBusinessEventImpl } from './user.assigned.to.business.event';
import { UserNotificationProcessor } from './user.notification.processor';

export const USER_EVENTS: Provider[] = [
  UserAssignedToBusinessEventImpl,
  UserNotificationProcessor,
];
