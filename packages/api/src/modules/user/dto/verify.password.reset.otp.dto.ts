import { ApiProperty } from '@nestjs/swagger';
import type { VerifyPasswordResetOtpInput } from '@pikslots/shared';
import { IsEmail, IsNotEmpty, IsString, Length } from 'class-validator';

export class VerifyPasswordResetOtpDto implements VerifyPasswordResetOtpInput {
  @ApiProperty({
    example: 'john@example.com',
    description: 'Email address the code was sent to',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    description: "6-digit OTP sent to the user's email",
    example: '123456',
  })
  @IsString()
  @Length(6, 6, { message: 'OTP must be exactly 6 digits' })
  otp: string;
}
