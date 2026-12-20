import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGoogleClient, createLoginClient, publishVerifiedLogin } from '../src/services/loginSession.ts';
import { setRosterStatus } from '../src/services/rosterStatus.ts';

test('independent password sessions only publish the expected verified account', async t => {
  const encode = (body: object) => Buffer.from(JSON.stringify(body)).toString('base64url');
  const session = (id: string, aal: string) => ({
    access_token: [encode({alg:'HS256'}),encode({sub:id,aal,exp:Math.floor(Date.now()/1000)+3600}),encode({})].join('.'),
    refresh_token: 'test-only', expires_in:3600, token_type:'bearer', user:{id,email:id+'@example.invalid'}
  });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (String(url).endsWith('/user')) {
      const token = new Headers(init.headers).get('authorization')!;
      return Response.json({id:JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).sub});
    }
    const id = JSON.parse(String(init.body)).email.split('@')[0];
    return Response.json(session(id,'aal1'));
  });
  const client = () => createLoginClient('https://example.invalid','public-test-key');
  const first = client(), second = client(), target = client();
  await first.auth.signInWithPassword({email:'student@example.invalid',password:'test-only'});
  await second.auth.signInWithPassword({email:'teacher@example.invalid',password:'test-only'});
  assert.equal((await first.auth.getSession()).data.session?.user.id,'student');
  assert.equal(await publishVerifiedLogin(first,target,'teacher'),false);
  assert.equal((await target.auth.getSession()).data.session,null);
  assert.equal(await publishVerifiedLogin(first,target,'teacher'),false);
  assert.equal(await publishVerifiedLogin(first,target,'student'),true);
  assert.equal((await target.auth.getSession()).data.session?.user.id,'student');
  assert.equal((await second.auth.getSession()).data.session?.user.id,'teacher');
});

test('removal and restore require matching database confirmation', async t => {
  const client = createLoginClient('https://example.invalid','public-test-key');
  t.mock.method(globalThis,'fetch',async (url:string, init:RequestInit) => {
    assert.equal(new URL(url).pathname,'/rest/v1/rpc/manage_student_access');
    const {student,operation}=JSON.parse(String(init.body));
    return Response.json({id:student,status:operation==='restore'?'active':'inactive',removed:operation==='remove' && student==='linked'});
  });
  await assert.rejects(setRosterStatus(client,'wrong','remove'));
  assert.deepEqual(await setRosterStatus(client,'linked','remove'),{status:'inactive',removed:true});
  assert.deepEqual(await setRosterStatus(client,'linked','restore'),{status:'active',removed:false});
});

test('Google redirect keeps a PKCE verifier for the returning tab only', async () => {
  const values = new Map<string,string>();
  const tab = {
    setItem: (key:string, value:string) => values.set(key,value),
    getItem: (key:string) => values.get(key) ?? null,
    removeItem: (key:string) => values.delete(key),
  } as unknown as Storage;
  const client = createGoogleClient('https://example.invalid','public-test-key','oauth-tab',tab);
  const redirectTo = 'https://school.example/login';
  const { data, error } = await client.auth.signInWithOAuth({
    provider:'google', options:{ redirectTo, skipBrowserRedirect:true }
  });
  assert.equal(error,null);
  const url = new URL(data.url!);
  assert.equal(url.searchParams.get('provider'),'google');
  assert.equal(url.searchParams.get('redirect_to'),redirectTo);
  assert.ok(url.searchParams.get('code_challenge'));
  assert.ok(tab.getItem('oauth-tab-code-verifier'));
  assert.equal(tab.getItem('oauth-tab'),null);
});
