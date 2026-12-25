import { Global, Module } from '@nestjs/common';
import { SecurityContext } from './context/security.context';
import { PasswordHashingService } from './hashing/password.hashing.service';
import { JwtInviteService } from './jwt/jwt.invite.service';
import { RolesGuard } from './guards/roles.guard';
import { EncryptionService } from './encryption/encryption.service';
import { SigningKeyService } from './signing/signing.key.service';

@Global()
@Module({
  providers: [
    SigningKeyService,
    JwtInviteService,
    SecurityContext,
    PasswordHashingService,
    RolesGuard,
    EncryptionService,
  ],
  exports: [
    SigningKeyService,
    JwtInviteService,
    SecurityContext,
    PasswordHashingService,
    RolesGuard,
    EncryptionService,
  ],
})
export class PikslotsSecurityModule {}
