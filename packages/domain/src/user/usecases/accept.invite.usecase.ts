import type {
  InfrastructureError,
  Result,
  UnauthenticatedError,
  ValidationError,
} from '../../shared';
import type {
  InviteAlreadyAcceptedError,
  InviteLinkReplacedError,
  InvalidOtpError,
  TooManyOtpAttemptsError,
  UserNotFoundError,
} from '../errors';

export interface AcceptInviteCommand {
  token: string; // the invite link's token, contains {userId : string, businessId : string}
  otp: string;
  newPassword: string;
}

export const IAcceptInviteUseCase = Symbol('IAcceptInviteUseCase');

export interface AcceptInviteUseCase {
  execute(
    command: AcceptInviteCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | UnauthenticatedError
      | ValidationError
      | UserNotFoundError
      | InviteAlreadyAcceptedError
      | InviteLinkReplacedError
      | InvalidOtpError
      | TooManyOtpAttemptsError
      | InfrastructureError
    >
  >;
}
