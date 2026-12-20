import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { dashboardSession } from '../src/lib/dashboardSession.ts';

function storage() {
  const values = new Map<string,string>();
  return { getItem:(k:string)=>values.get(k) ?? null, setItem:(k:string,v:string)=>values.set(k,v),
    removeItem:(k:string)=>values.delete(k) } as unknown as Storage;
}

test('student remains verified through teacher login, dashboard reload and teacher logout',async t=>{
  const shared=storage(), student=storage(), teacher=storage();
  const encode=(data:object)=>Buffer.from(JSON.stringify(data)).toString('base64url');
  const credentials=(id:string)=>({
    access_token:[encode({alg:'HS256'}),encode({sub:id,aal:'aal2',exp:Math.floor(Date.now()/1000)+3600}),encode({})].join('.'),
    refresh_token:'test-'+id
  });
  t.mock.method(globalThis,'fetch',async (url:string,init:RequestInit)=>{
    if(String(url).includes('/logout')) {
      assert.match(String(url),/scope=local/);
      return new Response(null,{status:204});
    }
    const token=new Headers(init.headers).get('authorization')!;
    const id=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).sub;
    return Response.json({id,email:id+'@example.invalid'});
  });
  const open=(tab:Storage)=>createClient('https://example.invalid','test',{
    auth:{...dashboardSession(tab,shared,false),persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}
  }).auth;
  const a=open(student), b=open(teacher);
  await a.setSession(credentials('student'));
  assert.equal((await b.getSession()).data.session,null);
  await b.setSession(credentials('teacher'));
  assert.equal((await a.getSession()).data.session?.user.id,'student');
  assert.equal((await b.getSession()).data.session?.user.id,'teacher');
  const reloaded=open(student);
  assert.equal((await reloaded.getSession()).data.session?.user.id,'student');
  assert.equal((await b.signOut({scope:'local'})).error,null);
  assert.equal((await b.getSession()).data.session,null);
  assert.equal((await reloaded.getSession()).data.session?.user.id,'student');
  assert.equal((await reloaded.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel,'aal2');
});

test('fresh login cannot inherit an older dashboard or its auth broadcast channel',()=>{
  const shared=storage(), tab=storage();
  shared.setItem('studyhub-auth-session','legacy');
  const first=dashboardSession(tab,shared,true);
  assert.equal(tab.getItem(first.storageKey),'legacy');
  assert.equal(shared.getItem('studyhub-auth-session'),null);
  const second=dashboardSession(tab,shared,false,true);
  assert.notEqual(first.storageKey,second.storageKey);
  assert.equal(tab.getItem(second.storageKey),null);
});
