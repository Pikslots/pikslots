import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Post,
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
import { SERVICE_USER_ASSIGNMENT_ENDPOINTS } from '@pikslots/shared';
import { mapServiceUserAssignmentError } from './errors/service.user.assignment.errors.map';
import { AuditLog } from '../../shared/audit-log/audit.log.decorator';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { PIKSLOT_EVENTS } from '../../shared/queue/jobs/pikslot.events';

import {
  AssignUserToServiceDocs,
  RemoveUserFromServiceDocs,
  FindUsersByServiceDocs,
  FindServicesByUserDocs,
} from './docs/service.user.assignment.controller.docs';
import { AssignUserToServiceDto } from './dto/assign.user.to.service.dto';
import { ServiceUserAssignmentUseCasesFactory } from './factory/service.user.assignment.usecases.factory';
import type {
  UserNameResponse,
  ServiceTitleResponse,
  ServiceUserAssignmentResponse,
} from '@pikslots/shared';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

@ApiTags('Service User Assignments')
@Controller('')
@UseInterceptors(AuditLogInterceptor)
export class ServiceUserAssignmentController {
  constructor(
    private readonly useCasesFactory: ServiceUserAssignmentUseCasesFactory,
    private readonly securityContext: SecurityContext,
  ) {}

  @AssignUserToServiceDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog<AssignUserToServiceDto, ServiceUserAssignmentResponse>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.SERVICE_USER_ASSIGNED,
    description: ({ data }) =>
      `User '${data.userId}' was assigned to service '${data.serviceId}'`,
    entityType: 'service_user_assignment',
    entityId: ({ data }) => data.id,
    businessId: ({ data }) => data.businessId,
  })
  @Post(SERVICE_USER_ASSIGNMENT_ENDPOINTS.ASSIGN_USER)
  async assignUserToService(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: AssignUserToServiceDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<ServiceUserAssignmentResponse>
  > {
    const result =
      await this.useCasesFactory.assignUserToServiceUseCase.execute({
        serviceId: dto.serviceId,
        userId: dto.userId,
        businessId: dto.businessId,
        createdBy: this.securityContext.userId,
      });

    if (!result.ok) {
      const errorResponse = mapServiceUserAssignmentError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    const a = result.value;
    res.status(HttpStatus.CREATED);

    return new PikslotsBaseResponse<ServiceUserAssignmentResponse>(
      {
        id: a.id,
        serviceId: a.serviceId,
        userId: a.userId,
        businessId: a.businessId,
      },
      HttpStatus.CREATED,
    );
  }

  @RemoveUserFromServiceDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.SERVICE_USER_UNASSIGNED,
    description: ({ params }) =>
      `User '${params.userId}' was removed from service '${params.serviceId}'`,
    entityType: 'service_user_assignment',
    entityId: ({ params }) => params.serviceId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Delete(SERVICE_USER_ASSIGNMENT_ENDPOINTS.REMOVE_USER)
  async removeUserFromService(
    @Res({ passthrough: true }) res: Response,
    @Param('serviceId', UuidParamPipe) serviceId: string,
    @Param('userId', UuidParamPipe) userId: string,
  ): Promise<PikslotsBaseErrorResponse | PikslotsBaseResponse<void>> {
    const result =
      await this.useCasesFactory.removeUserFromServiceUseCase.execute({
        serviceId,
        userId,
        deletedBy: this.securityContext.userId,
      });

    if (!result.ok) {
      const errorResponse = mapServiceUserAssignmentError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<void>(undefined, HttpStatus.OK);
  }

  @FindUsersByServiceDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Standard', 'Enhanced')
  @Get(SERVICE_USER_ASSIGNMENT_ENDPOINTS.FIND_BY_SERVICE)
  async findUsersByService(
    @Res({ passthrough: true }) res: Response,
    @Param('serviceId', UuidParamPipe) serviceId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<UserNameResponse[]>
  > {
    const result =
      await this.useCasesFactory.findUsersByServiceUseCase.execute(serviceId);

    if (!result.ok) {
      const errorResponse = mapServiceUserAssignmentError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<UserNameResponse[]>(
      result.value.map((u) => ({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
      })),
      HttpStatus.OK,
    );
  }

  @FindServicesByUserDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(SERVICE_USER_ASSIGNMENT_ENDPOINTS.FIND_SERVICES_BY_USER)
  async findServicesByUser(
    @Res({ passthrough: true }) res: Response,
    @Param('userId', UuidParamPipe) userId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<ServiceTitleResponse[]>
  > {
    const result =
      await this.useCasesFactory.findServicesByUserUseCase.execute(userId);

    if (!result.ok) {
      const errorResponse = mapServiceUserAssignmentError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<ServiceTitleResponse[]>(
      result.value.map((s) => ({
        id: s.id,
        title: s.title,
        durationInMins: s.durationInMins,
        bufferTimeInMins: s.bufferTimeInMins,
        cost: s.cost,
        colorCode: s.colorCode,
      })),
      HttpStatus.OK,
    );
  }
}
