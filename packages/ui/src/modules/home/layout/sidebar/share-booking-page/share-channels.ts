import { m } from '$lib/paraglide/messages';
import { toast } from 'svelte-sonner';
import CopyIcon from '@tabler/icons-svelte/icons/copy';
import MailFilledIcon from '@tabler/icons-svelte/icons/mail-filled';
import BrandWhatsappFilledIcon from '@tabler/icons-svelte/icons/brand-whatsapp-filled';
import BrandTelegramIcon from '@tabler/icons-svelte/icons/brand-telegram';
import BrandFacebookFilledIcon from '@tabler/icons-svelte/icons/brand-facebook-filled';
import BrandMessengerFilledIcon from '@tabler/icons-svelte/icons/brand-messenger-filled';
import BrandXFilledIcon from '@tabler/icons-svelte/icons/brand-x-filled';
import BrandLinkedinFilledIcon from '@tabler/icons-svelte/icons/brand-linkedin-filled';
import CodeIcon from '@tabler/icons-svelte/icons/code';
import {
	facebookAppId,
	facebookShareUrl,
	isMobileDevice,
	linkedinUrl,
	mailtoUrl,
	messengerUrl,
	shareMessage,
	telegramUrl,
	whatsappUrl,
	xUrl
} from './share-links';

export type ShareChannelId =
	| 'copy'
	| 'email'
	| 'whatsapp'
	| 'telegram'
	| 'facebook'
	| 'messenger'
	| 'x'
	| 'linkedin'
	| 'embed';

export interface ShareChannel {
	id: ShareChannelId;
	label: string;
	icon: typeof CopyIcon;
	color: string; // Tailwind text colour for the brand mark
	run: () => void;
}

export async function copyToClipboard(text: string, success: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		toast.success(success);
		return true;
	} catch {
		toast.error(m.share_booking_page_copy_failed());
		return false;
	}
}

function openWindow(href: string) {
	window.open(href, '_blank', 'noopener,noreferrer');
}

/** Every way to share the Booking Page, in display order. Messenger only when a Facebook app id is set. */
export function shareChannels(name: string, url: string, onEmbed: () => void): ShareChannel[] {
	const message = shareMessage(name, url);
	const headline = m.share_booking_page_email_subject({ name });
	const appId = facebookAppId();

	const channels: (ShareChannel | null)[] = [
		{
			id: 'copy',
			label: m.common_copy_link(),
			icon: CopyIcon,
			color: 'text-indigo-600 dark:text-indigo-300',
			run: () => copyToClipboard(url, m.share_booking_page_link_copied())
		},
		{
			id: 'whatsapp',
			label: m.share_booking_page_whatsapp(),
			icon: BrandWhatsappFilledIcon,
			color: 'text-[#25D366]',
			run: () => openWindow(whatsappUrl(message))
		},
		{
			id: 'telegram',
			label: m.share_booking_page_telegram(),
			icon: BrandTelegramIcon,
			color: 'text-[#229ED9]',
			run: () => openWindow(telegramUrl(url, headline))
		},
		{
			id: 'facebook',
			label: m.share_booking_page_facebook(),
			icon: BrandFacebookFilledIcon,
			color: 'text-[#1877F2]',
			run: () => openWindow(facebookShareUrl(url))
		},
		appId
			? {
					id: 'messenger',
					label: m.share_booking_page_messenger(),
					icon: BrandMessengerFilledIcon,
					color: 'text-[#0084FF]',
					run: () => {
						const mobile = isMobileDevice();
						const href = messengerUrl(url, appId, mobile);
						if (mobile) window.location.href = href;
						else openWindow(href);
					}
				}
			: null,
		{
			id: 'x',
			label: m.share_booking_page_x(),
			icon: BrandXFilledIcon,
			color: 'text-slate-900 dark:text-white',
			run: () => openWindow(xUrl(url, headline))
		},
		{
			id: 'linkedin',
			label: m.share_booking_page_linkedin(),
			icon: BrandLinkedinFilledIcon,
			color: 'text-[#0A66C2]',
			run: () => openWindow(linkedinUrl(url))
		},
		{
			id: 'email',
			label: m.share_booking_page_email(),
			icon: MailFilledIcon,
			color: 'text-rose-500',
			run: () => (window.location.href = mailtoUrl(headline, message))
		},
		{
			id: 'embed',
			label: m.share_booking_page_add_to_website(),
			icon: CodeIcon,
			color: 'text-violet-600 dark:text-violet-300',
			run: onEmbed
		}
	];

	return channels.filter((channel): channel is ShareChannel => channel !== null);
}
