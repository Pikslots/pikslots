import { describe, expect, it } from 'bun:test';
import { copyTitle } from './copy-title';

const format = (title: string) => `${title} (copy)`;

describe('copyTitle', () => {
	it('formats the title as a copy', () => {
		expect(copyTitle('Haircut', format)).toBe('Haircut (copy)');
	});

	it('shortens a long title so the result stays within 255 characters', () => {
		const result = copyTitle('a'.repeat(255), format);

		expect(result).toHaveLength(255);
		expect(result.endsWith(' (copy)')).toBe(true);
	});
});
