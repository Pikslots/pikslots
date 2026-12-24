import { ApiProperty } from '@nestjs/swagger';
import { PAYMENT_SETTINGS_INPUT_LIMITS } from '@pikslots/shared';
import type {
  CaptureMode,
  DepositType,
  PaymentAmountMode,
  PaymentRequirement,
  PaymentSettingsInput,
  ReceiptSettingsInput,
} from '@pikslots/shared';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const DECIMAL = /^\d{1,13}(\.\d{1,2})?$/;

export class ReceiptSettingsDto implements ReceiptSettingsInput {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ minimum: 1, maximum: 12, description: 'YooKassa vat_code' })
  @IsInt()
  @Min(1)
  @Max(12)
  vatCode: number;

  @ApiProperty({ nullable: true, minimum: 1, maximum: 6 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  taxSystemCode: number | null;

  @ApiProperty({ enum: ['service'] })
  @IsIn(['service'])
  paymentSubject: 'service';
}

export class UpdatePaymentSettingsDto implements PaymentSettingsInput {
  @ApiProperty()
  @IsBoolean()
  onlinePaymentsEnabled: boolean;

  @ApiProperty({ enum: ['none', 'optional', 'required'] })
  @IsIn(['none', 'optional', 'required'])
  paymentRequirement: PaymentRequirement;

  @ApiProperty({ enum: ['full', 'deposit'] })
  @IsIn(['full', 'deposit'])
  paymentAmount: PaymentAmountMode;

  @ApiProperty({ enum: ['fixed', 'percent'] })
  @IsIn(['fixed', 'percent'])
  depositType: DepositType;

  @ApiProperty({ example: '30', description: 'A fixed amount or a percentage' })
  @IsString()
  @Matches(DECIMAL, { message: 'depositValue must be a number' })
  depositValue: string;

  @ApiProperty({ enum: ['immediate', 'on_completion'] })
  @IsIn(['immediate', 'on_completion'])
  captureMode: CaptureMode;

  @ApiProperty({
    minimum: PAYMENT_SETTINGS_INPUT_LIMITS.holdMinMinutes,
    maximum: PAYMENT_SETTINGS_INPUT_LIMITS.holdMaxMinutes,
    description:
      'How long a booking waiting for payment holds its slot. At most as long as the YooKassa payment form stays valid.',
  })
  @IsInt()
  @Min(PAYMENT_SETTINGS_INPUT_LIMITS.holdMinMinutes)
  @Max(PAYMENT_SETTINGS_INPUT_LIMITS.holdMaxMinutes)
  pendingPaymentTimeoutMins: number;

  @ApiProperty({ type: ReceiptSettingsDto })
  @ValidateNested()
  @Type(() => ReceiptSettingsDto)
  receipts: ReceiptSettingsDto;
}
