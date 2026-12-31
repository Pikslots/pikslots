import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { UserRole, UserWorkingHours } from '@pikslots/domain';
import {
  BUSINESS_ENDPOINTS,
  SERVICE_ENDPOINTS,
  SERVICE_GROUP_ENDPOINTS,
} from '@pikslots/shared';

import { unique } from '../../common/unique-id';
import { authHeader, tokenFor } from '../../common/auth';
import { waitFor } from '../../common/wait-for';
import type { PublicBookingPageTestContext } from './public-booking-page-test-context';
import { workingHourToUTC } from '@pikslots/datetime';

const DEFAULT_WORKING_HOURS: UserWorkingHours = {
  monday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  tuesday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  wednesday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  thursday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  friday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  saturday: { enabled: false, openTime: '09:00', closeTime: '17:00' },
  sunday: { enabled: false, openTime: '09:00', closeTime: '17:00' },
};

// ── Business / user setup ────────────────────────────────────────────────

async function insertUser(
  ctx: PublicBookingPageTestContext,
  businessId: string,
  role: UserRole,
): Promise<string> {
  const id = randomUUID();
  const suffix = randomUUID().replace(/-/g, '').slice(0, 16);

  await ctx.db
    .insertInto('users')
    .values({
      id,
      business_id: businessId,
      username: `e2e${suffix}`,
      password: 'e2e-unused-password-hash',
      first_name: 'E2E',
      last_name: role.replace(/\s+/g, ''),
      email: `${suffix}@example.com`,
      phone: null,
      role,
      status: 'active',
      avatar_url: null,
      email_verified: true,
      booking_url: `https://example.com/book/${suffix}`,
      notification_mode: 'all',
      notification_sound_enabled: true,
      notification_sound_type: 'chime',
      reminder_enabled: true,
      reminder_mins_before: 10,
      reminder_sound_type: 'chime',
      user_working_hours: DEFAULT_WORKING_HOURS,
      last_login_at: null,
      suspended_reason: null,
      created_at: new Date(),
      created_by: id,
      updated_at: new Date(),
      updated_by: id,
      deleted_at: null,
      deleted_by: null,
      is_deleted: false,
    })
    .execute();

  ctx.createdUserIds.push(id);
  return id;
}

/** Registers a real business (with a fresh owner) through the real HTTP endpoint. */
export async function createBusiness(
  ctx: PublicBookingPageTestContext,
): Promise<{ id: string; slug: string; ownerId: string }> {
  // Placeholder until the real USER_ASSIGN_TO_BUSINESS job sets the registered business's id
  const ownerId = await insertUser(ctx, randomUUID(), 'Business Owner');
  const slug = unique('e2e-pbp-biz');

  await request(ctx.app.getHttpServer())
    .post(BUSINESS_ENDPOINTS.REGISTER)
    // The caller becomes the owner, so register as that (real) user with Platform Owner rights
    .set(
      authHeader(
        await tokenFor(
          ctx.sessionCacheService,
          'Platform Owner',
          null,
          ownerId,
        ),
      ),
    )
    .send({
      slug,
      name: `E2E Business ${slug}`,
      industry: 'fitness',
      defaultTimeZone: 'America/New_York',
    })
    .expect(201);

  const row = await ctx.db
    .selectFrom('businesses')
    .select('id')
    .where('slug', '=', slug)
    .executeTakeFirstOrThrow();

  ctx.createdBusinessIds.push(row.id);
  return { id: row.id, slug, ownerId };
}

/** Inserts a real user row directly under the given business (team member for the public page). */
export async function createTeamMember(
  ctx: PublicBookingPageTestContext,
  businessId: string,
  role: UserRole = 'Standard',
): Promise<string> {
  return insertUser(ctx, businessId, role);
}

// ── Service registration ─────────────────────────────────────────────────

export interface RegisterServiceOverrides {
  title?: string;
  isHiddenFromBookingPage?: boolean;
  associatedServiceGroups?: string[];
  associatedUsers?: string[];
}

/** Registers a real service through the real HTTP endpoint; resolves the row id by (title, businessId) since the endpoint only echoes {message:'success'}. */
export async function registerService(
  ctx: PublicBookingPageTestContext,
  businessId: string,
  overrides: RegisterServiceOverrides = {},
): Promise<{ id: string; title: string }> {
  const title = overrides.title ?? unique('E2E Service');
  const associatedUsers = overrides.associatedUsers ?? [
    await createTeamMember(ctx, businessId),
  ];

  await request(ctx.app.getHttpServer())
    .post(SERVICE_ENDPOINTS.REGISTER)
    .set(
      authHeader(await tokenFor(ctx.sessionCacheService, 'Admin', businessId)),
    )
    .send({
      title,
      description: 'An e2e test service',
      serviceAvatar: '',
      durationInMins: 30,
      bufferTimeInMins: 10,
      cost: 2500,
      businessId,
      isHiddenFromBookingPage: overrides.isHiddenFromBookingPage ?? false,
      associatedUsers,
      associatedServiceGroups: overrides.associatedServiceGroups ?? [],
      colorCode: '#F54927',
    })
    .expect(201);

  const row = await ctx.db
    .selectFrom('services')
    .select('id')
    .where('title', '=', title)
    .where('business_id', '=', businessId)
    .executeTakeFirstOrThrow();

  // Team members are assigned by a background job, and the booking page only
  // books an assigned one, so wait for it
  await waitForActiveServiceUserAssignmentCount(
    ctx,
    row.id,
    associatedUsers.length,
  );

  return { id: row.id, title };
}

// ── Service group registration ───────────────────────────────────────────

export interface RegisterServiceGroupOverrides {
  name?: string;
  associatedServices?: string[];
}

/** Registers a real service group through the real HTTP endpoint; resolves the row id by (name, businessId) since the endpoint only echoes {message:'success'}. */
export async function registerServiceGroup(
  ctx: PublicBookingPageTestContext,
  businessId: string,
  overrides: RegisterServiceGroupOverrides = {},
): Promise<{ id: string; name: string }> {
  const name = overrides.name ?? unique('E2E Service Group');

  await request(ctx.app.getHttpServer())
    .post(SERVICE_GROUP_ENDPOINTS.REGISTER)
    .set(
      authHeader(await tokenFor(ctx.sessionCacheService, 'Admin', businessId)),
    )
    .send({
      name,
      businessId,
      associatedServices: overrides.associatedServices ?? [],
    })
    .expect(201);

  const row = await ctx.db
    .selectFrom('service_groups')
    .select('id')
    .where('name', '=', name)
    .where('business_id', '=', businessId)
    .executeTakeFirstOrThrow();

  return { id: row.id, name };
}

// ── Waiting on the async sync workers ────────────────────────────────────
// Registering a service with associatedServiceGroups/associatedUsers only
// enqueues real BullMQ jobs; the assignment rows are written by the real
// worker asynchronously. Polling the DB directly (rather than the public
// page endpoint under test) keeps setup verification independent of the
// thing being tested.

export async function waitForActiveServiceGroupAssignmentCount(
  ctx: PublicBookingPageTestContext,
  serviceGroupId: string,
  expectedCount: number,
): Promise<void> {
  await waitFor(async () => {
    const rows = await ctx.db
      .selectFrom('service_group_assignments')
      .select('id')
      .where('service_group_id', '=', serviceGroupId)
      .where('is_deleted', '=', false)
      .execute();
    return rows.length === expectedCount;
  });
}

export async function waitForActiveServiceUserAssignmentCount(
  ctx: PublicBookingPageTestContext,
  serviceId: string,
  expectedCount: number,
): Promise<void> {
  await waitFor(async () => {
    const rows = await ctx.db
      .selectFrom('service_user_assignments')
      .select('id')
      .where('service_id', '=', serviceId)
      .where('is_deleted', '=', false)
      .execute();
    return rows.length === expectedCount;
  });
}

// ── Classes and class sessions ───────────────────────────────────────────
// Inserted straight into the tables: these tests are about what the public
// page shows and books, not about the dashboard endpoints that create them.

export interface InsertClassOverrides {
  title?: string;
  seats?: number;
  isHiddenFromBookingPage?: boolean;
  isDeleted?: boolean;
}

export async function insertClass(
  ctx: PublicBookingPageTestContext,
  businessId: string,
  createdBy: string,
  overrides: InsertClassOverrides = {},
): Promise<{ id: string; title: string }> {
  const id = randomUUID();
  const title = overrides.title ?? unique('E2E Class');
  const now = new Date();
  await ctx.db
    .insertInto('classes')
    .values({
      id,
      title,
      description: 'An e2e test class',
      images: JSON.stringify([]),
      duration_in_mins: 60,
      seats: overrides.seats ?? 10,
      cost: 2500,
      is_hidden_from_booking_page: overrides.isHiddenFromBookingPage ?? false,
      color_code: '#0d9488',
      business_id: businessId,
      created_at: now,
      created_by: createdBy,
      updated_at: now,
      updated_by: createdBy,
      deleted_at: overrides.isDeleted ? now : null,
      deleted_by: overrides.isDeleted ? createdBy : null,
      is_deleted: overrides.isDeleted ?? false,
    })
    .execute();
  return { id, title };
}

export interface InsertClassSessionOverrides {
  hoursFromNow?: number;
  seats?: number;
  guestCustomerIds?: string[];
  isDeleted?: boolean;
}

export async function insertClassSession(
  ctx: PublicBookingPageTestContext,
  businessId: string,
  classId: string,
  providerId: string,
  overrides: InsertClassSessionOverrides = {},
): Promise<{ id: string; sessionRef: string }> {
  const id = randomUUID();
  const sessionRef = `CS${randomUUID().replace(/-/g, '').slice(0, 7).toUpperCase()}`;
  const start = new Date(
    Date.now() + (overrides.hoursFromNow ?? 24) * 60 * 60 * 1000,
  );
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const now = new Date();

  await ctx.db
    .insertInto('class_sessions')
    .values({
      id,
      session_ref: sessionRef,
      business_id: businessId,
      class_id: classId,
      user_id: providerId,
      title: 'E2E Class Session',
      color_code: '#0d9488',
      cost: 2500,
      duration_in_mins: 60,
      seats: overrides.seats ?? 10,
      start_time: start,
      end_time: end,
      label: null,
      notes: null,
      video_link: null,
      created_at: now,
      created_by: providerId,
      updated_at: now,
      updated_by: providerId,
      deleted_at: overrides.isDeleted ? now : null,
      deleted_by: overrides.isDeleted ? providerId : null,
      is_deleted: overrides.isDeleted ?? false,
    })
    .execute();

  for (const customerId of overrides.guestCustomerIds ?? []) {
    await ctx.db
      .insertInto('class_session_guests')
      .values({
        class_session_id: id,
        customer_id: customerId,
        business_id: businessId,
        booking_ref: `BK${randomUUID().replace(/-/g, '').slice(0, 7).toUpperCase()}`,
        created_at: now,
        created_by: providerId,
      })
      .execute();
  }

  return { id, sessionRef };
}

/** Inserts a bare customer row under the business. */
export async function insertCustomer(
  ctx: PublicBookingPageTestContext,
  businessId: string,
  createdBy: string,
): Promise<string> {
  const id = randomUUID();
  const now = new Date();
  await ctx.db
    .insertInto('customers')
    .values({
      id,
      first_name: 'Seat',
      last_name: unique('Holder'),
      email: `${unique('seat')}@example.com`,
      additional_email: null,
      primary_phone: null,
      additional_phone: null,
      company: null,
      country: null,
      address: null,
      city: null,
      state: null,
      zip_code: null,
      notes: null,
      customer_social_links: {
        Website: '',
        Instagram: '',
        Facebook: '',
        Tiktok: '',
        X: '',
        Youtube: '',
        LinkedIn: '',
      },
      additional_fields: null,
      profile_image_url: null,
      business_id: businessId,
      created_at: now,
      created_by: createdBy,
      updated_at: now,
      updated_by: createdBy,
      deleted_at: null,
      deleted_by: null,
      is_deleted: false,
    })
    .execute();
  return id;
}

/**
 * A time the booking page offers for a service from `registerService`, as an
 * ISO string: slot `n` of a Monday 1 to 7 days out, inside the 10-day
 * scheduling window. The test business is in New York, its team members work
 * 09:00 to 17:00 on weekdays, and the service takes 30 minutes plus a
 * 10-minute buffer, so the slots are 40 minutes apart from 09:00 New York time
 * and `n` runs from 0 to 11. Public bookings are refused at any other time.
 */
export function publicSlot(n = 3): string {
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  day.setUTCDate(day.getUTCDate() + 1);
  while (day.getUTCDay() !== 1) day.setUTCDate(day.getUTCDate() + 1);
  const opening = workingHourToUTC(
    day.toISOString().slice(0, 10),
    '09:00',
    'America/New_York',
  );
  return new Date(Date.parse(opening) + n * 40 * 60_000).toISOString();
}
