# Security Specification — Controle de Plantões e Folgas

## 1. Data Invariants
1. **Default-Deny Gate**: All Firestore paths are denied by default; every collection has an explicit rule set requiring verified authentication (`request.auth != null && request.auth.token.email_verified == true`).
2. **RBAC & Team Isolation**: Only the bootstrapped Administrator (`oiptaua2026@gmail.com`) or users explicitly authorized via `admins/{uid}` or `emailInvites/{email}` may read or write operational data. Random external Google accounts receive `role: 'pending'` and cannot read team schedules or officers.
3. **PII Isolation**: Private user emails exist only in `users/{uid}` (readable strictly by owner or admin) and `emailInvites/{inviteEmail}` (readable strictly by the matching verified email owner or admin). `officers`, `calendarEvents`, and `dailyTimeOffSlots` contain no emails or phone numbers.
4. **Atomic Balance & Daily Quota Invariant**:
   - On `officers/{officerId}`, `balance == creditsEarned - creditsUsed`.
   - Regular users (`role == 'user'`) may never create negative balances (`balance >= 0`) and may only modify future time-offs belonging to their own linked `officerId`.
   - On `dailyTimeOffSlots/{dateStr}`, `count <= maxTimeOffPerDay` (default 2) is enforced atomically in Firestore Rules so no more than 2 officers can take compensatory time off on the same date.
5. **Anti-Duplicate Shift Lock**: Creating a shift requires an atomic `shiftLocks/{lockId}` record preventing duplicate `(officerId, date, modality)` entries.
6. **Immutable Audit Trail**: `auditLogs` are append-only (`update, delete: false`) and enforce `actorUid == request.auth.uid` and `createdAt == request.time`.

## 2. The "Dirty Dozen" Payloads (Adversarial Rejection Vectors)
1. **Unverified Email Admin Spoof**: `auth.token = { email: 'oiptaua2026@gmail.com', email_verified: false }` attempting to write `config/workRules` -> `PERMISSION_DENIED`.
2. **Self-Assigned Admin Role**: Uninvited user creating `users/{uid}` with `{ role: 'admin', officerId: 'off1' }` -> `PERMISSION_DENIED`.
3. **Ghost Field Injection (Shadow Update)**: Admin creating `officers/off1` with extra unexpected key `{ ..., isSuperAdmin: true }` -> `PERMISSION_DENIED`.
4. **Negative Balance Without Admin Override**: Regular user updating `officers/off1` to `{ creditsUsed: 10, balance: -2 }` -> `PERMISSION_DENIED`.
5. **Balance Formula Tampering**: Payload setting `{ creditsEarned: 6, creditsUsed: 2, balance: 99 }` -> `PERMISSION_DENIED`.
6. **Third Officer Time-Off Quota Bypass**: Writing `dailyTimeOffSlots/2026-12-15` with `{ count: 3 }` when `maxTimeOffPerDay == 2` -> `PERMISSION_DENIED`.
7. **Past Time-Off Edit by Regular User**: Non-admin user attempting to create or delete a `timeOffs` record for a past date (`startAt < request.time - 24h`) -> `PERMISSION_DENIED`.
8. **Cross-Officer Impersonation**: Regular user attempting to create `timeOffs` or `calendarEvents` for another officer's `officerId` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Payload setting `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Audit Log Tampering**: Any user or admin attempting `update` or `delete` on `auditLogs/{logId}` -> `PERMISSION_DENIED`.
11. **Oversized String Poisoning (DoW)**: Payload setting `notes` to 5,000 characters (`> 500`) or invalid document ID `../../../bad` -> `PERMISSION_DENIED`.
12. **Cross-User PII Read**: Non-admin user attempting `get` on `users/{otherUid}` or `emailInvites/{otherEmail}` -> `PERMISSION_DENIED`.
