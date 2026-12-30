import z from 'zod';
import { m } from '$lib/paraglide/messages';

export const LoginUserFormSchema = z.object({
	email: z
		.string()
		.trim()
		.min(1, { error: () => m.login_email_required() })
		.email({ error: () => m.login_email_invalid() }),
	password: z.string().min(8, { error: () => m.login_password_min() })
});
