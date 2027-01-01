import { HttpStatus, applyDecorators } from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';
import { LoginUserDto } from '../dto/login.user.dto';
import { InviteUserDto } from '../dto/invite.user.dto';
import { UpdateUserWorkingHoursDto } from '../dto/update.user.working.hours.dto';
import { UpdateUserAvatarDto } from '../dto/update.user.avatar.dto';
import { UpdateUserProfileDto } from '../dto/update.user.profile.dto';
import { UpdateNotificationPreferencesDto } from '../dto/update.notification.preferences.dto';
import { UpdateAppointmentRemindersDto } from '../dto/update.appointment.reminders.dto';
import { BanUserDto } from '../dto/ban.user.dto';
import { SwitchBusinessDto } from '../dto/switch.business.dto';
import { ForgotPasswordDto } from '../dto/forgot.password.dto';
import { VerifyPasswordResetOtpDto } from '../dto/verify.password.reset.otp.dto';
import { ResetPasswordDto } from '../dto/reset.password.dto';
import { ChangePasswordDto } from '../dto/change.password.dto';

export const InviteUserDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Invite a new user to the platform' }),
    ApiBody({ type: InviteUserDto }),
    ApiResponse({
      status: HttpStatus.CREATED,
      description: 'User invited successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 201,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description: 'User with this email or username already exists',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description:
        'Inviter does not have permission to assign the requested role',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const GetUserProfileDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Get the authenticated user profile' }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'User profile returned successfully',
      schema: {
        example: {
          data: {
            id: 'uuid',
            username: 'afaqjaved',
            email: 'afaq@afaqjaved.com',
            phone: null,
            name: { firstName: 'Afaq', lastName: 'Javed' },
            role: 'Platform Owner',
            avatarUrl: null,
            bookingUrl: 'platform-owner',
          },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Account is suspended or inactive',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Missing or invalid access token',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const LoginUserDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Login with email and password' }),
    ApiBody({ type: LoginUserDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description:
        'Login successful — session id is set as an httpOnly "jid" cookie',
      schema: {
        example: {
          data: {
            message: 'success',
          },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Invalid credentials',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const GetAllBusinessOwnersDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Get all users with the Business Owner role' }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'List of business owners returned successfully',
      schema: {
        example: {
          data: [
            {
              id: 'uuid',
              username: 'john_doe',
              email: 'john@example.com',
              name: { firstName: 'John', lastName: 'Doe' },
            },
          ],
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Missing or invalid access token',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not a Platform Owner',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const GetUsersByRoleDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Get all users with a specific role',
      description:
        "Returns users of the caller's own business only. A Platform Owner gets the role across every business.",
    }),
    ApiQuery({
      name: 'role',
      required: true,
      enum: [
        'Platform Owner',
        'Business Owner',
        'No Access',
        'Standard',
        'Enhanced',
        'Admin',
      ],
      description: 'The role to query users by',
      example: 'Business Owner',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'List of users with the requested role',
      schema: {
        example: {
          data: [
            {
              id: 'uuid',
              username: 'john_doe',
              email: 'john@example.com',
              name: { firstName: 'John', lastName: 'Doe' },
            },
          ],
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description:
        'Caller does not have permission to query the requested role',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Missing or invalid access token',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Invalid role value',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const LogoutUserDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Logout, delete the session, and clear the session cookie',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Logged out successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
  );

export const SwitchBusinessDocs = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'Switch the platform owner to another business, revoke all their sessions and issue a new session cookie',
    }),
    ApiBody({ type: SwitchBusinessDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Business switched, new session returned',
      schema: {
        example: {
          data: {
            id: 'uuid',
            userId: 'uuid',
            role: 'Platform Owner',
            os: 'macOS',
            browser: 'Chrome',
            country: 'PK',
            businessId: 'uuid',
            issuedAt: '2026-01-01T00:00:00.000Z',
            expiresAt: '2026-01-08T00:00:00.000Z',
            isExpired: false,
            isCurrent: false,
          },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Session expired',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not the platform owner',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Business not found',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const GetBusinessUsersDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Get all users belonging to a business' }),
    ApiParam({
      name: 'businessId',
      description: 'Business ID',
      example: 'uuid',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'List of users in the business returned successfully',
      schema: {
        example: {
          data: [
            {
              id: 'uuid',
              username: 'john_doe',
              email: 'john@example.com',
              name: { firstName: 'John', lastName: 'Doe' },
              role: 'Standard',
              phone: '+12025551234',
              bookingUrl: 'https://pikslots.com/john_doe',
              status: 'active',
            },
          ],
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller does not have permission to list business users',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const UpdateUserWorkingHoursDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Update working hours for a user' }),
    ApiParam({
      name: 'userId',
      description: 'Target user ID',
      example: 'uuid',
    }),
    ApiBody({ type: UpdateUserWorkingHoursDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Working hours updated successfully',
      schema: {
        example: {
          data: {
            monday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
            tuesday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
            wednesday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
            thursday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
            friday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
            saturday: { enabled: false, openTime: '09:00', closeTime: '17:00' },
            sunday: { enabled: false, openTime: '09:00', closeTime: '17:00' },
          },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Missing or invalid access token',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const GetFreeSlotsForUserDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Get available booking slots for a user on a given day',
    }),
    ApiParam({
      name: 'userId',
      description: 'Target user ID',
      example: 'uuid',
    }),
    ApiQuery({
      name: 'businessId',
      required: true,
      description: 'Business ID',
      example: 'uuid',
    }),
    ApiQuery({
      name: 'date',
      required: true,
      description: 'Date in YYYY-MM-DD format',
      example: '2026-06-26',
    }),
    ApiQuery({
      name: 'durationInMins',
      required: true,
      description: 'Slot duration in minutes',
      example: 30,
    }),
    ApiQuery({
      name: 'bufferTimeInMins',
      required: true,
      description: 'Buffer time around each booking in minutes',
      example: 10,
    }),
    ApiQuery({
      name: 'businessTimezone',
      required: true,
      description: 'IANA timezone of the caller',
      example: 'Asia/Karachi',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Available slots returned successfully',
      schema: {
        example: {
          data: [
            {
              startTime: '2026-06-26T13:00:00.000Z',
              endTime: '2026-06-26T13:30:00.000Z',
            },
            {
              startTime: '2026-06-26T14:00:00.000Z',
              endTime: '2026-06-26T14:30:00.000Z',
            },
          ],
          statusCode: 200,
          timestamp: '2026-06-26T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Missing or invalid access token',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const UpdateUserAvatarDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Update avatar image key for a user' }),
    ApiParam({
      name: 'userId',
      description: 'Target user ID',
      example: 'usr_01j...',
    }),
    ApiBody({ type: UpdateUserAvatarDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Avatar updated successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const UpdateUserProfileDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Update the authenticated user profile' }),
    ApiBody({ type: UpdateUserProfileDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Profile updated successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Missing or invalid access token',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const UpdateNotificationPreferencesDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Update the authenticated user notification preferences',
    }),
    ApiBody({ type: UpdateNotificationPreferencesDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Notification preferences updated successfully',
      schema: {
        example: {
          data: {
            notificationMode: 'focus',
            soundEnabled: true,
            soundType: 'chime',
          },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Missing or invalid access token',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const UpdateAppointmentRemindersDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Update the authenticated user appointment reminders',
    }),
    ApiBody({ type: UpdateAppointmentRemindersDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Appointment reminders updated successfully',
      schema: {
        example: {
          data: {
            reminderEnabled: true,
            reminderMinutesBefore: 10,
            reminderSoundType: 'chime',
          },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Missing or invalid access token',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const ForgotPasswordDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Email a password reset OTP to the account with this email',
      description:
        'Always returns 200, whether or not the email belongs to an active account, so registered emails cannot be discovered. Repeat requests within 60s do not send another email.',
    }),
    ApiBody({ type: ForgotPasswordDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Request accepted',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
  );

export const VerifyPasswordResetOtpDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Verify a password reset OTP and get a single-use reset token',
    }),
    ApiBody({ type: VerifyPasswordResetOtpDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'OTP is valid — the reset token expires in 10 minutes',
      schema: {
        example: {
          data: { resetToken: '3f9c…' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      description: 'OTP is wrong or expired',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.TOO_MANY_REQUESTS,
      description: 'Too many wrong attempts — the OTP has been invalidated',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const ResetPasswordDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Set a new password using a reset token',
      description: "Also removes all of the user's existing sessions.",
    }),
    ApiBody({ type: ResetPasswordDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Password changed',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Reset token is invalid, expired or already used',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const ChangePasswordDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: "Change the signed-in user's password",
      description:
        "Needs the current password. The caller's own session stays signed in; all of their other sessions are removed.",
    }),
    ApiBody({ type: ChangePasswordDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Password changed',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description:
        'The current password is wrong, or the new one is too short, too simple or unchanged',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: 'Not signed in',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.TOO_MANY_REQUESTS,
      description: 'Too many attempts from this caller',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const BanUserDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Ban a user — blocks login and revokes all of their sessions',
    }),
    ApiParam({
      name: 'userId',
      description: 'Target user ID',
      example: 'usr_01j...',
    }),
    ApiBody({ type: BanUserDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'User banned successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not allowed to ban this user',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const UnbanUserDocs = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'Unban a suspended user — restores them to active (or invited if they never accepted)',
    }),
    ApiParam({
      name: 'userId',
      description: 'Target user ID',
      example: 'usr_01j...',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'User unbanned successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description: 'User is not banned',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not allowed to unban this user',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const DeleteUserDocs = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'Soft delete a user — hides them everywhere and revokes all of their sessions',
    }),
    ApiParam({
      name: 'userId',
      description: 'Target user ID',
      example: 'usr_01j...',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'User deleted successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not allowed to delete this user',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'User not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description:
        "The team member has bookings or runs class sessions that haven't ended, leaving out cancelled and no-show bookings. Cancel or move them first.",
      schema: {
        example: {
          message:
            'This team member has 2 upcoming bookings and 1 upcoming class session. Cancel or move them, then try again.',
          statusCode: 409,
          timestamp: 'Fri, 01 Jan 2027 00:00:00 GMT',
          kind: 'has_upcoming_bookings',
          upcomingBookings: 2,
          upcomingClassSessions: 1,
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const GetSessionsByUserIdDocs = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'List all sessions for a user. Anyone can list their own. Otherwise the user must be below the caller’s role and in the caller’s business (Platform Owner: any business). The ids returned identify a session; they are not the cookie value.',
    }),
    ApiParam({
      name: 'userId',
      description: 'User ID',
      example: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7c',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Sessions retrieved successfully',
      schema: {
        example: {
          data: [
            {
              id: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b',
              userId: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7c',
              role: 'Admin',
              os: 'macOS',
              browser: 'Chrome',
              country: 'PK',
              businessId: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7d',
              issuedAt: '2026-10-27T12:00:00.000Z',
              expiresAt: '2026-11-03T12:00:00.000Z',
              isExpired: false,
              isCurrent: false,
            },
          ],
          statusCode: 200,
          timestamp: '2026-10-27T12:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not allowed to view sessions for this user',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );
