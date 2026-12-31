import { io, type Socket } from 'socket.io-client';
import { toast } from 'svelte-sonner';
import { runtimeConfig } from '$lib/config/runtime-config';
import { notificationsStore } from '$stores/notifications.svelte';
import NotificationToast from '../../modules/notifications/notification-toast.svelte';
import type { NotificationItem } from '../../modules/notifications/data';
import {
	playNotificationSound,
	setNotificationSoundPreferences,
	setReminderSoundType
} from './notification-sound';

let socket: Socket | null = null;

export function connectSocket(): void {
	if (socket?.connected) return;

	socket = io(runtimeConfig().apiUrl, {
		withCredentials: true,
		// WebSocket only: long-polling needs sticky sessions once the API runs
		// as multiple processes (cluster) or instances behind a load balancer.
		transports: ['websocket']
	});

	type IncomingNotification = Omit<NotificationItem, 'read'> & { isReminder?: boolean }; // isReminder: an appointment reminder, which has its own sound

	socket.on('notification', ({ isReminder, ...payload }: IncomingNotification) => {
		const added = notificationsStore.addNotification(payload);
		if (!added) return;
		playNotificationSound(isReminder);
		toast.custom(NotificationToast, {
			id: payload.id,
			componentProps: {
				notification: { ...payload, read: false }
			},
			duration: 10_000
		});
	});
}

export function disconnectSocket(): void {
	socket?.disconnect();
	socket = null;
	setNotificationSoundPreferences(null);
	setReminderSoundType(null);
}
