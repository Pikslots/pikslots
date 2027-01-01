import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, ValidateNested } from 'class-validator';
import { PikSlotsTimeValidation } from '../../../shared/decorators/validations';

class DayHoursDto {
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

export class UpdateBusinessHoursDto {
  @ApiProperty({ type: DayHoursDto })
  @ValidateNested()
  @Type(() => DayHoursDto)
  monday: DayHoursDto;
  @ApiProperty({ type: DayHoursDto })
  @ValidateNested()
  @Type(() => DayHoursDto)
  tuesday: DayHoursDto;
  @ApiProperty({ type: DayHoursDto })
  @ValidateNested()
  @Type(() => DayHoursDto)
  wednesday: DayHoursDto;
  @ApiProperty({ type: DayHoursDto })
  @ValidateNested()
  @Type(() => DayHoursDto)
  thursday: DayHoursDto;
  @ApiProperty({ type: DayHoursDto })
  @ValidateNested()
  @Type(() => DayHoursDto)
  friday: DayHoursDto;
  @ApiProperty({ type: DayHoursDto })
  @ValidateNested()
  @Type(() => DayHoursDto)
  saturday: DayHoursDto;
  @ApiProperty({ type: DayHoursDto })
  @ValidateNested()
  @Type(() => DayHoursDto)
  sunday: DayHoursDto;
}
