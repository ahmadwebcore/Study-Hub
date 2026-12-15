import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAuthenticatorFlow, authenticatorError } from '../src/services/prepareAuthenticator.ts';

function fixture(email = 'student@example.invalid', enrolled = false) {
  let all: any[] = enrolled ? [{ id: 'existing', factor_type: 'totp', status: 'verified' }] : [];
  let user: any = { id: email, email };
  let enrolls = 0, verifies = 0, removes = 0;
  let failure: any = null;
  const auth: any = {
    getSession: async () => ({ data: { session: user ? { user } : null }, error: null }),
    mfa: {
      listFactors: async () => ({ data: { all, totp: all.filter(f => f.status === 'verified') }, error: null }),
      enroll: async () => {
        enrolls++;
        all.push({ id: 'new', factor_type: 'totp', status: 'unverified', friendly_name: 'Study Hub Authenticator' });
        return { data: { id: 'new', totp: { secret: 'TEST-ONLY', uri: 'otpauth://test' } }, error: null };
      },
      unenroll: async ({ factorId }: any) => { removes++; all = all.filter(f => f.id !== factorId); return { error: null }; },
      challengeAndVerify: async () => {
        verifies++;
        await new Promise(resolve => setTimeout(resolve, 5));
        if (!failure) all.forEach(f => { f.status = 'verified'; });
        return { error: failure };
      },
    },
  };
  return { flow: createAuthenticatorFlow(auth, () => true), auth,
    counts: () => ({ enrolls, verifies, removes }),
    setUser: (value: any) => { user = value; },
    setFailure: (value: any) => { failure = value; },
  };
}

for (const role of ['teacher', 'student']) {
  test(`${role}: fresh enrollment, one verification, then existing factor on next sign-in`, async () => {
    const email = `${role}@example.invalid`;
    const f = fixture(email);
    const first = await f.flow.beginChallenge(email);
    assert.equal(first.config?.isEnrolled, false);
    assert.equal(f.flow.getProvisioningUri(email, first.config!.secret), 'otpauth://test');
    assert.equal((await f.flow.verifyCode(email, '123456')).success, true);
    assert.equal(f.flow.getConfig(email).secret, '');
    assert.equal((await f.flow.beginChallenge(email)).config?.isEnrolled, true);
    assert.deepEqual(f.counts(), { enrolls: 1, verifies: 1, removes: 0 });
  });
}
test('back and retry keeps the pending QR valid instead of replacing the scanned key', async () => {
  const f = fixture();
  const first = await f.flow.beginChallenge('student@example.invalid');
  const next = await f.flow.beginChallenge('student@example.invalid');
  assert.deepEqual(next, first);
  assert.equal(f.counts().enrolls, 1);
  assert.equal(f.counts().removes, 0);
});
test('concurrent enrollment and verification are each sent once', async () => {
  const f = fixture();
  await Promise.all([f.flow.beginChallenge('student@example.invalid'), f.flow.beginChallenge('student@example.invalid')]);
  const results = await Promise.all([f.flow.verifyCode('student@example.invalid', '123456'), f.flow.verifyCode('student@example.invalid', '123456')]);
  assert(results.every(r => r.success));
  assert.deepEqual(f.counts(), { enrolls: 1, verifies: 1, removes: 0 });
});
test('existing teacher factor works after service reload and is never removed', async () => {
  const f = fixture('teacher@example.invalid', true);
  assert.equal((await f.flow.verifyCode('teacher@example.invalid', '123456')).success, true);
  assert.deepEqual(f.counts(), { enrolls: 0, verifies: 1, removes: 0 });
});
test('a different signed-in account cannot use the previous account setup', async () => {
  const f = fixture();
  await f.flow.beginChallenge('student@example.invalid');
  f.setUser({ id: 'other', email: 'other@example.invalid' });
  assert.equal((await f.flow.verifyCode('student@example.invalid', '123456')).success, false);
  assert.equal(f.counts().verifies, 0);
  assert.equal(f.flow.getConfig('student@example.invalid').secret, '');
});
test('expired session fails closed without attempting MFA', async () => {
  const f = fixture(); f.setUser(null);
  assert.match((await f.flow.beginChallenge('student@example.invalid')).error!, /expired/);
  assert.equal((await f.flow.verifyCode('student@example.invalid', '123456')).success, false);
  assert.equal(f.counts().verifies, 0);
});
test('bad code remains retryable without replacing enrollment', async () => {
  const f = fixture();
  await f.flow.beginChallenge('student@example.invalid');
  f.setFailure({ code: 'mfa_verification_failed', message: 'invalid', status: 422 });
  assert.match((await f.flow.verifyCode('student@example.invalid', '123456')).error!, /automatic date/);
  f.setFailure(null);
  assert.equal((await f.flow.verifyCode('student@example.invalid', '654321')).success, true);
  assert.equal(f.counts().enrolls, 1);
});
test('invalid input and unpaired factors never reach verification', async () => {
  const f = fixture();
  for (const code of ['12345', 'abcdef', '12x3456', '1234567']) assert.equal((await f.flow.verifyCode('student@example.invalid', code)).success, false);
  assert.equal((await f.flow.verifyCode('student@example.invalid', '123456')).success, false);
  assert.equal(f.counts().verifies, 0);
});
test('rate limit and network errors retain useful recovery instructions', async () => {
  assert.match(authenticatorError({ status: 429, message: 'rate limited' }), /Wait a minute/);
  const f = fixture('student@example.invalid', true);
  f.auth.mfa.challengeAndVerify = async () => { throw new Error('Network unavailable'); };
  const result = await f.flow.verifyCode('student@example.invalid', '123456');
  assert.equal(result.success, false); assert.match(result.error!, /Network unavailable/);
});

test('student resumes a scanned setup after session loss without changing the key', async () => {
  const email = 'student@example.invalid';
  const f = fixture(email);
  await f.flow.beginChallenge(email);
  f.setUser(null);
  assert.equal((await f.flow.verifyCode(email, '123456')).restart, true);
  f.setUser({id: email, email});
  const next = createAuthenticatorFlow(f.auth, () => true);
  const {config} = await next.beginChallenge(email);
  assert.equal(config?.secret, '');
  assert.equal(config?.isEnrolled, false);
  assert.equal((await next.verifyCode(email, '123456')).success, true);
  assert.deepEqual(f.counts(), { enrolls: 1, verifies: 1, removes: 0 });
});

test('existing student authenticator stays linked after reauthentication', async () => {
  const email = 'student@example.invalid';
  const f = fixture(email, true);
  await f.flow.beginChallenge(email);
  f.setFailure({code:'session_not_found',status:401,message:'expired'});
  assert.equal((await f.flow.verifyCode(email, '123456')).restart, true);
  f.setFailure(null);
  assert.equal((await f.flow.beginChallenge(email)).config?.isEnrolled, true);
  assert.equal((await f.flow.verifyCode(email, '654321')).success, true);
  assert.deepEqual(f.counts(), { enrolls: 0, verifies: 2, removes: 0 });
});
