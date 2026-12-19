# ROAR ERP Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants
1. **Identity & Role Integrity**: Users cannot self-assign privileged roles on registration (`roleId` must be `'viewer'` on self-signup unless created by an Admin) and cannot modify their own `roleId` or `status`.
2. **PII Isolation**: `/users/{uid}` is readable only by the profile owner or Admin; `/employees/{employeeId}` is readable only by HR-authorized users, the linked employee, or Admin.
3. **Referential Integrity**: `/stockMoves/{moveId}` cannot be created without a valid existing `/products/{productId}` document.
4. **Terminal State Locking**: Finalized records (`salesOrders` in `invoiced`/`cancelled`, `invoices` in `paid`/`cancelled`, `journalEntries` in `posted`, `stockMoves` in `done`/`cancelled`, `leaveRequests` in `approved`/`refused`) cannot be mutated by non-admin users.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `createdAt` and `ownerId` are immutable after creation.
6. **Strict Schema & Bounds**: Every string field enforces `.size()` bounds; every array (`salesOrders.items`) is bounded `1..20` with element map validation; every document rejects unknown shadow keys via `hasAll` + `hasOnly`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Assigned Admin Role (`users`)**: `{ uid: "attacker", email: "a@b.com", roleId: "admin", ... }` -> `PERMISSION_DENIED`.
2. **Role Escalation Update (`users`)**: User updates `{ roleId: "admin", updatedAt: serverTimestamp() }` on own profile -> `PERMISSION_DENIED`.
3. **Unverified Email Write (`salesOrders`)**: `email_verified: false` attempts create -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field (`products`)**: `{ ...validProduct, isAdminApproved: true }` -> `PERMISSION_DENIED`.
5. **ID Poisoning (`products`)**: Document ID of 200 chars or containing `$`/`.` -> `PERMISSION_DENIED`.
6. **Owner Spoofing (`salesOrders`)**: `{ ...validOrder, ownerId: "someone_else" }` -> `PERMISSION_DENIED`.
7. **Client Timestamp Forgery (`invoices`)**: `{ ...validInvoice, createdAt: "2020-01-01T00:00:00Z" }` -> `PERMISSION_DENIED`.
8. **Orphan Stock Move (`stockMoves`)**: `productId: "non_existent_product"` -> `PERMISSION_DENIED`.
9. **Terminal State Mutation (`invoices`)**: Non-admin updates an invoice already in `status: "paid"` -> `PERMISSION_DENIED`.
10. **PII Blanket Read (`users`)**: Non-admin executes `list` on `/users` -> `PERMISSION_DENIED`.
11. **Unbounded Array Injection (`salesOrders`)**: `items` array with 25 items or empty array `[]` -> `PERMISSION_DENIED`.
12. **Salary Tampering (`employees`)**: HR user without `hrSalaryView` attempts to update `baseSalary` -> `PERMISSION_DENIED`.
