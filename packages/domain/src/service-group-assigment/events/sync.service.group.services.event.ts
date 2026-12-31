// (single) service group --> sync  --> services (multiple)
export interface SyncServiceGroupServicesEvent {
  serviceGroupId: string;
  serviceIds: string[];
  businessId: string;
  assignedBy: string;
  /** ISO timestamp of the entity edit that produced this job; older jobs are ignored. */
  updatedAt: string;
}
