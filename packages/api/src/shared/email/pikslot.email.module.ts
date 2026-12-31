import { Global, Module } from '@nestjs/common';
import { EmailConfigModule } from './email.config';
import { EmailProcessor } from './email.processor';
import { PikslotEmailService } from './pikslot.email.service';

@Global()
@Module({
  imports: [EmailConfigModule],
  providers: [PikslotEmailService, EmailProcessor],
  exports: [EmailConfigModule, PikslotEmailService],
})
export class PikslotEmailModule {}
