export interface UserPasswordChangedJobData {
  email: string; // The address at the time of the change, so a later change of email can't redirect the warning.
  firstName: string;
  businessId: string | null; // Whose time zone the email shows the time in. Null for a user with no business.
  changedAt: string; // ISO 8601 UTC
}
