import { useState } from 'react';
import QRCode from 'qrcode';
import { supabase } from '../../lib/supabase';
import { startReplacement, verifyReplacement, retireAuthenticator } from '../../services/rotateAuthenticator';
import { Button } from '../ui/Button';

export function AuthenticatorChange({userId}:{userId:string}) {
  const [setup,setSetup] = useState<{id:string;qr:string;oldIds:string[]} | null>(null);
  const [code,setCode] = useState('');
  const [verified,setVerified] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [done,setDone] = useState('');
  async function run(action:()=>Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not complete the change. Try again.'); }
    finally { setBusy(false); }
  }
  return <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-slate-900">
    <h3 className="font-bold">Change authenticator</h3>
    <p>Keep your current entry until you verify the new one. Never share a QR code or a sign-in code.</p>
    {error && <p role="alert" className="text-rose-800">{error}</p>}
    {done ? <p role="status">{done}</p> : !setup ?
      <Button isLoading={busy} onClick={()=>run(async()=>{
        const next = await startReplacement(supabase.auth,userId);
        setSetup({id:next.id,oldIds:next.oldIds,qr:await QRCode.toDataURL(next.uri,{width:220})});
      })}>Set up another phone</Button>
      : !verified ? <form className="space-y-3" onSubmit={e=>{
        e.preventDefault();
        void run(async()=>{
          await verifyReplacement(supabase.auth,userId,setup.id,code);
          setSetup({...setup,qr:''});
          setCode('');
          setVerified(true);
        });
      }}>
        <p>Scan this QR in the new app. Enter its six-digit code below.</p>
        <img src={setup.qr} alt="New authenticator QR" />
        <input className="block rounded-lg border bg-white p-3 font-mono text-slate-900" aria-label="New authenticator code" inputMode="numeric" pattern="[0-9]{6}" required maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/>
        <Button isLoading={busy} type="submit">Verify new authenticator</Button>
      </form> : <>
        <p role="status">New authenticator verified. Your previous entries still work.</p>
        {setup.oldIds.length===1 && <Button variant="danger" isLoading={busy} onClick={()=>run(async()=>{
          await retireAuthenticator(supabase.auth,userId,setup.oldIds[0],setup.id);
          setDone('Your new authenticator is ready and the previous entry is disconnected.');
        })}>Disconnect previous authenticator</Button>}
        <Button variant="outline" disabled={busy} onClick={()=>setDone('Both entries are available at sign-in.')}>Keep both</Button>
      </>}
  </div>;
}
