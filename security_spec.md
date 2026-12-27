# TalkMate AI Security Specification

## 1. Data Invariants

1. **Strict Owner Isolation**: Every translation record under `/users/{userId}/translations/{translationId}` and every preferences document under `/users/{userId}/preferences/{prefId}` belongs strictly to the authenticated, email-verified user whose `request.auth.uid` equals both `{userId}` and `data.ownerId`.
2. **No Cross-User Reads or Lists**: Unauthenticated users and other authenticated users cannot `get`, `list`, `create`, `update`, or `delete` documents outside their own `/users/{userId}` subtree.
3. **Immutable Ownership & Creation Time**: `ownerId` and `createdAt` cannot be modified after creation. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on both create and update.
4. **Strict Shape & Size Bounds**: No unexpected ("shadow") fields are permitted. String lengths, language code patterns, tone enums, provider enums, and `speechRate` range strictly match `firebase-blueprint.json`.
5. **Path ID Hardening**: All single-document operations validate `{userId}`, `{translationId}`, and `{prefId}` against `^[a-zA-Z0-9_\-]+$` with maximum length `128`. Preferences only allow document ID `default`.
6. **Zero PII Storage**: No email addresses, phone numbers, or addresses are stored inside Firestore documents; ownership relies solely on Firebase Auth UID.

## 2. The Dirty Dozen Adversarial Payloads

1. **Unauthenticated Create**: Creating a translation without `request.auth`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Access**: Authenticated user with `email_verified: false` reading/writing translations. Expected: `PERMISSION_DENIED`.
3. **Cross-User Read (`get`)**: User A reading `/users/userB/translations/tx1`. Expected: `PERMISSION_DENIED`.
4. **Cross-User List (`list`)**: User A querying `/users/userB/translations`. Expected: `PERMISSION_DENIED`.
5. **Owner Spoofing on Create**: User A writing to `/users/userA/translations/tx1` with `ownerId: "userB"`. Expected: `PERMISSION_DENIED`.
6. **Shadow Field Injection on Create**: Valid translation plus unexpected field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
7. **Client-Spoofed Timestamp**: Creating with `createdAt: Timestamp(2020-01-01)` instead of server `request.time`. Expected: `PERMISSION_DENIED`.
8. **Immutable Field Mutation on Update**: Updating `sourceText` or `ownerId` or `createdAt` on an existing translation (only `isFavourite` + `updatedAt` or full valid record edit allowed with immutable `ownerId`/`createdAt`). Expected: `PERMISSION_DENIED`.
9. **Oversized String Payload (DoW)**: `sourceText` length `5001` (exceeds `5000`) or `translatedText` length `10001` (exceeds `10000`). Expected: `PERMISSION_DENIED`.
10. **Invalid Enum / Value Poisoning**: Setting `tone: "sarcastic"` or `provider: "mock"` or `isFavourite: "yes"`. Expected: `PERMISSION_DENIED`.
11. **Malformed Document ID**: Creating `/users/userA/translations/bad..id$with/chars` or ID > 128 chars. Expected: `PERMISSION_DENIED`.
12. **Preferences Range / ID Abuse**: Writing to `/users/userA/preferences/arbitrary` or setting `speechRate: 9.0`. Expected: `PERMISSION_DENIED`.
