import { m } from '$lib/paraglide/messages';
import { runtimeConfig } from '$lib/config/runtime-config';

/** Facebook app id, needed for the Messenger send dialog. Messenger is hidden when it is unset. */
export function facebookAppId(): string {
	return runtimeConfig().facebookAppId;
}

/** The text shared by Email, WhatsApp and Messenger. */
export function shareMessage(name: string, url: string): string {
	return m.share_booking_page_message({ name, url });
}

export function mailtoUrl(subject: string, body: string): string {
	return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function facebookShareUrl(url: string): string {
	return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
}

export function whatsappUrl(text: string): string {
	return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function telegramUrl(url: string, text: string): string {
	return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}

export function xUrl(url: string, text: string): string {
	return `https://x.com/intent/post?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}

export function linkedinUrl(url: string): string {
	return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
}

/** True on phones and tablets, where the Messenger app can take the share. */
export function isMobileDevice(): boolean {
	return typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function messengerUrl(url: string, appId: string, mobile: boolean): string {
	const link = encodeURIComponent(url);
	const app = encodeURIComponent(appId);
	if (mobile) return `fb-messenger://share/?link=${link}&app_id=${app}`;
	return `https://www.facebook.com/dialog/send?app_id=${app}&link=${link}&redirect_uri=${link}`;
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/** HTML the owner can paste into their own site: a button link, or the page inline in an iframe. */
export function embedSnippets(url: string, name: string): { link: string; iframe: string } {
	const href = escapeHtml(url);
	const label = escapeHtml(m.share_booking_page_embed_button_label());
	const title = escapeHtml(m.share_booking_page_embed_iframe_title({ name }));
	return {
		link: `<a href="${href}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 24px;background:#111827;color:#ffffff;font-family:sans-serif;font-size:14px;font-weight:600;text-decoration:none;">${label}</a>`,
		iframe: `<iframe src="${href}" title="${title}" width="100%" height="800" style="border:0;" loading="lazy"></iframe>`
	};
}
