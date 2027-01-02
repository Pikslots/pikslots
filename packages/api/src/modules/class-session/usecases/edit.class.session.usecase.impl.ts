import { Inject, Injectable } from '@nestjs/common';
import {
  ClassSession,
  err,
  IClassSessionRepository,
  IUserRepository,
  ok,
} from '@pikslots/domain';
import type {
  ClassSessionNotFoundError,
  ClassSessionRepository,
  EditClassSessionCommand,
  EditClassSessionError,
  EditClassSessionUseCase,
  Result,
  UnauthorizedError,
  UserRepository,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { ClassSessionGuestNotifications } from '../events/class.session.guest.notifications.helper';
import {
  validateGuests,
  validateProvider,
  validateProviderIsFree,
  validateTimeRange,
} from './class.session.validation';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot edit class session: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class EditClassSessionUseCaseImpl implements EditClassSessionUseCase {
  constructor(
    @Inject(IClassSessionRepository)
    private readonly classSessionRepository: ClassSessionRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
    private readonly guestNotifications: ClassSessionGuestNotifications,
  ) {}

  async execute(
    command: EditClassSessionCommand,
  ): Promise<Result<ClassSession, EditClassSessionError>> {
    const found = await this.classSessionRepository.findById(command.id);
    if (!found.ok) return err(found.error);
    const existing = found.value;
    if (!existing) {
      return err<ClassSessionNotFoundError>({
        kind: 'class_session_not_found',
        by: 'id',
        value: command.id,
        message: 'Class session not found',
        timestamp: new Date(),
      });
    }

    const isPartOfSameBusiness =
      this.securityContext.businessId === existing.businessId;
    // A Standard user may only edit sessions they run, and can't hand the
    // session to someone else.
    const isSelf =
      existing.isRunBy(this.securityContext.userId) &&
      command.userId === this.securityContext.userId;

    if (
      !ClassSession.canEditClassSession(
        this.securityContext.role,
        isPartOfSameBusiness,
        isSelf,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const timeRange = validateTimeRange(
      command.startTime,
      command.endTime,
      command.durationInMins,
    );
    if (!timeRange.ok) return timeRange;

    if (command.userId !== existing.userId) {
      const provider = await validateProvider(
        this.userRepository,
        command.userId,
        existing.businessId,
      );
      if (!provider.ok) return provider;
    }

    const guests = await validateGuests(
      this.classSessionRepository,
      command.customerIds,
      existing.businessId,
    );
    if (!guests.ok) return guests;

    const updated = existing.update({
      userId: command.userId,
      cost: command.cost,
      durationInMins: command.durationInMins,
      seats: command.seats,
      startTime: command.startTime,
      endTime: command.endTime,
      label: command.label,
      notes: command.notes,
      videoLink: command.videoLink,
      guestCustomerIds: command.customerIds,
      updatedBy: command.updatedBy,
    });
    if (!updated.ok) return updated;

    // A cancelled session holds no time, so it's only checked once active again.
    // Otherwise only when the time or the provider changes, so a session that already
    // overlaps something can still have its guests or notes edited.
    const movedOrReassigned =
      command.userId !== existing.userId ||
      new Date(command.startTime).getTime() !==
        new Date(existing.startTime).getTime() ||
      new Date(command.endTime).getTime() !==
        new Date(existing.endTime).getTime();
    const mustBeFree =
      !updated.value.isCancelled && (movedOrReassigned || existing.isCancelled);
    if (mustBeFree) {
      const free = await validateProviderIsFree(this.classSessionRepository, {
        businessId: existing.businessId,
        userId: command.userId,
        startTime: command.startTime,
        endTime: command.endTime,
        excludeSessionId: existing.id,
      });
      if (!free.ok) return free;
    }

    // Checked again as it is saved, so two moves to the same time can't both land
    const saved = mustBeFree
      ? await this.classSessionRepository.updateIfFree(updated.value)
      : await this.classSessionRepository.update(updated.value);
    if (!saved.ok) return err(saved.error);

    // Guests were told when it was cancelled, so a cancelled session is silent
    if (!existing.isCancelled) {
      if (updated.value.isCancelled)
        await this.guestNotifications.cancelled(existing);
      else if (movedOrReassigned)
        await this.guestNotifications.changed(updated.value, existing);
    }

    return ok(updated.value);
  }
}
