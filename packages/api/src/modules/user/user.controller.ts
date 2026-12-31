import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  HttpCode,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  AuthRateLimit,
  InviteResendRateLimit,
  LoginRateLimit,
} from '../../shared/rate-limit/rate.limit.decorators';
import { RateLimitGuard } from '../../shared/rate-limit/rate.limit.guard';
import type { Request, Response } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { PIKSLOT_EVENTS } from '../../shared/queue/jobs/pikslot.events';
import { AuditLog } from '../../shared/audit-log/audit.log.decorator';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { mapUserError } from './errors/user.errors.map';
import {
  SESSION_ENDPOINTS,
  SESSION_EXPIRED_MESSAGE,
  USER_ENDPOINTS,
} from '@pikslots/shared';
import { LoginUserDto } from './dto/login.user.dto';
import { InviteUserDto } from './dto/invite.user.dto';
import { UserUsecasesFactory } from './factory/user.usecases.factory';
import {
  GetAllBusinessOwnersDocs,
  GetBusinessUsersDocs,
  GetUsersByRoleDocs,
  GetUserProfileDocs,
  InviteUserDocs,
  LoginUserDocs,
  LogoutUserDocs,
  UpdateUserWorkingHoursDocs,
  GetFreeSlotsForUserDocs,
  UpdateUserAvatarDocs,
  UpdateUserProfileDocs,
  SwitchBusinessDocs,
  ForgotPasswordDocs,
  VerifyPasswordResetOtpDocs,
  ResetPasswordDocs,
  ChangePasswordDocs,
  UpdateNotificationPreferencesDocs,
  UpdateAppointmentRemindersDocs,
  BanUserDocs,
  UnbanUserDocs,
  DeleteUserDocs,
  GetSessionsByUserIdDocs,
} from './docs/user.controller.docs';
import { GetUsersByRoleDto } from './dto/get.users.by.role.dto';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import type {
  AcceptInviteResponse,
  GetAvailableDatesForBookingResponse,
  GetFreeSlotsForUserResponse,
  InviteUserResponse,
  LoginUserResponse,
  LogoutUserResponse,
  RequestInviteOtpResponse,
  ResendInviteResponse,
  UpdateUserAvatarResponse,
  UpdateUserProfileResponse,
  UpdateUserWorkingHoursResponse,
  UserSummary,
  GetSessionResponse,
  GetSessionsByUserIdResponse,
  ForgotPasswordResponse,
  VerifyPasswordResetOtpResponse,
  ResetPasswordResponse,
  ChangePasswordResponse,
  UpdateNotificationPreferencesResponse,
  UpdateAppointmentRemindersResponse,
  BanUserResponse,
  UnbanUserResponse,
  DeleteUserResponse,
} from '@pikslots/shared';
import { UserResponseMapper } from './mappers/user.response.mapper';
import { UpdateUserWorkingHoursDto } from './dto/update.user.working.hours.dto';
import { UpdateUserAvatarDto } from './dto/update.user.avatar.dto';
import { UpdateUserProfileDto } from './dto/update.user.profile.dto';
import { UpdateNotificationPreferencesDto } from './dto/update.notification.preferences.dto';
import { UpdateAppointmentRemindersDto } from './dto/update.appointment.reminders.dto';
import { BanUserDto } from './dto/ban.user.dto';
import { RequestInviteOtpDto } from './dto/request.invite.otp.dto';
import { AcceptInviteDto } from './dto/accept.invite.dto';
import { ForgotPasswordDto } from './dto/forgot.password.dto';
import { VerifyPasswordResetOtpDto } from './dto/verify.password.reset.otp.dto';
import { ResetPasswordDto } from './dto/reset.password.dto';
import { ChangePasswordDto } from './dto/change.password.dto';
import { GetFreeSlotsForUserDto } from './dto/get.free.slots.for.user.dto';
import { SecurityContext } from '../../shared/security/context/security.context';
import { JwtInviteService } from '../../shared/security/jwt/jwt.invite.service';
import { ConfigService } from '@nestjs/config';
import { Env } from '../../shared/config/env';
import { RolesGuard } from '../../shared/security/guards/roles.guard';
import { Roles } from '../../shared/security/guards/roles.decorator';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../shared/s3/s3.service';
import { GetAvailableDatesDto } from './dto/get.available.dates.for.booking.dto';
import { SwitchBusinessDto } from './dto/switch.business.dto';
import { jidCookieOptions } from '../../shared/security/session.constants';
import { SessionResponseMapper } from '../../shared/security/session.response.mapper';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

@ApiTags('Users')
@Controller('')
@UseInterceptors(AuditLogInterceptor)
export class UserController {
  constructor(
    private readonly userUseCaseFactory: UserUsecasesFactory,
    private readonly configService: ConfigService<Env, true>,
    private readonly securityContext: SecurityContext,
    private readonly jwtInviteService: JwtInviteService,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
  ) {}

  @GetAllBusinessOwnersDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner')
  @Get(USER_ENDPOINTS.BUSINESS_OWNERS)
  async getAllBusinessOwners(
    @Res({ passthrough: true }) res: Response,
  ): Promise<PikslotsBaseErrorResponse | PikslotsBaseResponse<UserSummary[]>> {
    const result =
      await this.userUseCaseFactory.getAllUsersByRoleUseCase.execute(
        this.securityContext.role,
        'Business Owner',
        this.securityContext.businessId,
      );

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse(
      await Promise.all(
        result.value.map((u) =>
          UserResponseMapper.toUserSummary(
            u,
            this.s3Service,
            this.jwtInviteService,
          ),
        ),
      ),
      HttpStatus.OK,
    );
  }

  @GetUsersByRoleDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @Get(USER_ENDPOINTS.BY_ROLE)
  async getUsersByRole(
    @Query() query: GetUsersByRoleDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PikslotsBaseErrorResponse | PikslotsBaseResponse<UserSummary[]>> {
    const result =
      await this.userUseCaseFactory.getAllUsersByRoleUseCase.execute(
        this.securityContext.role,
        query.role,
        this.securityContext.businessId,
      );

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse(
      await Promise.all(
        result.value.map((u) =>
          UserResponseMapper.toUserSummary(
            u,
            this.s3Service,
            this.jwtInviteService,
          ),
        ),
      ),
      HttpStatus.OK,
    );
  }

  @GetBusinessUsersDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Standard', 'Enhanced')
  @Get(USER_ENDPOINTS.BUSINESS_USERS)
  async getBusinessUsers(
    @Param('businessId', UuidParamPipe) businessId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PikslotsBaseErrorResponse | PikslotsBaseResponse<UserSummary[]>> {
    const result =
      await this.userUseCaseFactory.findAllUsersInsideBusinessUseCase.execute(
        businessId,
      );

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse(
      await Promise.all(
        result.value.map((u) =>
          UserResponseMapper.toUserSummary(
            u,
            this.s3Service,
            this.jwtInviteService,
          ),
        ),
      ),
      HttpStatus.OK,
    );
  }

  @GetUserProfileDocs()
  @Get(USER_ENDPOINTS.ME)
  async getUserProfile(
    @Res({ passthrough: true }) res: Response,
  ): Promise<PikslotsBaseErrorResponse | PikslotsBaseResponse<UserSummary>> {
    const result = await this.userUseCaseFactory.getUserProfileUseCase.execute(
      this.securityContext.userId,
    );

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<UserSummary>(
      await UserResponseMapper.toUserSummary(
        result.value,
        this.s3Service,
        this.jwtInviteService,
      ),
      HttpStatus.OK,
    );
  }

  @UpdateUserProfileDocs()
  @AuditLog<UpdateUserProfileDto>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.USER_PROFILE_UPDATED,
    description: ({ body }) =>
      `${body.firstName} ${body.lastName} (${body.email})'s profile was updated`,
    entityType: 'user',
    entityId: ({ body, securityContext }) =>
      body.userId ?? securityContext.userId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Patch(USER_ENDPOINTS.UPDATE_PROFILE)
  async updateUserProfile(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: UpdateUserProfileDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<UpdateUserProfileResponse>
  > {
    const result =
      await this.userUseCaseFactory.updateUserProfileUseCase.execute({
        userId: dto.userId ?? this.securityContext.userId,
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        email: dto.email,
        role: dto.role,
      });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<UpdateUserProfileResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @UpdateNotificationPreferencesDocs()
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.USER_NOTIFICATION_PREFERENCES_UPDATED,
    description: 'Notification preferences were updated',
    entityType: 'user',
    entityId: ({ securityContext }) => securityContext.userId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Patch(USER_ENDPOINTS.UPDATE_NOTIFICATION_PREFERENCES)
  async updateNotificationPreferences(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: UpdateNotificationPreferencesDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<UpdateNotificationPreferencesResponse>
  > {
    const result =
      await this.userUseCaseFactory.updateNotificationPreferencesUseCase.execute(
        {
          notificationPreferences: {
            notificationMode: dto.notificationMode,
            soundEnabled: dto.soundEnabled,
            soundType: dto.soundType,
          },
        },
      );

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<UpdateNotificationPreferencesResponse>(
      { ...result.value.notificationPreferences },
      HttpStatus.OK,
    );
  }

  @UpdateAppointmentRemindersDocs()
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.USER_APPOINTMENT_REMINDERS_UPDATED,
    description: 'Appointment reminders were updated',
    entityType: 'user',
    entityId: ({ securityContext }) => securityContext.userId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Patch(USER_ENDPOINTS.UPDATE_APPOINTMENT_REMINDERS)
  async updateAppointmentReminders(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: UpdateAppointmentRemindersDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<UpdateAppointmentRemindersResponse>
  > {
    const result =
      await this.userUseCaseFactory.updateAppointmentRemindersUseCase.execute({
        appointmentReminders: {
          reminderEnabled: dto.reminderEnabled,
          reminderMinutesBefore: dto.reminderMinutesBefore,
          reminderSoundType: dto.reminderSoundType,
        },
      });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<UpdateAppointmentRemindersResponse>(
      { ...result.value.appointmentReminders },
      HttpStatus.OK,
    );
  }

  @InviteUserDocs()
  @Post(USER_ENDPOINTS.INVITE)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog<InviteUserDto, InviteUserResponse>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.USER_INVITED,
    description: ({ body }) =>
      `${body.name.firstName} ${body.name.lastName} (${body.email}) was invited`,
    entityType: 'user',
    entityId: ({ data }) => data.id,
    businessId: ({ body }) => body.businessId,
  })
  async inviteUser(
    @Res({ passthrough: true }) res: Response,
    @Body() inviteUserDto: InviteUserDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<InviteUserResponse>
  > {
    const result =
      await this.userUseCaseFactory.inviteUserUseCase.execute(inviteUserDto);

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.CREATED);
    return new PikslotsBaseResponse(result.value, HttpStatus.CREATED);
  }

  @LoginUserDocs()
  @UseGuards(RateLimitGuard)
  @AuthRateLimit()
  @LoginRateLimit()
  @Post(USER_ENDPOINTS.LOGIN)
  async loginUser(
    @Res({ passthrough: true }) res: Response,
    @Body()
    loginUserDto: LoginUserDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<LoginUserResponse>
  > {
    const result =
      await this.userUseCaseFactory.loginUserUseCase.execute(loginUserDto);

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.cookie(
      'jid',
      result.value.sessionToken,
      jidCookieOptions(this.configService.get('NODE_ENV') === 'production'),
    );

    res.status(HttpStatus.OK);

    return new PikslotsBaseResponse<LoginUserResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @UpdateUserWorkingHoursDocs()
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.USER_WORKING_HOURS_UPDATED,
    description: 'Working hours were updated',
    entityType: 'user',
    entityId: ({ params }) => params.userId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Patch(USER_ENDPOINTS.UPDATE_WORKING_HOURS)
  async updateWorkingHours(
    @Res({ passthrough: true }) res: Response,
    @Param('userId', UuidParamPipe) userId: string,
    @Body() dto: UpdateUserWorkingHoursDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<UpdateUserWorkingHoursResponse>
  > {
    const result =
      await this.userUseCaseFactory.updateUserWorkingHoursUseCase.execute({
        userId,
        userWorkingHours: dto,
      });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    const user = result.value;
    const wh = user.userWorkingHours;
    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<UpdateUserWorkingHoursResponse>(
      {
        monday: wh.monday,
        tuesday: wh.tuesday,
        wednesday: wh.wednesday,
        thursday: wh.thursday,
        friday: wh.friday,
        saturday: wh.saturday,
        sunday: wh.sunday,
      },
      HttpStatus.OK,
    );
  }

  @BanUserDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog<BanUserDto>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.USER_BANNED,
    description: ({ body }) =>
      `User was banned${body.reason ? `: ${body.reason}` : ''}`,
    entityType: 'user',
    entityId: ({ params }) => params.userId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Patch(USER_ENDPOINTS.BAN_USER)
  async banUser(
    @Res({ passthrough: true }) res: Response,
    @Param('userId', UuidParamPipe) userId: string,
    @Body() dto: BanUserDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<BanUserResponse>
  > {
    const result = await this.userUseCaseFactory.banUserUseCase.execute({
      userId,
      reason: dto.reason,
    });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<BanUserResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @UnbanUserDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.USER_UNBANNED,
    description: 'User was unbanned',
    entityType: 'user',
    entityId: ({ params }) => params.userId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Patch(USER_ENDPOINTS.UNBAN_USER)
  async unbanUser(
    @Res({ passthrough: true }) res: Response,
    @Param('userId', UuidParamPipe) userId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<UnbanUserResponse>
  > {
    const result = await this.userUseCaseFactory.unbanUserUseCase.execute({
      userId,
    });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<UnbanUserResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @DeleteUserDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.USER_DELETED,
    description: 'User was deleted',
    entityType: 'user',
    entityId: ({ params }) => params.userId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Delete(USER_ENDPOINTS.DELETE_USER)
  async deleteUser(
    @Res({ passthrough: true }) res: Response,
    @Param('userId', UuidParamPipe) userId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<DeleteUserResponse>
  > {
    const result = await this.userUseCaseFactory.deleteUserUseCase.execute({
      userId,
    });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<DeleteUserResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @UpdateUserAvatarDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Patch(USER_ENDPOINTS.UPDATE_AVATAR)
  async updateUserAvatar(
    @Res({ passthrough: true }) res: Response,
    @Param('userId', UuidParamPipe) userId: string,
    @Body() dto: UpdateUserAvatarDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<UpdateUserAvatarResponse>
  > {
    const result =
      await this.userUseCaseFactory.updateUserAvatarUseCase.execute({
        userId,
        avatarKey: dto.avatarKey,
      });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<UpdateUserAvatarResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @UseGuards(RateLimitGuard)
  @AuthRateLimit()
  @Post(USER_ENDPOINTS.REQUEST_INVITE_OTP)
  async requestInviteOtp(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: RequestInviteOtpDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<RequestInviteOtpResponse>
  > {
    const result =
      await this.userUseCaseFactory.requestInviteOtpUseCase.execute({
        token: dto.token,
      });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<RequestInviteOtpResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @UseGuards(RateLimitGuard)
  @AuthRateLimit()
  @Post(USER_ENDPOINTS.ACCEPT_INVITE)
  async acceptInvite(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: AcceptInviteDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<AcceptInviteResponse>
  > {
    const result = await this.userUseCaseFactory.acceptInviteUseCase.execute({
      token: dto.token,
      otp: dto.otp,
      newPassword: dto.newPassword,
    });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<AcceptInviteResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @UseGuards(RolesGuard, RateLimitGuard) // roles first, so a refused caller uses up none of the invitee's limit
  @InviteResendRateLimit()
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @HttpCode(HttpStatus.OK)
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.USER_INVITE_RESENT,
    description: 'Invite was resent',
    entityType: 'user',
    entityId: ({ params }) => params.userId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Post(USER_ENDPOINTS.RESEND_INVITE)
  async resendInvite(
    @Res({ passthrough: true }) res: Response,
    @Param('userId', UuidParamPipe) userId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<ResendInviteResponse>
  > {
    const result = await this.userUseCaseFactory.resendInviteUseCase.execute({
      userId,
    });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<ResendInviteResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @ForgotPasswordDocs()
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @AuthRateLimit()
  @Post(USER_ENDPOINTS.FORGOT_PASSWORD)
  async forgotPassword(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: ForgotPasswordDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<ForgotPasswordResponse>
  > {
    const result =
      await this.userUseCaseFactory.requestPasswordResetOtpUseCase.execute({
        email: dto.email,
      });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<ForgotPasswordResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @VerifyPasswordResetOtpDocs()
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @AuthRateLimit()
  @Post(USER_ENDPOINTS.VERIFY_PASSWORD_RESET_OTP)
  async verifyPasswordResetOtp(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: VerifyPasswordResetOtpDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<VerifyPasswordResetOtpResponse>
  > {
    const result =
      await this.userUseCaseFactory.verifyPasswordResetOtpUseCase.execute({
        email: dto.email,
        otp: dto.otp,
      });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<VerifyPasswordResetOtpResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @ResetPasswordDocs()
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @AuthRateLimit()
  @Post(USER_ENDPOINTS.RESET_PASSWORD)
  async resetPassword(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: ResetPasswordDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<ResetPasswordResponse>
  > {
    const result = await this.userUseCaseFactory.resetPasswordUseCase.execute({
      resetToken: dto.resetToken,
      newPassword: dto.newPassword,
    });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<ResetPasswordResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @ChangePasswordDocs()
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @AuthRateLimit()
  @Post(USER_ENDPOINTS.CHANGE_PASSWORD)
  async changePassword(
    @Res({ passthrough: true }) res: Response,
    @Body() dto: ChangePasswordDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<ChangePasswordResponse>
  > {
    const { userId, sessionId } = this.securityContext;

    if (!sessionId) {
      res.status(HttpStatus.UNAUTHORIZED);
      return new PikslotsBaseErrorResponse(
        SESSION_EXPIRED_MESSAGE,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const result = await this.userUseCaseFactory.changePasswordUseCase.execute({
      userId,
      currentSessionId: sessionId,
      currentPassword: dto.currentPassword,
      newPassword: dto.newPassword,
    });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<ChangePasswordResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @GetFreeSlotsForUserDocs()
  @Get(USER_ENDPOINTS.FREE_SLOTS)
  async getFreeSlotsForUser(
    @Param('userId', UuidParamPipe) userId: string,
    @Query() query: GetFreeSlotsForUserDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<GetFreeSlotsForUserResponse>
  > {
    const result =
      await this.userUseCaseFactory.getFreeSlotsForUserUseCase.execute({
        userId,
        businessId: query.businessId,
        date: query.date,
        durationInMins: query.durationInMins,
        bufferTimeInMins: query.bufferTimeInMins,
        businessTimezone: query.businessTimezone,
        // Query values arrive as strings.
        ignoreLeadTime: String(query.ignoreLeadTime) === 'true',
      });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<GetFreeSlotsForUserResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @Post(USER_ENDPOINTS.AVAILABLE_DATES)
  async getAvailableDatesForBooking(
    @Param('userId', UuidParamPipe) userId: string,
    @Body() query: GetAvailableDatesDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<GetAvailableDatesForBookingResponse>
  > {
    const result =
      await this.userUseCaseFactory.getAvailableDatesForBookingUseCase.execute({
        userId,
        businessId: query.businessId,
        serviceId: query.serviceId,
        durationInMins: query.durationInMins,
        bufferTimeInMins: query.bufferTimeInMins,
        businessTimezone: query.businessTimezone,
      });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);

    return new PikslotsBaseResponse<GetAvailableDatesForBookingResponse>(
      result.value,
      HttpStatus.OK,
    );
  }

  @LogoutUserDocs()
  @HttpCode(HttpStatus.OK)
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.USER_LOGOUT,
    description: ({ securityContext }) =>
      `User ${securityContext.userId} logged out`,
    entityType: 'user',
    entityId: ({ securityContext }) => securityContext.userId,
    businessId: ({ securityContext }) => securityContext.businessId,
  })
  @Post(USER_ENDPOINTS.LOGOUT)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PikslotsBaseResponse<LogoutUserResponse>> {
    const jidCookie: unknown = req.cookies?.jid;
    const sessionToken = typeof jidCookie === 'string' ? jidCookie : undefined;

    if (sessionToken) {
      await this.userUseCaseFactory.logoutUserUseCase.execute({ sessionToken });
    }

    res.clearCookie('jid', { path: '/' });

    return new PikslotsBaseResponse<LogoutUserResponse>(
      { message: 'success' },
      HttpStatus.OK,
    );
  }

  @SwitchBusinessDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner')
  @HttpCode(HttpStatus.OK)
  @Post(USER_ENDPOINTS.SWITCH_BUSINESS)
  async switchBusiness(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() switchBusinessDto: SwitchBusinessDto,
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

    const result = await this.userUseCaseFactory.switchBusinessUseCase.execute({
      sessionToken,
      businessId: switchBusinessDto.businessId,
    });

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.cookie(
      'jid',
      result.value.sessionToken,
      jidCookieOptions(this.configService.get('NODE_ENV') === 'production'),
    );

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<GetSessionResponse>(
      SessionResponseMapper.toResponse(
        result.value.session,
        result.value.session.id,
      ),
      HttpStatus.OK,
    );
  }

  @GetSessionsByUserIdDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin', 'Enhanced', 'Standard')
  @Get(SESSION_ENDPOINTS.FIND_BY_USER)
  async findByUserId(
    @Res({ passthrough: true }) res: Response,
    @Param('userId', UuidParamPipe) userId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<GetSessionsByUserIdResponse>
  > {
    const result =
      await this.userUseCaseFactory.getSessionsByUserIdUseCase.execute(userId);

    if (!result.ok) {
      const errorResponse = mapUserError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<GetSessionsByUserIdResponse>(
      result.value.map((session) =>
        SessionResponseMapper.toResponse(
          session,
          this.securityContext.sessionId,
        ),
      ),
      HttpStatus.OK,
    );
  }
}
