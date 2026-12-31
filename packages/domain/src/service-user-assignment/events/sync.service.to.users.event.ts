// (single) service --> sync --> users (multiple)
export interface SyncServiceToUsersEvent {
  serviceId: string;
  userIds: string[];
  businessId: string;
  assignedBy: string;
  /** ISO timestamp of the entity edit that produced this job; older jobs are ignored. */
  updatedAt: string;
}
