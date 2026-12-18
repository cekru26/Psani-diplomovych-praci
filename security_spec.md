# Firestore Security Specification

## Data Invariants
1. Every user document `/users/{userId}` may only be read or written by the verified owner (`request.auth.uid == userId`).
2. Every thesis project `/projects/{projectId}` requires `ownerId == request.auth.uid`, valid ID format (`^[a-zA-Z0-9_\-]+$`), bounded string/array lengths, and server-verified timestamps (`request.time`).
3. Every subcollection document (`chapters`, `sources`, `versions`, `notes`, `reviews`) under `/projects/{projectId}` enforces the Master Gate (`get()` on parent project confirming `ownerId == request.auth.uid`), matches `projectId == projectId` path parameter, enforces `ownerId == request.auth.uid`, and enforces bounded payloads.
4. `allow list` queries strictly evaluate `resource.data.ownerId == request.auth.uid` so unauthorized scraping is impossible.
5. `ChapterVersion` snapshots are immutable once created (`allow update: if false`).
6. Once a `ReviewFinding` transitions to `accepted` or `rejected`, terminal state locking prevents overwriting unless explicitly reopened by valid status transition rules? Wait: let's lock terminal status or allow reopening only if needed — keeping `open` -> `accepted` | `rejected` terminal lock prevents tampering!

## Adversarial Test Cases
1. Unauthenticated read/write to `/projects/{id}` -> DENIED.
2. Unverified email (`email_verified == false`) write -> DENIED.
3. Forged `ownerId` different from `request.auth.uid` -> DENIED.
4. Shadow field (`isAdmin: true`) injected on create or update -> DENIED via `hasOnly`.
5. Oversized ID (>128 chars) or special characters (`../bad`) -> DENIED via `isValidId`.
6. Cross-project subcollection insertion (`incoming().projectId != projectId`) -> DENIED.
7. Non-owner trying to read/list another user's chapters or sources -> DENIED.
8. Client-spoofed `createdAt` or `updatedAt` != `request.time` -> DENIED.
9. Changing immutable `ownerId` or `createdAt` on update -> DENIED.
10. Invalid `workType`, `targetExtentUnit`, `approvalStatus`, or `severity` enum -> DENIED.
11. Unbounded arrays (>30 items) or oversized content (>150KB) -> DENIED.
12. Modifying an immutable `ChapterVersion` snapshot -> DENIED.
