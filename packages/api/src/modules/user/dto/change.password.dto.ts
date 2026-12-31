import { ApiProperty } from '@nestjs/swagger';
import type { ChangePasswordInput } from '@pikslots/shared';
import {
  PikSlotsNewPasswordValidation,
  PikSlotsPasswordValidation,
} from '../../../shared/decorators/validations';

export class ChangePasswordDto implements ChangePasswordInput {
  @ApiProperty({ description: 'The password used to sign in today' })
  @PikSlotsPasswordValidation()
  currentPassword: string;

  @ApiProperty({
    description:
      'New password (8 to 100 characters, at least 4 different ones)',
    minLength: 8,
    maxLength: 100,
  })
  @PikSlotsNewPasswordValidation()
  newPassword: string;
}
