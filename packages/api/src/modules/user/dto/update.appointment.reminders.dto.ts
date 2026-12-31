import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsIn } from 'class-validator';
import { APPOINTMENT_REMINDER_MINUTES_BEFORE } from '@pikslots/domain';
import type {
  SupportedSoundTypes,
  UpdateAppointmentRemindersInput,
} from '@pikslots/shared';

const SOUND_TYPES: SupportedSoundTypes[] = ['chime', 'whistle'];

export class UpdateAppointmentRemindersDto implements UpdateAppointmentRemindersInput {
  @ApiProperty({ example: true })
  @IsBoolean()
  reminderEnabled: boolean;

  @ApiProperty({ enum: APPOINTMENT_REMINDER_MINUTES_BEFORE, example: 10 })
  @IsIn(APPOINTMENT_REMINDER_MINUTES_BEFORE)
  reminderMinutesBefore: number;

  @ApiProperty({ enum: SOUND_TYPES, example: 'chime' })
  @IsIn(SOUND_TYPES)
  reminderSoundType: SupportedSoundTypes;
}
