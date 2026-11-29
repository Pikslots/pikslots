import { ApiProperty } from '@nestjs/swagger';
import type { ForgotPasswordInput } from '@pikslots/shared';
import { IsEmail, IsNotEmpty } from 'class-validator';

export class ForgotPasswordDto implements ForgotPasswordInput {
  @ApiProperty({
    example: 'john@example.com',
    description: 'Email address of the account to reset',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;
}
