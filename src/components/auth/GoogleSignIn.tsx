import { requestError } from '../../lib/requestError';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';

type GoogleLibrary = {
  initialize(config: {client_id:string; nonce:string; auto_select:boolean; button_auto_select:boolean; use_fedcm_for_button:boolean; callback:(response:{credential:string})=>void}):void;
  renderButton(target:HTMLElement, config:Record<string,string | number | (()=>void)>):void;
};
const clientId = '1038424476726-klknm0m3r27vlrqa9jai1egia7gs4qib.apps.googleusercontent.com';
let script: Promise<GoogleLibrary> | undefined;
function loadGoogle() {
  if (!script) script = new Promise<GoogleLibrary>((resolve,reject) => {
    const tag = document.createElement('script');
    tag.src = 'https://accounts.google.com/gsi/client';
    tag.async = true;
    tag.onload = () => {
      const api = (window as Window & {google?:{accounts?:{id?:GoogleLibrary}}}).google?.accounts?.id;
      if (api) resolve(api);
      else { script = undefined; reject(new Error()); }
    };
    tag.onerror = () => { script = undefined; reject(new Error()); };
    document.head.appendChild(tag);
  });
  return script;
}

type GoogleButtonProps = { onProof: (credential:string)=>void };

function GoogleButton({onProof}: GoogleButtonProps) {
  const [attempt, setAttempt] = useState(0);
  // Prefer Chrome's native chooser. A separate popup may be suppressed or hidden.
  const useBrowser = 'IdentityCredential' in window && attempt % 2 === 0;
  return <GoogleAttempt key={attempt} onProof={onProof} useBrowser={useBrowser}
    retry={() => setAttempt(n => n+1)} />;
}

function GoogleAttempt({ onProof, useBrowser, retry }: GoogleButtonProps & {useBrowser:boolean; retry:()=>void}) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(onProof);
  const [error, setError] = useState(false);
  const [opening, setOpening] = useState<'idle'|'waiting'|'delayed'>('idle');
  const [ready, setReady] = useState(false);
  useEffect(() => { callback.current = onProof; }, [onProof]);
  useEffect(() => {
    let active = true;
    let chooserTimer: number | undefined;
    const target = ref.current!;
    const timeout = setTimeout(() => {
      active = false;
      script = undefined;
      setError(true);
    }, 12000);
    loadGoogle().then(api => {
      clearTimeout(timeout);
      if (!active) return;
      const nonce = crypto.randomUUID();
      api.initialize({client_id:clientId,nonce,auto_select:false,button_auto_select:false,use_fedcm_for_button:useBrowser,
        callback: result => {
          if (!active) return;
          window.clearTimeout(chooserTimer);
          // Reject a stale response from a different popup before it reaches the server.
          // The Edge Function independently verifies the signature and consumes the nonce.
          try {
            const segment = result.credential.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
            if (JSON.parse(atob(segment)).nonce !== nonce) throw Error();
            active = false;
            callback.current(result.credential);
          } catch { setError(true); }
        }});
      api.renderButton(target, { type:'standard', size:'large', theme:'filled_black', text:'continue_with',
        click_listener: () => {
          if (!active) return;
          setOpening('waiting');
          window.clearTimeout(chooserTimer);
          // GIS does not report a dismissed chooser. Keep accepting a late response.
          chooserTimer = window.setTimeout(() => {
            if (active) setOpening('delayed');
          }, 7000);
        },
        shape:'pill', width:Math.min(360, target.clientWidth || 280) });
      setReady(true);
    }).catch(()=>{if(active) setError(true);});
    return () => { active = false; clearTimeout(timeout); window.clearTimeout(chooserTimer); target.replaceChildren(); };
  }, [useBrowser]);
  return <div className="space-y-2 text-center text-sm text-slate-700">
    {!error && <div ref={ref} aria-label="Continue with Google" className="flex min-h-11 w-full justify-center"/>}
    {error ? <p role="alert">Google sign-in could not start. Check your connection and allow Google sign-in for this site.</p>
      : !ready ? <p role="status">Loading Google sign-in...</p>
      : opening === 'waiting' ? <p role="status">Waiting for Google…</p>
      : opening === 'delayed' ? <p role="status">Google hasn’t returned a sign-in yet. Finish choosing your account or try the option below.</p>
      : !useBrowser && 'IdentityCredential' in window ? <p role="status">Select the Google button above to open a pop-up.</p> : null}
    {(ready || error) && <div className="text-xs">
      <button type="button" onClick={retry} className="min-h-10 rounded-lg px-4 py-2 font-semibold text-emerald-800 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-600">
        {error ? 'Retry Google sign-in' : useBrowser ? 'Not opening? Switch to Google pop-up' : 'IdentityCredential' in window ? 'Switch to browser account chooser' : 'Reload Google button'}
      </button>
      {(opening === 'delayed' || error) && <p className="mx-auto max-w-xs leading-relaxed">If nothing opens, use Chrome or Safari outside messaging apps and allow pop-ups for this site.</p>}
    </div>}
  </div>;
}

async function exchange(body: Record<string,string>) {
  const { data, error } = await supabase.functions.invoke('study-hub-google',{ body });
  if (error) {
    const reason = error.context instanceof Response ? await error.context.json().catch(()=>null) : null;
    if (reason?.error === 'account_unavailable') throw Error('Your dashboard access is inactive. Ask your teacher to check Student Access.');
    if (reason?.error === 'wrong_identity') throw Error('Use the Google account linked to this profile.');
    if (reason?.error === 'invite_email') throw Error('This invitation is for a different Google account. Choose the invited email.');
    if (reason?.error === 'enrollment_failed') throw Error('Could not confirm registration. Sign in again before requesting another invitation.');
    if (reason?.error === 'auth_unavailable') throw Error('The sign-in service is temporarily unavailable. Please try again shortly.');
    if (reason?.error === 'expired_proof') throw Error('Google verification expired. Select your account again.');
    if (reason?.error === 'unsupported_email') throw Error('Choose a Gmail or verified Google Workspace account.');
    if (reason?.error === 'invite_required') throw Error('No account found. Use the invitation code from your teacher.');
    if (reason?.error === 'already_registered') throw Error('You already have an account. Sign in without an invitation.');
    if (reason?.error === 'invite_invalid') throw Error('This invitation is no longer valid. Check the code with your teacher.');
    if (reason?.error === 'session_failed') throw Error('Google verified your account, but the dashboard session could not start. Try again from the login page.');
    if (!reason || error.context?.status === 429) throw Error(requestError(error.context || error, 'The sign-in service could not be reached. Check your connection and retry.'));
    throw Error('Could not verify this Google account. Check your selection and try again.');
  }
  return data;
}

export function GoogleSignIn({ invite = '' }: { invite?: string }) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function login(credential:string) {
    setBusy(true);
    setError('');
    try {
      const session = await exchange({action:'login', credential, invite});
      const result = await supabase.auth.setSession(session);
      if (result.error || !result.data.session) throw Error('Please try signing in again.');
      // AuthContext redirects after loading the server-assigned role.
    } catch(e) { setError(e instanceof Error ? e.message : 'Sign-in failed.'); setBusy(false); }
  }
  return <div className="space-y-3 text-center text-sm text-slate-700">
    {busy ? <p role="status">Verifying your Google account…</p> : <GoogleButton onProof={login}/>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-rose-900">{error}</p>}
  </div>;
}

export function GoogleAccountSettings({ email }: {email:string}) {
  const [step,setStep] = useState<'idle'|'current'|'next'|'saving'|'done'>('idle');
  const previous = useRef('');
  const [message,setMessage] = useState('');
  function reset() { previous.current=''; setStep('idle'); }
  async function change(credential:string) {
    if (step === 'current') {
      previous.current=credential;
      setStep('next');
      return;
    }
    setStep('saving');
    try {
      const result = await exchange({action:'switch',credential,previous:previous.current});
      if (!result.changed) throw Error();
      previous.current='';
      setStep('done');
      await supabase.auth.signOut({scope:'local'});
      location.replace('/login');
    } catch {
      reset();
      setMessage('Could not change accounts. Verify your current Google account first, then choose an unused account within five minutes.');
    }
  }
  return <section className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 text-sm text-slate-900">
    <h2 className="text-lg font-bold">Google account</h2>
    <p className="break-all font-medium">{email}</p>
    <p>Your classes, submissions and marks stay with you. Changing accounts signs you out. Only the new Google account will work afterwards.</p>
    {message && <p role="alert" className="text-rose-800">{message}</p>}
    {step==='idle' ? <button className="rounded-xl bg-emerald-800 px-4 py-3 font-semibold text-white" onClick={()=>{setMessage('');setStep('current');}}>Change Google account</button>
      : step==='saving' || step==='done' ? <p role="status">Updating sign-in…</p> : <>
        <p className="font-semibold">{step==='current' ? '1. Select your current Google account.' : '2. Select the new account to confirm the change.'}</p>
        <GoogleButton key={step} onProof={change}/>
        <button onClick={reset} className="underline">Cancel</button>
      </>}
  </section>;
}
