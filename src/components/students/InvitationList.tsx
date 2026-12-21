import { watchTables } from '../../lib/watchTables';
import { requestError } from '../../lib/requestError';
import { useEffect, useState } from 'react';
import { Copy, Mail, RefreshCw } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { invitationLink, invitationStatus, matchesInvitation } from '../../lib/invitations';
import { Modal } from '../ui/Modal';

type Invite = { id: string; email: string | null; token: string; expiresAt: string; acceptedAt: string | null; revokedAt: string | null };

export function InvitationList({ teacher, onNew }: { teacher: string; onNew: (email: string) => void }) {
  const [items, setItems] = useState<Invite[]>([]);
  const [filter, setFilter] = useState('Pending');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Invite>();
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const failed = !!failure;
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);
  const [revealed, setRevealed] = useState('');
  useEffect(() => {
    let active = true;
    let sequence = 0;
    async function load() {
      const request = ++sequence;
      const { data, error } = await supabase.from('invitations')
        .select('id,email,token,expiresAt:expires_at,acceptedAt:accepted_at,revokedAt:revoked_at')
        .eq('invited_by', teacher).eq('role','student').order('created_at',{ascending:false});
      if (!active || request !== sequence) return;
      setLoaded(true);
      setFailure(error ? requestError(error, 'Could not refresh invitations. Please retry.') : '');
      if (error) setRevealed('');
      if (data) setItems(data);
    }
    void load();
    const stop = watchTables(['invitations'], load, 15000);
    return () => { active = false; stop(); };
  }, [teacher, version]);

  async function cancel() {
    if (!selected || busy) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('cancel_student_invitation', { invitation: selected.id });
    setBusy(false);
    setNotice(error || data !== true ? 'Could not cancel this invitation. Check its latest status.' : 'Invitation cancelled. The link is no longer valid.');
    setSelected(undefined);
    setRevealed('');
    refresh(v => v + 1);
  }
  async function copy(item: Invite, code = false) {
    if (invitationStatus(item) !== 'Pending') {
      setNotice('Invitation expired. Create another invitation.');
      refresh(v => v + 1);
      return;
    }
    const link = code ? item.token : invitationLink(item.token);
    setRevealed('');
    try {
      await navigator.clipboard.writeText(link);
      setNotice(code ? 'Code copied. Share it privately.' : 'Link copied. Share it privately.');
    } catch {
      setRevealed(item.id);
      setNotice('Select the code or link below to copy it manually.');
    }
  }
  const pending = items.filter(i => invitationStatus(i) === 'Pending');
  const visible = items.filter(i => (filter === 'All' || invitationStatus(i) === filter) && matchesInvitation(i, search));
  return <details onToggle={e=>{ if (!e.currentTarget.open) { setRevealed(''); setSearch(''); setNotice(''); } }} className="rounded-2xl border border-emerald-200 bg-white p-4 text-sm text-slate-900">
    <summary className="cursor-pointer font-semibold">Invitations · {failed ? 'Refresh needed' : !loaded ? 'Loading...' : pending.length + ' pending'}</summary>
    <div className="mt-4 flex flex-wrap gap-2">
      <input aria-label="Search invitations" placeholder="Find email, code or link" value={search} onChange={e => setSearch(e.target.value)} className="min-w-0 flex-1 rounded-xl border bg-white p-2"/>
      <select aria-label="Invitation status" value={filter} onChange={e => setFilter(e.target.value)} className="rounded-xl border bg-white p-2">
        {['Pending','Accepted','Expired','Cancelled','All'].map(s => <option key={s}>{s}</option>)}
      </select>
      <button aria-label="Refresh invitations" className="rounded-xl border p-2" onClick={() => refresh(v => v+1)}><RefreshCw size={16}/></button>
    </div>
    {failed && <p role="alert">{failure}</p>}
    <p role="status" className="mt-2 break-words text-emerald-900">{notice}</p>
    <div className="max-h-80 divide-y overflow-y-auto">
      {loaded && !failed && !visible.length && <p className="py-3 text-slate-600">No matching invitations.</p>}
      {visible.map(i => {
        const status = invitationStatus(i);
        return <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0"><p className="break-all font-semibold">{i.email || 'Private code · ' + i.id.slice(0,8)}</p>
            <p className="text-xs text-slate-600">{status} · {status === 'Pending' ? 'Expires ' : ''}
            {new Date(i.acceptedAt || i.revokedAt || i.expiresAt).toLocaleString()}</p>
          </div>
          {status === 'Pending' ? <div className="flex flex-wrap gap-2">
            <button disabled={failed} aria-expanded={revealed === i.id} className="rounded-lg border px-2 py-2 font-semibold text-emerald-800"
              onClick={()=>setRevealed(revealed === i.id ? '' : i.id)}>{revealed === i.id ? 'Hide code' : 'Show code'}</button>
            <button disabled={failed} className="rounded-lg border px-2 py-2" onClick={()=>copy(i,true)}>Copy code</button>
            <button disabled={failed} className="flex items-center gap-2 rounded-lg bg-emerald-800 px-3 py-2 text-white" onClick={()=>copy(i)}><Copy size={15}/>Copy link</button>
            <button disabled={failed} className="rounded-lg border px-3 py-2 text-rose-800" onClick={()=>setSelected(i)}>Cancel</button>
          </div> : status !== 'Accepted' && !items.some(other => i.email && other.email === i.email && ['Accepted','Pending'].includes(invitationStatus(other))) &&
          <button className="flex items-center gap-2 rounded-lg border p-2" onClick={()=>onNew(i.email || '')}><Mail size={15}/>Invite again</button>}
          {!failed && status === 'Pending' && revealed === i.id && (
            <div className="w-full min-w-0 space-y-2 rounded-xl bg-slate-100 p-3 text-slate-900">
              <p className="text-xs font-semibold">Single-use invitation code</p>
              <code className="block select-all break-all text-base font-bold tracking-wide">{i.token}</code>
              <input readOnly aria-label="Invitation link" className="w-full rounded-lg border bg-white p-2 text-slate-900" value={invitationLink(i.token)} onFocus={e=>e.target.select()}/>
            </div>
          )}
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
