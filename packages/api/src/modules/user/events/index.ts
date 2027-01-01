import { Provider } from '@nestjs/common';
import { UserNotificationProcessor } from './user.notification.processor';

export const USER_EVENTS: Provider[] = [UserNotificationProcessor];
