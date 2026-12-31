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
import { CLASS_SESSION_ENDPOINTS } from '@pikslots/shared';
import type {
  DeleteClassSessionResponse,
  EditClassSessionResponse,
  FindClassSessionByIdResponse,
  FindClassSessionsByBusinessResponse,
  FindClassSessionsByCustomerResponse,
  RegisterClassSessionResponse,
} from '@pikslots/shared';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import { SecurityContext } from '../../shared/security/context/security.context';
import { RolesGuard } from '../../shared/security/guards/roles.guard';
import { Roles } from '../../shared/security/guards/roles.decorator';
import { AuditLog } from '../../shared/audit-log/audit.log.decorator';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { PIKSLOT_EVENTS } from '../../shared/queue/jobs/pikslot.events';
import { ClassSessionUseCasesFactory } from './factory/class.session.usecases.factory';
import { mapClassSessionError } from './errors/class.session.errors.map';
import { RegisterClassSessionDto } from './dto/register.class.session.dto';
import { EditClassSessionDto } from './dto/edit.class.session.dto';
import { FindClassSessionsByBusinessDto } from './dto/find.class.sessions.by.business.dto';
import {
  toClassSessionGuestResponse,
  toClassSessionResponse,
} from './mappers/class.session.response.mapper';
import {
  DeleteClassSessionDocs,
  EditClassSessionDocs,
  FindClassSessionByIdDocs,
  FindClassSessionsByBusinessDocs,
  FindClassSessionsByCustomerDocs,
  RegisterClassSessionDocs,
} from './docs/class.session.controller.docs';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

@ApiTags('Class Sessions')
@Controller('')
@UseInterceptors(AuditLogInterceptor)
export class ClassSessionController {
  constructor(
    private readonly classSessionUseCasesFactory: ClassSessionUseCasesFactory,
    private readonly securityContext: SecurityContext,
  ) {}

  @RegisterClassSessionDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @AuditLog<RegisterClassSessionDto, RegisterClassSessionResponse>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.CLASS_SESSION_CREATED,
    description: ({ data }) => `Class session ${data.sessionRef} was created`,
    entityType: 'class_session',
    entityId: ({ data }) => data.id,
    businessId: ({ body }) => body.businessId,
  })
  @Post(CLASS_SESSION_ENDPOINTS.REGISTER)
  async registerClassSession(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: RegisterClassSessionDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<RegisterClassSessionResponse>
  > {
    const result =
      await this.classSessionUseCasesFactory.registerClassSessionUseCase.execute(
        {
          businessId: dto.businessId,
          classId: dto.classId,
          userId: dto.userId,
          startTime: dto.startTime,
          endTime: dto.endTime,
          cost: dto.cost,
          durationInMins: dto.durationInMins,
          seats: dto.seats,
          customerIds: dto.customerIds,
          label: dto.label,
          notes: dto.notes,
          videoLink: dto.videoLink,
          createdBy: this.securityContext.userId,
        },
      );

    if (!result.ok) {
      const errorResponse = mapClassSessionError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.CREATED);
    return new PikslotsBaseResponse<RegisterClassSessionResponse>(
      {
        message: 'success',
        id: result.value.id,
        sessionRef: result.value.sessionRef,
      },
      HttpStatus.CREATED,
    );
  }

  @FindClassSessionsByBusinessDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(CLASS_SESSION_ENDPOINTS.FIND_ALL_BY_BUSINESS)
  async findClassSessionsByBusiness(
    @Res({ passthrough: true }) res: Response,
    @Param('businessId', UuidParamPipe) businessId: string,
    @Query() query: FindClassSessionsByBusinessDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<FindClassSessionsByBusinessResponse>
  > {
    const result =
      await this.classSessionUseCasesFactory.findClassSessionsByBusinessUseCase.execute(
        {
          businessId,
          startDateTime: query.startDateTime,
          endDateTime: query.endDateTime,
          userId: query.userId,
        },
      );

    if (!result.ok) {
      const errorResponse = mapClassSessionError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindClassSessionsByBusinessResponse>(
      result.value.map(toClassSessionResponse),
      HttpStatus.OK,
    );
  }

  @FindClassSessionsByCustomerDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(CLASS_SESSION_ENDPOINTS.FIND_ALL_BY_BUSINESS_FOR_CUSTOMER)
  async findClassSessionsByCustomer(
    @Res({ passthrough: true }) res: Response,
    @Param('businessId', UuidParamPipe) businessId: string,
    @Param('customerId', UuidParamPipe) customerId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<FindClassSessionsByCustomerResponse>
  > {
    const result =
      await this.classSessionUseCasesFactory.findClassSessionsByCustomerUseCase.execute(
        businessId,
        customerId,
      );

    if (!result.ok) {
      const errorResponse = mapClassSessionError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindClassSessionsByCustomerResponse>(
      result.value.map(toClassSessionResponse),
      HttpStatus.OK,
    );
  }

  @FindClassSessionByIdDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(CLASS_SESSION_ENDPOINTS.FIND_BY_ID)
  async findClassSessionById(
    @Res({ passthrough: true }) res: Response,
    @Param('classSessionId', UuidParamPipe) classSessionId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<FindClassSessionByIdResponse>
  > {
    const result =
      await this.classSessionUseCasesFactory.findClassSessionByIdUseCase.execute(
        classSessionId,
      );

    if (!result.ok) {
      const errorResponse = mapClassSessionError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindClassSessionByIdResponse>(
      {
        ...toClassSessionResponse(result.value.session),
        guests: result.value.guests.map(toClassSessionGuestResponse),
      },
      HttpStatus.OK,
    );
  }

  @EditClassSessionDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.CLASS_SESSION_UPDATED,
    description: 'Class session was updated',
    entityType: 'class_session',
    entityId: ({ params }) => params.classSessionId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Patch(CLASS_SESSION_ENDPOINTS.EDIT)
  async editClassSession(
    @Res({ passthrough: true }) res: Response,
    @Param('classSessionId', UuidParamPipe) classSessionId: string,
    @Body() dto: EditClassSessionDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<EditClassSessionResponse>
  > {
    const result =
      await this.classSessionUseCasesFactory.editClassSessionUseCase.execute({
        id: classSessionId,
        userId: dto.userId,
        startTime: dto.startTime,
        endTime: dto.endTime,
        cost: dto.cost,
        durationInMins: dto.durationInMins,
        seats: dto.seats,
        customerIds: dto.customerIds,
        label: dto.label,
        notes: dto.notes,
        videoLink: dto.videoLink,
        updatedBy: this.securityContext.userId,
      });

    if (!result.ok) {
      const errorResponse = mapClassSessionError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<EditClassSessionResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @DeleteClassSessionDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.CLASS_SESSION_DELETED,
    description: 'Class session was deleted',
    entityType: 'class_session',
    entityId: ({ params }) => params.classSessionId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Delete(CLASS_SESSION_ENDPOINTS.DELETE)
  async deleteClassSession(
    @Res({ passthrough: true }) res: Response,
    @Param('classSessionId', UuidParamPipe) classSessionId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<DeleteClassSessionResponse>
  > {
    const result =
      await this.classSessionUseCasesFactory.deleteClassSessionUseCase.execute({
        id: classSessionId,
        deletedBy: this.securityContext.userId,
      });

    if (!result.ok) {
      const errorResponse = mapClassSessionError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<DeleteClassSessionResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }
}
