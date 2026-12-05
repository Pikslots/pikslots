<script lang="ts">
	import PikslotsLogo from '$lib/components/pikslots-logo.svelte';
	import {
		FieldGroup,
		Field,
		FieldLabel,
		FieldError,
		FieldDescription
	} from '$lib/components/ui/field/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import {
		InputOTP,
		InputOTPGroup,
		InputOTPSlot,
		InputOTPSeparator
	} from '$lib/components/ui/input-otp/index.js';
	import { cn } from '$lib/utils.js';
	import { superForm } from 'sveltekit-superforms';
	import { zod4 as zod } from 'sveltekit-superforms/adapters';
	import { EmailFormSchema, OtpFormSchema, SetPasswordFormSchema } from './validations/schema';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { createMutation } from '@tanstack/svelte-query';
	import { forgotPasswordMutationOptions } from '../api/user/forgot.password.mutation';
	import { verifyPasswordResetOtpMutationOptions } from '../api/user/verify.password.reset.otp.mutation';
	import { resetPasswordMutationOptions } from '../api/user/reset.password.mutation';
	import { toast } from 'svelte-sonner';

	let step = $state<'email' | 'otp' | 'password' | 'success'>('email');
	let resetToken = $state<string | null>(null);

	// ── Mutations ───────────────────────────────────────────────────────────────

	const forgotPasswordMutation = createMutation(forgotPasswordMutationOptions);
	const verifyOtpMutation = createMutation(verifyPasswordResetOtpMutationOptions);
	const resetPasswordMutation = createMutation(resetPasswordMutationOptions);

	function sendCode(email: string) {
		forgotPasswordMutation.mutate(
			{ email },
			{
				onSuccess: () => {
					step = 'otp';
					startCountdown();
				},
				onError: (error) =>
					toast.error(error.response?.data?.message ?? 'Failed to send code. Try again.')
			}
		);
	}

	// ── Step 1: Email ───────────────────────────────────────────────────────────

	const {
		form: emailForm,
		errors: emailErrors,
		enhance: emailEnhance
	} = superForm(
		{ email: '' },
		{
			validators: zod(EmailFormSchema),
			SPA: true,
			resetForm: false,
			onUpdate({ form }) {
				if (form.valid) sendCode(form.data.email.trim());
			}
		}
	);

	// ── Step 2: OTP ─────────────────────────────────────────────────────────────

	const {
		form: otpForm,
		errors: otpErrors,
		enhance: otpEnhance
	} = superForm(
		{ otp: '' },
		{
			validators: zod(OtpFormSchema),
			SPA: true,
			resetForm: false,
			onUpdate({ form }) {
				if (!form.valid) return;
				verifyOtpMutation.mutate(
					{ email: $emailForm.email.trim(), otp: form.data.otp },
					{
						onSuccess: (data) => {
							resetToken = data.resetToken;
							step = 'password';
						},
						onError: (error) => {
							$otpForm.otp = '';
							toast.error(error.response?.data?.message ?? 'Invalid or expired code. Try again.');
						}
					}
				);
			}
		}
	);

	// ── Step 3: New password ────────────────────────────────────────────────────

	const {
		form: passwordForm,
		errors: passwordErrors,
		enhance: passwordEnhance
	} = superForm(
		{ newPassword: '', retypeNewPassword: '' },
		{
			validators: zod(SetPasswordFormSchema),
			SPA: true,
			resetForm: false,
			onUpdate({ form }) {
				if (!form.valid || !resetToken) return;
				resetPasswordMutation.mutate(
					{ resetToken, newPassword: form.data.newPassword },
					{
						onSuccess: () => {
							resetToken = null;
							step = 'success';
						},
						onError: (error) => {
							toast.error(error.response?.data?.message ?? 'Failed to reset password. Try again.');
							// The token is single use / short lived — start over from the email step
							if (error.response?.status === 401) {
								resetToken = null;
								$otpForm.otp = '';
								step = 'email';
							}
						}
					}
				);
			}
		}
	);

	// ── Resend countdown ────────────────────────────────────────────────────────

	const RESEND_WAIT = 60;
	let resendCountdown = $state(RESEND_WAIT);
	let countdownInterval: ReturnType<typeof setInterval> | null = null;

	function startCountdown() {
		if (countdownInterval) clearInterval(countdownInterval);
		resendCountdown = RESEND_WAIT;
		countdownInterval = setInterval(() => {
			resendCountdown -= 1;
			if (resendCountdown <= 0 && countdownInterval) {
				clearInterval(countdownInterval);
				countdownInterval = null;
			}
		}, 1000);
	}

	$effect(() => {
		return () => {
			if (countdownInterval) clearInterval(countdownInterval);
		};
	});

	function resendCode() {
		$otpForm.otp = '';
		sendCode($emailForm.email.trim());
	}

	// ── Success redirect ────────────────────────────────────────────────────────

	let redirectIn = $state(5);

	$effect(() => {
		if (step !== 'success') return;
		redirectIn = 5;
		const timer = setInterval(() => {
			redirectIn -= 1;
			if (redirectIn <= 0) {
				clearInterval(timer);
				goto(resolve('/login'));
			}
		}, 1000);
		return () => clearInterval(timer);
	});
</script>

<div class="flex min-h-svh flex-col items-center justify-center p-6 md:p-10">
	<div class="flex w-full max-w-xs flex-col gap-6">
		<div class="flex justify-center">
			<a href={resolve('/')} class="flex items-center text-2xl"><PikslotsLogo /></a>
		</div>

		<div class="w-full">
			<!-- Step 1: Email -->
			{#if step === 'email'}
				<form class={cn('flex flex-col gap-6')} use:emailEnhance>
					<FieldGroup>
						<div class="flex flex-col items-center gap-1 text-center">
							<h1 class="text-2xl font-bold">Forgot your password?</h1>
							<p class="text-sm text-balance text-muted-foreground">
								Enter the email on your account and we'll send you a 6-digit code to reset it.
							</p>
						</div>

						<Field>
							<FieldLabel for="email">Email</FieldLabel>
							<Input
								data-testid="forgot-password-email"
								id="email"
								type="email"
								placeholder="m@example.com"
								bind:value={$emailForm.email}
							/>
							<FieldError errors={$emailErrors.email?.map((e) => ({ message: e }))} />
						</Field>

						<Field>
							<Button type="submit" disabled={forgotPasswordMutation.isPending}>
								{forgotPasswordMutation.isPending ? 'Sending…' : 'Send code'}
							</Button>
						</Field>

						<FieldDescription class="text-center">
							Remembered it?
							<a href={resolve('/login')} class="underline underline-offset-4">Back to login</a>
						</FieldDescription>
					</FieldGroup>
				</form>
			{/if}

			<!-- Step 2: OTP Verification -->
			{#if step === 'otp'}
				<form class={cn('flex flex-col gap-6')} use:otpEnhance>
					<FieldGroup>
						<div class="flex flex-col items-center gap-1 text-center">
							<h1 class="text-2xl font-bold">Check your email</h1>
							<p class="text-sm text-balance text-muted-foreground">
								If an account exists for <span class="font-medium">{$emailForm.email}</span>, we
								sent it a 6-digit code.
							</p>
						</div>

						<Field>
							<FieldLabel class="sr-only">One-time code</FieldLabel>
							<div class="flex justify-center">
								<InputOTP bind:value={$otpForm.otp} maxlength={6}>
									{#snippet children({ cells })}
										<InputOTPGroup>
											{#each cells.slice(0, 3) as cell, i (i)}
												<InputOTPSlot
													{cell}
													class="size-12 text-base font-semibold first:rounded-l-md last:rounded-r-md"
												/>
											{/each}
										</InputOTPGroup>
										<InputOTPSeparator />
										<InputOTPGroup>
											{#each cells.slice(3) as cell, i (i)}
												<InputOTPSlot
													{cell}
													class="size-12 text-base font-semibold first:rounded-l-md last:rounded-r-md"
												/>
											{/each}
										</InputOTPGroup>
									{/snippet}
								</InputOTP>
							</div>
							<FieldError errors={$otpErrors.otp?.map((e) => ({ message: e }))} />
						</Field>

						<Field>
							<Button type="submit" disabled={verifyOtpMutation.isPending}>
								{verifyOtpMutation.isPending ? 'Verifying…' : 'Verify code'}
							</Button>
						</Field>

						<FieldDescription class="text-center">
							Didn't receive a code?
							{#if resendCountdown > 0}
								<span class="text-muted-foreground">
									Resend in {resendCountdown}s
								</span>
							{:else}
								<button type="button" class="underline underline-offset-4" onclick={resendCode}>
									Resend
								</button>
							{/if}
						</FieldDescription>

						<FieldDescription class="text-center">
							<button
								type="button"
								class="text-sm text-muted-foreground underline underline-offset-4"
								onclick={() => (step = 'email')}
							>
								Use a different email
							</button>
						</FieldDescription>
					</FieldGroup>
				</form>
			{/if}

			<!-- Step 3: New password -->
			{#if step === 'password'}
				<form class={cn('flex flex-col gap-6')} use:passwordEnhance>
					<FieldGroup>
						<div class="flex flex-col items-center gap-1 text-center">
							<h1 class="text-2xl font-bold">Choose a new password</h1>
							<p class="text-sm text-balance text-muted-foreground">
								You'll be signed out of every other device once it's changed.
							</p>
						</div>

						<Field>
							<FieldLabel>New password</FieldLabel>
							<Input
								type="password"
								placeholder="••••••••"
								bind:value={$passwordForm.newPassword}
							/>
							<FieldError errors={$passwordErrors.newPassword?.map((e) => ({ message: e }))} />
						</Field>

						<Field>
							<FieldLabel>Confirm new password</FieldLabel>
							<Input
								type="password"
								placeholder="••••••••"
								bind:value={$passwordForm.retypeNewPassword}
							/>
							<FieldError
								errors={$passwordErrors.retypeNewPassword?.map((e) => ({ message: e }))}
							/>
						</Field>

						<Field>
							<Button type="submit" disabled={resetPasswordMutation.isPending}>
								{resetPasswordMutation.isPending ? 'Saving…' : 'Reset password'}
							</Button>
						</Field>
					</FieldGroup>
				</form>
			{/if}

			<!-- Success -->
			{#if step === 'success'}
				<div class="flex flex-col items-center gap-5 text-center">
					<div
						class="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="size-8"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M20 6 9 17l-5-5" />
						</svg>
					</div>
					<div class="flex flex-col gap-1">
						<h1 class="text-2xl font-bold">Password updated</h1>
						<p class="text-sm text-muted-foreground">
							You can now log in with your new password. Redirecting in {redirectIn}s.
						</p>
					</div>
					<Button variant="outline" class="w-full" onclick={() => goto(resolve('/login'))}>
						Go to login now
					</Button>
				</div>
			{/if}
		</div>
	</div>
</div>
