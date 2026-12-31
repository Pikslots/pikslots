import type { SupportedSoundTypes, UserNotificationPreferences } from '@pikslots/shared';

type SoundPreferences = Pick<UserNotificationPreferences, 'soundEnabled' | 'soundType'>;

interface Tone {
	type: OscillatorType;
	from: number; // Hz
	to: number; // Hz — glides from `from` to `to`
	at: number; // seconds after start
	duration: number; // seconds
	gain: number;
}

const SOUNDS: Record<SupportedSoundTypes, Tone[]> = {
	// two bell-like notes (E6 → A6)
	chime: [
		{ type: 'sine', from: 1318.5, to: 1318.5, at: 0, duration: 0.6, gain: 0.25 },
		{ type: 'sine', from: 1760, to: 1760, at: 0.14, duration: 0.8, gain: 0.2 }
	],
	// two rising glides, like a short whistle
	whistle: [
		{ type: 'sine', from: 1400, to: 2200, at: 0, duration: 0.16, gain: 0.18 },
		{ type: 'sine', from: 1600, to: 2600, at: 0.2, duration: 0.22, gain: 0.18 }
	]
};

let preferences: SoundPreferences | null = null;
let reminderSoundType: SupportedSoundTypes | null = null;
let context: AudioContext | null = null;

function getContext(): AudioContext | null {
	if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
	context ??= new AudioContext();
	return context;
}

// Browsers block audio until the user has interacted with the page. Not every input
// event counts: Escape and the start of a touch don't.
function isAudioAllowed(): boolean {
	return navigator.userActivation?.hasBeenActive ?? true;
}

// Resume the AudioContext on the first real interaction, so that later socket
// notifications can play. Keep listening until an event counts as one.
if (typeof window !== 'undefined') {
	const events = ['pointerdown', 'pointerup', 'keydown'] as const;
	const unlock = () => {
		if (!isAudioAllowed()) return;
		void getContext()?.resume();
		for (const event of events) window.removeEventListener(event, unlock);
	};
	for (const event of events) window.addEventListener(event, unlock);
}

export function setNotificationSoundPreferences(value: SoundPreferences | null): void {
	preferences = value;
}

/** The sound the user chose for appointment reminders; null plays their notification sound. */
export function setReminderSoundType(value: SupportedSoundTypes | null): void {
	reminderSoundType = value;
}

export function playSound(soundType: SupportedSoundTypes): void {
	if (typeof window === 'undefined' || !isAudioAllowed()) return; // otherwise it would play late, on the first click
	const ctx = getContext();
	if (!ctx) return;
	if (ctx.state === 'suspended') void ctx.resume();

	const start = ctx.currentTime;
	for (const tone of SOUNDS[soundType]) {
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		const toneStart = start + tone.at;
		const toneEnd = toneStart + tone.duration;

		osc.type = tone.type;
		osc.frequency.setValueAtTime(tone.from, toneStart);
		if (tone.to !== tone.from) osc.frequency.exponentialRampToValueAtTime(tone.to, toneEnd);

		gain.gain.setValueAtTime(0.0001, toneStart);
		gain.gain.exponentialRampToValueAtTime(tone.gain, toneStart + 0.01);
		gain.gain.exponentialRampToValueAtTime(0.0001, toneEnd);

		osc.connect(gain).connect(ctx.destination);
		osc.start(toneStart);
		osc.stop(toneEnd + 0.05);
	}
}

/**
 * Plays the user's selected sound, if they have notification sounds turned on.
 * An appointment reminder plays the sound they chose for reminders.
 */
export function playNotificationSound(isReminder = false): void {
	if (!preferences?.soundEnabled) return;
	playSound((isReminder && reminderSoundType) || preferences.soundType);
}
