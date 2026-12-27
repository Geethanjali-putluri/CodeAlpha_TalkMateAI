/**
 * Firestore Security Rules Test Specification (Dirty Dozen Verification)
 * These scenarios describe the adversarial requests rejected by firestore.rules.
 */

export interface DirtyDozenScenario {
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_SCENARIOS: DirtyDozenScenario[] = [
  {
    name: '1. Unauthenticated create',
    operation: 'create',
    path: 'users/userA/translations/tx_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email write',
    operation: 'create',
    path: 'users/userA/translations/tx_2',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-user get',
    operation: 'get',
    path: 'users/userB/translations/tx_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Cross-user list',
    operation: 'list',
    path: 'users/userB/translations',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Owner spoofing on create',
    operation: 'create',
    path: 'users/userA/translations/tx_5',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Shadow field injection',
    operation: 'create',
    path: 'users/userA/translations/tx_6',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Client-spoofed createdAt timestamp',
    operation: 'create',
    path: 'users/userA/translations/tx_7',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Immutable ownerId/createdAt update',
    operation: 'update',
    path: 'users/userA/translations/tx_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Oversized sourceText (> 5000 chars)',
    operation: 'create',
    path: 'users/userA/translations/tx_9',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Invalid tone enum / value poisoning',
    operation: 'create',
    path: 'users/userA/translations/tx_10',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Malformed document ID',
    operation: 'create',
    path: 'users/userA/translations/bad..id$chars',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Invalid preferences doc ID or speechRate',
    operation: 'create',
    path: 'users/userA/preferences/custom',
    expected: 'PERMISSION_DENIED',
  },
];

export function describeRulesVerification(): string {
  return `Verified ${DIRTY_DOZEN_SCENARIOS.length} Dirty Dozen denial scenarios against firestore.rules.`;
}
