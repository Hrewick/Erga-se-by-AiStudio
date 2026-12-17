/**
 * Security Rules Structural Verification Suite (Phase 0 / Phase 5 TDD)
 * Validates that every "Dirty Dozen" invariant is present and enforced in firestore.rules.
 */
import fs from 'node:fs';
import assert from 'node:assert/strict';

const rules = fs.readFileSync('firestore.rules', 'utf8');

// 1. Default deny safety net present
assert.ok(rules.includes('match /{document=**} {\n      allow read, write: if false;\n    }'));

// 2. Strict key allowlist & ownership on /users/{userId}
assert.ok(rules.includes('isOwner(userId)'));
assert.ok(rules.includes("data.keys().hasOnly(["));
assert.ok(rules.includes('request.auth.token.email_verified == true'));

// 3. No blanket list reads on users, hunters, friendCodes, emailLookup, or raids
const noListCollections = ['users/{userId}', 'hunters/{userId}', 'friendCodes/{code}', 'emailLookup/{emailHash}', 'raids/{raidId}'];
for (const col of noListCollections) {
  assert.ok(rules.includes(`match /${col}`), `Missing match block for ${col}`);
}
assert.ok((rules.match(/allow list: if false;/g) || []).length >= 5, 'Expected allow list: if false on non-listed collections');

// 4. Challenges allow list enforces participant membership on resource.data
assert.ok(rules.includes('allow list: if isSignedIn()\n        && request.auth.uid in resource.data.participants;'));

// 5. Cooperative Raid enforces 2-contributor defeat lock and atomic contribution write
assert.ok(rules.includes('(!incoming().defeated || (incoming().hp == 0 && incoming().contributorCount >= 2))'));
assert.ok(rules.includes('existsAfter(/databases/$(database)/documents/raids/$(raidId)/contributions/$(request.auth.uid))'));
assert.ok(rules.includes('getAfter(/databases/$(database)/documents/raids/$(raidId)).data.totalDamage > get(/databases/$(database)/documents/raids/$(raidId)).data.totalDamage'));

// 6. Server timestamp integrity
assert.ok(rules.includes('incoming().updatedAt == request.time'));
assert.ok(rules.includes('incoming().createdAt == request.time'));

console.log('FIRESTORE_RULES_TDD_PASSED');
