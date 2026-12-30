import type { ErrorShape } from '../../shared';

/**
 * No class session was found for the given lookup value.
 * @example { kind: 'class_session_not_found', by: 'id', value: '0193...' }
 */
export type ClassSessionNotFoundError = ErrorShape & {
  kind: 'class_session_not_found';
  by: 'id';
  value: string;
};

/**
 * The team member running the session already has a booking or another class
 * session in that time.
 * @example { kind: 'class_session_conflict', startTime: '...', endTime: '...' }
 */
export type ClassSessionConflictError = ErrorShape & {
  kind: 'class_session_conflict';
  startTime: string;
  endTime: string;
};

/**
 * More guests than seats on a session. The client should ask to raise the
 * seat count for this session and send the request again.
 * @example { kind: 'seats_exceeded', guests: 3, seats: 2 }
 */
export type SeatsExceededError = ErrorShape & {
  kind: 'seats_exceeded';
  guests: number;
  seats: number;
};

/**
 * Every seat on the session is taken. Returned when a customer tries to book
 * the last seat after someone else got it first.
 * @example { kind: 'class_session_full', sessionId: '0193...', seats: 10 }
 */
export type ClassSessionFullError = ErrorShape & {
  kind: 'class_session_full';
  sessionId: string;
  seats: number;
};

/**
 * The customer is already a guest on this session.
 * @example { kind: 'already_joined_class_session', sessionId: '0193...', customerId: '0193...' }
 */
export type AlreadyJoinedClassSessionError = ErrorShape & {
  kind: 'already_joined_class_session';
  sessionId: string;
  customerId: string;
};
