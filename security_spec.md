# Security Specification — DECRAFT User Profiles

## 1. Data Invariants
- Every document in `/users/{userId}` must belong strictly to the authenticated user (`request.auth.uid == userId`).
- `userId` must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
- `uid` in the document body must equal `request.auth.uid` on create and remain immutable on update.
- `name` must be a non-empty string (`1 <= size <= 80`).
- `age` must be an integer `>= 15` and `<= 120`.
- `acceptedPrivacy` and `isOver15` must both be `true`.
- `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on both create and update.
- `list` queries on `/users` are completely forbidden (`allow list: if false`) to prevent PII scraping.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA`.
2. Authenticated `userB` attempting `get` on `/users/userA` (cross-user PII read).
3. Authenticated `userB` attempting `list` on `/users` (collection scraping).
4. Authenticated `userA` attempting `create` on `/users/userA` with `uid: "userB"` (identity spoofing).
5. Authenticated `userA` attempting `create` with unverified email (`email_verified == false`).
6. Authenticated `userA` attempting `create` with extra shadow field `isAdmin: true`.
7. Authenticated `userA` attempting `create` with `age: 13` (under minimum age 15).
8. Authenticated `userA` attempting `create` with `acceptedPrivacy: false`.
9. Authenticated `userA` attempting `create` with `isOver15: false`.
10. Authenticated `userA` attempting `create` with client-forged `createdAt` != `request.time`.
11. Authenticated `userA` attempting `update` modifying immutable `createdAt` or `uid`.
12. Authenticated `userA` attempting `create` with oversized `name` (> 80 chars) or invalid document ID > 128 chars.
