import z from 'zod';
import { m } from '$lib/paraglide/messages';
import { SetPasswordFormSchema } from '../../../user-invite/validations/schema';

export const ChangePasswordFormSchema = z
	.object({
		currentPassword: z.string().min(1, { error: () => m.security_current_password_required() }),
		newPassword: SetPasswordFormSchema.shape.newPassword,
		retypeNewPassword: SetPasswordFormSchema.shape.retypeNewPassword
	})
	.refine((data) => data.newPassword === data.retypeNewPassword, {
		error: () => m.auth_passwords_mismatch(),
		path: ['retypeNewPassword']
	})
	.refine((data) => data.newPassword !== data.currentPassword, {
		error: () => m.security_password_unchanged(),
		path: ['newPassword']
	});
