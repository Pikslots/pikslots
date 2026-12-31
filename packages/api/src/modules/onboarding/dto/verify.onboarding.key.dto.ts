import { ApiProperty } from '@nestjs/swagger';
import type { OnboardingVerifyKeyInput } from '@pikslots/shared';
import { PikSlotsStringValidation } from '../../../shared/decorators/validations';

export class VerifyOnboardingKeyDto implements OnboardingVerifyKeyInput {
  @ApiProperty({
    example: 'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ',
    description:
      'The key the API prints when it starts on an empty database. Spaces, dashes and case are ignored.',
  })
  @PikSlotsStringValidation(1, 64)
  onboardingKey: string;
}
