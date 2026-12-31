import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, Min, ValidateNested } from 'class-validator';
import {
  REVIEW_SEND_AFTER_UNITS,
  type ReviewSendAfterUnit,
  type UpdateBusinessReviewSettingsInput,
} from '@pikslots/shared';
import { PikSlotsEnumValidation } from '../../../shared/decorators/validations';

class ReviewSendAfterDto {
  @ApiProperty({
    example: 2,
    description: '0 sends as soon as the booking ends',
  })
  @IsInt()
  @Min(0)
  value: number;

  @ApiProperty({ enum: REVIEW_SEND_AFTER_UNITS, example: 'hours' })
  @PikSlotsEnumValidation(REVIEW_SEND_AFTER_UNITS)
  unit: ReviewSendAfterUnit;
}

export class UpdateBusinessReviewSettingsDto implements UpdateBusinessReviewSettingsInput {
  @ApiProperty({
    example: true,
    description:
      'Email customers a review link once a booking labelled Completed has ended.',
  })
  @IsBoolean()
  sendReviewEmails: boolean;

  @ApiProperty({
    type: ReviewSendAfterDto,
    description:
      'How long after the booking ends the review email goes out. At most 30 days.',
  })
  @ValidateNested()
  @Type(() => ReviewSendAfterDto)
  sendAfter: ReviewSendAfterDto;

  @ApiProperty({
    example: false,
    description:
      'Show new reviews on the booking page straight away. Otherwise they wait for the business to publish them.',
  })
  @IsBoolean()
  autoPublish: boolean;
}
