import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Search, Download, Eye, ReceiptText, FileText, ChevronLeft, ChevronRight, X } from 'lucide-react';
import api, { downloadPdf, peek } from '../api/client';
import { Button, CountBadge, EmptyState, PageHeader, Spinner, StatusBadge } from '../components/ui';
import { useApp } from '../context/AppContext';
import { errorMessage, formatDate, formatMoney } from '../utils/helpers';
import DatePicker from '../components/DatePicker';

const TABS = {
  invoice: [
    ['', 'All', 'count'],
    ['unpaid', 'Unpaid', 'unpaid'],
    ['partial', 'Partially paid', 'partial'],
    ['overdue', 'Overdue', 'overdue'],
    ['paid', 'Paid', 'paidCount'],
  ],
  quotation: [
    ['', 'All', 'count'],
    ['open', 'Open', 'open'],
    ['converted', 'Invoiced', 'converted'],
  ],
};

export default function Documents({ type }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { can } = useApp();
  const canCreate = can(`${type}s:create`);
  const isQuote = type === 'quotation';
  const label = isQuote ? 'Quotation' : 'Invoice';

  const [status, setStatus] = useState('');
  const [q, setQ] = useState(location.state?.q || '');
  const [search, setSearch] = useState(location.state?.q || '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const listParams = { type, status, q: search, from, to, page, limit: 15 };
  const [res, setRes] = useState(() => peek('/invoices', listParams) || null);
  const [loading, setLoading] = useState(!res);
  const [downloading, setDownloading] = useState(null);

  // debounce search box
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const params = { type, status, q: search, from, to, page, limit: 15 };
    const cached = peek('/invoices', params);
    if (cached) setRes(cached); // show instantly, refresh quietly
    setLoading(!cached);
    let alive = true;
    api
      .get('/invoices', { params })
      .then((r) => alive && setRes(r.data))
      .catch((e) => alive && toast.error(errorMessage(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [type, status, search, from, to, page]);

  const onDownload = async (e, doc) => {
    e.stopPropagation();
    setDownloading(doc._id);
    try {
      await downloadPdf(doc);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDownloading(null);
    }
  };

  const s = res?.summary || {};
  const hasFilters = search || from || to;

  return (
    <div>
      <PageHeader
        title={`${label}s`}
        subtitle={isQuote ? 'Send estimates to customers and convert them to invoices' : 'Create GST invoices and track payments'}
        actions={canCreate && <Button icon={Plus} onClick={() => navigate(`/${type}s/new`)}>New {label}</Button>}
      />

      {/* summary strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="card col-span-2 px-4 py-3.5 sm:col-span-1 sm:px-5 sm:py-4">
          <p className="text-xs font-medium text-slate-500">Total {isQuote ? 'quoted' : 'billed'}</p>
          <p className="mt-1 truncate text-lg font-semibold sm:text-xl text-slate-900">{formatMoney(s.total)}</p>
        </div>
        {isQuote ? (
          <>
            <div className="card min-w-0 px-4 py-3.5 sm:px-5 sm:py-4">
              <p className="text-xs font-medium text-slate-500">Open quotations</p>
              <p className="mt-1 truncate text-lg font-semibold sm:text-xl text-sky-700">{s.open || 0}</p>
            </div>
            <div className="card min-w-0 px-4 py-3.5 sm:px-5 sm:py-4">
              <p className="text-xs font-medium text-slate-500">Converted to invoice</p>
              <p className="mt-1 truncate text-lg font-semibold sm:text-xl text-violet-700">{s.converted || 0}</p>
            </div>
          </>
        ) : (
          <>
            <div className="card min-w-0 px-4 py-3.5 sm:px-5 sm:py-4">
              <p className="text-xs font-medium text-slate-500">Received</p>
              <p className="mt-1 truncate text-lg font-semibold sm:text-xl text-emerald-700">{formatMoney(s.paid)}</p>
            </div>
            <div className="card min-w-0 px-4 py-3.5 sm:px-5 sm:py-4">
              <p className="text-xs font-medium text-slate-500">Outstanding</p>
              <p className="mt-1 truncate text-lg font-semibold sm:text-xl text-red-600">{formatMoney(s.outstanding)}</p>
            </div>
          </>
        )}
      </div>

      <div className="card overflow-hidden">
        {/* toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 2xl:flex-row 2xl:items-center 2xl:justify-between">
          <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
            {TABS[type].map(([key, text, countKey]) => (
              <button
                key={key}
                onClick={() => {
                  setStatus(key);
                  setPage(1);
                }}
                className={`flex h-8 items-center gap-2 rounded-md px-3 text-sm leading-none font-medium whitespace-nowrap transition ${
                  status === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {text}
                <CountBadge count={s[countKey] || 0} active={status === key} />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input className="input w-full pl-9 sm:w-64" placeholder="Search number or customer" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <DatePicker className="min-w-0 flex-1 sm:w-[150px] sm:flex-none" inputClassName="pr-7" placeholder="From date" title="From date" value={from} max={to || undefined} onChange={(v) => { setFrom(v); setPage(1); }} />
            <span className="text-slate-400">–</span>
            <DatePicker className="min-w-0 flex-1 sm:w-[150px] sm:flex-none" inputClassName="pr-7" placeholder="To date" title="To date" value={to} min={from || undefined} onChange={(v) => { setTo(v); setPage(1); }} />
            {hasFilters && (
              <Button variant="ghost" size="sm" icon={X} onClick={() => { setQ(''); setFrom(''); setTo(''); }}>Clear</Button>
            )}
          </div>
        </div>

        {/* table */}
        {loading && !res ? (
          <div className="flex h-60 items-center justify-center"><Spinner /></div>
        ) : res?.data.length ? (
          <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {/* mobile: card list */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {res.data.map((d) => (
              <li key={d._id} onClick={() => navigate(`/${type}s/${d._id}`)} className="flex cursor-pointer items-start gap-3 px-4 py-3.5 active:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{d.billTo?.name}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{d.number} · {formatDate(d.date)}</p>
                  <div className="mt-2"><StatusBadge doc={d} /></div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold text-slate-900">{formatMoney(d.grandTotal)}</p>
                  {!isQuote && d.balance > 0 && <p className="mt-0.5 text-xs font-medium text-red-600">Due {formatMoney(d.balance)}</p>}
                  <button title="Download PDF" className="mt-1.5 -mr-1.5 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-600" onClick={(e) => onDownload(e, d)}>
                    {downloading === d._id ? <Spinner className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full">
              <thead className="bg-slate-50/70">
                <tr>
                  <th className="th">{label} #</th>
                  <th className="th">Customer</th>
                  <th className="th">Date</th>
                  <th className="th">{isQuote ? 'Valid till' : 'Due date'}</th>
                  <th className="th text-right">Amount</th>
                  {!isQuote && <th className="th text-right">Balance</th>}
                  <th className="th">Status</th>
                  <th className="th w-24" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {res.data.map((d) => (
                  <tr key={d._id} onClick={() => navigate(`/${type}s/${d._id}`)} className="group cursor-pointer hover:bg-slate-50">
                    <td className="td font-medium text-slate-900">{d.number}</td>
                    <td className="td max-w-xs whitespace-normal">
                      <p className="font-medium text-slate-800">{d.billTo?.name}</p>
                      {d.billTo?.phone && <p className="text-xs text-slate-400">{d.billTo.phone}</p>}
                    </td>
                    <td className="td text-slate-500">{formatDate(d.date)}</td>
                    <td className="td text-slate-500">{formatDate(d.dueDate)}</td>
                    <td className="td text-right font-semibold text-slate-900">{formatMoney(d.grandTotal)}</td>
                    {!isQuote && (
                      <td className={`td text-right font-medium ${d.balance > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                        {formatMoney(Math.max(d.balance, 0))}
                      </td>
                    )}
                    <td className="td"><StatusBadge doc={d} /></td>
                    <td className="td">
                      <div className="flex justify-end gap-1 opacity-70 group-hover:opacity-100">
                        <button title="View" className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-brand-600" onClick={(e) => { e.stopPropagation(); navigate(`/${type}s/${d._id}`); }}>
                          <Eye className="h-4 w-4" />
                        </button>
                        <button title="Download PDF" className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-brand-600" onClick={(e) => onDownload(e, d)}>
                          {downloading === d._id ? <Spinner className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>
        ) : (
          <EmptyState
            icon={isQuote ? FileText : ReceiptText}
            title={hasFilters || status ? `No ${label.toLowerCase()}s match` : `No ${label.toLowerCase()}s yet`}
            description={hasFilters || status ? 'Try changing the filters or search.' : `Create your first ${label.toLowerCase()} — it takes less than a minute.`}
            action={canCreate && !hasFilters && !status && <Button icon={Plus} onClick={() => navigate(`/${type}s/new`)}>New {label}</Button>}
          />
        )}

        {/* pagination */}
        {res && res.pages > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
            <span className="text-xs sm:text-sm">Page {res.page} of {res.pages} · {res.total} records</span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
              <Button variant="secondary" size="sm" disabled={page >= res.pages} onClick={() => setPage((p) => p + 1)}>
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
