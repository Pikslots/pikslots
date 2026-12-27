import axios, { type AxiosError } from 'axios';
import { browser } from '$app/environment';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { toast } from 'svelte-sonner';
import { m } from '$lib/paraglide/messages';
import { SESSION_EXPIRED_MESSAGE, type BaseErrorResponse } from '@pikslots/shared';
import { authStore } from '$stores/auth.svelte';
import { disconnectSocket } from '$lib/realtime/socket';
import { runtimeConfig } from '$lib/config/runtime-config';

export const apiClient = axios.create({
	baseURL: runtimeConfig().apiUrl,
	withCredentials: true
});

let redirectingForExpiredSession = false;

apiClient.interceptors.response.use(
	(response) => response,
	(error: AxiosError<BaseErrorResponse>) => {
		const isExpiredSession =
			error.response?.status === 401 && error.response?.data?.message === SESSION_EXPIRED_MESSAGE;

		if (browser && isExpiredSession && authStore.isAuthenticated && !redirectingForExpiredSession) {
			redirectingForExpiredSession = true;
			authStore.clearSession();
			disconnectSocket();
			toast.error(m.auth_session_expired());
			goto(resolve('/login')).finally(() => {
				redirectingForExpiredSession = false;
			});
		}

		return Promise.reject(error);
	}
);
