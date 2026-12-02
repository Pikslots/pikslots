import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import type { BanUserInput } from '@pikslots/shared';

export class BanUserDto implements BanUserInput {
  @ApiProperty({
    example: 'Repeated no-shows and spam bookings',
    description: 'Reason the user is being banned (optional)',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  reason?: string;
}
