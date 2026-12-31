import { ApiProperty } from '@nestjs/swagger';
import type { ResetPasswordInput } from '@pikslots/shared';
import { IsString } from 'class-validator';
import { PikSlotsNewPasswordValidation } from '../../../shared/decorators/validations';

export class ResetPasswordDto implements ResetPasswordInput {
  @ApiProperty({
    description: 'Single-use reset token returned by the verify-otp endpoint',
  })
  @IsString()
  resetToken: string;

  @ApiProperty({ description: 'New password (min 8 characters)', minLength: 8 })
  @PikSlotsNewPasswordValidation()
  newPassword: string;
}
