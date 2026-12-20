import { useEffect, useState } from 'react';
import { Copy, Mail, RefreshCw } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { invitationLink, invitationStatus } from '../../lib/invitations';
import { Modal } from '../ui/Modal';

type Invite = { id: string; email: string | null; token: string; expiresAt: string; acceptedAt: string | null; revokedAt: string | null };

export function InvitationList({ teacher, onNew }: { teacher: string; onNew: (email: string) => void }) {
  const [items, setItems] = useState<Invite[]>([]);
  const [filter, setFilter] = useState('Pending');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Invite>();
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);
  const [manual, setManual] = useState('');
  useEffect(() => {
    let active = true;
    let sequence = 0;
    async function load() {
      const request = ++sequence;
      const { data, error } = await supabase.from('invitations')
        .select('id,email,token,expiresAt:expires_at,acceptedAt:accepted_at,revokedAt:revoked_at')
        .eq('invited_by', teacher).eq('role','student').order('created_at',{ascending:false});
      if (!active || request !== sequence) return;
      setFailed(!!error);
      if (data) setItems(data);
    }
    void load();
    const interval = window.setInterval(load, 15000);
    window.addEventListener('focus', load);
    return () => { active = false; clearInterval(interval); window.removeEventListener('focus', load); };
  }, [teacher, version]);

  async function cancel() {
    if (!selected || busy) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('cancel_student_invitation', { invitation: selected.id });
    setBusy(false);
    setNotice(error || data !== true ? 'Could not cancel this invitation. Check its latest status.' : 'Invitation cancelled. The link is no longer valid.');
    setSelected(undefined);
    setManual('');
    refresh(v => v + 1);
  }
  async function copy(item: Invite, code = false) {
    const link = code ? item.token : invitationLink(item.token);
    setManual('');
    try {
      await navigator.clipboard.writeText(link);
      setNotice(code ? 'Code copied. Share it privately.' : 'Link copied. Share it privately.');
    } catch {
      setManual(link);
      setNotice('Copy this link manually.');
    }
  }
  const pending = items.filter(i => invitationStatus(i) === 'Pending');
  const visible = items.filter(i => (filter === 'All' || invitationStatus(i) === filter) && (i.email || i.id).toLowerCase().includes(search.trim().toLowerCase()));
  return <details className="rounded-2xl border border-emerald-200 bg-white p-4 text-sm text-slate-900">
    <summary className="cursor-pointer font-semibold">Invitations · {failed ? 'Refresh needed' : pending.length + ' pending'}</summary>
    <div className="mt-4 flex flex-wrap gap-2">
      <input aria-label="Search invitations" placeholder="Find email or code ID" value={search} onChange={e => setSearch(e.target.value)} className="min-w-0 flex-1 rounded-xl border bg-white p-2"/>
      <select aria-label="Invitation status" value={filter} onChange={e => setFilter(e.target.value)} className="rounded-xl border bg-white p-2">
        {['Pending','Accepted','Expired','Cancelled','All'].map(s => <option key={s}>{s}</option>)}
      </select>
      <button aria-label="Refresh invitations" className="rounded-xl border p-2" onClick={() => refresh(v => v+1)}><RefreshCw size={16}/></button>
    </div>
    {failed && <p role="alert">Invitations could not be refreshed. Please try again.</p>}
    <p role="status" className="mt-2 break-words text-emerald-900">{notice}</p>
    {manual && <input readOnly aria-label="Invitation link" className="w-full rounded-lg border p-2" value={manual} onFocus={e=>e.target.select()}/>}
    <div className="max-h-80 divide-y overflow-y-auto">
      {!failed && !visible.length && <p className="py-3 text-slate-600">No matching invitations.</p>}
      {visible.map(i => {
        const status = invitationStatus(i);
        return <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0"><p className="break-all font-semibold">{i.email || 'Private code · ' + i.id.slice(0,8)}</p>
            <p className="text-xs text-slate-600">{status} · {status === 'Pending' ? 'Expires ' : ''}
            {new Date(i.acceptedAt || i.revokedAt || i.expiresAt).toLocaleString()}</p>
          </div>
          {status === 'Pending' ? <div className="flex gap-2">
            <button disabled={failed} className="rounded-lg border px-2 py-2" onClick={()=>copy(i,true)}>Copy code</button>
            <button disabled={failed} className="flex items-center gap-2 rounded-lg bg-emerald-800 px-3 py-2 text-white" onClick={()=>copy(i)}><Copy size={15}/>Copy link</button>
            <button disabled={failed} className="rounded-lg border px-3 py-2 text-rose-800" onClick={()=>setSelected(i)}>Cancel</button>
          </div> : status !== 'Accepted' && !items.some(other => i.email && other.email === i.email && ['Accepted','Pending'].includes(invitationStatus(other))) &&
          <button className="flex items-center gap-2 rounded-lg border p-2" onClick={()=>onNew(i.email || '')}><Mail size={15}/>Invite again</button>}
        </div>;
      })}
    </div>
    <Modal title="Cancel invitation?" isOpen={!!selected} onClose={()=>{ if (!busy) setSelected(undefined); }}>
      <p className="break-words text-sm">The link for {selected?.email || 'this code'} will stop working. Existing accounts and schoolwork stay unchanged.</p>
      <div className="flex justify-end gap-3 text-sm">
        <button disabled={busy} onClick={()=>setSelected(undefined)}>Keep link</button>
        <button disabled={busy} className="rounded-lg bg-rose-800 p-3 text-white" onClick={cancel}>Cancel invitation</button>
      </div>
    </Modal>
  </details>;
}
