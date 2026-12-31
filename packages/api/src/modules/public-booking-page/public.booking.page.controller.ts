import { PaymentTransactionResponseMapper } from '../payment-transactions/mappers/payment.transaction.response.mapper';
import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Post,
  Res,
  Inject,
  UseGuards,
} from '@nestjs/common';
import { RateLimitGuard } from '../../shared/rate-limit/rate.limit.guard';
import type { Response } from 'express';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../shared/config/env';
import { ApiTags } from '@nestjs/swagger';
import {
  PUBLIC_BOOKING_PAGE_ENDPOINTS,
  type CustomerManageBookingChangedResponse,
  type CustomerManageBookingResponse,
  type CustomerRequestBookingCodeResponse,
  type PublicClassSessionsResponse,
  type RegisterPublicBookingResponse,
  type RegisterPublicClassBookingResponse,
} from '@pikslots/shared';
import type { PublicBookingPage } from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import { PublicBookingPageUseCaseFactory } from './factory/public.booking.page.usecases.factory';
import { mapPublicBookingPageError } from './errors/public.booking.page.errors.map';
import {
  CustomerCancelBookingDocs,
  CustomerFindBookingDocs,
  CustomerRequestBookingCodeDocs,
  CustomerRescheduleBookingDocs,
  GetPublicBookingPageDetailsDocs,
  GetPublicClassSessionsDocs,
  RegisterPublicBookingDocs,
  RegisterPublicClassBookingDocs,
} from './docs/public.booking.page.controller.docs';
import { RegisterPublicBookingDto } from './dto/register.public.booking.dto';
import { RegisterPublicClassBookingDto } from './dto/register.public.class.booking.dto';
import {
  CustomerCancelBookingDto,
  CustomerRequestBookingCodeDto,
  CustomerRescheduleBookingDto,
} from './dto/customer.manage.booking.dto';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../shared/s3/s3.service';
import { PublicBookingPageResponseMapper } from './mappers/public.booking.page.response.mapper';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

@ApiTags('PublicBookingPage')
@UseGuards(RateLimitGuard)
@Controller('')
export class PublicBookingPageController {
  constructor(
    private readonly publicBookingPageUseCaseFactory: PublicBookingPageUseCaseFactory,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  @Get(PUBLIC_BOOKING_PAGE_ENDPOINTS.GET_PUBLIC_BOOKING_PAGE_DETAILS)
  @GetPublicBookingPageDetailsDocs()
  async GetBookingPageDetails(
    @Res({ passthrough: true }) res: Response,
    @Param('businessSlug') businessSlug: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<PublicBookingPage>
  > {
    const result =
      await this.publicBookingPageUseCaseFactory.findBookingPageDetailsByBusinessUseCase.execute(
        businessSlug,
      );

    if (!result.ok) {
      const errorResponse = mapPublicBookingPageError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    const bookingPageDetails: PublicBookingPage =
      await PublicBookingPageResponseMapper.toBookingPageResponse(
        this.s3Service,
        result.value,
        this.configService.get('UMAMI_SCRIPT_HOSTS', { infer: true }),
      );

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse(bookingPageDetails, HttpStatus.OK);
  }

  @RegisterPublicBookingDocs()
  @Post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
  async registerPublicBooking(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: RegisterPublicBookingDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<RegisterPublicBookingResponse>
  > {
    const result =
      await this.publicBookingPageUseCaseFactory.registerPublicBookingUseCase.execute(
        {
          bookingStartTime: dto.bookingStartTime,
          bookingEndTime: dto.bookingEndTime,
          businessId: dto.businessId,
          serviceId: dto.serviceId,
          userId: dto.userId,
          contact: {
            firstName: dto.contact.firstName,
            lastName: dto.contact.lastName,
            email: dto.contact.email ?? null,
            phone: dto.contact.phone ?? null,
            address: dto.contact.address ?? null,
            customFields: dto.contact.customFields,
          },
          termsAccepted: dto.termsAccepted,
          payNow: dto.payNow,
        },
      );

    if (!result.ok) {
      const errorResponse = mapPublicBookingPageError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.CREATED);
    return new PikslotsBaseResponse<RegisterPublicBookingResponse>(
      {
        message: 'success',
        bookingId: result.value.booking.bookingId,
        payment: result.value.payment
          ? PaymentTransactionResponseMapper.checkout(
              result.value.payment.transaction,
              result.value.payment.confirmationToken,
            )
          : null,
      },
      HttpStatus.CREATED,
    );
  }

  @Get(PUBLIC_BOOKING_PAGE_ENDPOINTS.GET_PUBLIC_CLASS_SESSIONS)
  @GetPublicClassSessionsDocs()
  async getPublicClassSessions(
    @Res({ passthrough: true }) res: Response,
    @Param('businessSlug') businessSlug: string,
    @Param('classId', UuidParamPipe) classId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<PublicClassSessionsResponse>
  > {
    const result =
      await this.publicBookingPageUseCaseFactory.findPublicClassSessionsUseCase.execute(
        { businessSlug, classId },
      );

    if (!result.ok) {
      const errorResponse = mapPublicBookingPageError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    const data: PublicClassSessionsResponse = {
      class: await PublicBookingPageResponseMapper.signClassImages(
        this.s3Service,
        result.value.class,
      ),
      sessions: await Promise.all(
        result.value.sessions.map(async (session) => ({
          ...session,
          provider: {
            ...session.provider,
            avatarUrl: session.provider.avatarUrl
              ? await this.s3Service.getPresignedDownloadUrl(
                  session.provider.avatarUrl,
                )
              : null,
          },
        })),
      ),
    };

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse(data, HttpStatus.OK);
  }

  @RegisterPublicClassBookingDocs()
  @Post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER_CLASS)
  async registerPublicClassBooking(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: RegisterPublicClassBookingDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<RegisterPublicClassBookingResponse>
  > {
    const result =
      await this.publicBookingPageUseCaseFactory.registerPublicClassBookingUseCase.execute(
        {
          businessId: dto.businessId,
          classSessionId: dto.classSessionId,
          contact: {
            firstName: dto.contact.firstName,
            lastName: dto.contact.lastName,
            email: dto.contact.email ?? null,
            phone: dto.contact.phone ?? null,
            address: dto.contact.address ?? null,
            customFields: dto.contact.customFields,
          },
          termsAccepted: dto.termsAccepted,
          payNow: dto.payNow,
        },
      );

    if (!result.ok) {
      const errorResponse = mapPublicBookingPageError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.CREATED);
    return new PikslotsBaseResponse<RegisterPublicClassBookingResponse>(
      {
        message: 'success',
        bookingRef: result.value.bookingRef,
        sessionRef: result.value.session.sessionRef,
        payment: result.value.payment
          ? PaymentTransactionResponseMapper.checkout(
              result.value.payment.transaction,
              result.value.payment.confirmationToken,
            )
          : null,
      },
      HttpStatus.CREATED,
    );
  }

  // ── Customer "Manage booking" link ──────────────────────────────────────────
  // No session: these routes are public in SessionVerifcationMiddleware. The
  // token identifies the booking; changing it also needs the code emailed to
  // the customer.

  @CustomerFindBookingDocs()
  @Get(PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING)
  async customerFindBooking(
    @Res({ passthrough: true }) res: Response,
    @Param('token') token: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<CustomerManageBookingResponse>
  > {
    const result =
      await this.publicBookingPageUseCaseFactory.customerFindBookingUseCase.execute(
        { token },
      );

    if (!result.ok) {
      const errorResponse = mapPublicBookingPageError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<CustomerManageBookingResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @CustomerRequestBookingCodeDocs()
  @Post(PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_REQUEST_CODE)
  async customerRequestBookingCode(
    @Res({ passthrough: true }) res: Response,
    @Param('token') token: string,
    @Body() dto: CustomerRequestBookingCodeDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<CustomerRequestBookingCodeResponse>
  > {
    const result =
      await this.publicBookingPageUseCaseFactory.customerRequestBookingCodeUseCase.execute(
        { token, action: dto.action },
      );

    if (!result.ok) {
      const errorResponse = mapPublicBookingPageError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.ACCEPTED);
    return new PikslotsBaseResponse<CustomerRequestBookingCodeResponse>(
      result.value,
      HttpStatus.ACCEPTED,
    );
  }

  @CustomerCancelBookingDocs()
  @Post(PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_CANCEL)
  async customerCancelBooking(
    @Res({ passthrough: true }) res: Response,
    @Param('token') token: string,
    @Body() dto: CustomerCancelBookingDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<CustomerManageBookingChangedResponse>
  > {
    const result =
      await this.publicBookingPageUseCaseFactory.customerCancelBookingUseCase.execute(
        { token, code: dto.code },
      );

    if (!result.ok) {
      const errorResponse = mapPublicBookingPageError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<CustomerManageBookingChangedResponse>(
      PublicBookingPageResponseMapper.toCustomerManageBookingChanged(
        result.value,
        null,
      ),
      HttpStatus.OK,
    );
  }

  @CustomerRescheduleBookingDocs()
  @Post(PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_RESCHEDULE)
  async customerRescheduleBooking(
    @Res({ passthrough: true }) res: Response,
    @Param('token') token: string,
    @Body() dto: CustomerRescheduleBookingDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<CustomerManageBookingChangedResponse>
  > {
    const result =
      await this.publicBookingPageUseCaseFactory.customerRescheduleBookingUseCase.execute(
        {
          token,
          code: dto.code,
          bookingStartTime: dto.bookingStartTime,
        },
      );

    if (!result.ok) {
      const errorResponse = mapPublicBookingPageError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<CustomerManageBookingChangedResponse>(
      PublicBookingPageResponseMapper.toCustomerManageBookingChanged(
        result.value.booking,
        result.value.token,
      ),
      HttpStatus.OK,
    );
  }
}
