const isUnder = (path: string, url: string): boolean => path.startsWith(url + '/');

/**
 * The sidebar item to highlight for a page, or undefined when the page belongs to none.
 * An item that other items sit under (Home, at /home) is active only on its own page.
 * Any other item is also active on the pages below it.
 */
export function activeNavUrl(pathname: string, urls: string[]): string | undefined {
	return urls.find((url) => {
		if (pathname === url) return true;
		const isParentOfOtherItems = urls.some((other) => isUnder(other, url));
		return !isParentOfOtherItems && isUnder(pathname, url);
	});
}
