import type { InfrastructureError, Result } from '../../shared';
import type { UserNotFoundError } from '../errors';
import type { User } from '../user.entity';
import type { AppointmentReminders } from '../value-objects';

/** Always targets the caller: appointment reminders are personal settings. */
export interface UpdateAppointmentRemindersCommand {
  appointmentReminders: AppointmentReminders;
}

export const IUpdateAppointmentRemindersUseCase = Symbol('IUpdateAppointmentRemindersUseCase');

export interface UpdateAppointmentRemindersUseCase {
  execute(
    command: UpdateAppointmentRemindersCommand,
  ): Promise<Result<User, UserNotFoundError | InfrastructureError>>;
}
