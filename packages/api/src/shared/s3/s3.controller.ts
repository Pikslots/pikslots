import {
  Body,
  Controller,
  HttpStatus,
  Inject,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { RolesGuard } from 'src/shared/security/guards/roles.guard';
import { Roles } from 'src/shared/security/guards/roles.decorator';
import { PikslotsBaseResponse } from 'src/shared/types/base.response';
import { PikslotsBaseErrorResponse } from 'src/shared/types/base.error.response';
import { IPikslotS3Service, type PikslotS3Service } from './s3.service';
import { GetPresignedUploadUrlDto } from './dto/get.presigned.upload.url.dto';
import { GetPresignedUploadUrlDocs } from './docs/s3.controller.docs';
import { S3_ENDPOINTS } from '@pikslots/shared';
import type { PresignedUrlResponse } from '@pikslots/shared';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { buildImageUploadKey } from './image.upload.key';

@ApiTags('S3 Storage')
@Controller('')
export class S3Controller {
  constructor(
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
    private readonly securityContext: SecurityContext,
  ) {}

  @GetPresignedUploadUrlDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Standard', 'Enhanced', 'Admin')
  @Post(S3_ENDPOINTS.PRESIGNED_UPLOAD)
  async getPresignedUploadUrl(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: GetPresignedUploadUrlDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<PresignedUrlResponse>
  > {
    const { role, businessId, userId } = this.securityContext;

    // A Platform Owner works on whichever business they have open; everyone else only on their own.
    if (role !== 'Platform Owner' && businessId !== dto.businessId) {
      res.status(HttpStatus.UNAUTHORIZED);
      return new PikslotsBaseErrorResponse(
        'Can not upload an image for another business',
        HttpStatus.UNAUTHORIZED,
      );
    }

    // The key is built here and never taken from the request, so it can only land in that business's image folder.
    const key = buildImageUploadKey(
      { businessId: dto.businessId, purpose: dto.purpose, uploaderId: userId },
      dto.contentType,
    );

    const url = await this.s3Service.getPresignedUploadUrl({
      key,
      contentType: dto.contentType,
      contentLength: dto.size,
    });

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<PresignedUrlResponse>(
      { url, key },
      HttpStatus.OK,
    );
  }
}
