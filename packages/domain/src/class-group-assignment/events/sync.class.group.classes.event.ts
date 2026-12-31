// (single) class group --> sync --> classes (multiple)
export interface SyncClassGroupClassesEvent {
  classGroupId: string;
  classIds: string[];
  businessId: string;
  assignedBy: string;
  /** ISO timestamp of the entity edit that produced this job; older jobs are ignored. */
  updatedAt: string;
}
