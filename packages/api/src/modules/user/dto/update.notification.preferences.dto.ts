import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsIn } from 'class-validator';
import type {
  SupportedSoundTypes,
  UpdateNotificationPreferencesInput,
} from '@pikslots/shared';

const NOTIFICATION_MODES = ['all', 'focus', 'none'] as const;
const SOUND_TYPES: SupportedSoundTypes[] = ['chime', 'whistle'];

export class UpdateNotificationPreferencesDto implements UpdateNotificationPreferencesInput {
  @ApiProperty({ enum: NOTIFICATION_MODES, example: 'all' })
  @IsIn(NOTIFICATION_MODES)
  notificationMode: (typeof NOTIFICATION_MODES)[number];

  @ApiProperty({ example: true })
  @IsBoolean()
  soundEnabled: boolean;

  @ApiProperty({ enum: SOUND_TYPES, example: 'chime' })
  @IsIn(SOUND_TYPES)
  soundType: SupportedSoundTypes;
}
