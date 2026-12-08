import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Search, Pencil, Trash2, Package } from 'lucide-react';
import api, { peek } from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, ConfirmDialog, EmptyState, PageHeader, PageLoader } from '../components/ui';
import { ProductFormModal } from '../components/forms';
import { errorMessage, formatMoney } from '../utils/helpers';

export default function Products() {
  const { company, can } = useApp();
  const [list, setList] = useState(() => peek('/products') || null);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/products').then((r) => setList(r.data)).catch((e) => toast.error(errorMessage(e)));
  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const s = q.toLowerCase().trim();
    if (!list) return [];
    return s ? list.filter((p) => [p.name, p.hsn, p.itemCode, p.description].some((v) => (v || '').toLowerCase().includes(s))) : list;
  }, [list, q]);

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/products/${deleting._id}`);
      toast.success('Product deleted');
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
        title="Products & services"
        subtitle="Items you sell — pick them quickly while billing"
        actions={can('products:manage') && <Button icon={Plus} onClick={() => setEditing({})}>Add product</Button>}
      />

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-4">
          <div className="relative sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Search name, HSN, item code…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        {filtered.length ? (
          <>
          <ul className="divide-y divide-slate-100 md:hidden">
            {filtered.map((p) => (
              <li key={p._id} className="flex items-start gap-3 px-4 py-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  <Package className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-snug font-medium text-slate-900">{p.name}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{[p.itemCode, p.hsn && `HSN ${p.hsn}`, `GST ${p.gstRate}%`].filter(Boolean).join(' · ')}</p>
                  <p className="mt-1 text-sm"><span className="font-semibold text-slate-900">{formatMoney(p.rate)}</span><span className="text-xs text-slate-400"> / {p.unit}</span></p>
                </div>
                {can('products:manage') && (
                  <div className="flex shrink-0">
                    <button title="Edit" onClick={() => setEditing(p)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-600"><Pencil className="h-4 w-4" /></button>
                    <button title="Delete" onClick={() => setDeleting(p)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full">
              <thead className="bg-slate-50/70">
                <tr>
                  <th className="th">Product</th>
                  <th className="th">Item code</th>
                  <th className="th">HSN</th>
                  <th className="th text-right">Rate</th>
                  <th className="th">GST</th>
                  <th className="th w-24" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50">
                    <td className="td">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                          <Package className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">{p.name}</p>
                          {p.description && <p className="truncate text-xs text-slate-400">{p.description}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="td">{p.itemCode || <span className="text-slate-300">—</span>}</td>
                    <td className="td font-mono text-xs">{p.hsn || <span className="font-sans text-slate-300">—</span>}</td>
                    <td className="td text-right">
                      <span className="font-semibold text-slate-900">{formatMoney(p.rate)}</span>
                      <span className="text-xs text-slate-400"> / {p.unit}</span>
                    </td>
                    <td className="td"><span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{p.gstRate}%</span></td>
                    <td className="td">
                      <div className="flex justify-end gap-1">
                        {can('products:manage') && (<button title="Edit" onClick={() => setEditing(p)} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-brand-600"><Pencil className="h-4 w-4" /></button>)}
                        {can('products:manage') && (<button title="Delete" onClick={() => setDeleting(p)} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>)}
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
            icon={Package}
            title={q ? 'No products match your search' : 'No products yet'}
            description={q ? 'Try another name or code.' : 'Add the nets, accessories and services you sell.'}
            action={!q && can('products:manage') && <Button icon={Plus} onClick={() => setEditing({})}>Add product</Button>}
          />
        )}
      </div>

      <ProductFormModal open={!!editing} product={editing?._id ? editing : null} defaultGst={company?.defaultGstRate ?? 5} onClose={() => setEditing(null)} onSaved={load} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        title={`Delete ${deleting?.name}?`}
        message="Existing invoices are not affected. The product just won't appear in the picker anymore."
      />
    </div>
  );
}
