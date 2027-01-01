// (single) service --> sync --> service groups (multiple)
export interface SyncServiceServiceGroupsEvent {
  serviceId: string;
  serviceGroupIds: string[];
  businessId: string;
  assignedBy: string;
  /** ISO timestamp of the entity edit that produced this job; older jobs are ignored. */
  updatedAt: string;
}
