import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import { SecurityContext } from '../../shared/security/context/security.context';
import { RolesGuard } from '../../shared/security/guards/roles.guard';
import { Roles } from '../../shared/security/guards/roles.decorator';
import { mapBookingError } from './errors/booking.errors.map';
import { AuditLog } from '../../shared/audit-log/audit.log.decorator';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { PIKSLOT_EVENTS } from '../../shared/queue/jobs/pikslot.events';
import { BOOKING_ENDPOINTS } from '@pikslots/shared';
import type {
  DeleteBookingResponse,
  EditBookingResponse,
  FindAllBookingsByBusinessForCustomerResponse,
  FindAllBookingsByBusinessForUserResponse,
  FindBookingByIdResponse,
  RegisterBookingResponse,
} from '@pikslots/shared';
import {
  DeleteBookingDocs,
  EditBookingDocs,
  FindAllBookingsByBusinessForCustomerDocs,
  FindAllBookingsByBusinessForUserDocs,
  FindBookingByIdDocs,
  RegisterBookingDocs,
} from './docs/booking.controller.docs';
import { BookingUseCasesFactory } from './factory/booking.usecases.factory';
import { RegisterBookingDto } from './dto/register.booking.dto';
import { EditBookingDto } from './dto/edit.booking.dto';
import { FindAllBookingsByBusinessForUserDto } from './dto/find.all.bookings.by.business.for.user.dto';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';
import { toBookingCancellationResponse } from './mappers/booking.cancellation.response.mapper';

@ApiTags('Bookings')
@Controller('')
@UseInterceptors(AuditLogInterceptor)
export class BookingController {
  constructor(
    private readonly bookingUseCasesFactory: BookingUseCasesFactory,
    private readonly securityContext: SecurityContext,
  ) {}

  @RegisterBookingDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @AuditLog<RegisterBookingDto, RegisterBookingResponse>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.BOOKING_CREATED,
    description: ({ data }) => `Booking ${data.bookingId} was created`,
    entityType: 'booking',
    entityId: ({ data }) => data.id,
    businessId: ({ body }) => body.businessId,
  })
  @Post(BOOKING_ENDPOINTS.REGISTER)
  async registerBooking(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: RegisterBookingDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<RegisterBookingResponse>
  > {
    const result =
      await this.bookingUseCasesFactory.registerBookingUseCase.execute({
        bookingStartTime: dto.bookingStartTime,
        bookingEndTime: dto.bookingEndTime,
        businessId: dto.businessId,
        serviceId: dto.serviceId,
        userId: dto.userId,
        customerId: dto.customerId,
        serviceSnapshot: dto.serviceSnapshot,
        createdBy: this.securityContext.userId,
        status: dto.status,
        notes: dto.notes,
        ignoreAvailability: dto.ignoreAvailability,
      });

    if (!result.ok) {
      const errorResponse = mapBookingError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.CREATED);
    return new PikslotsBaseResponse<RegisterBookingResponse>(
      {
        message: 'success',
        id: result.value.id,
        bookingId: result.value.bookingId,
      },
      HttpStatus.CREATED,
    );
  }

  @FindAllBookingsByBusinessForUserDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(BOOKING_ENDPOINTS.FIND_ALL_BY_BUSINESS_FOR_USER)
  async findAllBookingsByBusinessForUser(
    @Res({ passthrough: true }) res: Response,
    @Param('businessId', UuidParamPipe) businessId: string,
    @Param('userId', UuidParamPipe) userId: string,
    @Query() query: FindAllBookingsByBusinessForUserDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<FindAllBookingsByBusinessForUserResponse>
  > {
    const result =
      await this.bookingUseCasesFactory.findAllBookingsByBusinessUseCase.execute(
        businessId,
        userId,
        query.startDateTime,
        query.endDateTime,
        query.timezone,
      );

    if (!result.ok) {
      const errorResponse = mapBookingError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindAllBookingsByBusinessForUserResponse>(
      result.value
        .filter(
          (b) =>
            !query.paymentStatus || b.paymentStatus === query.paymentStatus,
        )
        .map((b) => ({
          id: b.id,
          bookingId: b.bookingId,
          bookingStartTime: b.bookingStartTime,
          bookingEndTime: b.bookingEndTime,
          userId: b.userId,
          serviceSnapshot: b.serviceSnapshot,
          serviceId: b.serviceId,
          customerId: b.customerId,
          status: b.status,
          notes: b.notes,
          customFieldAnswers: [...b.customFieldAnswers],
          paymentStatus: b.paymentStatus ?? null,
          cancellation: toBookingCancellationResponse(b),
        })),
      HttpStatus.OK,
    );
  }

  @FindAllBookingsByBusinessForCustomerDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(BOOKING_ENDPOINTS.FIND_ALL_BY_BUSINESS_FOR_CUSTOMER)
  async findAllBookingsByBusinessForCustomer(
    @Res({ passthrough: true }) res: Response,
    @Param('businessId', UuidParamPipe) businessId: string,
    @Param('customerId', UuidParamPipe) customerId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<FindAllBookingsByBusinessForCustomerResponse>
  > {
    const result =
      await this.bookingUseCasesFactory.findBookingsByCustomerUseCase.execute(
        businessId,
        customerId,
      );

    if (!result.ok) {
      const errorResponse = mapBookingError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindAllBookingsByBusinessForCustomerResponse>(
      result.value.map((b) => ({
        id: b.id,
        bookingId: b.bookingId,
        bookingStartTime: b.bookingStartTime,
        bookingEndTime: b.bookingEndTime,
        userId: b.userId,
        serviceSnapshot: b.serviceSnapshot,
        serviceId: b.serviceId,
        customerId: b.customerId,
        status: b.status,
        notes: b.notes,
        customFieldAnswers: [...b.customFieldAnswers],
        paymentStatus: b.paymentStatus ?? null,
        cancellation: toBookingCancellationResponse(b),
      })),
      HttpStatus.OK,
    );
  }

  @FindBookingByIdDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(BOOKING_ENDPOINTS.FIND_BY_ID)
  async findBookingById(
    @Res({ passthrough: true }) res: Response,
    @Param('bookingId', UuidParamPipe) bookingId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<FindBookingByIdResponse>
  > {
    const result =
      await this.bookingUseCasesFactory.findBookingByIdUseCase.execute({
        bookingId,
      });

    if (!result.ok) {
      const errorResponse = mapBookingError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    const b = result.value;
    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindBookingByIdResponse>(
      {
        id: b.id,
        bookingId: b.bookingId,
        bookingStartTime: b.bookingStartTime,
        bookingEndTime: b.bookingEndTime,
        businessId: b.businessId,
        serviceSnapshot: b.serviceSnapshot,
        serviceId: b.serviceId,
        customerId: b.customerId,
        userId: b.userId,
        status: b.status,
        notes: b.notes,
        customFieldAnswers: [...b.customFieldAnswers],
        paymentStatus: b.paymentStatus ?? null,
        cancellation: toBookingCancellationResponse(b),
        createdAt: b.createdAt.toISOString(),
        createdBy: b.createdBy,
        updatedAt: b.updatedAt.toISOString(),
        updatedBy: b.updatedBy,
        deletedAt: b.deletedAt ? b.deletedAt.toISOString() : null,
        deletedBy: b.deletedBy,
        isDeleted: b.isDeleted,
      },
      HttpStatus.OK,
    );
  }

  @EditBookingDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.BOOKING_UPDATED,
    description: 'Booking was updated',
    entityType: 'booking',
    entityId: ({ params }) => params.bookingId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Patch(BOOKING_ENDPOINTS.EDIT)
  async editBooking(
    @Res({ passthrough: true }) res: Response,
    @Param('bookingId', UuidParamPipe) bookingId: string,
    @Body() dto: EditBookingDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<EditBookingResponse>
  > {
    const result = await this.bookingUseCasesFactory.editBookingUseCase.execute(
      {
        bookingId,
        bookingStartTime: dto.bookingStartTime,
        bookingEndTime: dto.bookingEndTime,
        serviceId: dto.serviceId,
        customerId: dto.customerId,
        userId: dto.userId,
        updatedBy: this.securityContext.userId,
        status: dto.status,
        notes: dto.notes,
        notifyCustomer: dto.notifyCustomer,
        ignoreAvailability: dto.ignoreAvailability,
        cost: dto.cost,
        durationInMins: dto.durationInMins,
      },
    );

    if (!result.ok) {
      const errorResponse = mapBookingError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<EditBookingResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @DeleteBookingDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.BOOKING_DELETED,
    description: 'Booking was cancelled',
    entityType: 'booking',
    entityId: ({ params }) => params.bookingId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Delete(BOOKING_ENDPOINTS.DELETE)
  async deleteBooking(
    @Res({ passthrough: true }) res: Response,
    @Param('bookingId', UuidParamPipe) bookingId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<DeleteBookingResponse>
  > {
    const result =
      await this.bookingUseCasesFactory.deleteBookingUseCase.execute({
        id: bookingId,
        deletedBy: this.securityContext.userId,
      });

    if (!result.ok) {
      const errorResponse = mapBookingError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<DeleteBookingResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }
}
