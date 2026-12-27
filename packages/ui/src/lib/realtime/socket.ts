import { io, type Socket } from 'socket.io-client';
import { toast } from 'svelte-sonner';
import { runtimeConfig } from '$lib/config/runtime-config';
import { notificationsStore } from '$stores/notifications.svelte';
import NotificationToast from '../../modules/notifications/notification-toast.svelte';
import type { NotificationItem } from '../../modules/notifications/data';
import { playNotificationSound, setNotificationSoundPreferences } from './notification-sound';

let socket: Socket | null = null;

export function connectSocket(): void {
	if (socket?.connected) return;

	socket = io(runtimeConfig().apiUrl, {
		withCredentials: true,
		// WebSocket only: long-polling needs sticky sessions once the API runs
		// as multiple processes (cluster) or instances behind a load balancer.
		transports: ['websocket']
	});

	socket.on('notification', (payload: Omit<NotificationItem, 'read'>) => {
		const added = notificationsStore.addNotification(payload);
		if (!added) return;
		playNotificationSound();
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
}
