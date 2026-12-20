# Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: Any collection not explicitly matched under `/databases/{database}/documents` is denied (`allow read, write: if false;`).
2. **Verified Identity for Writes**: All document mutations (`create`, `update`, `delete`) require an authenticated user (`request.auth != null`) with `request.auth.token.email_verified == true`.
3. **Strict Ownership Isolation**:
   - `/users/{uid}` and `/user_settings/{uid}` are only accessible when `request.auth.uid == uid` and `userId == request.auth.uid`. Collection listing (`allow list`) is disabled on PII/settings collections.
   - `/user_plans/{planId}` reads, lists, updates, and deletes strictly enforce `resource.data.userId == request.auth.uid`.
4. **Immutable Ownership & Creation Timestamps**: `userId` and `createdAt` cannot change after creation (`incoming().userId == existing().userId`, `incoming().createdAt == existing().createdAt`).
5. **Server Temporal Integrity**: `createdAt` (on create) and `updatedAt` (on create/update) must equal `request.time`.
6. **Strict Schema & Boundary Enforcement**: Every document key is allowlisted (`keys().hasAll` + `keys().hasOnly`), every string enforces bounded `.size()`, IDs match `^[a-zA-Z0-9_\-]+$` up to 128 chars, and `user_plans.data` is bounded (`size() <= 50`).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Cross-User Plan Creation**: Authenticated user `uidA` creates `/user_plans/plan1` with `userId: "uidB"` -> DENIED.
2. **Shadow Field Injection on Plan Create**: Valid owner injects extra field `isAdmin: true` in `/user_plans/plan2` -> DENIED (`keys().hasOnly`).
3. **Unverified Email Write**: Authenticated user with `email_verified: false` creates/updates `/user_plans/plan3` -> DENIED.
4. **Oversized Document ID**: User attempts write to `/user_plans/${"a".repeat(200)}` -> DENIED (`isValidId`).
5. **Invalid Characters in ID**: User attempts write to `/user_plans/bad$id` -> DENIED (`isValidId`).
6. **Oversized Title String**: User writes `title` with length > 200 -> DENIED.
7. **Client Timestamp Forgery**: User passes static ISO string or past timestamp for `updatedAt` instead of `request.time` -> DENIED.
8. **Ownership Reassignment on Update**: Owner updates `/user_plans/plan1` changing `userId` to `uidB` -> DENIED.
9. **Immutable `createdAt` Tampering**: Owner updates `/user_plans/plan1` changing `createdAt` -> DENIED.
10. **Cross-User Settings Overwrite**: User `uidA` updates `/user_settings/uidB` or tries to change `userId` in `/user_settings/uidA` -> DENIED.
11. **PII / Users Collection Scraping**: Authenticated user queries `list` on `/users` or reads `/users/uidB` -> DENIED.
12. **Unmatched Collection Access**: Any client attempts read/write to `/admins/uidA` or `/arbitrary/doc` -> DENIED by catch-all rule.
