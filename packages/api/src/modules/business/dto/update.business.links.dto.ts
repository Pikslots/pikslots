import { ApiProperty } from '@nestjs/swagger';
import type { UpdateBusinessLinksInput } from '@pikslots/shared';
import { IsOptional } from 'class-validator';
import { PikSlotsExternalLinkValidation } from '../../../shared/decorators/validations';

export class UpdateBusinessLinksDto implements UpdateBusinessLinksInput {
  @ApiProperty({ example: 'https://example.com', required: false })
  @IsOptional()
  @PikSlotsExternalLinkValidation()
  Website: string;

  @ApiProperty({ example: 'https://instagram.com/handle', required: false })
  @IsOptional()
  @PikSlotsExternalLinkValidation()
  Instagram: string;

  @ApiProperty({ example: 'https://facebook.com/handle', required: false })
  @IsOptional()
  @PikSlotsExternalLinkValidation()
  Facebook: string;

  @ApiProperty({ example: 'https://tiktok.com/@handle', required: false })
  @IsOptional()
  @PikSlotsExternalLinkValidation()
  Tiktok: string;

  @ApiProperty({ example: 'https://x.com/handle', required: false })
  @IsOptional()
  @PikSlotsExternalLinkValidation()
  X: string;

  @ApiProperty({ example: 'https://youtube.com/@handle', required: false })
  @IsOptional()
  @PikSlotsExternalLinkValidation()
  Youtube: string;

  @ApiProperty({ example: 'https://linkedin.com/in/handle', required: false })
  @IsOptional()
  @PikSlotsExternalLinkValidation()
  LinkedIn: string;
}
