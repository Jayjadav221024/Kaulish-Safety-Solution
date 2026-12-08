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
    brand: 'bg-brand-50 text-brand-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    sky: 'bg-sky-50 text-sky-600',
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tones[tone]}`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/dashboard').then((r) => setData(r.data));
  }, []);

  if (!data) return <PageLoader />;

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-slate-500">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{greet}, {user?.name?.split(' ')[0]}</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={FileText} onClick={() => navigate('/quotations/new')}>New Quotation</Button>
          <Button icon={Plus} onClick={() => navigate('/invoices/new')}>New Invoice</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={TrendingUp} label="Sales this month" value={formatMoney(data.month.sales)} sub={`${data.month.count} invoice${data.month.count === 1 ? '' : 's'}`} />
        <Stat icon={Wallet} label="Received this month" value={formatMoney(data.month.received)} sub={`FY total sales ${formatCompact(data.fy.sales)}`} tone="sky" />
        <Stat icon={CircleAlert} label="Outstanding" value={formatMoney(data.outstanding.amount)} sub={`${data.outstanding.count} unpaid · ${data.outstanding.overdue} overdue`} tone={data.outstanding.overdue ? 'red' : 'amber'} />
        <Stat icon={FileText} label="Open quotations" value={data.openQuotes} sub={`${data.customers} customer${data.customers === 1 ? '' : 's'} · ${data.products} product${data.products === 1 ? '' : 's'}`} tone="amber" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Sales overview" className="xl:col-span-2" actions={<span className="text-xs text-slate-400">Last 12 months</span>}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1e6b34" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#1e6b34" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={64} />
                <Tooltip
                  formatter={(v, name) => [formatMoney(v), name === 'sales' ? 'Sales' : 'Received']}
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="sales" stroke="#1e6b34" strokeWidth={2.5} fill="url(#g1)" />
                <Area type="monotone" dataKey="received" stroke="#52a36f" strokeWidth={2} strokeDasharray="5 4" fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex gap-5 text-xs text-slate-500">
            <span className="flex items-center gap-2"><span className="h-0.5 w-4 bg-brand-600" /> Sales</span>
            <span className="flex items-center gap-2"><span className="h-0.5 w-4 border-t-2 border-dashed border-brand-400" /> Received</span>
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
            action={<Button icon={Plus} onClick={() => navigate('/invoices/new')}>Create invoice</Button>}
          />
        )}
      </Card>
    </div>
  );
}
