import {
  BadRequestException,
  Injectable,
  type ArgumentMetadata,
  type PipeTransform,
} from '@nestjs/common';
import { PikslotsBaseErrorResponse } from 'src/shared/types/base.error.response';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i; // what a Postgres uuid column accepts, whatever the version

/**
 * Answers 400 for an id in the path that is not a UUID. Without it the value
 * reaches a uuid column and Postgres rejects the query, which comes out as 500.
 *
 * Usage: `@Param('customerId', UuidParamPipe) customerId: string`
 */
@Injectable()
export class UuidParamPipe implements PipeTransform<unknown, string> {
  transform(value: unknown, metadata: ArgumentMetadata): string {
    if (typeof value === 'string' && UUID.test(value)) return value;

    throw new BadRequestException(
      new PikslotsBaseErrorResponse(
        `${metadata.data ?? 'id'} must be a UUID`,
        400,
      ),
    );
  }
}
