import { getQueueToken } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import {
  IBusinessRepository,
  IUserRepository,
  User,
  UserNotFoundError,
} from '@pikslots/domain';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { USER_TEST_DATA } from '../repository/user.test.data';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { ResendInviteUseCaseImpl } from './resend.invite.usecase.impl';
import { PikslotEmailService } from 'src/shared/email/pikslot.email.service';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { JwtInviteService } from 'src/shared/security/jwt/jwt.invite.service';
import { AUDIT_LOG_QUEUE } from 'src/shared/queue/jobs/pikslot.events';

type SentEmail = {
  to: string;
  template: string;
  context: { acceptUrl: string };
};

describe('ResendInviteUseCaseImpl', () => {
  let useCase: ResendInviteUseCaseImpl;
  let jwtService: jest.Mocked<JwtInviteService>;
  let emailService: jest.Mocked<PikslotEmailService>;
  let auditLogQueue: { add: jest.Mock };
  let securityContext: SecurityContext;
  let repo: UserRepositoryTestImpl;
  let originalUsers: User[];

  beforeEach(async () => {
    if (!originalUsers) originalUsers = [...USER_TEST_DATA];
    USER_TEST_DATA.length = 0;
    USER_TEST_DATA.push(...originalUsers);

    auditLogQueue = { add: jest.fn().mockResolvedValue(undefined) };
    securityContext = {
      userId: 'user-admin-1',
      role: 'Admin',
      businessId: 'business-1',
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        ResendInviteUseCaseImpl,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: IBusinessRepository, useClass: BusinessRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
        {
          provide: PikslotEmailService,
          useValue: { sendEmail: jest.fn().mockResolvedValue({ ok: true }) },
        },
        {
          provide: JwtInviteService,
          useValue: {
            isInviteExpired: jest.fn().mockReturnValue(true),
            signInviteToken: jest.fn().mockReturnValue('new-token'),
          },
        },
        {
          provide: ConfigService,
          useValue: { getOrThrow: jest.fn().mockReturnValue('http://app') },
        },
        { provide: getQueueToken(AUDIT_LOG_QUEUE), useValue: auditLogQueue },
      ],
    }).compile();

    useCase = moduleRef.get(ResendInviteUseCaseImpl);
    jwtService = moduleRef.get(JwtInviteService);
    emailService = moduleRef.get(PikslotEmailService);
    repo = moduleRef.get(IUserRepository);
  });

  const invitedAtOf = async (userId: string): Promise<Date | null> => {
    const find = await repo.findById(userId);
    if (!find.ok || !find.value) throw new Error('user not found in fixture');
    return find.value.invitedAt;
  };

  it('sends a fresh invite link and restarts invitedAt when the invite has expired', async () => {
    const before = await invitedAtOf('user-standard-1');

    const result = await useCase.execute({ userId: 'user-standard-1' });

    expect(result.ok).toBe(true);
    const sent = emailService.sendEmail.mock
      .calls[0][0] as unknown as SentEmail;
    expect(sent.to).toBe('eve@acme.com');
    expect(sent.template).toBe('user-invite');
    expect(sent.context.acceptUrl).toBe('http://app/user-invite?jid=new-token');
    const after = await invitedAtOf('user-standard-1');
    expect(after).not.toBe(before);
    expect(after!.getTime()).toBeGreaterThanOrEqual(before!.getTime());
    expect(auditLogQueue.add).toHaveBeenCalledTimes(1);
  });

  it('uses the welcome template for a Business Owner', async () => {
    securityContext.role = 'Platform Owner';
    securityContext.userId = 'user-platform-owner-1';

    const result = await useCase.execute({ userId: 'user-business-owner-1' });

    expect(result.ok).toBe(true);
    const sent = emailService.sendEmail.mock
      .calls[0][0] as unknown as SentEmail;
    expect(sent.template).toBe('welcome');
  });

  it('returns invite_not_expired when the latest invite is still valid', async () => {
    jwtService.isInviteExpired.mockReturnValue(false);

    const result = await useCase.execute({ userId: 'user-standard-1' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invite_not_expired');
    expect(emailService.sendEmail).not.toHaveBeenCalled();
  });

  it('returns user_not_found when user missing', async () => {
    const result = await useCase.execute({ userId: 'non-existent' });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('user_not_found');
      expect((result.error as UserNotFoundError).value).toBe('non-existent');
    }
  });

  it('returns invite_already_accepted when user is no longer invited', async () => {
    const find = await repo.findById('user-standard-1');
    if (!find.ok || !find.value) throw new Error('user not found in fixture');
    await repo.update(find.value.acceptInvite('pw', 'test'));

    const result = await useCase.execute({ userId: 'user-standard-1' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invite_already_accepted');
    expect(emailService.sendEmail).not.toHaveBeenCalled();
  });

  it('returns user_management_not_authorized for a caller from another business', async () => {
    securityContext.businessId = 'business-2';

    const result = await useCase.execute({ userId: 'user-standard-1' });

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.error.kind).toBe('user_management_not_authorized');
    expect(emailService.sendEmail).not.toHaveBeenCalled();
  });

  it('returns user_no_access for a No Access user', async () => {
    const result = await useCase.execute({ userId: 'user-no-access-1' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('user_no_access');
    expect(emailService.sendEmail).not.toHaveBeenCalled();
  });

  it('returns infrastructure error and keeps invitedAt when the email fails', async () => {
    const before = await invitedAtOf('user-standard-1');
    emailService.sendEmail.mockResolvedValue({
      ok: false,
      error: {
        kind: 'infrastructure',
        message: 'smtp down',
        timestamp: new Date(),
      },
    } as never);

    const result = await useCase.execute({ userId: 'user-standard-1' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('infrastructure');
    expect(await invitedAtOf('user-standard-1')).toBe(before);
    expect(auditLogQueue.add).not.toHaveBeenCalled();
  });
});
