import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildOriginSummaryForNewTimeOff,
  formatDateBR,
  getDateRangeISO,
  isTodayOrFuture,
} from '../lib/dateUtils';
import {
  DEFAULT_WORK_RULES,
  type AuditLog,
  type CalendarEvent,
  type DailyTimeOffSlot,
  type EmailInvite,
  type Officer,
  type OfficerStatus,
  type Shift,
  type ShiftModality,
  type TimeOff,
  type UserProfile,
  type UserRole,
  type WorkRules,
} from '../types/domain';

const BOOTSTRAP_ADMIN_EMAIL = 'oiptaua2026@gmail.com';

function isPermissionOrSystemError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  return code === 'permission-denied' || code === 'unauthenticated';
}

function makeClientId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function syncUserSession(firebaseUser: User): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const displayName = (firebaseUser.displayName || email.split('@')[0] || 'Usuário').slice(0, 120);
  const isBootstrapped = email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified;

  const userRef = doc(db, 'users', uid);

  try {
    const userSnap = await getDoc(userRef);

    // Check email invite if not already admin
    let inviteData: EmailInvite | null = null;
    if (email && !isBootstrapped) {
      try {
        const inviteSnap = await getDoc(doc(db, 'emailInvites', email));
        if (inviteSnap.exists()) {
          inviteData = inviteSnap.data() as EmailInvite;
        }
      } catch {
        // Ignore if no invite exists
      }
    }

    if (!userSnap.exists()) {
      const initialRole: UserRole = isBootstrapped
        ? 'admin'
        : inviteData
          ? inviteData.role
          : 'pending';
      const initialOfficerId = inviteData?.officerId || '';

      await setDoc(userRef, {
        uid,
        email,
        displayName,
        role: initialRole,
        officerId: initialOfficerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (isBootstrapped) {
        const adminRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            grantedByUid: uid,
            createdAt: serverTimestamp(),
          });
        }
        await ensureDefaultWorkRules(uid, displayName);
      } else if (inviteData?.role === 'admin') {
        const adminRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            grantedByUid: inviteData.createdByUid,
            createdAt: serverTimestamp(),
          });
        }
      }

      if (initialOfficerId) {
        await claimOfficerLinkIfEmpty(initialOfficerId, uid);
      }

      const fresh = await getDoc(userRef);
      return fresh.data() as UserProfile;
    }

    const existing = userSnap.data() as UserProfile;

    // If pending user now has an invite, promote them automatically
    if (existing.role === 'pending' && inviteData) {
      await setDoc(
        userRef,
        {
          ...existing,
          displayName,
          role: inviteData.role,
          officerId: inviteData.officerId,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      if (inviteData.role === 'admin') {
        const adminRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            grantedByUid: inviteData.createdByUid,
            createdAt: serverTimestamp(),
          });
        }
      }
      if (inviteData.officerId) {
        await claimOfficerLinkIfEmpty(inviteData.officerId, uid);
      }
      const refreshed = await getDoc(userRef);
      return refreshed.data() as UserProfile;
    }

    if (isBootstrapped) {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid,
          grantedByUid: uid,
          createdAt: serverTimestamp(),
        });
      }
      await ensureDefaultWorkRules(uid, displayName);
    }

    return existing;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

async function claimOfficerLinkIfEmpty(officerId: string, uid: string): Promise<void> {
  try {
    const officerRef = doc(db, 'officers', officerId);
    const snap = await getDoc(officerRef);
    if (snap.exists() && !snap.data().linkedUid) {
      await setDoc(
        officerRef,
        { linkedUid: uid, updatedAt: serverTimestamp() },
        { merge: true }
      );
    }
  } catch {
    // Non-fatal if already linked
  }
}

export async function ensureDefaultWorkRules(actorUid: string, actorName: string): Promise<void> {
  const rulesRef = doc(db, 'config', 'workRules');
  const snap = await getDoc(rulesRef);
  if (!snap.exists()) {
    await setDoc(rulesRef, {
      ...DEFAULT_WORK_RULES,
      updatedAt: serverTimestamp(),
      updatedByUid: actorUid,
      updatedByName: actorName.slice(0, 120),
    });
  }
}

// --- Real-time Subscriptions ---

export function subscribeWorkRules(onChange: (rules: WorkRules) => void): Unsubscribe {
  const ref = doc(db, 'config', 'workRules');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onChange(snap.data() as WorkRules);
      } else {
        onChange({
          ...DEFAULT_WORK_RULES,
          updatedByUid: '',
          updatedByName: 'Sistema',
        });
      }
    },
    (error) => handleFirestoreError(error, OperationType.GET, 'config/workRules')
  );
}

export function subscribeOfficers(onChange: (officers: Officer[]) => void): Unsubscribe {
  const q = query(collection(db, 'officers'), where('status', 'in', ['active', 'inactive']));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Officer, 'id'>) }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR'));
      onChange(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'officers')
  );
}

export function subscribeShifts(
  isAdmin: boolean,
  uid: string,
  officerId: string,
  onChange: (shifts: Shift[]) => void
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'shifts'), orderBy('date', 'desc'))
    : officerId
      ? query(collection(db, 'shifts'), where('officerId', '==', officerId))
      : query(collection(db, 'shifts'), where('linkedUid', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Shift, 'id'>) }))
        .sort((a, b) => b.date.localeCompare(a.date));
      onChange(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'shifts')
  );
}

export function subscribeTimeOffs(
  isAdmin: boolean,
  uid: string,
  officerId: string,
  onChange: (timeOffs: TimeOff[]) => void
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'timeOffs'), orderBy('startDate', 'desc'))
    : officerId
      ? query(collection(db, 'timeOffs'), where('officerId', '==', officerId))
      : query(collection(db, 'timeOffs'), where('linkedUid', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<TimeOff, 'id'>) }))
        .sort((a, b) => b.startDate.localeCompare(a.startDate));
      onChange(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'timeOffs')
  );
}

export function subscribeDailySlots(onChange: (slots: Record<string, DailyTimeOffSlot>) => void): Unsubscribe {
  const q = query(collection(db, 'dailyTimeOffSlots'), where('count', '>=', 0));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, DailyTimeOffSlot> = {};
      for (const d of snap.docs) {
        map[d.id] = { id: d.id, ...(d.data() as Omit<DailyTimeOffSlot, 'id'>) };
      }
      onChange(map);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'dailyTimeOffSlots')
  );
}

export function subscribeCalendarEvents(onChange: (events: CalendarEvent[]) => void): Unsubscribe {
  const q = query(collection(db, 'calendarEvents'), where('type', 'in', ['12h', '24h', 'folga']));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CalendarEvent, 'id'>) }))
        .sort((a, b) => a.date.localeCompare(b.date));
      onChange(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'calendarEvents')
  );
}

export function subscribeAuditLogs(onChange: (logs: AuditLog[]) => void): Unsubscribe {
  const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
      onChange(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'auditLogs')
  );
}

export function subscribeUsersAndInvites(
  onUsers: (users: UserProfile[]) => void,
  onInvites: (invites: EmailInvite[]) => void
): Unsubscribe {
  const uUnsub = onSnapshot(
    query(collection(db, 'users')),
    (snap) => {
      onUsers(snap.docs.map((d) => d.data() as UserProfile));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'users')
  );

  const iUnsub = onSnapshot(
    query(collection(db, 'emailInvites')),
    (snap) => {
      onInvites(snap.docs.map((d) => d.data() as EmailInvite));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'emailInvites')
  );

  return () => {
    uUnsub();
    iUnsub();
  };
}

// --- Officer CRUD (Admin only) ---

export async function createOfficer(
  input: {
    fullName: string;
    badgeId: string;
    roleTitle: string;
    status: OfficerStatus;
  },
  actor: { uid: string; name: string }
): Promise<string> {
  const officerId = makeClientId('off');
  const fullName = input.fullName.trim().slice(0, 120);
  if (fullName.length < 2) throw new Error('Informe o nome completo do policial.');

  const badgeId = input.badgeId.trim().slice(0, 40);
  const roleTitle = input.roleTitle.trim().slice(0, 80);

  try {
    const batch = writeBatch(db);
    const officerRef = doc(db, 'officers', officerId);
    batch.set(officerRef, {
      fullName,
      badgeId,
      roleTitle,
      status: input.status,
      linkedUid: '',
      creditsEarned: 0,
      creditsUsed: 0,
      balance: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const logRef = doc(db, 'auditLogs', makeClientId('log'));
    batch.set(logRef, {
      action: 'CREATE_OFFICER',
      entityType: 'officer',
      entityId: officerId,
      summary: `Cadastro de oficial investigador: ${fullName}`,
      details: `Matrícula: ${badgeId || '—'} · Cargo: ${roleTitle || '—'} · Situação: ${input.status === 'active' ? 'Ativo' : 'Inativo'}`,
      actorUid: actor.uid,
      actorName: actor.name.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return officerId;
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `officers/${officerId}`);
    }
    throw error;
  }
}

export async function updateOfficer(
  officerId: string,
  input: {
    fullName: string;
    badgeId: string;
    roleTitle: string;
    status: OfficerStatus;
  },
  actor: { uid: string; name: string }
): Promise<void> {
  const fullName = input.fullName.trim().slice(0, 120);
  if (fullName.length < 2) throw new Error('Informe o nome completo do policial.');
  const badgeId = input.badgeId.trim().slice(0, 40);
  const roleTitle = input.roleTitle.trim().slice(0, 80);

  try {
    const batch = writeBatch(db);
    const officerRef = doc(db, 'officers', officerId);
    batch.set(
      officerRef,
      {
        fullName,
        badgeId,
        roleTitle,
        status: input.status,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    batch.set(doc(db, 'auditLogs', makeClientId('log')), {
      action: 'UPDATE_OFFICER',
      entityType: 'officer',
      entityId: officerId,
      summary: `Atualização de oficial investigador: ${fullName}`,
      details: `Matrícula: ${badgeId || '—'} · Cargo: ${roleTitle || '—'} · Situação: ${input.status === 'active' ? 'Ativo' : 'Inativo'}`,
      actorUid: actor.uid,
      actorName: actor.name.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, `officers/${officerId}`);
    }
    throw error;
  }
}

export async function deleteOfficer(
  officer: Officer,
  actor: { uid: string; name: string }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'officers', officer.id));

    // Remove any email invites pointing to this officer
    const invitesSnap = await getDocs(
      query(collection(db, 'emailInvites'), where('officerId', '==', officer.id))
    );
    for (const inv of invitesSnap.docs) {
      batch.delete(inv.ref);
    }

    batch.set(doc(db, 'auditLogs', makeClientId('log')), {
      action: 'DELETE_OFFICER',
      entityType: 'officer',
      entityId: officer.id,
      summary: `Exclusão do cadastro de ${officer.fullName} (histórico preservado)`,
      details: `Saldo no momento da exclusão: ${officer.balance} dia(s). Registros históricos de plantões e folgas foram mantidos.`,
      actorUid: actor.uid,
      actorName: actor.name.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.DELETE, `officers/${officer.id}`);
    }
    throw error;
  }
}

// --- Shift Transactions (Admin only) ---

function makeShiftLockKey(officerId: string, date: string, modality: ShiftModality): string {
  return `${officerId}_${date}_${modality}`;
}

export async function createShift(
  input: {
    officerId: string;
    date: string;
    modality: ShiftModality;
    startTime: string;
    endTime: string;
    notes: string;
  },
  actor: { uid: string; name: string }
): Promise<string> {
  const shiftId = makeClientId('sh');
  const lockKey = makeShiftLockKey(input.officerId, input.date, input.modality);

  try {
    await runTransaction(db, async (tx) => {
      const rulesRef = doc(db, 'config', 'workRules');
      const officerRef = doc(db, 'officers', input.officerId);
      const lockRef = doc(db, 'shiftLocks', lockKey);

      const [rulesSnap, officerSnap, lockSnap] = await Promise.all([
        tx.get(rulesRef),
        tx.get(officerRef),
        tx.get(lockRef),
      ]);

      if (!officerSnap.exists()) {
        throw new Error('Oficial investigador selecionado não encontrado.');
      }
      if (lockSnap.exists()) {
        throw new Error(
          `Registro duplicado bloqueado: já existe um plantão de ${input.modality} para este policial em ${formatDateBR(input.date)}.`
        );
      }

      const rules = rulesSnap.exists() ? (rulesSnap.data() as WorkRules) : DEFAULT_WORK_RULES;
      const officer = officerSnap.data() as Omit<Officer, 'id'>;
      const credits = input.modality === '12h' ? rules.shift12hCredits : rules.shift24hCredits;

      const newEarned = officer.creditsEarned + credits;
      const newBalance = newEarned - officer.creditsUsed;

      tx.set(doc(db, 'shifts', shiftId), {
        officerId: input.officerId,
        officerName: officer.fullName,
        officerBadge: officer.badgeId || '',
        linkedUid: officer.linkedUid || '',
        date: input.date,
        modality: input.modality,
        startTime: input.startTime,
        endTime: input.endTime,
        credits,
        notes: input.notes.trim().slice(0, 500),
        duplicateKey: lockKey,
        recordedByUid: actor.uid,
        recordedByName: actor.name.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(lockRef, {
        shiftId,
        officerId: input.officerId,
        date: input.date,
        modality: input.modality,
        createdAt: serverTimestamp(),
      });

      tx.update(officerRef, {
        creditsEarned: newEarned,
        balance: newBalance,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'calendarEvents', `shift_${shiftId}`), {
        type: input.modality,
        sourceId: shiftId,
        officerId: input.officerId,
        officerName: officer.fullName,
        linkedUid: officer.linkedUid || '',
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        creditsOrDays: credits,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auditLogs', makeClientId('log')), {
        action: 'CREATE_SHIFT',
        entityType: 'shift',
        entityId: shiftId,
        summary: `Plantão ${input.modality} registrado para ${officer.fullName} em ${formatDateBR(input.date)}`,
        details: `Horário: ${input.startTime} às ${input.endTime} · Crédito automático: +${credits} dia(s) · Novo saldo: ${newBalance}d`,
        actorUid: actor.uid,
        actorName: actor.name.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    });

    return shiftId;
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `shifts/${shiftId}`);
    }
    throw error;
  }
}

export async function updateShift(
  shiftId: string,
  input: {
    date: string;
    modality: ShiftModality;
    startTime: string;
    endTime: string;
    notes: string;
  },
  actor: { uid: string; name: string }
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const rulesRef = doc(db, 'config', 'workRules');
      const shiftRef = doc(db, 'shifts', shiftId);
      const [rulesSnap, shiftSnap] = await Promise.all([tx.get(rulesRef), tx.get(shiftRef)]);

      if (!shiftSnap.exists()) throw new Error('Plantão não encontrado.');
      const oldShift = shiftSnap.data() as Omit<Shift, 'id'>;

      const officerRef = doc(db, 'officers', oldShift.officerId);
      const oldLockKey = oldShift.duplicateKey;
      const newLockKey = makeShiftLockKey(oldShift.officerId, input.date, input.modality);
      const oldLockRef = doc(db, 'shiftLocks', oldLockKey);
      const newLockRef = doc(db, 'shiftLocks', newLockKey);

      const officerSnap = await tx.get(officerRef);
      const newLockSnap = oldLockKey !== newLockKey ? await tx.get(newLockRef) : null;

      if (newLockSnap && newLockSnap.exists()) {
        throw new Error(
          `Já existe um plantão de ${input.modality} para ${oldShift.officerName} em ${formatDateBR(input.date)}.`
        );
      }

      const rules = rulesSnap.exists() ? (rulesSnap.data() as WorkRules) : DEFAULT_WORK_RULES;
      const newCredits = input.modality === '12h' ? rules.shift12hCredits : rules.shift24hCredits;
      const creditDelta = newCredits - oldShift.credits;

      if (officerSnap.exists()) {
        const officer = officerSnap.data() as Omit<Officer, 'id'>;
        const newEarned = Math.max(0, officer.creditsEarned + creditDelta);
        const newBalance = newEarned - officer.creditsUsed;

        tx.update(officerRef, {
          creditsEarned: newEarned,
          balance: newBalance,
          updatedAt: serverTimestamp(),
        });
      }

      if (oldLockKey !== newLockKey) {
        tx.delete(oldLockRef);
        tx.set(newLockRef, {
          shiftId,
          officerId: oldShift.officerId,
          date: input.date,
          modality: input.modality,
          createdAt: serverTimestamp(),
        });
      }

      tx.update(shiftRef, {
        date: input.date,
        modality: input.modality,
        startTime: input.startTime,
        endTime: input.endTime,
        credits: newCredits,
        notes: input.notes.trim().slice(0, 500),
        duplicateKey: newLockKey,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'calendarEvents', `shift_${shiftId}`), {
        type: input.modality,
        sourceId: shiftId,
        officerId: oldShift.officerId,
        officerName: oldShift.officerName,
        linkedUid: oldShift.linkedUid || '',
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        creditsOrDays: newCredits,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auditLogs', makeClientId('log')), {
        action: 'UPDATE_SHIFT',
        entityType: 'shift',
        entityId: shiftId,
        summary: `Correção de plantão de ${oldShift.officerName} (${formatDateBR(input.date)})`,
        details: `Modalidade: ${oldShift.modality} -> ${input.modality} · Crédito: ${oldShift.credits}d -> ${newCredits}d`,
        actorUid: actor.uid,
        actorName: actor.name.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, `shifts/${shiftId}`);
    }
    throw error;
  }
}

export async function deleteShift(
  shift: Shift,
  actor: { uid: string; name: string }
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const shiftRef = doc(db, 'shifts', shift.id);
      const officerRef = doc(db, 'officers', shift.officerId);
      const lockRef = doc(db, 'shiftLocks', shift.duplicateKey);
      const calRef = doc(db, 'calendarEvents', `shift_${shift.id}`);

      const [shiftSnap, officerSnap] = await Promise.all([tx.get(shiftRef), tx.get(officerRef)]);
      if (!shiftSnap.exists()) return;

      if (officerSnap.exists()) {
        const officer = officerSnap.data() as Omit<Officer, 'id'>;
        const newEarned = Math.max(0, officer.creditsEarned - shift.credits);
        const newBalance = newEarned - officer.creditsUsed;
        tx.update(officerRef, {
          creditsEarned: newEarned,
          balance: newBalance,
          updatedAt: serverTimestamp(),
        });
      }

      tx.delete(shiftRef);
      tx.delete(lockRef);
      tx.delete(calRef);

      tx.set(doc(db, 'auditLogs', makeClientId('log')), {
        action: 'DELETE_SHIFT',
        entityType: 'shift',
        entityId: shift.id,
        summary: `Exclusão de plantão ${shift.modality} de ${shift.officerName} (${formatDateBR(shift.date)})`,
        details: `Crédito estornado: -${shift.credits} dia(s).`,
        actorUid: actor.uid,
        actorName: actor.name.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.DELETE, `shifts/${shift.id}`);
    }
    throw error;
  }
}

// --- Time-Off Transactions (Enforcing 2 officers/day + Balance Guard + FIFO Traceability) ---

export async function createTimeOff(
  input: {
    officerId: string;
    startDate: string;
    daysCount: number;
    reason: string;
    adminOverrideNegative: boolean;
  },
  context: {
    actorUid: string;
    actorName: string;
    isAdmin: boolean;
    officerShifts: Shift[];
    officerTimeOffs: TimeOff[];
  }
): Promise<string> {
  if (!isTodayOrFuture(input.startDate)) {
    throw new Error('Não é possível programar folga para uma data que já passou.');
  }
  if (input.daysCount < 1 || input.daysCount > 15) {
    throw new Error('A quantidade de dias por lançamento deve ficar entre 1 e 15 dias.');
  }

  const timeOffId = makeClientId('to');
  const dates = getDateRangeISO(input.startDate, input.daysCount);
  const { originShiftIds, originSummary } = buildOriginSummaryForNewTimeOff(
    context.officerShifts,
    context.officerTimeOffs,
    input.startDate,
    input.daysCount
  );

  try {
    await runTransaction(db, async (tx) => {
      const rulesRef = doc(db, 'config', 'workRules');
      const officerRef = doc(db, 'officers', input.officerId);
      const slotRefs = dates.map((d) => doc(db, 'dailyTimeOffSlots', d));

      const [rulesSnap, officerSnap, ...slotSnaps] = await Promise.all([
        tx.get(rulesRef),
        tx.get(officerRef),
        ...slotRefs.map((ref) => tx.get(ref)),
      ]);

      if (!officerSnap.exists()) {
        throw new Error('Oficial investigador selecionado não encontrado.');
      }

      const rules = rulesSnap.exists() ? (rulesSnap.data() as WorkRules) : DEFAULT_WORK_RULES;
      const maxPerDay = rules.maxTimeOffPerDay ?? 2;
      const officer = officerSnap.data() as Omit<Officer, 'id'>;

      const newUsed = officer.creditsUsed + input.daysCount;
      const newBalance = officer.creditsEarned - newUsed;

      if (newBalance < 0 && !(context.isAdmin && input.adminOverrideNegative)) {
        throw new Error(
          `Saldo insuficiente (${officer.balance} dia(s) disponível para ${input.daysCount} dia(s) solicitado(s)). Somente um administrador pode autorizar saldo negativo.`
        );
      }

      const slotPayloads: { ref: ReturnType<typeof doc>; data: Omit<DailyTimeOffSlot, 'id'> }[] = [];

      for (let i = 0; i < dates.length; i += 1) {
        const d = dates[i];
        const snap = slotSnaps[i];
        const existingSlot = snap.exists()
          ? (snap.data() as Omit<DailyTimeOffSlot, 'id'>)
          : { date: d, count: 0, timeOffIds: [], officerIds: [], officerNames: [] };

        if (existingSlot.officerIds.includes(input.officerId)) {
          throw new Error(
            `${officer.fullName} já possui uma folga registrada para o dia ${formatDateBR(d)}.`
          );
        }

        if (existingSlot.count + 1 > maxPerDay) {
          throw new Error(
            `Limite diário atingido em ${formatDateBR(d)}: já existem ${existingSlot.count}/${maxPerDay} policiais em folga compensatória neste dia.`
          );
        }

        slotPayloads.push({
          ref: slotRefs[i],
          data: {
            date: d,
            count: existingSlot.count + 1,
            timeOffIds: [...existingSlot.timeOffIds, timeOffId],
            officerIds: [...existingSlot.officerIds, input.officerId],
            officerNames: [...existingSlot.officerNames, officer.fullName],
          },
        });
      }

      const startAt = Timestamp.fromDate(new Date(`${input.startDate}T12:00:00Z`));

      tx.set(doc(db, 'timeOffs', timeOffId), {
        officerId: input.officerId,
        officerName: officer.fullName,
        officerBadge: officer.badgeId || '',
        linkedUid: officer.linkedUid || '',
        startDate: input.startDate,
        startAt,
        daysCount: input.daysCount,
        dates,
        reason: input.reason.trim().slice(0, 500),
        originShiftIds,
        originSummary,
        adminOverrideNegative: context.isAdmin ? Boolean(input.adminOverrideNegative) : false,
        recordedByUid: context.actorUid,
        recordedByName: context.actorName.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(officerRef, {
        creditsUsed: newUsed,
        balance: newBalance,
        updatedAt: serverTimestamp(),
      });

      for (const sp of slotPayloads) {
        tx.set(sp.ref, {
          ...sp.data,
          updatedAt: serverTimestamp(),
        });
      }

      for (const d of dates) {
        tx.set(doc(db, 'calendarEvents', `folga_${timeOffId}_${d}`), {
          type: 'folga',
          sourceId: timeOffId,
          officerId: input.officerId,
          officerName: officer.fullName,
          linkedUid: officer.linkedUid || '',
          date: d,
          startTime: '',
          endTime: '',
          creditsOrDays: input.daysCount,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'auditLogs', makeClientId('log')), {
        action: 'CREATE_TIMEOFF',
        entityType: 'timeOff',
        entityId: timeOffId,
        summary: `Folga de ${input.daysCount}d lançada para ${officer.fullName} a partir de ${formatDateBR(input.startDate)}`,
        details: `Origem dos créditos: ${originSummary} · Novo saldo: ${newBalance}d${input.reason ? ` · Motivo: ${input.reason}` : ''}`,
        actorUid: context.actorUid,
        actorName: context.actorName.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    });

    return timeOffId;
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `timeOffs/${timeOffId}`);
    }
    throw error;
  }
}

export async function updateTimeOff(
  oldTimeOff: TimeOff,
  input: {
    startDate: string;
    daysCount: number;
    reason: string;
    adminOverrideNegative: boolean;
  },
  context: {
    actorUid: string;
    actorName: string;
    isAdmin: boolean;
    officerShifts: Shift[];
    officerTimeOffs: TimeOff[];
  }
): Promise<void> {
  if (!isTodayOrFuture(oldTimeOff.startDate)) {
    throw new Error('Não é possível editar esta folga porque a data já passou.');
  }
  if (!isTodayOrFuture(input.startDate)) {
    throw new Error('Não é possível mover uma folga para uma data que já passou.');
  }
  if (input.daysCount < 1 || input.daysCount > 15) {
    throw new Error('A quantidade de dias por lançamento deve ficar entre 1 e 15 dias.');
  }

  const newDates = getDateRangeISO(input.startDate, input.daysCount);
  const allAffectedDates = Array.from(new Set([...oldTimeOff.dates, ...newDates])).sort();
  const { originShiftIds, originSummary } = buildOriginSummaryForNewTimeOff(
    context.officerShifts,
    context.officerTimeOffs,
    input.startDate,
    input.daysCount,
    oldTimeOff.id
  );

  try {
    await runTransaction(db, async (tx) => {
      const rulesRef = doc(db, 'config', 'workRules');
      const officerRef = doc(db, 'officers', oldTimeOff.officerId);
      const slotRefs = allAffectedDates.map((d) => doc(db, 'dailyTimeOffSlots', d));

      const [rulesSnap, officerSnap, ...slotSnaps] = await Promise.all([
        tx.get(rulesRef),
        tx.get(officerRef),
        ...slotRefs.map((ref) => tx.get(ref)),
      ]);

      if (!officerSnap.exists()) throw new Error('Oficial investigador não encontrado.');

      const rules = rulesSnap.exists() ? (rulesSnap.data() as WorkRules) : DEFAULT_WORK_RULES;
      const maxPerDay = rules.maxTimeOffPerDay ?? 2;
      const officer = officerSnap.data() as Omit<Officer, 'id'>;

      const deltaDays = input.daysCount - oldTimeOff.daysCount;
      const newUsed = Math.max(0, officer.creditsUsed + deltaDays);
      const newBalance = officer.creditsEarned - newUsed;

      if (newBalance < 0 && !(context.isAdmin && input.adminOverrideNegative)) {
        throw new Error(
          `Saldo insuficiente após alteração (saldo ficaria em ${newBalance}d). Apenas um administrador pode autorizar saldo negativo.`
        );
      }

      const slotUpdates: { ref: ReturnType<typeof doc>; data: Omit<DailyTimeOffSlot, 'id'> }[] = [];

      for (let i = 0; i < allAffectedDates.length; i += 1) {
        const d = allAffectedDates[i];
        const snap = slotSnaps[i];
        const cur = snap.exists()
          ? (snap.data() as Omit<DailyTimeOffSlot, 'id'>)
          : { date: d, count: 0, timeOffIds: [], officerIds: [], officerNames: [] };

        // Remove old occurrence of this timeOffId first
        const idx = cur.timeOffIds.indexOf(oldTimeOff.id);
        const cleanedTimeOffIds = [...cur.timeOffIds];
        const cleanedOfficerIds = [...cur.officerIds];
        const cleanedOfficerNames = [...cur.officerNames];

        if (idx !== -1) {
          cleanedTimeOffIds.splice(idx, 1);
          cleanedOfficerIds.splice(idx, 1);
          cleanedOfficerNames.splice(idx, 1);
        }

        if (newDates.includes(d)) {
          if (cleanedOfficerIds.includes(oldTimeOff.officerId)) {
            throw new Error(
              `${officer.fullName} já possui outra folga programada em ${formatDateBR(d)}.`
            );
          }
          if (cleanedOfficerIds.length + 1 > maxPerDay) {
            throw new Error(
              `Limite diário atingido em ${formatDateBR(d)}: já existem ${cleanedOfficerIds.length}/${maxPerDay} policiais de folga nesta data.`
            );
          }
          cleanedTimeOffIds.push(oldTimeOff.id);
          cleanedOfficerIds.push(oldTimeOff.officerId);
          cleanedOfficerNames.push(officer.fullName);
        }

        slotUpdates.push({
          ref: slotRefs[i],
          data: {
            date: d,
            count: cleanedTimeOffIds.length,
            timeOffIds: cleanedTimeOffIds,
            officerIds: cleanedOfficerIds,
            officerNames: cleanedOfficerNames,
          },
        });
      }

      const startAt = Timestamp.fromDate(new Date(`${input.startDate}T12:00:00Z`));

      tx.update(doc(db, 'timeOffs', oldTimeOff.id), {
        startDate: input.startDate,
        startAt,
        daysCount: input.daysCount,
        dates: newDates,
        reason: input.reason.trim().slice(0, 500),
        originShiftIds,
        originSummary,
        adminOverrideNegative: context.isAdmin ? Boolean(input.adminOverrideNegative) : false,
        updatedAt: serverTimestamp(),
      });

      tx.update(officerRef, {
        creditsUsed: newUsed,
        balance: newBalance,
        updatedAt: serverTimestamp(),
      });

      for (const su of slotUpdates) {
        tx.set(su.ref, {
          ...su.data,
          updatedAt: serverTimestamp(),
        });
      }

      for (const oldD of oldTimeOff.dates) {
        if (!newDates.includes(oldD)) {
          tx.delete(doc(db, 'calendarEvents', `folga_${oldTimeOff.id}_${oldD}`));
        }
      }
      for (const newD of newDates) {
        tx.set(doc(db, 'calendarEvents', `folga_${oldTimeOff.id}_${newD}`), {
          type: 'folga',
          sourceId: oldTimeOff.id,
          officerId: oldTimeOff.officerId,
          officerName: officer.fullName,
          linkedUid: officer.linkedUid || '',
          date: newD,
          startTime: '',
          endTime: '',
          creditsOrDays: input.daysCount,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'auditLogs', makeClientId('log')), {
        action: 'UPDATE_TIMEOFF',
        entityType: 'timeOff',
        entityId: oldTimeOff.id,
        summary: `Alteração de folga de ${officer.fullName} (${formatDateBR(input.startDate)})`,
        details: `Dias: ${oldTimeOff.daysCount}d -> ${input.daysCount}d · Novo saldo: ${newBalance}d`,
        actorUid: context.actorUid,
        actorName: context.actorName.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, `timeOffs/${oldTimeOff.id}`);
    }
    throw error;
  }
}

export async function deleteTimeOff(
  timeOff: TimeOff,
  actor: { uid: string; name: string }
): Promise<void> {
  if (!isTodayOrFuture(timeOff.startDate)) {
    throw new Error('Não é possível cancelar esta folga porque a data já passou.');
  }
  try {
    await runTransaction(db, async (tx) => {
      const toRef = doc(db, 'timeOffs', timeOff.id);
      const officerRef = doc(db, 'officers', timeOff.officerId);
      const slotRefs = timeOff.dates.map((d) => doc(db, 'dailyTimeOffSlots', d));

      const [toSnap, officerSnap, ...slotSnaps] = await Promise.all([
        tx.get(toRef),
        tx.get(officerRef),
        ...slotRefs.map((r) => tx.get(r)),
      ]);

      if (!toSnap.exists()) return;

      if (officerSnap.exists()) {
        const officer = officerSnap.data() as Omit<Officer, 'id'>;
        const newUsed = Math.max(0, officer.creditsUsed - timeOff.daysCount);
        const newBalance = officer.creditsEarned - newUsed;
        tx.update(officerRef, {
          creditsUsed: newUsed,
          balance: newBalance,
          updatedAt: serverTimestamp(),
        });
      }

      for (let i = 0; i < timeOff.dates.length; i += 1) {
        const snap = slotSnaps[i];
        if (!snap.exists()) continue;
        const cur = snap.data() as Omit<DailyTimeOffSlot, 'id'>;
        const idx = cur.timeOffIds.indexOf(timeOff.id);
        if (idx !== -1) {
          const nextToIds = [...cur.timeOffIds];
          const nextOffIds = [...cur.officerIds];
          const nextOffNames = [...cur.officerNames];
          nextToIds.splice(idx, 1);
          nextOffIds.splice(idx, 1);
          nextOffNames.splice(idx, 1);
          tx.set(slotRefs[i], {
            date: timeOff.dates[i],
            count: nextToIds.length,
            timeOffIds: nextToIds,
            officerIds: nextOffIds,
            officerNames: nextOffNames,
            updatedAt: serverTimestamp(),
          });
        }
      }

      for (const d of timeOff.dates) {
        tx.delete(doc(db, 'calendarEvents', `folga_${timeOff.id}_${d}`));
      }

      tx.delete(toRef);

      tx.set(doc(db, 'auditLogs', makeClientId('log')), {
        action: 'DELETE_TIMEOFF',
        entityType: 'timeOff',
        entityId: timeOff.id,
        summary: `Cancelamento de folga de ${timeOff.officerName} (${formatDateBR(timeOff.startDate)})`,
        details: `Créditos devolvidos ao saldo: +${timeOff.daysCount} dia(s).`,
        actorUid: actor.uid,
        actorName: actor.name.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.DELETE, `timeOffs/${timeOff.id}`);
    }
    throw error;
  }
}

// --- Configuration & Access Management (Admin only) ---

export async function updateWorkRules(
  rules: Omit<WorkRules, 'updatedAt' | 'updatedByUid' | 'updatedByName'>,
  actor: { uid: string; name: string }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'config', 'workRules'), {
      ...rules,
      updatedAt: serverTimestamp(),
      updatedByUid: actor.uid,
      updatedByName: actor.name.slice(0, 120),
    });

    batch.set(doc(db, 'auditLogs', makeClientId('log')), {
      action: 'UPDATE_RULES',
      entityType: 'config',
      entityId: 'workRules',
      summary: 'Atualização das regras de jornada e compensação',
      details: `Expediente: ${rules.ordinaryStart}-${rules.ordinaryEnd} · Plantão 12h: ${rules.shift12hCredits}d · Plantão 24h: ${rules.shift24hCredits}d · Limite diário de folgas: ${rules.maxTimeOffPerDay} pessoa(s)`,
      actorUid: actor.uid,
      actorName: actor.name.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.WRITE, 'config/workRules');
    }
    throw error;
  }
}

export async function updateUserAccess(
  targetUser: UserProfile,
  newRole: UserRole,
  newOfficerId: string,
  actor: { uid: string; name: string }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'users', targetUser.uid),
      {
        role: newRole,
        officerId: newOfficerId,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    if (newRole === 'admin') {
      batch.set(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        grantedByUid: actor.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, 'admins', targetUser.uid));
    }

    if (newOfficerId) {
      batch.set(
        doc(db, 'officers', newOfficerId),
        {
          linkedUid: targetUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // Sync linkedUid on existing shifts, timeOffs, and calendarEvents for this officer
      const [shiftsSnap, timeOffsSnap, calSnap] = await Promise.all([
        getDocs(query(collection(db, 'shifts'), where('officerId', '==', newOfficerId))),
        getDocs(query(collection(db, 'timeOffs'), where('officerId', '==', newOfficerId))),
        getDocs(query(collection(db, 'calendarEvents'), where('officerId', '==', newOfficerId))),
      ]);

      for (const s of shiftsSnap.docs) {
        batch.update(s.ref, { linkedUid: targetUser.uid, updatedAt: serverTimestamp() });
      }
      for (const t of timeOffsSnap.docs) {
        batch.update(t.ref, { linkedUid: targetUser.uid, updatedAt: serverTimestamp() });
      }
      for (const c of calSnap.docs) {
        batch.update(c.ref, { linkedUid: targetUser.uid, updatedAt: serverTimestamp() });
      }
    }

    batch.set(doc(db, 'auditLogs', makeClientId('log')), {
      action: 'UPDATE_USER_ROLE',
      entityType: 'user',
      entityId: targetUser.uid,
      summary: `Alteração de permissão de acesso: ${targetUser.displayName}`,
      details: `Nível: ${newRole} · Vínculo policial ID: ${newOfficerId || 'Nenhum'}`,
      actorUid: actor.uid,
      actorName: actor.name.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
    throw error;
  }
}

export async function removeEmailInvite(email: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'emailInvites', email));
  } catch (error) {
    if (isPermissionOrSystemError(error)) {
      handleFirestoreError(error, OperationType.DELETE, `emailInvites/${email}`);
    }
    throw error;
  }
}
