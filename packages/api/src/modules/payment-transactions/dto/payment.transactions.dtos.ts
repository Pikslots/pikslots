import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PAYMENT_TRANSACTION_INPUT_LIMITS } from '@pikslots/shared';
import type {
  FindBusinessPaymentTransactionsQuery,
  PaymentStatus,
  RefundPaymentTransactionInput,
} from '@pikslots/shared';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const PAYMENT_STATUSES: PaymentStatus[] = [
  'pending',
  'waiting_for_capture',
  'succeeded',
  'canceled',
];
const DECIMAL = /^\d{1,13}(\.\d{1,2})?$/;

export class FindBusinessPaymentTransactionsDto implements FindBusinessPaymentTransactionsQuery {
  @ApiPropertyOptional({ enum: PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  status?: PaymentStatus;

  @ApiPropertyOptional({ description: 'Created at or after (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Created before (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ description: 'nextCursor from the previous page' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  cursor?: string;

  @ApiPropertyOptional({
    maximum: PAYMENT_TRANSACTION_INPUT_LIMITS.maxPageSize,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAYMENT_TRANSACTION_INPUT_LIMITS.maxPageSize)
  limit?: number;
}

export class RefundPaymentTransactionDto implements RefundPaymentTransactionInput {
  @ApiPropertyOptional({
    example: '500.00',
    description: 'Leave out to refund everything that is left',
  })
  @IsOptional()
  @IsString()
  @Matches(DECIMAL, {
    message: 'amount must be a number with up to 2 decimals',
  })
  amount?: string;

  @ApiProperty({ example: 'Cancelled by the customer' })
  @IsString()
  @MaxLength(PAYMENT_TRANSACTION_INPUT_LIMITS.refundReasonMaxLength)
  reason: string;
}
