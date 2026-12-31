// ── Props ─────────────────────────────────────────────────────────────────────

import type { FullName } from '../shared';
import type { UserRole, UserStatus } from './types';
import type { AppointmentReminders, NotificationPreferences } from './value-objects';
import type { UserWorkingHours } from './value-objects/user.working.hours.vo';

export interface UserProps {
  readonly id: string;
  readonly username: string;
  readonly password: string;
  readonly name: FullName;
  readonly email: string;
  readonly phone: string | null;
  readonly role: UserRole;
  readonly status: UserStatus;
  readonly avatarUrl: string | null;
  readonly emailVerified: boolean;
  readonly bookingUrl: string;
  readonly notificationPreferences: NotificationPreferences;
  readonly appointmentReminders: AppointmentReminders;
  readonly userWorkingHours: UserWorkingHours;
  readonly lastLoginAt: Date | null;
  readonly suspendedReason: string | null;
  readonly invitedAt: Date | null; // when the latest invite link was sent
  readonly inviteTokenId: string | null; // jti of the latest invite link; older links are refused. Null for invites sent before it was tracked

  readonly businessId: string; // platform owner -> last business they switched to
  // audit
  readonly createdAt: Date;
  readonly createdBy: string;
  readonly updatedAt: Date;
  readonly updatedBy: string;
  readonly deletedAt: Date | null;
  readonly deletedBy: string | null;
  readonly isDeleted: boolean;
}

// ── Create input ──────────────────────────────────────────────────────────────

export interface CreateUserInput {
  id: string;
  username: string;
  password: string;
  businessId: string;
  name: FullName;
  email: string;
  phone?: string;
  status?: UserStatus;
  role: UserRole;
  bookingUrl: string;
  inviteTokenId?: string; // jti to put in the invite link, when the user starts out invited
  createdBy: string;
}

// ── Entity ────────────────────────────────────────────────────────────────────

export class User {
  private readonly props: UserProps;

  private constructor(props: UserProps) {
    this.props = props;
  }

  /**
   * Creates a brand-new User with business defaults applied.
   * Use this in application use-cases, never for rehydrating persisted data.
   */
  static create(input: CreateUserInput): User {
    const now = new Date();
    const status = input.status ?? 'invited';
    return new User({
      id: input.id,
      username: input.username,
      password: input.password,
      businessId: input.businessId,
      name: input.name,
      email: input.email,
      phone: input.phone ?? null,
      role: input.role,
      status,
      bookingUrl: input.bookingUrl,
      avatarUrl: null,
      emailVerified: false,
      notificationPreferences: { notificationMode: 'all', soundEnabled: true, soundType: 'chime' },
      appointmentReminders: {
        reminderEnabled: true,
        reminderMinutesBefore: 10,
        reminderSoundType: 'chime',
      },
      userWorkingHours: {
        monday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
        tuesday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
        wednesday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
        thursday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
        friday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
        saturday: { enabled: false, openTime: '09:00', closeTime: '17:00' },
        sunday: { enabled: false, openTime: '09:00', closeTime: '17:00' },
      },
      lastLoginAt: null,
      suspendedReason: null,
      invitedAt: status === 'invited' ? now : null,
      inviteTokenId: status === 'invited' ? (input.inviteTokenId ?? null) : null,
      createdAt: now,
      createdBy: input.createdBy,
      updatedAt: now,
      updatedBy: input.createdBy,
      deletedAt: null,
      deletedBy: null,
      isDeleted: false,
    });
  }

  /**
   * Reconstitutes a User from already-validated data (e.g. a database row
   * decoded through UserSchema). Never call with raw untrusted input.
   */
  static reconstitute(props: UserProps): User {
    return new User(props);
  }

  // ── Business rules ─────────────────────────────────────────────────────────

  private static readonly INVITE_PERMISSIONS: Record<UserRole, UserRole[]> = {
    'Platform Owner': ['Business Owner', 'Admin', 'Enhanced', 'Standard', 'No Access'],
    'Business Owner': ['Admin', 'Enhanced', 'Standard', 'No Access'],
    Admin: ['Enhanced', 'Standard', 'No Access'],
    Enhanced: [],
    Standard: [],
    'No Access': [],
  };

  static canInviteRole(inviterRole: UserRole, targetRole: UserRole): boolean {
    return User.INVITE_PERMISSIONS[inviterRole].includes(targetRole);
  }

  private static readonly QUERY_PERMISSIONS: Record<UserRole, UserRole[]> = {
    'Platform Owner': [
      'Platform Owner',
      'Business Owner',
      'Admin',
      'Enhanced',
      'Standard',
      'No Access',
    ],
    'Business Owner': ['Admin', 'Enhanced', 'Standard', 'No Access'],
    Admin: ['Enhanced', 'Standard', 'No Access'],
    Enhanced: [],
    Standard: [],
    'No Access': [],
  };

  static canQueryRole(callerRole: UserRole, targetRole: UserRole): boolean {
    return User.QUERY_PERMISSIONS[callerRole].includes(targetRole);
  }

  /** Who may list a business's team: every role that can sign in, inside their own business only. */
  static canViewBusinessUsers(callerRole: UserRole, isPartOfSameBusiness: boolean): boolean {
    if (callerRole === 'Platform Owner') return true;
    if (callerRole === 'No Access') return false;
    return isPartOfSameBusiness;
  }

  static canSwitchBusiness(role: UserRole): boolean {
    return role === 'Platform Owner';
  }

  /**
   * Who may edit a user's profile, avatar or working hours.
   *   Self → always, except No Access (they cannot log in)
   *   Others → only roles below the editor's own, inside the same business
   *            (Platform Owner: any business, but never another Platform Owner)
   * A user's businessId is not enough on its own: a Platform Owner's businessId only
   * tracks the last business they switched to, so it must never grant access to them.
   */
  private static canEditUser(
    updaterRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    if (isSelf) return updaterRole !== 'No Access';
    if (!User.INVITE_PERMISSIONS[updaterRole].includes(targetRole)) return false;
    return updaterRole === 'Platform Owner' || isPartOfSameBusiness;
  }

  static canUpdateWorkingHours(
    updaterRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return User.canEditUser(updaterRole, targetRole, isSelf, isPartOfSameBusiness);
  }

  static canUpdateAvatar(
    updaterRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return User.canEditUser(updaterRole, targetRole, isSelf, isPartOfSameBusiness);
  }

  static canUpdateProfile(
    updaterRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return User.canEditUser(updaterRole, targetRole, isSelf, isPartOfSameBusiness);
  }

  /**
   * Whether the updater may move the target to newRole. Nobody can change their own role,
   * and the new role must also be one the updater is allowed to assign.
   */
  static canChangeRole(
    updaterRole: UserRole,
    targetRole: UserRole,
    newRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    if (isSelf) return false;
    return (
      User.canEditUser(updaterRole, targetRole, isSelf, isPartOfSameBusiness) &&
      User.INVITE_PERMISSIONS[updaterRole].includes(newRole)
    );
  }

  /**
   * Who may ban or delete another user. Mirrors the invite hierarchy: a caller can only
   * act on roles below their own, inside their own business, and never on themselves.
   *   Platform Owner → anyone except another Platform Owner (any business)
   *   Business Owner → Admin, Enhanced, Standard, No Access (same business only)
   *   Admin          → Enhanced, Standard, No Access (same business only)
   *   Enhanced / Standard / No Access → nobody
   */
  static canManageUser(
    callerRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    if (isSelf) return false;
    if (!User.INVITE_PERMISSIONS[callerRole].includes(targetRole)) return false;
    return callerRole === 'Platform Owner' || isPartOfSameBusiness;
  }

  /** Active team members who can log in — the only ones who receive team notifications.
   * A Platform Owner counts as part of the business they're currently in (their businessId),
   * so on a single-business install the owner hears about bookings like a Business Owner. */
  get isNotifiable(): boolean {
    return (
      !this.props.isDeleted && this.props.status === 'active' && this.props.role !== 'No Access'
    );
  }

  /** Roles that only ever get notifications meant for them, never business-wide ones. */
  static readonly OWN_NOTIFICATIONS_ONLY_ROLES: readonly UserRole[] = ['Standard', 'Enhanced'];

  /**
   * Applies the user's notification mode to a booking event:
   *   all   → every booking in the business (privileged roles only; Standard
   *           and Enhanced users are treated as focus)
   *   focus → only bookings assigned (or previously assigned) to them
   *   none  → nothing
   */
  wantsBookingNotification({ isAssignee }: { isAssignee: boolean }): boolean {
    const mode = this.props.notificationPreferences.notificationMode;
    if (mode === 'none') return false;
    if (mode === 'focus') return isAssignee;
    if (User.OWN_NOTIFICATIONS_ONLY_ROLES.includes(this.props.role)) return isAssignee;
    return true;
  }

  // ── Identity ───────────────────────────────────────────────────────────────

  get id(): string {
    return this.props.id;
  }

  equals(other: User): boolean {
    return this.props.id === other.props.id;
  }

  // ── Core fields ────────────────────────────────────────────────────────────

  get username(): string {
    return this.props.username;
  }
  get businessId(): string {
    return this.props.businessId;
  }
  get password(): string {
    return this.props.password;
  }
  get name(): FullName {
    return this.props.name;
  }
  get email(): string {
    return this.props.email;
  }
  get phone(): string | null {
    return this.props.phone;
  }
  get role(): UserRole {
    return this.props.role;
  }
  get status(): UserStatus {
    return this.props.status;
  }
  get avatarUrl(): string | null {
    return this.props.avatarUrl;
  }
  get emailVerified(): boolean {
    return this.props.emailVerified;
  }
  get bookingUrl(): string {
    return this.props.bookingUrl;
  }
  get notificationPreferences(): NotificationPreferences {
    return this.props.notificationPreferences;
  }
  get appointmentReminders(): AppointmentReminders {
    return this.props.appointmentReminders;
  }
  get lastLoginAt(): Date | null {
    return this.props.lastLoginAt;
  }
  get suspendedReason(): string | null {
    return this.props.suspendedReason;
  }
  get invitedAt(): Date | null {
    return this.props.invitedAt;
  }
  get inviteTokenId(): string | null {
    return this.props.inviteTokenId;
  }
  get userWorkingHours(): UserWorkingHours {
    return this.props.userWorkingHours;
  }

  // ── Audit fields ───────────────────────────────────────────────────────────

  get createdAt(): Date {
    return this.props.createdAt;
  }
  get createdBy(): string {
    return this.props.createdBy;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }
  get updatedBy(): string {
    return this.props.updatedBy;
  }
  get deletedAt(): Date | null {
    return this.props.deletedAt;
  }
  get deletedBy(): string | null {
    return this.props.deletedBy;
  }
  get isDeleted(): boolean {
    return this.props.isDeleted;
  }

  acceptInvite(hashedPassword: string, updatedBy: string): User {
    return new User({
      ...this.props,
      password: hashedPassword,
      status: 'active',
      emailVerified: true,
      updatedAt: new Date(),
      updatedBy,
    });
  }

  /**
   * Records that a fresh invite link was sent, restarting the invite expiry window.
   * `inviteTokenId` becomes the only link id accepted, so every older link stops working.
   */
  resendInvite(inviteTokenId: string, updatedBy: string): User {
    const now = new Date();
    return new User({ ...this.props, invitedAt: now, inviteTokenId, updatedAt: now, updatedBy });
  }

  /**
   * Whether an invite link carrying `tokenId` (its jti) is the latest one sent.
   * Users invited before link ids were tracked accept any link, as they did before.
   */
  isCurrentInvite(tokenId: string | undefined): boolean {
    if (this.props.inviteTokenId === null) return true;
    return tokenId === this.props.inviteTokenId;
  }

  changePassword(hashedPassword: string, updatedBy: string): User {
    return new User({ ...this.props, password: hashedPassword, updatedAt: new Date(), updatedBy });
  }

  assignBusiness(businessId: string, updatedBy: string): User {
    return new User({ ...this.props, businessId, updatedAt: new Date(), updatedBy });
  }

  updateWorkingHours({
    userWorkingHours,
    updatedBy,
  }: {
    userWorkingHours: UserWorkingHours;
    updatedBy: string;
  }): User {
    return new User({ ...this.props, userWorkingHours, updatedAt: new Date(), updatedBy });
  }

  updateNotificationPreferences({
    notificationPreferences,
    updatedBy,
  }: {
    notificationPreferences: NotificationPreferences;
    updatedBy: string;
  }): User {
    return new User({ ...this.props, notificationPreferences, updatedAt: new Date(), updatedBy });
  }

  updateAppointmentReminders({
    appointmentReminders,
    updatedBy,
  }: {
    appointmentReminders: AppointmentReminders;
    updatedBy: string;
  }): User {
    return new User({ ...this.props, appointmentReminders, updatedAt: new Date(), updatedBy });
  }

  /** Bans the user: login is refused while suspended (see LoginUserUseCase). */
  suspend({ reason, suspendedBy }: { reason: string | null; suspendedBy: string }): User {
    return new User({
      ...this.props,
      status: 'suspended',
      suspendedReason: reason,
      updatedAt: new Date(),
      updatedBy: suspendedBy,
    });
  }

  /**
   * Lifts a suspension. Users who never accepted their invite go back to 'invited'
   * so the invite link still works; everyone else becomes 'active' again.
   */
  unsuspend(updatedBy: string): User {
    return new User({
      ...this.props,
      status: this.props.emailVerified ? 'active' : 'invited',
      suspendedReason: null,
      updatedAt: new Date(),
      updatedBy,
    });
  }

  /** Hides the user everywhere; the row is kept so historical records still resolve. */
  softDelete(deletedBy: string): User {
    const now = new Date();
    return new User({
      ...this.props,
      isDeleted: true,
      deletedAt: now,
      deletedBy,
      updatedAt: now,
      updatedBy: deletedBy,
    });
  }

  updateAvatarUrl(avatarUrl: string): User {
    return new User({ ...this.props, avatarUrl });
  }

  updateProfile({
    name,
    phone,
    email,
    role,
    updatedBy,
  }: {
    name: FullName;
    phone: string | null;
    email: string;
    role?: UserRole;
    updatedBy: string;
  }): User {
    return new User({
      ...this.props,
      name,
      phone,
      email,
      ...(role !== undefined ? { role } : {}),
      updatedAt: new Date(),
      updatedBy,
    });
  }
}
