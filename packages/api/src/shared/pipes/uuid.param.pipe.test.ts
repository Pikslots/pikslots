import { BadRequestException } from '@nestjs/common';
import { UuidParamPipe } from './uuid.param.pipe';

describe('UuidParamPipe', () => {
  const pipe = new UuidParamPipe();
  const metadata = { type: 'param', data: 'customerId' } as const;

  it('passes a UUID through unchanged', () => {
    const id = '0198c2f4-6d1e-7c3a-9b5f-2a4d6e8f0a1c';
    expect(pipe.transform(id, metadata)).toBe(id);
  });

  it('accepts an id that has no version, as Postgres does', () => {
    const id = '00000000-0000-0000-0000-000000000001';
    expect(pipe.transform(id, metadata)).toBe(id);
  });

  it.each(['x', '', '123', '0198c2f4-6d1e-7c3a-9b5f-2a4d6e8f0a1', undefined])(
    'answers 400 naming the param for %p',
    (value) => {
      try {
        pipe.transform(value, metadata);
        throw new Error('expected the pipe to throw');
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
        expect((error as BadRequestException).getResponse()).toMatchObject({
          message: 'customerId must be a UUID',
          statusCode: 400,
        });
      }
    },
  );
});
