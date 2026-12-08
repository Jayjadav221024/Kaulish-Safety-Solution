import { memo, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { TrendingUp, Wallet, CircleAlert, FileText, Plus, ArrowRight, ReceiptText, RefreshCw } from 'lucide-react';
import api, { peek } from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, Card, EmptyState, StatusBadge } from '../components/ui';
import { formatCompact, formatDate, formatMoney, formatQty } from '../utils/helpers';

const Stat = memo(function Stat({ icon: Icon, label, value, sub, tone = 'brand' }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-600',
    sky: 'bg-sky-50 text-sky-700',
  };
  return (
    <div className="card min-w-0 p-4 transition-shadow duration-200 hover:shadow-pop sm:p-5">
      <div className="flex items-center gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tones[tone]}`}>
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </span>
        <p className="truncate text-sm text-slate-500">{label}</p>
      </div>
      <p className="num mt-4 truncate text-[22px] leading-none font-semibold tracking-tight text-ink sm:text-[26px]">{value}</p>
      {sub && <p className="mt-2 truncate text-xs font-medium text-slate-500">{sub}</p>}
    </div>
  );
});

/** Placeholder with the same shape as the dashboard, so nothing jumps when data arrives. */
function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="card space-y-3 p-6">
        <div className="skeleton h-4 w-48" />
        <div className="skeleton h-7 w-64 max-w-full" />
        <div className="skeleton mt-6 h-4 w-32" />
        <div className="skeleton h-10 w-56 max-w-full" />
        <div className="skeleton h-2 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card space-y-4 p-5">
            <div className="flex items-center gap-3"><div className="skeleton h-9 w-9 rounded-lg" /><div className="skeleton h-4 w-28" /></div>
            <div className="skeleton h-7 w-36" />
            <div className="skeleton h-3 w-40" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2"><div className="skeleton h-4 w-32" /><div className="skeleton mt-5 h-56 w-full sm:h-72" /></div>
        <div className="card space-y-5 p-5">
          <div className="skeleton h-4 w-28" />
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="space-y-2"><div className="skeleton h-4 w-full" /><div className="skeleton h-1.5 w-full" /></div>)}
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user, can } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(() => peek('/dashboard') || null);
  const [error, setError] = useState(false);

  const load = useCallback((signal) => {
    setError(false);
    return api
      .get('/dashboard', { signal })
      .then((r) => setData(r.data))
      .catch((e) => {
        if (e?.code !== 'ERR_CANCELED') setError(true);
      });
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  if (error && !data) {
    return (
      <div className="card">
        <EmptyState
          icon={CircleAlert}
          title="Couldn't load the dashboard"
          description="Check your connection and try again."
          action={<Button variant="secondary" icon={RefreshCw} onClick={() => load()}>Retry</Button>}
        />
      </div>
    );
  }
  if (!data) return <DashboardSkeleton />;

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const collected = data.month.sales ? Math.min(100, Math.round((data.month.received / data.month.sales) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* overview */}
      <div className="card p-5 sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm text-slate-500">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">{greet}, {user?.name?.split(' ')[0]}</h1>
            <p className="mt-6 text-sm text-slate-500">Sales this month</p>
            <p className="num mt-1 text-3xl font-semibold tracking-tight break-words text-ink sm:text-4xl">{formatMoney(data.month.sales)}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="h-1.5 w-full max-w-48 overflow-hidden rounded-full bg-slate-100 sm:w-48">
                <div className="animate-bar-grow h-full rounded-full bg-brand-600" style={{ width: `${collected}%` }} />
              </div>
              <span className="text-xs text-slate-500">{collected}% collected · {data.month.count} invoice{data.month.count === 1 ? '' : 's'}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 [&>button]:flex-1 sm:[&>button]:flex-none">
            {can('quotations:create') && (
              <Button variant="secondary" icon={FileText} onClick={() => navigate('/quotations/new')}>New quotation</Button>
            )}
            {can('invoices:create') && (
              <Button icon={Plus} onClick={() => navigate('/invoices/new')}>New invoice</Button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Wallet} label="Received this month" value={formatMoney(data.month.received)} sub={`FY sales ${formatCompact(data.fy.sales)}`} tone="sky" />
        <Stat icon={CircleAlert} label="Outstanding" value={formatMoney(data.outstanding.amount)} sub={`${data.outstanding.count} unpaid · ${data.outstanding.overdue} overdue`} tone={data.outstanding.overdue ? 'red' : 'amber'} />
        <Stat icon={TrendingUp} label="This financial year" value={formatCompact(data.fy.sales)} sub={`${data.fy.count} invoice${data.fy.count === 1 ? '' : 's'} · ${formatCompact(data.fy.received)} received`} />
        <Stat icon={FileText} label="Open quotations" value={data.openQuotes} sub={`${data.customers} customer${data.customers === 1 ? '' : 's'} · ${data.products} product${data.products === 1 ? '' : 's'}`} tone="amber" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Sales overview" className="xl:col-span-2" actions={<span className="text-xs text-slate-400">Last 12 months</span>}>
          <div className="-mx-2 h-56 sm:mx-0 sm:h-72">
            <ResponsiveContainer width="100%" height="100%" debounce={120}>
              <AreaChart data={data.monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#18733f" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#18733f" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={12} />
                <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip
                  formatter={(v, name) => [formatMoney(v), name === 'sales' ? 'Sales' : 'Received']}
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                  cursor={{ stroke: '#cbd5e1', strokeWidth: 1 }}
                  isAnimationActive={false}
                />
                <Area type="monotone" dataKey="sales" stroke="#18733f" strokeWidth={2.5} fill="url(#g1)" animationDuration={700} animationEasing="ease-out" activeDot={{ r: 4 }} />
                <Area type="monotone" dataKey="received" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 4" fill="none" animationDuration={700} animationEasing="ease-out" activeDot={{ r: 4 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex gap-5 text-xs text-slate-500">
            <span className="flex items-center gap-2"><span className="h-0.5 w-4 bg-brand-600" /> Sales</span>
            <span className="flex items-center gap-2"><span className="h-0.5 w-4 border-t-2 border-dashed border-slate-400" /> Received</span>
          </div>
        </Card>

        <Card title="Top products" actions={<span className="text-xs text-slate-400">This FY</span>}>
          {data.topProducts.length ? (
            <ul className="space-y-4">
              {data.topProducts.map((p, i) => {
                const max = data.topProducts[0].amount || 1;
                return (
                  <li key={p.name}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate font-medium text-slate-700">{i + 1}. {p.name}</span>
                      <span className="shrink-0 font-semibold text-slate-900">{formatCompact(p.amount)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div className="animate-bar-grow h-full rounded-full bg-brand-500" style={{ width: `${(p.amount / max) * 100}%`, animationDelay: `${i * 60}ms` }} />
                      </div>
                      <span className="shrink-0 text-xs text-slate-400">{formatQty(p.qty)} {p.unit}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-10 text-center text-sm text-slate-400">No sales yet this year</p>
          )}
        </Card>
      </div>

      <Card
        title="Recent activity"
        bodyClassName="p-0"
        actions={<Link to="/invoices" className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">View all <ArrowRight className="h-3.5 w-3.5" /></Link>}
      >
        {data.recent.length ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50/70">
                <tr>
                  <th className="th">Number</th>
                  <th className="th">Customer</th>
                  <th className="th hidden md:table-cell">Date</th>
                  <th className="th text-right">Amount</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent.map((d) => (
                  <tr key={d._id} onClick={() => navigate(`/${d.type}s/${d._id}`)} className="cursor-pointer transition-colors duration-150 hover:bg-slate-50">
                    <td className="td">
                      <span className="font-medium text-slate-900">{d.number}</span>
                      <span className="ml-2 text-xs text-slate-400 capitalize">{d.type}</span>
                    </td>
                    <td className="td max-w-[180px] truncate sm:max-w-xs">{d.billTo?.name}</td>
                    <td className="td hidden text-slate-500 md:table-cell">{formatDate(d.date)}</td>
                    <td className="td text-right font-medium">{formatMoney(d.grandTotal)}</td>
                    <td className="td"><StatusBadge doc={d} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={ReceiptText}
            title="No invoices yet"
            description="Create your first invoice and it will show up here."
            action={can('invoices:create') && <Button icon={Plus} onClick={() => navigate('/invoices/new')}>Create invoice</Button>}
          />
        )}
      </Card>
    </div>
  );
}
