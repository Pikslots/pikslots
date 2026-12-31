import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
  IBusinessRepository,
  IUserRepository,
  UserRole,
} from '@pikslots/domain';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';

// Mock uuid to avoid ESM parsing issues
jest.mock('uuid', () => ({
  v7: jest.fn(() => crypto.randomUUID()),
}));

import { SecurityContext } from '../../../shared/security/context/security.context';
import { EMAIL_JOBS } from '../../../shared/queue/jobs';
import { JwtInviteService } from '../../../shared/security/jwt/jwt.invite.service';
import {
  AUDIT_LOG_QUEUE,
  EMAIL_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import { InviteUserUsecaseImpl } from './invite.user.usecase.impl';

describe('InviteUserUsecaseImpl', () => {
  const createUseCase = async (
    role: UserRole,
    userId: string,
    businessId: string | null = role === 'Platform Owner' ? null : 'business-1', // the caller's own business
  ): Promise<InviteUserUsecaseImpl> => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        InviteUserUsecaseImpl,
        {
          provide: IUserRepository,
          useClass: UserRepositoryTestImpl,
        },
        { provide: IBusinessRepository, useClass: BusinessRepositoryTestImpl },
        {
          provide: SecurityContext,
          useValue: {
            role,
            userId,
            businessId,
          },
        },
        {
          provide: getQueueToken(EMAIL_QUEUE),
          useValue: { add: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: JwtInviteService,
          useValue: {
            signInviteToken: jest.fn().mockReturnValue('token'),
            inviteLifetimeText: jest.fn().mockReturnValue('7 days'),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: jest.fn().mockReturnValue('http://frontend'),
          },
        },
        {
          provide: getQueueToken(AUDIT_LOG_QUEUE),
          useValue: { add: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    return moduleRef.get(InviteUserUsecaseImpl);
  };

  const buildCommand = (role: UserRole) => {
    const safeRole = role.toLowerCase().replace(/\s+/g, '-');

    return {
      username: `${safeRole}-${Date.now()}`,
      name: {
        firstName: 'John',
        lastName: 'Doe',
      },
      email: `${safeRole}-${Date.now()}@test.com`,
      phone: '+1000000000',
      role,
      businessId: 'business-1',
    };
  };

  describe('Platform Owner permissions', () => {
    it.each([
      'Business Owner',
      'Admin',
      'Enhanced',
      'Standard',
      'No Access',
    ] as UserRole[])('can invite %s', async (role) => {
      const useCase = await createUseCase(
        'Platform Owner',
        'user-platform-owner-1',
      );

      const result = await useCase.execute(buildCommand(role));
      expect(result.ok).toBe(true);

      if (result.ok) {
        expect(result.value.message).toBe('success');
        expect(typeof result.value.id).toBe('string');
      }
    });
  });

  describe('Business Owner permissions', () => {
    it('cannot invite Platform Owner', async () => {
      const useCase = await createUseCase(
        'Business Owner',
        'user-business-owner-1',
      );

      const result = await useCase.execute(buildCommand('Platform Owner'));

      expect(result.ok).toBe(false);

      if (!result.ok && result.error.kind === 'inviter_not_authorized') {
        expect(result.error.inviterRole).toBe('Business Owner');
        expect(result.error.attemptedRole).toBe('Platform Owner');
      } else {
        throw new Error('Expected inviter_not_authorized error');
      }
    });
  });

  describe('Admin permissions', () => {
    it.each(['Platform Owner', 'Business Owner'] as UserRole[])(
      'cannot invite %s',
      async (role) => {
        const useCase = await createUseCase('Admin', 'user-admin-1');

        const result = await useCase.execute(buildCommand(role));

        expect(result.ok).toBe(false);

        if (!result.ok && result.error.kind === 'inviter_not_authorized') {
          expect(result.error.inviterRole).toBe('Admin');
          expect(result.error.attemptedRole).toBe(role);
        } else {
          throw new Error('Expected inviter_not_authorized error');
        }
      },
    );
  });

  describe('Enhanced, Standard and No Access permissions', () => {
    it.each(['Enhanced', 'Standard', 'No Access'] as UserRole[])(
      '%s cannot invite anyone',
      async (callerRole) => {
        const userId =
          callerRole === 'Enhanced'
            ? 'user-enhanced-1'
            : callerRole === 'Standard'
              ? 'user-standard-1'
              : 'user-no-access-1';

        const useCase = await createUseCase(callerRole, userId);

        const result = await useCase.execute(buildCommand('Standard'));

        expect(result.ok).toBe(false);

        if (!result.ok && result.error.kind === 'inviter_not_authorized') {
          expect(result.error.inviterRole).toBe(callerRole);
          expect(result.error.attemptedRole).toBe('Standard');
        } else {
          throw new Error('Expected inviter_not_authorized error');
        }
      },
    );
  });

  describe('business check', () => {
    it.each([
      ['Business Owner', 'user-business-owner-1'],
      ['Admin', 'user-admin-1'],
    ] as [UserRole, string][])(
      '%s cannot invite into another business',
      async (callerRole, userId) => {
        const useCase = await createUseCase(callerRole, userId, 'business-2');
        const command = buildCommand('Standard'); // targets business-1

        const result = await useCase.execute(command);

        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.error.kind).toBe('inviter_not_authorized');

        const repo = new UserRepositoryTestImpl();
        const saved = await repo.existsByEmail(command.email);
        expect(saved.ok && saved.value).toBe(false);
      },
    );

    it('lets an Admin invite into their own business', async () => {
      const useCase = await createUseCase(
        'Admin',
        'user-admin-1',
        'business-1',
      );

      const result = await useCase.execute(buildCommand('Standard'));

      expect(result.ok).toBe(true);
    });

    it('lets a Platform Owner invite into any business', async () => {
      const useCase = await createUseCase(
        'Platform Owner',
        'user-platform-owner-1',
        'business-2',
      );

      const result = await useCase.execute(buildCommand('Admin')); // targets business-1

      expect(result.ok).toBe(true);
    });

    it('returns business_not_found when the business does not exist', async () => {
      const useCase = await createUseCase(
        'Platform Owner',
        'user-platform-owner-1',
      );

      const result = await useCase.execute({
        ...buildCommand('Admin'),
        businessId: 'business-missing',
      });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.kind).toBe('business_not_found');
    });
  });

  describe('Duplicate user validation', () => {
    it('returns user_already_exists when email exists', async () => {
      const useCase = await createUseCase(
        'Platform Owner',
        'user-platform-owner-1',
      );

      const result = await useCase.execute({
        ...buildCommand('Standard'),
        email: 'alice@pikslots.com',
      });

      expect(result.ok).toBe(false);

      if (!result.ok) {
        expect(result.error.kind).toBe('user_already_exists');
      }
    });

    it('returns user_already_exists when username exists', async () => {
      const useCase = await createUseCase(
        'Platform Owner',
        'user-platform-owner-1',
      );

      const result = await useCase.execute({
        ...buildCommand('Standard'),
        username: 'platform_owner',
      });

      expect(result.ok).toBe(false);

      if (!result.ok) {
        expect(result.error.kind).toBe('user_already_exists');
      }
    });
  });

  describe('invite emails', () => {
    const createUseCaseWithEmailSpy = async () => {
      const queueEmail = jest.fn().mockResolvedValue(undefined);
      const signInviteToken = jest.fn().mockReturnValue('token');
      const moduleRef: TestingModule = await Test.createTestingModule({
        providers: [
          InviteUserUsecaseImpl,
          { provide: IUserRepository, useClass: UserRepositoryTestImpl },
          {
            provide: IBusinessRepository,
            useClass: BusinessRepositoryTestImpl,
          },
          {
            provide: SecurityContext,
            useValue: {
              role: 'Platform Owner',
              userId: 'user-platform-owner-1',
              businessId: null,
            },
          },
          {
            provide: getQueueToken(EMAIL_QUEUE),
            useValue: { add: queueEmail },
          },
          {
            provide: JwtInviteService,
            useValue: {
              signInviteToken,
              inviteLifetimeText: jest.fn().mockReturnValue('7 days'),
            },
          },
          {
            provide: ConfigService,
            useValue: {
              getOrThrow: jest.fn().mockReturnValue('http://frontend'),
            },
          },
          {
            provide: getQueueToken(AUDIT_LOG_QUEUE),
            useValue: { add: jest.fn().mockResolvedValue(undefined) },
          },
        ],
      }).compile();

      return {
        useCase: moduleRef.get(InviteUserUsecaseImpl),
        queueEmail,
        signInviteToken,
        repo: moduleRef.get<UserRepositoryTestImpl>(IUserRepository),
      };
    };

    it('queues the welcome email with an accept link to an invited Business Owner', async () => {
      const { useCase, queueEmail } = await createUseCaseWithEmailSpy();
      const command = buildCommand('Business Owner');

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      expect(queueEmail).toHaveBeenCalledTimes(1);
      expect(queueEmail).toHaveBeenCalledWith(EMAIL_JOBS.SEND, {
        to: command.email,
        subject: 'Welcome to Pikslots',
        template: 'welcome',
        context: {
          firstName: 'John',
          email: command.email,
          role: 'Business Owner',
          acceptUrl: 'http://frontend/user-invite?jid=token',
          expiresIn: '7 days',
        },
      });
    });

    it("signs the link with the new user's invite link id", async () => {
      const { useCase, signInviteToken, repo } =
        await createUseCaseWithEmailSpy();

      const result = await useCase.execute(buildCommand('Standard'));

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const find = await repo.findById(result.value.id);
      if (!find.ok || !find.value) throw new Error('invited user not saved');
      expect(find.value.inviteTokenId).toEqual(expect.any(String));
      expect(signInviteToken).toHaveBeenCalledWith(
        expect.objectContaining({ jti: find.value.inviteTokenId }),
      );
    });

    it.each(['Admin', 'Enhanced', 'Standard'] as UserRole[])(
      'queues the user-invite email for an invited %s',
      async (role) => {
        const { useCase, queueEmail } = await createUseCaseWithEmailSpy();

        const result = await useCase.execute(buildCommand(role));

        expect(result.ok).toBe(true);
        expect(queueEmail).toHaveBeenCalledTimes(1);
        const [, options] = queueEmail.mock.calls[0] as [
          string,
          { template: string; context: { businessName: string } },
        ];
        expect(options.template).toBe('user-invite');
        expect(options.context.businessName).toBe("Alice's Salon & Spa"); // read from the business record
      },
    );

    it('queues no email for an invited No Access user', async () => {
      const { useCase, queueEmail } = await createUseCaseWithEmailSpy();

      const result = await useCase.execute(buildCommand('No Access'));

      expect(result.ok).toBe(true);
      expect(queueEmail).not.toHaveBeenCalled();
    });
  });
});
