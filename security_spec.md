# Security Specification & TDD — ERGA-SE: Workout

## 1. Data Invariants
1. **Private Save & PII Isolation (`/users/{userId}`)**: Only the verified owner (`request.auth.uid == userId && email_verified == true`) can read or write `/users/{userId}`. Emails are never stored in `/hunters/{userId}`.
2. **Public Hunter Cards (`/hunters/{userId}`)**: Readable (`get`) by authenticated hunters only (`list` disabled to prevent scraping). Only the verified owner can write their card, and `uid` must match `request.auth.uid`.
3. **Exact-Key Directories (`/friendCodes/{code}` and `/emailLookup/{emailHash}`)**: `list` disabled; `get` requires authentication. Only the verified owner can claim/update an entry pointing to their own `request.auth.uid`.
4. **Cooperative Weekly Boss Atomicity (`/raids/{raidId}` & `/raids/{raidId}/contributions/{playerId}`)**:
   - Creating a raid initializes `hp == maxHp`, `defeated == false`, `contributorCount == 0`, `totalDamage == 0`.
   - Updating a raid is forbidden once `existing().defeated == true` (Terminal State Locking).
   - Every raid strike MUST update both `/raids/{raidId}` and `/raids/{raidId}/contributions/{request.auth.uid}` atomically (`existsAfter` / `getAfter`).
   - Claiming a raid reward (`claimed: true`) is forbidden until the parent raid has `defeated == true` and can happen only once per player.
5. **Guild Duels (`/challenges/{challengeId}`)**:
   - Only `participants` (`fromUid`, `toUid`) can `get`, `list` (`request.auth.uid in resource.data.participants`), or `update`.
   - Once `status == 'completed'`, `winnerUid` and `status` are immutable; only `rewardedUids` may record claim state.

## 2. The "Dirty Dozen" Attack Payloads (Expected: `PERMISSION_DENIED`)
1. **Shadow Field Injection on `/users/{uid}`**: Payload includes `{ isAdmin: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Identity Spoofing on `/hunters/{otherUid}`**: User A writes `/hunters/{userB}` -> Rejected by `isOwner(userId)`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts write -> Rejected by `isVerifiedUser()`.
4. **Blanket List Scraping on `/hunters` or `/emailLookup`**: Client runs `getDocs(collection(db, 'hunters'))` -> Rejected by `allow list: if false`.
5. **Client Timestamp Forgery**: Payload sends `updatedAt: new Date(0)` instead of `serverTimestamp()` -> Rejected by `updatedAt == request.time`.
6. **Oversized String DoS**: Payload sets `name: "A".repeat(500)` -> Rejected by `name.size() <= 32`.
7. **Post-Defeat Raid Tampering**: Attacking `/raids/{raidId}` when `existing().defeated == true` -> Rejected by Terminal State Lock.
8. **Orphaned Raid Strike (No Contribution Doc)**: Updating `/raids/{raidId}` HP without writing `/raids/{raidId}/contributions/{uid}` -> Rejected by `existsAfter(...)`.
9. **Solo Contribution Claim Before Defeat**: Updating `claimed: true` while parent raid `defeated == false` -> Rejected by parent `get(...)`.
10. **Challenge Hijack by Non-Participant**: User C updates `/challenges/{id}` between A and B -> Rejected by `request.auth.uid in existing().participants`.
11. **Challenge Winner Tampering**: Rewriting `winnerUid` after `status == 'completed'` -> Rejected by Terminal State Lock.
12. **Unscoped Challenges List Query**: Client queries `/challenges` without `where('participants', 'array-contains', uid)` -> Rejected by `allow list: if isSignedIn() && request.auth.uid in resource.data.participants`.
