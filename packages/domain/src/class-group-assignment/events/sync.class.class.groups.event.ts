// (single) class --> sync --> class groups (multiple)
export interface SyncClassClassGroupsEvent {
  classId: string;
  classGroupIds: string[];
  businessId: string;
  assignedBy: string;
  /** ISO timestamp of the entity edit that produced this job; older jobs are ignored. */
  updatedAt: string;
}
