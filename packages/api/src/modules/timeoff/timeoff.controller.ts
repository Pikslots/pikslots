import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  SaveTimeoffDocs,
  FindTimeoffByIdDocs,
  FindAllTimeoffsByUserDocs,
  EditTimeoffDocs,
  DeleteTimeoffDocs,
} from './docs/timeoff.controller.docs';
import {
  RegisterTimeoffResponse,
  EditTimeoffResponse,
  TIMEOFF_ENDPOINTS,
  FindTimeoffByIdResponse,
  FindAllTimeoffByUserResponse,
  DeleteTimeoffResponse,
} from '@pikslots/shared';
import { RolesGuard } from '../../shared/security/guards/roles.guard';
import { Roles } from '../../shared/security/guards/roles.decorator';
import type { Response } from 'express';
import { RegisterTimeoffDto } from './dto/register.timeoff.dto';
import { EditTimeoffDto } from './dto/edit.timeoff.dto';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import { TimeoffUsecasesFactory } from './factory/timeoff.usecases.factory';
import { mapTimeoffError } from './errors/timeoff.error.map';
import { AuditLog } from '../../shared/audit-log/audit.log.decorator';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { PIKSLOT_EVENTS } from '../../shared/queue/jobs/pikslot.events';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

@Controller('')
@UseInterceptors(AuditLogInterceptor)
export class TimeOffController {
  constructor(private readonly timeoffUseCaseFactory: TimeoffUsecasesFactory) {}

  @SaveTimeoffDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @AuditLog<RegisterTimeoffDto, RegisterTimeoffResponse>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.TIMEOFF_CREATED,
    description: ({ body }) => `Timeoff '${body.title}' was created`,
    entityType: 'timeoff',
    entityId: ({ data }) => data.id,
    businessId: ({ body }) => body.businessId,
  })
  @Post(TIMEOFF_ENDPOINTS.REGISTER)
  async register(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: RegisterTimeoffDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<RegisterTimeoffResponse>
  > {
    const result =
      await this.timeoffUseCaseFactory.registerTimeoffUsecase.execute({
        title: dto.title,
        userId: dto.userId,
        businessId: dto.businessId,
        startDateTime: dto.startDateTime,
        endDateTime: dto.endDateTime,
        allDay: dto.allDay,
        timeZone: dto.timeZone,
        recurrence: dto.recurrence,
      });

    if (!result.ok) {
      const errorResponse = mapTimeoffError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.CREATED);
    return new PikslotsBaseResponse<RegisterTimeoffResponse>(
      { message: 'success', id: result.value.id },
      HttpStatus.CREATED,
    );
  }

  @FindTimeoffByIdDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(TIMEOFF_ENDPOINTS.FIND)
  async findById(
    @Res({ passthrough: true }) res: Response,
    @Param('findById', UuidParamPipe) id: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<FindTimeoffByIdResponse>
  > {
    const result =
      await this.timeoffUseCaseFactory.findTImeoffUsecase.execute(id);

    if (!result.ok) {
      const errorResponse = mapTimeoffError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    const value = result.value;
    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindTimeoffByIdResponse>(
      {
        id: value.id,
        title: value.title,
        userId: value.userId,
        businessId: value.businessId,
        startDateTime: value.startDateTime,
        endDateTime: value.endDateTime,
        allDay: value.allDay,
        timeZone: value.timeZone,
        recurrence: value.recurrence,
        createdAt: value.createdAt,
        createdBy: value.createdBy,
        updatedAt: value.updatedAt,
        updatedBy: value.updatedBy,
        deletedAt: value.deletedAt,
        deletedBy: value.deletedBy,
        isDeleted: value.isDeleted,
      },
      HttpStatus.OK,
    );
  }

  @FindAllTimeoffsByUserDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(TIMEOFF_ENDPOINTS.FINDALL)
  async findAll(
    @Res({ passthrough: true }) res: Response,
    @Param('userId', UuidParamPipe) userId: string,
    @Param('businessId', UuidParamPipe) businessId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<FindAllTimeoffByUserResponse>
  > {
    const result =
      await this.timeoffUseCaseFactory.findAllTimeoffUsecase.execute({
        userId,
        businessId,
      });

    if (!result.ok) {
      const errorResponse = mapTimeoffError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindAllTimeoffByUserResponse>(
      result.value?.map((value) => ({
        id: value.id,
        title: value.title,
        userId: value.userId,
        businessId: value.businessId,
        startDateTime: value.startDateTime,
        endDateTime: value.endDateTime,
        allDay: value.allDay,
        timeZone: value.timeZone,
        recurrence: value.recurrence,
        createdAt: value.createdAt,
        createdBy: value.createdBy,
        updatedAt: value.updatedAt,
        updatedBy: value.updatedBy,
        deletedAt: value.deletedAt,
        deletedBy: value.deletedBy,
        isDeleted: value.isDeleted,
      })) ?? [],
      HttpStatus.OK,
    );
  }

  @EditTimeoffDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @AuditLog<EditTimeoffDto>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.TIMEOFF_UPDATED,
    description: ({ body }) => `Timeoff '${body.title}' was updated`,
    entityType: 'timeoff',
    entityId: ({ params }) => params.id,
    businessId: ({ body }) => body.businessId,
  })
  @Patch(TIMEOFF_ENDPOINTS.UPDATE)
  async update(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) id: string,
    @Body() dto: EditTimeoffDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<EditTimeoffResponse>
  > {
    const result = await this.timeoffUseCaseFactory.editTimeoffUsecase.execute({
      id,
      title: dto.title,
      userId: dto.userId,
      businessId: dto.businessId,
      startDateTime: dto.startDateTime,
      endDateTime: dto.endDateTime,
      allDay: dto.allDay,
      timeZone: dto.timeZone,
      recurrence: dto.recurrence,
    });

    if (!result.ok) {
      const errorResponse = mapTimeoffError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse({ message: 'success' }, HttpStatus.OK);
  }

  @DeleteTimeoffDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.TIMEOFF_DELETED,
    description: 'Timeoff was deleted',
    entityType: 'timeoff',
    entityId: ({ params }) => params.id,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Delete(TIMEOFF_ENDPOINTS.DELETE)
  async delete(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) id: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<DeleteTimeoffResponse>
  > {
    const result =
      await this.timeoffUseCaseFactory.deleteTimeoffUsecase.execute(id);

    if (!result.ok) {
      const errorResponse = mapTimeoffError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse({ message: 'success' }, HttpStatus.OK);
  }
}
