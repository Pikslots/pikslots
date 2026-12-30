import { Module } from '@nestjs/common';
import { ISessionRepository, IUserRepository } from '@pikslots/domain';
import { SessionController } from './session.controller';
import { SessionRepositoryImpl } from './repository/session.repository.impl';
import { SessionUsecasesFactory } from './factory/session.usecases.factory';
import { SESSION_USECASES } from './usecases';
import { UserRepositoryImpl } from '../user/repository/user.repository.impl';

@Module({
  controllers: [SessionController],
  providers: [
    SessionUsecasesFactory,
    ...SESSION_USECASES,
    {
      provide: ISessionRepository,
      useClass: SessionRepositoryImpl,
    },
    { provide: IUserRepository, useClass: UserRepositoryImpl }, // UserModule imports this module, so it cannot be imported back; the repository only needs the database.
  ],
  exports: [ISessionRepository],
})
export class SessionModule {}
