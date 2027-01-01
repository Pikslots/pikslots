import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, ValidateNested } from 'class-validator';
import { PikSlotsTimeValidation } from '../../../shared/decorators/validations';
import type {
  UpdateUserWorkingHoursInput,
  UserDayHours,
} from '@pikslots/shared';

class UserDayHoursDto implements UserDayHours {
  @ApiProperty({ example: true })
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ example: '09:00' })
  @PikSlotsTimeValidation()
  openTime: string;

  @ApiProperty({ example: '17:00' })
  @PikSlotsTimeValidation()
  closeTime: string;
}

export class UpdateUserWorkingHoursDto implements UpdateUserWorkingHoursInput {
  @ApiProperty({ type: UserDayHoursDto })
  @ValidateNested()
  @Type(() => UserDayHoursDto)
  monday: UserDayHoursDto;

  @ApiProperty({ type: UserDayHoursDto })
  @ValidateNested()
  @Type(() => UserDayHoursDto)
  tuesday: UserDayHoursDto;

  @ApiProperty({ type: UserDayHoursDto })
  @ValidateNested()
  @Type(() => UserDayHoursDto)
  wednesday: UserDayHoursDto;

  @ApiProperty({ type: UserDayHoursDto })
  @ValidateNested()
  @Type(() => UserDayHoursDto)
  thursday: UserDayHoursDto;

  @ApiProperty({ type: UserDayHoursDto })
  @ValidateNested()
  @Type(() => UserDayHoursDto)
  friday: UserDayHoursDto;

  @ApiProperty({ type: UserDayHoursDto })
  @ValidateNested()
  @Type(() => UserDayHoursDto)
  saturday: UserDayHoursDto;

  @ApiProperty({ type: UserDayHoursDto })
  @ValidateNested()
  @Type(() => UserDayHoursDto)
  sunday: UserDayHoursDto;
}
