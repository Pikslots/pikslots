import { Cacheable } from 'cacheable';
import { OnboardingKeyService } from './onboarding.key.service';

describe('OnboardingKeyService', () => {
  let service: OnboardingKeyService;

  beforeEach(() => {
    service = new OnboardingKeyService(new Cacheable()); // in-memory only
  });

  it('makes a key of six readable groups of four', async () => {
    const key = await service.getOrCreate();

    expect(key).toMatch(/^([A-HJ-NP-Z2-9]{4}-){5}[A-HJ-NP-Z2-9]{4}$/);
  });

  it('returns the same key until it is deleted', async () => {
    const first = await service.getOrCreate();

    expect(await service.getOrCreate()).toBe(first);

    await service.delete();

    expect(await service.getOrCreate()).not.toBe(first);
  });

  it('matches the key however it is typed', async () => {
    const key = await service.getOrCreate();

    expect(await service.matches(key)).toBe(true);
    expect(await service.matches(key.toLowerCase())).toBe(true);
    expect(await service.matches(key.replace(/-/g, ' '))).toBe(true);
    expect(await service.matches(` ${key.replace(/-/g, '')} `)).toBe(true);
  });

  it('refuses any other key', async () => {
    const key = await service.getOrCreate();
    const other = key.replace(/^./, key.startsWith('A') ? 'B' : 'A');

    expect(await service.matches(other)).toBe(false);
    expect(await service.matches('')).toBe(false);
    expect(await service.matches(`${key}A`)).toBe(false);
  });

  it('refuses every key when there is none, and after it is deleted', async () => {
    expect(await service.matches('ABCD-EFGH-JKLM-NPQR-STUV-WXYZ')).toBe(false);

    const key = await service.getOrCreate();
    await service.delete();

    expect(await service.matches(key)).toBe(false);
  });
});
