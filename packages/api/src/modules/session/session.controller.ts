import {
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  DeleteSessionResponse,
  GetSessionResponse,
  SESSION_ENDPOINTS,
  SESSION_EXPIRED_MESSAGE,
} from '@pikslots/shared';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import { RolesGuard } from '../../shared/security/guards/roles.guard';
import { Roles } from '../../shared/security/guards/roles.decorator';
import {
  DeleteSessionDocs,
  GetCurrentSessionDocs,
  GetSessionDocs,
} from './docs/session.controller.docs';
import { SessionUsecasesFactory } from './factory/session.usecases.factory';
import { mapSessionError } from './errors/session.error.map';
import { SecurityContext } from '../../shared/security/context/security.context';
import { SessionResponseMapper } from '../../shared/security/session.response.mapper';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

@ApiTags('Sessions')
@Controller('')
export class SessionController {
  constructor(
    private readonly sessionUsecasesFactory: SessionUsecasesFactory,
    private readonly securityContext: SecurityContext,
  ) {}

  @GetCurrentSessionDocs()
  @Get(SESSION_ENDPOINTS.ME)
  async findCurrent(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<GetSessionResponse>
  > {
    const jidCookie: unknown = req.cookies?.jid;
    const sessionToken = typeof jidCookie === 'string' ? jidCookie : undefined;

    if (!sessionToken) {
      res.status(HttpStatus.UNAUTHORIZED);
      return new PikslotsBaseErrorResponse(
        SESSION_EXPIRED_MESSAGE,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const result =
      await this.sessionUsecasesFactory.getCurrentSessionUsecase.execute(
        sessionToken,
      );

    if (!result.ok) {
      if (result.error.kind === 'session_not_found') {
        res.status(HttpStatus.UNAUTHORIZED);
        return new PikslotsBaseErrorResponse(
          SESSION_EXPIRED_MESSAGE,
          HttpStatus.UNAUTHORIZED,
        );
      }

      const errorResponse = mapSessionError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<GetSessionResponse>(
      SessionResponseMapper.toResponse(
        result.value,
        this.securityContext.sessionId,
      ),
      HttpStatus.OK,
    );
  }

  @GetSessionDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(SESSION_ENDPOINTS.FIND)
  async findById(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) id: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<GetSessionResponse>
  > {
    const result =
      await this.sessionUsecasesFactory.getSessionUsecase.execute(id);

    if (!result.ok) {
      const errorResponse = mapSessionError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<GetSessionResponse>(
      SessionResponseMapper.toResponse(
        result.value,
        this.securityContext.sessionId,
      ),
      HttpStatus.OK,
    );
  }

  @DeleteSessionDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Delete(SESSION_ENDPOINTS.DELETE)
  async delete(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) id: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<DeleteSessionResponse>
  > {
    const result =
      await this.sessionUsecasesFactory.deleteSessionUsecase.execute(id);

    if (!result.ok) {
      const errorResponse = mapSessionError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<DeleteSessionResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }
}
