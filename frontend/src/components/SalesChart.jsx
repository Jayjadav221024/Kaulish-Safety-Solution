import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompact, formatMoney } from '../utils/helpers';

export default function SalesChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%" debounce={120}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
  );
}
