import { Service, User, ok } from '@pikslots/domain';
import type {
  ServiceRepository,
  UserRepository,
  UserRole,
} from '@pikslots/domain';
import type { SecurityContext } from '../../../shared/security/context/security.context';

// Users and services referenced by SERVICE_USER_ASSIGNMENT_TEST_DATA and the use-case tests,
// so the assign/remove permission checks have real targets to resolve.

const makeUser = (id: string, role: UserRole, businessId: string) =>
  User.create({
    id,
    username: id,
    password: 'hashed',
    businessId,
    name: { firstName: id, lastName: 'Test' },
    email: `${id}@example.com`,
    role,
    status: 'active',
    bookingUrl: id,
    createdBy: 'seed',
  });

const makeService = (id: string, businessId: string) =>
  Service.create({
    id,
    title: id,
    description: '',
    serviceAvatar: '',
    durationInMins: 30,
    bufferTimeInMins: 0,
    cost: 10,
    isHiddenFromBookingPage: false,
    businessId,
    colorCode: '#000000',
    createdBy: 'seed',
  });

export const ASSIGNMENT_TEST_USERS: User[] = [
  makeUser('owner-1', 'Business Owner', 'business-1'),
  makeUser('admin-1', 'Admin', 'business-1'),
  makeUser('owner-2', 'Business Owner', 'business-2'),
  makeUser('platform-owner-1', 'Platform Owner', 'business-1'), // switched into business-1
  makeUser('user-1', 'Standard', 'business-1'),
  makeUser('user-2', 'Standard', 'business-1'),
  makeUser('user-4', 'Standard', 'business-1'),
  makeUser('user-new', 'Standard', 'business-1'),
  makeUser('user-business-2', 'Standard', 'business-2'),
];

export const ASSIGNMENT_TEST_SERVICES: Service[] = [
  makeService('service-1', 'business-1'),
  makeService('service-2', 'business-1'),
  makeService('service-4', 'business-1'),
  makeService('service-new', 'business-1'),
  makeService('service-business-2', 'business-2'),
];

export function buildUserRepositoryStub(): UserRepository {
  return {
    findById: (id: string) =>
      Promise.resolve(
        ok(ASSIGNMENT_TEST_USERS.find((u) => u.id === id) ?? null),
      ),
  } as unknown as UserRepository;
}

export function buildServiceRepositoryStub(): ServiceRepository {
  return {
    findById: (id: string) =>
      Promise.resolve(
        ok(ASSIGNMENT_TEST_SERVICES.find((s) => s.id === id) ?? null),
      ),
  } as unknown as ServiceRepository;
}

/** Business Owner of business-1 by default; tests override fields as needed. */
export function buildSecurityContext(
  overrides: Partial<SecurityContext> = {},
): SecurityContext {
  return {
    userId: 'owner-1',
    role: 'Business Owner',
    businessId: 'business-1',
    ...overrides,
  };
}
