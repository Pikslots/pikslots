import request from 'supertest';
import type { UserRole } from '@pikslots/domain';
import {
  CLASS_SESSION_ENDPOINTS,
  type EditClassSessionRequest,
  type RegisterClassSessionRequest,
} from '@pikslots/shared';

import { endpointFor } from '../../common/endpoint-path';
import { authHeader, tokenFor } from '../../common/auth';
import type { SupertestResponse } from '../../common/http-envelope';
import { setupBookingTestContext } from '../../booking/support/booking-test-context';
import type { BookingTestContext } from '../../booking/support/booking-test-context';
import {
  createCustomerForBusiness,
  createOwningBusiness,
  createStaffUser,
} from '../../booking/support/booking-fixtures';
import { createClass } from '../../class/support/class-fixtures';

/**
 * Reuses the Booking suite's context: it already boots the real app and
 * cleans up businesses then users. class_sessions, class_session_guests,
 * classes and customers all cascade from businesses, so nothing else needs
 * tracking. createdClassIds is only there because createClass() pushes to it.
 */
export type ClassSessionTestContext = BookingTestContext & {
  createdClassIds: string[];
};

export function setupClassSessionTestContext(): ClassSessionTestContext {
  const ctx = setupBookingTestContext() as ClassSessionTestContext;
  ctx.createdClassIds = [];
  return ctx;
}

export interface ClassSessionWorld {
  businessId: string;
  classId: string;
  providerId: string; // Standard user who runs the session
  otherStaffId: string; // Admin in the same business
  customerIds: string[];
}

/** A business with one class (10 seats), two staff users and three customers. */
export async function createClassSessionWorld(
  ctx: ClassSessionTestContext,
): Promise<ClassSessionWorld> {
  const businessId = await createOwningBusiness(ctx);
  const cls = await createClass(ctx, businessId, {
    seats: 10,
    cost: 1500,
    durationInMins: 60,
  });
  const { id: providerId } = await createStaffUser(ctx, businessId, 'Standard');
  const { id: otherStaffId } = await createStaffUser(ctx, businessId, 'Admin');
  const customerIds = [
    await createCustomerForBusiness(ctx, businessId),
    await createCustomerForBusiness(ctx, businessId),
    await createCustomerForBusiness(ctx, businessId),
  ];
  return { businessId, classId: cls.id, providerId, otherStaffId, customerIds };
}

export function registerPayload(
  world: ClassSessionWorld,
  overrides: Partial<RegisterClassSessionRequest> = {},
): RegisterClassSessionRequest {
  return {
    businessId: world.businessId,
    classId: world.classId,
    userId: world.providerId,
    startTime: '2026-12-16T15:00:00.000Z',
    endTime: '2026-12-16T16:00:00.000Z',
    cost: 1500,
    durationInMins: 60,
    seats: 2,
    customerIds: world.customerIds.slice(0, 2),
    label: 'Confirmed',
    notes: 'e2e class session',
    ...overrides,
  };
}

export function editPayload(
  world: ClassSessionWorld,
  overrides: Partial<EditClassSessionRequest> = {},
): EditClassSessionRequest {
  return {
    userId: world.providerId,
    startTime: '2026-12-16T15:00:00.000Z',
    endTime: '2026-12-16T16:00:00.000Z',
    cost: 1500,
    durationInMins: 60,
    seats: 2,
    customerIds: world.customerIds.slice(0, 2),
    ...overrides,
  };
}

/** Token for a real staff user (userId) or a synthetic actor (no userId). */
export async function tokenAs(
  ctx: ClassSessionTestContext,
  role: UserRole,
  businessId: string | null,
  userId?: string,
): Promise<string> {
  return tokenFor(ctx.sessionCacheService, role, businessId, userId);
}

export async function registerClassSession(
  ctx: ClassSessionTestContext,
  payload: RegisterClassSessionRequest,
  token: string,
): Promise<SupertestResponse> {
  return request(ctx.app.getHttpServer())
    .post(CLASS_SESSION_ENDPOINTS.REGISTER)
    .set(authHeader(token))
    .send(payload);
}

let sessionsCreated = 0;

/** A different day for each call: a provider can't run two sessions at once. */
function nextFreeHour(): { startTime: string; endTime: string } {
  const day = new Date(Date.UTC(2027, 1, 1 + sessionsCreated++, 15));
  return {
    startTime: day.toISOString(),
    endTime: new Date(day.getTime() + 60 * 60_000).toISOString(),
  };
}

/**
 * Registers as a real Admin of the business and returns the new session id.
 * Each session gets its own day unless the test gives a time.
 */
export async function createClassSession(
  ctx: ClassSessionTestContext,
  world: ClassSessionWorld,
  overrides: Partial<RegisterClassSessionRequest> = {},
): Promise<string> {
  const response = await registerClassSession(
    ctx,
    registerPayload(world, { ...nextFreeHour(), ...overrides }),
    await tokenAs(ctx, 'Admin', world.businessId, world.otherStaffId),
  );
  if (response.status !== 201) {
    throw new Error(
      `createClassSession failed: ${response.status} ${JSON.stringify(response.body)}`,
    );
  }
  return (response.body as { data: { id: string } }).data.id;
}

export async function editClassSession(
  ctx: ClassSessionTestContext,
  classSessionId: string,
  payload: EditClassSessionRequest,
  token: string,
): Promise<SupertestResponse> {
  return request(ctx.app.getHttpServer())
    .patch(endpointFor(CLASS_SESSION_ENDPOINTS.EDIT, { classSessionId }))
    .set(authHeader(token))
    .send(payload);
}

export async function deleteClassSession(
  ctx: ClassSessionTestContext,
  classSessionId: string,
  token: string,
): Promise<SupertestResponse> {
  return request(ctx.app.getHttpServer())
    .delete(endpointFor(CLASS_SESSION_ENDPOINTS.DELETE, { classSessionId }))
    .set(authHeader(token));
}

export async function findClassSessionById(
  ctx: ClassSessionTestContext,
  classSessionId: string,
  token: string,
): Promise<SupertestResponse> {
  return request(ctx.app.getHttpServer())
    .get(endpointFor(CLASS_SESSION_ENDPOINTS.FIND_BY_ID, { classSessionId }))
    .set(authHeader(token));
}

export async function findClassSessionsByBusiness(
  ctx: ClassSessionTestContext,
  businessId: string,
  query: { startDateTime: string; endDateTime: string; userId?: string },
  token: string,
): Promise<SupertestResponse> {
  return request(ctx.app.getHttpServer())
    .get(
      endpointFor(CLASS_SESSION_ENDPOINTS.FIND_ALL_BY_BUSINESS, { businessId }),
    )
    .query(query)
    .set(authHeader(token));
}

export async function findClassSessionsByCustomer(
  ctx: ClassSessionTestContext,
  businessId: string,
  customerId: string,
  token: string,
): Promise<SupertestResponse> {
  return request(ctx.app.getHttpServer())
    .get(
      endpointFor(CLASS_SESSION_ENDPOINTS.FIND_ALL_BY_BUSINESS_FOR_CUSTOMER, {
        businessId,
        customerId,
      }),
    )
    .set(authHeader(token));
}

export async function guestIdsInDb(
  ctx: ClassSessionTestContext,
  classSessionId: string,
): Promise<string[]> {
  const rows = await ctx.db
    .selectFrom('class_session_guests')
    .select('customer_id')
    .where('class_session_id', '=', classSessionId)
    .execute();
  return rows.map((row) => row.customer_id).sort();
}
