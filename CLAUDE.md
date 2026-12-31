# Project rules

## Use cases: one per file

- Never put more than one use case in a single file. Each use case gets its own file, in both `packages/domain` and `packages/api`.
- Domain: `packages/domain/src/<module>/usecase/<name>.usecase.ts` holds only that use case's symbol, interface, command and result types. Export it from the folder's `index.ts`.
- API: `packages/api/src/modules/<module>/.../<name>.usecase.impl.ts` holds only that use case's implementation. Its tests go in `<name>.usecase.impl.test.ts` next to it.
- Errors or types that several use cases share go in the module's `errors/index.ts` (or another shared file), not in one of the use case files.

## Comments: after the terminator, not above the line

- A comment about a single line (a field, property, variable or statement) goes on that same line, after its terminator (`;` or `,`), not on its own line above it.

```ts
// Do
export interface CustomerRescheduleBookingCommand {
  token: string;
  code: string;
  bookingStartTime: string; // ISO 8601 UTC. The end follows from the booking's duration.
}

// Don't
export interface CustomerRescheduleBookingCommand {
  token: string;
  code: string;
  /** ISO 8601 UTC. The end follows from the booking's duration. */
  bookingStartTime: string;
}
```

## Imports: relative, not `src/`

- In `packages/api`, import other files of the package by relative path, never through the `src/` alias. This holds in new files and in any file you change.

```ts
// Do
import { PikslotEmailService } from '../../../shared/email/pikslot.email.service';

// Don't
import { PikslotEmailService } from 'src/shared/email/pikslot.email.service';
```
