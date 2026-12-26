/**
 * Payload-First Security TDD specification for the Dirty Dozen vectors.
 * Validates schema and invariant boundaries matching firestore.rules.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'delete' | 'get' | 'list';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Unverified email spoofing admin account',
    collection: 'config/workRules',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { email: 'oiptaua2026@gmail.com', email_verified: false, shift12hCredits: 10 },
  },
  {
    id: 'DD-02',
    name: 'Self-assigned admin role during user profile creation',
    collection: 'users/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'attacker_uid', email: 'x@example.com', displayName: 'X', role: 'admin', officerId: '' },
  },
  {
    id: 'DD-03',
    name: 'Shadow ghost field injection on officer creation',
    collection: 'officers/off_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { fullName: 'Alencar', badgeId: '101', roleTitle: 'Investigador', status: 'active', ghostFlag: true },
  },
  {
    id: 'DD-04',
    name: 'Negative balance triggered by regular user',
    collection: 'officers/off_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { creditsEarned: 4, creditsUsed: 6, balance: -2 },
  },
  {
    id: 'DD-05',
    name: 'Inconsistent balance arithmetic on officer document',
    collection: 'officers/off_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { creditsEarned: 6, creditsUsed: 2, balance: 99 },
  },
  {
    id: 'DD-06',
    name: 'Exceeding max 2 officers per day on dailyTimeOffSlots',
    collection: 'dailyTimeOffSlots/2026-12-15',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { date: '2026-12-15', count: 3, timeOffIds: ['t1', 't2', 't3'] },
  },
  {
    id: 'DD-07',
    name: 'Regular user launching retroactive past time-off',
    collection: 'timeOffs/to_past',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { officerId: 'off_1', startDate: '2025-01-01', daysCount: 1, adminOverrideNegative: false },
  },
  {
    id: 'DD-08',
    name: 'Regular user submitting time-off for another officer',
    collection: 'timeOffs/to_other',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { officerId: 'other_officer_id', linkedUid: 'other_uid', daysCount: 1 },
  },
  {
    id: 'DD-09',
    name: 'Client timestamp forgery on shift creation',
    collection: 'shifts/sh_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { officerId: 'off_1', date: '2026-12-10', modality: '12h', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-10',
    name: 'Attempting to mutate or delete immutable audit log',
    collection: 'auditLogs/log_1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 'DD-11',
    name: 'Oversized notes string exceeding 500 char limit',
    collection: 'shifts/sh_2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { officerId: 'off_1', notes: 'A'.repeat(600) },
  },
  {
    id: 'DD-12',
    name: 'Non-admin reading another user private profile',
    collection: 'users/other_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
];
