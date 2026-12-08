import { Customer, Invoice, Product } from '../models/index.js';
import { r2 } from '../utils/calc.js';
import { hasPermission } from '../utils/permissions.js';

export async function getDashboard(req, res) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const fyStart = new Date(now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1, 3, 1);
  const chartStart = new Date(now.getFullYear(), now.getMonth() - 11, 1);

  const sumOver = (match) =>
    Invoice.aggregate([
      { $match: { type: 'invoice', ...match } },
      { $group: { _id: null, total: { $sum: '$grandTotal' }, paid: { $sum: '$amountPaid' }, count: { $sum: 1 } } },
    ]).then((r) => r[0] || { total: 0, paid: 0, count: 0 });

  const [month, fy, outstandingAgg, overdueCount, openQuotes, customers, products, monthly, recent, topProducts] =
    await Promise.all([
      sumOver({ date: { $gte: monthStart } }),
      sumOver({ date: { $gte: fyStart } }),
      sumOver({ status: { $in: ['unpaid', 'partial'] } }),
      Invoice.countDocuments({ type: 'invoice', status: { $in: ['unpaid', 'partial'] }, dueDate: { $lt: now } }),
      Invoice.countDocuments({ type: 'quotation', status: 'open' }),
      Customer.countDocuments(),
      Product.countDocuments(),
      Invoice.aggregate([
        { $match: { type: 'invoice', date: { $gte: chartStart } } },
        {
          $group: {
            _id: { y: { $year: { date: '$date', timezone: '+05:30' } }, m: { $month: { date: '$date', timezone: '+05:30' } } },
            sales: { $sum: '$grandTotal' },
            received: { $sum: '$amountPaid' },
          },
        },
      ]),
      Invoice.find({ type: { $in: ['invoice', 'quotation'].filter((t) => hasPermission(req.user, `${t}s:view`)) } }).select('type number date billTo.name grandTotal amountPaid status dueDate').sort({ createdAt: -1 }).limit(6),
      Invoice.aggregate([
        { $match: { type: 'invoice', date: { $gte: fyStart } } },
        { $unwind: '$items' },
        { $group: { _id: '$items.name', amount: { $sum: '$items.taxableValue' }, qty: { $sum: '$items.qty' }, unit: { $first: '$items.unit' } } },
        { $sort: { amount: -1 } },
        { $limit: 5 },
      ]),
    ]);

  // fill all 12 months so the chart has no gaps
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const hit = monthly.find((m) => m._id.y === d.getFullYear() && m._id.m === d.getMonth() + 1);
    months.push({
      label: d.toLocaleString('en-IN', { month: 'short' }) + ' ' + String(d.getFullYear()).slice(-2),
      sales: r2(hit?.sales || 0),
      received: r2(hit?.received || 0),
    });
  }

  res.json({
    month: { sales: r2(month.total), received: r2(month.paid), count: month.count },
    fy: { sales: r2(fy.total), received: r2(fy.paid), count: fy.count },
    outstanding: { amount: r2(outstandingAgg.total - outstandingAgg.paid), count: outstandingAgg.count, overdue: overdueCount },
    openQuotes,
    customers,
    products,
    monthly: months,
    recent,
    topProducts: topProducts.map((p) => ({ name: p._id, amount: r2(p.amount), qty: r2(p.qty), unit: p.unit })),
  });
}
