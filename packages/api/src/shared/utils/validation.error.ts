import type { ValidationError } from '@pikslots/domain';

/**
 * A request whose fields are each fine but break a rule together, such as an
 * end time before the start. `message` says what to fix; the module's error
 * map sends it back as a 400.
 */
export function validationError(message: string): ValidationError {
  return {
    kind: 'validation',
    message,
    timestamp: new Date(),
  };
}
