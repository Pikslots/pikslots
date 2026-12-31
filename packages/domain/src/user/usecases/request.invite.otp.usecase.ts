import type { InfrastructureError, Result, UnauthenticatedError } from '../../shared';
import type {
  InviteAlreadyAcceptedError,
  InviteLinkReplacedError,
  UserNotFoundError,
} from '../errors';

export interface RequestInviteOtpCommand {
  token: string; // contains {userId : string, businessId : string}
}

export const IRequestInviteOtpUseCase = Symbol('IRequestInviteOtpUseCase');

export interface RequestInviteOtpUseCase {
  execute(
    command: RequestInviteOtpCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | UnauthenticatedError
      | UserNotFoundError
      | InviteAlreadyAcceptedError
      | InviteLinkReplacedError
      | InfrastructureError
    >
  >;
}
