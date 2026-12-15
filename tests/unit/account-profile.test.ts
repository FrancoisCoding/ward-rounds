import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { User } from '@supabase/supabase-js';
import { accountSession } from '../../lib/server/account-session';
import { getAccountInitials } from '../../lib/account-profile';

const user: User = {
  id: 'account-test',
  email: 'student@example.test',
  aud: 'authenticated',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};

test('account identity keeps validated Google images and rejects unsafe image destinations', () => {
  const avatar = 'https://lh3.googleusercontent.com/avatar.png';
  const account = accountSession(
    { ...user, user_metadata: { full_name: ' Student Nurse ', avatar_url: avatar } },
    true,
  );
  assert.equal(account.avatarUrl, avatar);
  assert.equal(account.displayName, 'Student Nurse');
  for (const avatar_url of [
    'http://lh3.googleusercontent.com/a',
    'javascript:alert(1)',
    'data:image/png;base64,eA==',
    'https://lh3.googleusercontent.com.evil.test/a',
    'https://evilgoogleusercontent.com/a',
    'https://user:pass@lh3.googleusercontent.com/a',
    'https://lh3.googleusercontent.com:444/a',
    'https://example.test/a',
    'not a URL',
    'x'.repeat(2001),
  ]) {
    assert.equal(accountSession({ ...user, user_metadata: { avatar_url } }, true).avatarUrl, null);
  }
  assert.equal(
    accountSession({ ...user, user_metadata: { full_name: 42, picture: avatar } }, true).avatarUrl,
    avatar,
  );
  assert.equal(
    accountSession({ ...user, user_metadata: { name: ['invalid'] } }, true).displayName,
    null,
  );
  assert.deepEqual(accountSession(null, false), {
    email: null,
    isConfigured: false,
    displayName: null,
    avatarUrl: null,
  });
});

test('account initials use existing name, email, and Unicode behavior', () => {
  assert.equal(getAccountInitials('Student Nurse', 'unused@example.test'), 'SN');
  assert.equal(getAccountInitials('  Élodie   Curie ', null), 'ÉC');
  assert.equal(getAccountInitials('李 雷', null), '李雷');
  assert.equal(getAccountInitials(null, 'student@example.test'), 'ST');
  assert.equal(getAccountInitials(null, null), 'WR');
});
