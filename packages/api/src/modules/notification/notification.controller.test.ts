import type { Response } from 'express';
import { ok } from '@pikslots/domain';
import type { UserRole } from '@pikslots/shared';
import type { SecurityContext } from '../../shared/security/context/security.context';
import type { NotificationUsecasesFactory } from './factory/notification.usecases.factory';
import { NotificationController } from './notification.controller';

describe('NotificationController', () => {
  type Caller = { callerBusinessId: string | null };
  let find: jest.Mock<Promise<unknown>, [Caller]>;
  let markAsRead: jest.Mock<Promise<unknown>, [Caller]>;
  let markAllAsRead: jest.Mock<Promise<unknown>, [Caller]>;
  const res = { status: jest.fn() } as unknown as Response;

  function controllerFor(role: UserRole): NotificationController {
    const securityContext: SecurityContext = {
      userId: 'user-1',
      role,
      businessId: 'business-1',
    };
    const factory = {
      findNotificationsUsecase: { execute: find },
      markNotificationAsReadUsecase: { execute: markAsRead },
      markAllNotificationsAsReadUsecase: { execute: markAllAsRead },
    } as unknown as NotificationUsecasesFactory;
    return new NotificationController(factory, securityContext);
  }

  async function callerBusinessIdsFor(role: UserRole) {
    const controller = controllerFor(role);
    await controller.findNotifications(res, {});
    await controller.markNotificationAsRead(res, 'notification-1');
    await controller.markAllNotificationsAsRead(res);
    return [find, markAsRead, markAllAsRead].map(
      (useCase) => useCase.mock.calls[0][0].callerBusinessId,
    );
  }

  beforeEach(() => {
    find = jest.fn<Promise<unknown>, [Caller]>().mockResolvedValue(ok([]));
    markAsRead = jest
      .fn<Promise<unknown>, [Caller]>()
      .mockResolvedValue(ok(undefined));
    markAllAsRead = jest
      .fn<Promise<unknown>, [Caller]>()
      .mockResolvedValue(ok(undefined));
  });

  it.each(['Platform Owner', 'Business Owner', 'Admin'] as const)(
    'includes business-wide notifications for %s',
    async (role) => {
      expect(await callerBusinessIdsFor(role)).toEqual([
        'business-1',
        'business-1',
        'business-1',
      ]);
    },
  );

  it.each(['Standard', 'Enhanced'] as const)(
    'limits %s users to their own notifications',
    async (role) => {
      expect(await callerBusinessIdsFor(role)).toEqual([null, null, null]);
    },
  );
});
