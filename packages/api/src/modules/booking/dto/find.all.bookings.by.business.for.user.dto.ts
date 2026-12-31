import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import { BOOKING_PAYMENT_STATUSES } from '@pikslots/domain';
import type { BookingPaymentStatus } from '@pikslots/domain';
import { PikSlotsTimezoneValidation } from '../../../shared/decorators/validations';

export class FindAllBookingsByBusinessForUserDto {
  @ApiProperty({
    description: 'Start date-time in ISO 8601 format',
    example: '2025-06-01',
  })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}/, {
    message: 'startDateTime must be a valid date string (YYYY-MM-DD)',
  })
  startDateTime: string;

  @ApiProperty({
    description: 'End date-time in ISO 8601 format',
    example: '2025-06-30',
  })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}/, {
    message: 'endDateTime must be a valid date string (YYYY-MM-DD)',
  })
  endDateTime: string;

  @ApiProperty({
    description: 'IANA timezone of the caller',
    example: 'Asia/Karachi',
  })
  @PikSlotsTimezoneValidation()
  timezone: string;

  @ApiProperty({
    description:
      'Only bookings whose online payment is in this state. Leave out for every booking.',
    required: false,
    enum: BOOKING_PAYMENT_STATUSES,
  })
  @IsOptional()
  @IsIn(BOOKING_PAYMENT_STATUSES)
  paymentStatus?: BookingPaymentStatus;
}
