# Security Specification — AKAR Supervisi Akademik

## 1. Data Invariants
1. **Bootstrapped Pengawas Authority**: Only verified user `heriansyah396@gmail.com` (`request.auth.token.email_verified == true`) or a user explicitly assigned `role == 'pengawas'` via a Pengawas-created `/user_invites` record has global `pengawas` authority.
2. **No Self-Assigned Roles**: Users cannot create `/users/{uid}` with arbitrary `role` or `school_id`; creation requires either matching the bootstrapped Pengawas email or referencing a valid `/user_invites/{inviteId}` whose `email`, `role`, and `school_id` match the incoming profile and `request.auth.token.email`.
3. **Immutable Identity & Audit Fields**: `uid`, `email`, `createdAt`, `supervisor_id`, and `createdBy` cannot be altered after creation. `role` and `school_id` on `/users/{uid}` can only be updated by a verified `pengawas`.
4. **School-Scoped Isolation**: `kepala_sekolah` can read/write only data (`schools/{mySchool}`, `teachers`, `monitoring`, `evidences`, `coaching_reflections`, `computational_analyses`) whose `school_id` matches their `/users/{uid}.school_id`.
5. **Teacher PII & Record Isolation**: `guru` can only read their own `/users/{uid}`, `/teachers` row matching their verified email, and `/monitoring`, `/evidences`, `/coaching_reflections`, `/computational_analyses` where `teacher_email == request.auth.token.email`. Teachers cannot create or delete schools, teachers, monitoring sessions, or computational analyses, and can only update collaborative follow-up fields on their own `monitoring` or `coaching_reflections`.
6. **Parent Integrity & Subcollection Master Gate**: Creating `teachers`, `monitoring`, `coaching_reflections`, or `computational_analyses` requires `exists()` on the referenced `school_id` (and `teacher_id` where applicable). Evidence subcollection `/monitoring/{monitoringId}/evidences/{evidenceId}` verifies parent `/monitoring/{monitoringId}` via `get()`.
7. **Terminal State Locking**: Once a `monitoring` document has `status == 'archived'`, only `isPengawas()` can update it.
8. **Strict Timestamps & Size Bounds**: All `createdAt` (`== request.time`) and `updatedAt` (`== request.time`) are server-enforced; all strings and arrays are bounded to prevent 1 MB document exhaustion.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Privilege Escalation on Profile Create**: Non-bootstrapped user creates `/users/{uid}` with `role: "pengawas"` and `inviteId: ""`.
2. **Invite Hijack**: User A creates `/users/{uidA}` referencing `inviteId` issued for User B's email.
3. **Role Mutation on Update**: `guru` updates own `/users/{uid}` to `role: "pengawas"` or changes `school_id`.
4. **Shadow Ghost Field**: `pengawas` creates `/schools/{id}` with extra field `isVerified: true`.
5. **Cross-School Monitoring Tampering**: `kepala_sekolah` of School A reads or updates `/monitoring/{monB}` belonging to School B.
6. **Teacher Blanket Scrape**: `guru` executes `list` on `/teachers` or `/monitoring` without filtering to `teacher_email == myEmail`.
7. **Orphaned Monitoring Record**: `pengawas` creates `/monitoring/{id}` referencing a non-existent `school_id: "nonexistent999"`.
8. **ID Poisoning**: Write to `/schools/{longJunkId}` where `schoolId.size() > 128` or contains `$`.
9. **Timestamp Spoofing**: Create `/schools/{id}` with a backdated client timestamp `createdAt != request.time`.
10. **PII Leak on Users**: Authenticated `guru` reads `/users/{otherUid}` or lists `/user_invites` of another email.
11. **Unverified Email Bypass**: Token with `email: "heriansyah396@gmail.com"` and `email_verified: false` attempts read/write.
12. **Terminal State Override**: `kepala_sekolah` updates `/monitoring/{id}` after its `status` is set to `'archived'`.
