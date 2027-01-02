import { Inject, Injectable } from '@nestjs/common';
import {
  ClassSession,
  err,
  IClassRepository,
  IClassSessionRepository,
  IUserRepository,
  ok,
} from '@pikslots/domain';
import type {
  ClassNotFoundError,
  ClassRepository,
  ClassSessionRepository,
  RegisterClassSessionCommand,
  RegisterClassSessionError,
  RegisterClassSessionUseCase,
  Result,
  UnauthorizedError,
  UserRepository,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { v7 as uuidv7 } from 'uuid';
import {
  validateGuests,
  validateProvider,
  validateProviderIsFree,
  validateTimeRange,
} from './class.session.validation';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot create class session: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class RegisterClassSessionUseCaseImpl implements RegisterClassSessionUseCase {
  constructor(
    @Inject(IClassSessionRepository)
    private readonly classSessionRepository: ClassSessionRepository,
    @Inject(IClassRepository)
    private readonly classRepository: ClassRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: RegisterClassSessionCommand,
  ): Promise<Result<ClassSession, RegisterClassSessionError>> {
    const isPartOfSameBusiness =
      this.securityContext.businessId === command.businessId;
    const isSelf = this.securityContext.userId === command.userId;

    if (
      !ClassSession.canCreateClassSession(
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

    const classFound = await this.classRepository.findById(command.classId);
    if (!classFound.ok) return err(classFound.error);
    const cls = classFound.value;
    if (!cls || cls.businessId !== command.businessId) {
      return err<ClassNotFoundError>({
        kind: 'class_not_found',
        by: 'id',
        value: command.classId,
        message: 'Class not found in this business',
        timestamp: new Date(),
      });
    }

    const provider = await validateProvider(
      this.userRepository,
      command.userId,
      command.businessId,
    );
    if (!provider.ok) return provider;

    const guests = await validateGuests(
      this.classSessionRepository,
      command.customerIds,
      command.businessId,
    );
    if (!guests.ok) return guests;

    const id = uuidv7();
    const created = ClassSession.create({
      id,
      sessionRef: ClassSession.createUniqueSessionRef(id),
      businessId: command.businessId,
      classId: cls.id,
      userId: command.userId,
      title: cls.title,
      colorCode: cls.colorCode,
      cost: command.cost,
      durationInMins: command.durationInMins,
      seats: command.seats,
      startTime: command.startTime,
      endTime: command.endTime,
      label: command.label ?? null,
      notes: command.notes ?? null,
      videoLink: command.videoLink ?? null,
      guestCustomerIds: command.customerIds,
      createdBy: command.createdBy,
    });
    if (!created.ok) return created;

    // checked last, so a problem with the guests or seats is reported first
    if (!created.value.isCancelled) {
      const free = await validateProviderIsFree(this.classSessionRepository, {
        businessId: command.businessId,
        userId: command.userId,
        startTime: command.startTime,
        endTime: command.endTime,
      });
      if (!free.ok) return free;
    }

    const saved = await this.classSessionRepository.save(created.value);
    if (!saved.ok) return err(saved.error);

    return ok(created.value);
  }
}
