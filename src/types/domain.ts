import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'user' | 'pending';
export type OfficerStatus = 'active' | 'inactive';
export type ShiftModality = '12h' | '24h';

export interface WorkRules {
  ordinaryStart: string;
  ordinaryEnd: string;
  ordinaryWeekdays: number[]; // 0=Dom, 1=Seg ... 6=Sab
  shift12hStart: string;
  shift12hEnd: string;
  shift12hCredits: number;
  shift24hStart: string;
  shift24hEnd: string;
  shift24hCredits: number;
  maxTimeOffPerDay: number;
  updatedAt?: Timestamp;
  updatedByUid: string;
  updatedByName: string;
}

export const DEFAULT_WORK_RULES: Omit<WorkRules, 'updatedAt' | 'updatedByUid' | 'updatedByName'> = {
  ordinaryStart: '08:00',
  ordinaryEnd: '18:00',
  ordinaryWeekdays: [1, 2, 3, 4, 5],
  shift12hStart: '20:00',
  shift12hEnd: '08:00',
  shift12hCredits: 2,
  shift24hStart: '08:00',
  shift24hEnd: '08:00',
  shift24hCredits: 3,
  maxTimeOffPerDay: 2,
};

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  officerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface EmailInvite {
  email: string;
  officerId: string;
  role: 'admin' | 'user';
  createdByUid: string;
  updatedAt?: Timestamp;
}

export interface Officer {
  id: string;
  fullName: string;
  badgeId: string;
  roleTitle: string;
  status: OfficerStatus;
  linkedUid: string;
  creditsEarned: number;
  creditsUsed: number;
  balance: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Shift {
  id: string;
  officerId: string;
  officerName: string;
  officerBadge: string;
  linkedUid: string;
  date: string; // YYYY-MM-DD
  modality: ShiftModality;
  startTime: string;
  endTime: string;
  credits: number;
  notes: string;
  duplicateKey: string;
  recordedByUid: string;
  recordedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TimeOff {
  id: string;
  officerId: string;
  officerName: string;
  officerBadge: string;
  linkedUid: string;
  startDate: string; // YYYY-MM-DD
  startAt?: Timestamp;
  daysCount: number;
  dates: string[];
  reason: string;
  originShiftIds: string[];
  originSummary: string;
  adminOverrideNegative: boolean;
  recordedByUid: string;
  recordedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DailyTimeOffSlot {
  id: string; // YYYY-MM-DD
  date: string;
  count: number;
  timeOffIds: string[];
  officerIds: string[];
  officerNames: string[];
  updatedAt?: Timestamp;
}

export interface CalendarEvent {
  id: string;
  type: '12h' | '24h' | 'folga';
  sourceId: string;
  officerId: string;
  officerName: string;
  linkedUid: string;
  date: string;
  startTime: string;
  endTime: string;
  creditsOrDays: number;
  updatedAt?: Timestamp;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  details: string;
  actorUid: string;
  actorName: string;
  createdAt?: Timestamp;
}

export interface ShiftTraceUsage {
  shiftId: string;
  shiftDate: string;
  modality: ShiftModality;
  totalCredits: number;
  consumedCredits: number;
  remainingCredits: number;
  allocations: {
    timeOffId: string;
    startDate: string;
    daysAllocated: number;
    reason: string;
  }[];
}

export interface TimeOffTraceOrigin {
  timeOffId: string;
  origins: {
    shiftId: string;
    shiftDate: string;
    modality: ShiftModality;
    daysUsedFromShift: number;
  }[];
  uncoveredDays: number;
}
