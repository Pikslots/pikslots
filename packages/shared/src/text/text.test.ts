import { expect, test } from 'bun:test';
import { isNotBlank } from './text';

test.each(['Haircut', ' Haircut ', 'a'])('isNotBlank accepts %j', (value) => {
  expect(isNotBlank(value)).toBe(true);
});

test.each(['', '   ', '\t\n', null, undefined])('isNotBlank refuses %j', (value) => {
  expect(isNotBlank(value)).toBe(false);
});
