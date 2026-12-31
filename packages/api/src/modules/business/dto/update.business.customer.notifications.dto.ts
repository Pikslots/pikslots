import { ApiProperty } from '@nestjs/swagger';
import type {
  UpdateBusinessCustomerNotificationsInput,
  TimeUnit,
  NotificationType,
} from '@pikslots/shared';
import {
  PikSlotsEnumValidation,
  PikSlotsReminderLeadValidation,
} from '../../../shared/decorators/validations';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, ValidateNested } from 'class-validator';

const TIME_UNITS: TimeUnit[] = ['minutes', 'hours', 'days', 'weeks', 'months'];
const NOTIFICATION_TYPES: NotificationType[] = ['email', 'sms'];

class ReminderTimeDto {
  @ApiProperty() @IsBoolean() active: boolean;

  @ApiProperty({ enum: NOTIFICATION_TYPES, example: 'email' })
  @PikSlotsEnumValidation(NOTIFICATION_TYPES)
  type: NotificationType;

  @ApiProperty({ enum: TIME_UNITS, example: 'hours' })
  @PikSlotsEnumValidation(TIME_UNITS)
  unit: TimeUnit;

  @ApiProperty({
    example: 24,
    description:
      'How many units before the booking. Between 5 minutes and 30 days.',
  })
  @IsInt()
  @PikSlotsReminderLeadValidation()
  value: number;
}

export class UpdateBusinessCustomerNotificationsDto implements UpdateBusinessCustomerNotificationsInput {
  @ApiProperty() @IsBoolean() notifyBookingConfirmation: boolean;
  @ApiProperty() @IsBoolean() notifyBookingChanges: boolean;
  @ApiProperty() @IsBoolean() notifyBookingCancellations: boolean;

  @ApiProperty({ type: ReminderTimeDto })
  @ValidateNested()
  @Type(() => ReminderTimeDto)
  bookingRemindersTime: {
    active: boolean;
    type: NotificationType;
    unit: TimeUnit;
    value: number;
  };
}
