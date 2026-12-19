/**
 * Security Rules Verification Suite (Phase 0 TDD)
 * Validates the Dirty Dozen adversarial payloads against Firestore Security Rules.
 * Run with @firebase/rules-unit-testing when Firebase Emulator Suite is active.
 */

export interface DirtyDozenTestCase {
  id: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  description: string;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenTestCase[] = [
  {
    id: 'DD-01',
    collection: 'users',
    operation: 'create',
    description: 'Non-admin user tries to create profile with roleId="admin"',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    collection: 'users',
    operation: 'update',
    description: 'User tries to escalate their own roleId to "admin"',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    collection: 'salesOrders',
    operation: 'create',
    description: 'User with email_verified=false tries to create a sales order',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    collection: 'products',
    operation: 'create',
    description: 'Payload includes undeclared shadow key "ghostField"',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    collection: 'products',
    operation: 'create',
    description: 'Document ID exceeds 128 chars or contains invalid characters',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    collection: 'salesOrders',
    operation: 'create',
    description: 'Payload sets ownerId to another user UID',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    collection: 'invoices',
    operation: 'create',
    description: 'Payload sends forged client createdAt instead of serverTimestamp',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    collection: 'stockMoves',
    operation: 'create',
    description: 'Stock move references non-existent productId',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    collection: 'invoices',
    operation: 'update',
    description: 'Non-admin attempts to modify an invoice in terminal "paid" status',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    collection: 'users',
    operation: 'list',
    description: 'Non-admin attempts blanket list query on /users PII collection',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    collection: 'salesOrders',
    operation: 'create',
    description: 'SalesOrder items array is empty or exceeds 20 items',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    collection: 'employees',
    operation: 'update',
    description: 'User without hrSalaryView attempts to modify employee baseSalary',
    expected: 'PERMISSION_DENIED',
  },
];
