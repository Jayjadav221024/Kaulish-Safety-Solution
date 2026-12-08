import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { TrendingUp, Wallet, CircleAlert, FileText, Plus, ArrowRight, ReceiptText } from 'lucide-react';
import api from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, Card, EmptyState, PageLoader, StatusBadge } from '../components/ui';
import { formatCompact, formatDate, formatMoney, formatQty } from '../utils/helpers';

function Stat({ icon: Icon, label, value, sub, tone = 'brand' }) {
  const tones = {
    brand: 'from-brand-50 to-brand-100 text-brand-700',
    amber: 'from-amber-50 to-amber-100 text-amber-700',
    red: 'from-red-50 to-red-100 text-red-600',
    sky: 'from-sky-50 to-sky-100 text-sky-700',
  };
  return (
    <div className="card p-5 transition hover:-translate-y-0.5 hover:shadow-pop">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </span>
        <p className="text-sm font-semibold text-slate-500">{label}</p>
      </div>
      <p className="num mt-4 text-[26px] leading-none font-extrabold tracking-tight text-ink">{value}</p>
      {sub && <p className="mt-2 text-xs font-medium text-slate-500">{sub}</p>}
    </div>
  );
}

export default function Dashboard() {
  const { user, can } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/dashboard').then((r) => setData(r.data));
  }, []);

  if (!data) return <PageLoader />;

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const collected = data.month.sales ? Math.min(100, Math.round((data.month.received / data.month.sales) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* hero */}
      <div className="relative overflow-hidden rounded-3xl bg-brand-900 p-6 text-white shadow-pop sm:p-8">
        <div className="pointer-events-none absolute -top-20 -right-10 h-72 w-72 rounded-full bg-brand-500/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-accent-400/15 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-medium text-brand-200">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{greet}, {user?.name?.split(' ')[0]} 👋</h1>
            <p className="mt-6 text-xs font-bold tracking-[0.14em] text-brand-300 uppercase">Sales this month</p>
            <p className="num mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl">{formatMoney(data.month.sales)}</p>
            <div className="mt-4 flex items-center gap-3">
              <div className="h-2 w-48 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-accent-400" style={{ width: `${collected}%` }} />
              </div>
              <span className="text-xs font-semibold text-brand-100">{collected}% collected · {data.month.count} invoice{data.month.count === 1 ? '' : 's'}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {can('quotations:create') && (
              <button onClick={() => navigate('/quotations/new')} className="inline-flex h-11 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-bold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20">
                <FileText className="h-4 w-4" /> New quotation
              </button>
            )}
            {can('invoices:create') && (
              <button onClick={() => navigate('/invoices/new')} className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent-400 px-5 text-sm font-extrabold text-brand-950 shadow-lg shadow-black/20 transition hover:bg-accent-300">
                <Plus className="h-4 w-4" /> New invoice
              </button>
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
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#18733f" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#18733f" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={64} />
                <Tooltip
                  formatter={(v, name) => [formatMoney(v), name === 'sales' ? 'Sales' : 'Received']}
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="sales" stroke="#18733f" strokeWidth={2.5} fill="url(#g1)" />
                <Area type="monotone" dataKey="received" stroke="#84cc16" strokeWidth={2} strokeDasharray="5 4" fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex gap-5 text-xs text-slate-500">
            <span className="flex items-center gap-2"><span className="h-0.5 w-4 bg-brand-600" /> Sales</span>
            <span className="flex items-center gap-2"><span className="h-0.5 w-4 border-t-2 border-dashed border-lime-500" /> Received</span>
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
                        <div className="h-full rounded-full bg-brand-500" style={{ width: `${(p.amount / max) * 100}%` }} />
                      </div>
                      <span className="text-xs text-slate-400">{formatQty(p.qty)} {p.unit}</span>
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
                  <th className="th">Date</th>
                  <th className="th text-right">Amount</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent.map((d) => (
                  <tr key={d._id} onClick={() => navigate(`/${d.type}s/${d._id}`)} className="cursor-pointer hover:bg-slate-50">
                    <td className="td">
                      <span className="font-medium text-slate-900">{d.number}</span>
                      <span className="ml-2 text-xs text-slate-400 capitalize">{d.type}</span>
                    </td>
                    <td className="td">{d.billTo?.name}</td>
                    <td className="td text-slate-500">{formatDate(d.date)}</td>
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
