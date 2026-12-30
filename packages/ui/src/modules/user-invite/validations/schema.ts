import z from 'zod';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, isTooSimplePassword } from '@pikslots/shared';
import { m } from '$lib/paraglide/messages';

export const SetPasswordFormSchema = z
	.object({
		newPassword: z
			.string()
			.min(PASSWORD_MIN_LENGTH, { error: () => m.auth_password_min() })
			.max(PASSWORD_MAX_LENGTH, { error: () => m.onboarding_password_max() })
			.refine((value) => !isTooSimplePassword(value), {
				error: () => m.auth_password_too_simple()
			}),
		retypeNewPassword: z.string().min(1, { error: () => m.auth_confirm_password_required() })
	})
	.refine((data) => data.newPassword === data.retypeNewPassword, {
		error: () => m.auth_passwords_mismatch(),
		path: ['retypeNewPassword']
	});

export const OtpFormSchema = z.object({
	otp: z.string().length(6, { error: () => m.auth_otp_length() })
});
