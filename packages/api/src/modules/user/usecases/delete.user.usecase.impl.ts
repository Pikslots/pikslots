import { Inject, Injectable } from '@nestjs/common';
import {
  HasUpcomingBookingsError,
  IBookingRepository,
  ISessionRepository,
  IUserRepository,
  InfrastructureError,
  Result,
  User,
  err,
  ok,
} from '@pikslots/domain';
import type {
  BookingRepository,
  DeleteUserCommand,
  DeleteUserUseCase,
  SessionRepository,
  UserManagementNotAuthorizedError,
  UserNotFoundError,
  UserRepository,
} from '@pikslots/domain';
import { hasUpcomingBookings } from '../../booking/errors/has.upcoming.bookings.error';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';

@Injectable()
export class DeleteUserUseCaseImpl implements DeleteUserUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    @Inject(ISessionRepository)
    private readonly sessionRepository: SessionRepository,
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    private readonly sessionCacheService: SessionCacheService,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: DeleteUserCommand,
  ): Promise<
    Result<
      void,
      | UserNotFoundError
      | UserManagementNotAuthorizedError
      | HasUpcomingBookingsError
      | InfrastructureError
    >
  > {
    const findResult = await this.userRepository.findById(command.userId);
    if (!findResult.ok) return err(findResult.error as InfrastructureError);

    const target = findResult.value;

    if (!target) {
      return err<UserNotFoundError>({
        kind: 'user_not_found',
        by: 'id',
        value: command.userId,
        message: `User not found against ${command.userId}`,
        timestamp: new Date(),
      });
    }

    const callerRole = this.securityContext.role;
    const isSelf = this.securityContext.userId === target.id;
    const isPartOfSameBusiness =
      this.securityContext.businessId === target.businessId;

    if (
      !User.canManageUser(callerRole, target.role, isSelf, isPartOfSameBusiness)
    ) {
      return err<UserManagementNotAuthorizedError>({
        kind: 'user_management_not_authorized',
        callerRole,
        targetRole: target.role,
        message: `You are not allowed to delete this user. Role: ${callerRole}`,
        timestamp: new Date(),
      });
    }

    const upcoming = await this.bookingRepository.countUpcoming({
      businessId: target.businessId,
      by: 'user',
      id: target.id,
      now: new Date(),
    });
    if (!upcoming.ok) return err(upcoming.error);

    if (upcoming.value.bookings > 0 || upcoming.value.classSessions > 0)
      return err(hasUpcomingBookings('This team member', upcoming.value));

    const deleted = target.softDelete(this.securityContext.userId);

    const updateResult = await this.userRepository.update(deleted);
    if (!updateResult.ok) return err(updateResult.error);

    // Log the user out everywhere — the session middleware only checks the cache
    const sessionsResult = await this.sessionRepository.findAllByUserId(
      deleted.id,
    );
    if (sessionsResult.ok) {
      await this.sessionCacheService.removeMany(sessionsResult.value);
    }

    const deleteResult = await this.sessionRepository.deleteAllByUserId(
      deleted.id,
    );
    if (!deleteResult.ok) return err(deleteResult.error);

    return ok(undefined);
  }
}
