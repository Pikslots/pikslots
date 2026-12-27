import type { ConfigService } from '@nestjs/config';
import type { Env } from './shared/config/env';
import { HealtController } from './health.controller';

function controllerWith(values: Partial<Env>): HealtController {
  const config = {
    get: (key: keyof Env) => values[key],
  } as unknown as ConfigService<Env, true>;
  return new HealtController(config);
}

describe('HealtController', () => {
  it('reports the version the image was built with', () => {
    expect(controllerWith({ APP_VERSION: '1.4.0' }).healthCheck()).toEqual({
      status: 'up',
      version: '1.4.0',
    });
  });
});
