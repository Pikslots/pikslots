import defaultBanner from '$lib/assets/default-business/banner.svg';
import defaultLogo from '$lib/assets/default-business/logo.svg';
import gallery1 from '$lib/assets/default-business/gallery-1.svg';
import gallery2 from '$lib/assets/default-business/gallery-2.svg';
import gallery3 from '$lib/assets/default-business/gallery-3.svg';
import gallery4 from '$lib/assets/default-business/gallery-4.svg';
import gallery5 from '$lib/assets/default-business/gallery-5.svg';
import gallery6 from '$lib/assets/default-business/gallery-6.svg';

/** Pikslots-branded images shown when a business has not uploaded its own. Frontend only, never saved. */
export const DEFAULT_BUSINESS_BANNER = defaultBanner;
export const DEFAULT_BUSINESS_LOGO = defaultLogo;
export const DEFAULT_GALLERY_PHOTOS = [gallery1, gallery2, gallery3, gallery4, gallery5, gallery6];

export function bannerOrDefault(url: string | null | undefined): string {
	return url || DEFAULT_BUSINESS_BANNER;
}

export function logoOrDefault(url: string | null | undefined): string {
	return url || DEFAULT_BUSINESS_LOGO;
}

export function galleryOrDefault(urls: string[] | null | undefined): string[] {
	return urls && urls.length > 0 ? urls : DEFAULT_GALLERY_PHOTOS;
}
