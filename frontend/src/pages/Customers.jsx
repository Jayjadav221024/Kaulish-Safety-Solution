import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Search, Pencil, Trash2, Users, ReceiptText, Phone, MapPin } from 'lucide-react';
import api, { peek } from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, ConfirmDialog, EmptyState, PageHeader, PageLoader } from '../components/ui';
import { CustomerFormModal } from '../components/forms';
import { errorMessage } from '../utils/helpers';

export default function Customers() {
  const navigate = useNavigate();
  const { can } = useApp();
  const [list, setList] = useState(() => peek('/customers') || null);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null); // null | {} | customer
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/customers').then((r) => setList(r.data)).catch((e) => toast.error(errorMessage(e)));
  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const s = q.toLowerCase().trim();
    if (!list) return [];
    if (!s) return list;
    return list.filter((c) => [c.name, c.phone, c.gstin, c.email, c.address?.city, c.contactPerson].some((v) => (v || '').toLowerCase().includes(s)));
  }, [list, q]);

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/customers/${deleting._id}`);
      toast.success('Customer deleted');
      setDeleting(null);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!list) return <PageLoader />;

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle={`${list.length} customer${list.length === 1 ? '' : 's'} saved`}
        actions={can('customers:manage') && <Button icon={Plus} onClick={() => setEditing({})}>Add customer</Button>}
      />

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-4">
          <div className="relative sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Search name, phone, GSTIN, city…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        {filtered.length ? (
          <>
          <ul className="divide-y divide-slate-100 md:hidden">
            {filtered.map((c) => (
              <li key={c._id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">
                  {c.name[0]?.toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{c.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {[c.phone, c.address?.city].filter(Boolean).join(' · ') || c.contactPerson || '—'}
                  </p>
                  {c.gstin && <p className="truncate font-mono text-[11px] text-slate-400">{c.gstin}</p>}
                </div>
                <div className="flex shrink-0 items-center">
                  {c.phone && <a href={`tel:${c.phone}`} title="Call" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-600"><Phone className="h-4 w-4" /></a>}
                  {can('invoices:view') && <button title="Invoices" onClick={() => navigate('/invoices', { state: { q: c.name } })} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-600"><ReceiptText className="h-4 w-4" /></button>}
                  {can('customers:manage') && <button title="Edit" onClick={() => setEditing(c)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-600"><Pencil className="h-4 w-4" /></button>}
                  {can('customers:manage') && <button title="Delete" onClick={() => setDeleting(c)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full">
              <thead className="bg-slate-50/70">
                <tr>
                  <th className="th">Customer</th>
                  <th className="th">Contact</th>
                  <th className="th">Location</th>
                  <th className="th">GSTIN</th>
                  <th className="th w-40" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c._id} className="group hover:bg-slate-50">
                    <td className="td">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">
                          {c.name[0]?.toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">{c.name}</p>
                          {c.contactPerson && <p className="text-xs text-slate-400">{c.contactPerson}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="td">
                      {c.phone ? <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-slate-400" />{c.phone}</span> : <span className="text-slate-300">—</span>}
                      {c.email && <p className="text-xs text-slate-400">{c.email}</p>}
                    </td>
                    <td className="td">
                      {c.address?.city || c.address?.state ? (
                        <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-slate-400" />{[c.address.city, c.address.state].filter(Boolean).join(', ')}</span>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="td font-mono text-xs">{c.gstin || <span className="font-sans text-slate-300">—</span>}</td>
                    <td className="td">
                      <div className="flex justify-end gap-1">
                        {can('invoices:view') && <Button variant="ghost" size="sm" icon={ReceiptText} title="Invoices" onClick={() => navigate('/invoices', { state: { q: c.name } })}>
                          <span className="hidden xl:inline">Bills</span>
                        </Button>}
                        {can('customers:manage') && (<button title="Edit" onClick={() => setEditing(c)} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-brand-600"><Pencil className="h-4 w-4" /></button>)}
                        {can('customers:manage') && (<button title="Delete" onClick={() => setDeleting(c)} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <EmptyState
            icon={Users}
            title={q ? 'No customers match your search' : 'No customers yet'}
            description={q ? 'Try a different name or phone number.' : 'Add the people and businesses you bill.'}
            action={!q && can('customers:manage') && <Button icon={Plus} onClick={() => setEditing({})}>Add customer</Button>}
          />
        )}
      </div>

      <CustomerFormModal open={!!editing} customer={editing?._id ? editing : null} onClose={() => setEditing(null)} onSaved={load} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        title={`Delete ${deleting?.name}?`}
        message="Existing invoices keep the customer's details, but you won't be able to pick this customer for new bills."
      />
    </div>
  );
}
