import { describe, expect, test } from 'bun:test';
import { isEmptyOrExternalUrl, isExternalUrl, safeExternalUrl } from './external-url';

describe('safeExternalUrl', () => {
  test.each([
    ['https://example.com', 'https://example.com/'],
    ['http://example.com/terms?x=1', 'http://example.com/terms?x=1'],
    ['  https://instagram.com/salon  ', 'https://instagram.com/salon'],
    ['example.com', 'https://example.com/'],
    ['www.example.com/about', 'https://www.example.com/about'],
    ['//example.com/path', 'https://example.com/path'],
  ])('keeps %j as %j', (input, expected) => {
    expect(safeExternalUrl(input)).toBe(expected);
  });

  test.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'mailto:someone@example.com',
    'file:///etc/passwd',
    '/relative/path',
    'https://',
    '',
    '   ',
  ])('refuses %j', (input) => {
    expect(safeExternalUrl(input)).toBeUndefined();
  });

  test('refuses nothing at all', () => {
    expect(safeExternalUrl(null)).toBeUndefined();
    expect(safeExternalUrl(undefined)).toBeUndefined();
  });
});

describe('isExternalUrl', () => {
  test.each([
    'https://example.com',
    'http://example.com/terms?x=1',
    '  https://instagram.com/salon  ',
    'example.com',
    'www.example.co.uk/about',
    'https://tiktok.com/@salon',
    'https://xn--bcher-kva.example',
  ])('accepts %j', (input) => {
    expect(isExternalUrl(input)).toBe(true);
  });

  test.each([
    'not a url',
    'https://not a url',
    'localhost',
    'https://localhost:3000',
    'https://192.168.0.1',
    'https://example',
    'https://-example.com',
    'https://user:pass@example.com',
    'https://bank.com@evil.com',
    'javascript:alert(1)',
    'data:text/html,hi',
    'ftp://example.com',
    '/terms',
    '',
    '   ',
  ])('refuses %j', (input) => {
    expect(isExternalUrl(input)).toBe(false);
  });
});

describe('isEmptyOrExternalUrl', () => {
  test('accepts no link', () => {
    expect(isEmptyOrExternalUrl('')).toBe(true);
    expect(isEmptyOrExternalUrl('  ')).toBe(true);
    expect(isEmptyOrExternalUrl(null)).toBe(true);
    expect(isEmptyOrExternalUrl(undefined)).toBe(true);
  });

  test('checks a link that is there', () => {
    expect(isEmptyOrExternalUrl('https://example.com')).toBe(true);
    expect(isEmptyOrExternalUrl('javascript:alert(1)')).toBe(false);
  });
});
